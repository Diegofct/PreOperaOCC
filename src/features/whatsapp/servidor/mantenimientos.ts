/**
 * Los mantenimientos que dice un mensaje de WhatsApp (spec 030, RF-36 a RF-43).
 * **Solo servidor.**
 *
 * Se guardan al procesar el mensaje, como sus viajes, sin esperar a que se arme el
 * día: un cambio de aceite no depende de la bitácora. Lo que no se reconoce (la
 * máquina o la clase) queda sin confirmar en la bitácora de la obra (RF-40; 060/RF-1) y no se
 * registra en Mantenimientos (060/RF-24). El texto del mensaje sigue
 * yendo a las notas de la bitácora como siempre (RF-43): eso lo hace `dias.ts`.
 *
 * ── Repetir no duplica (RF-42) ──
 *
 * El id sale de la máquina, la clase y el día, no del mensaje: el mismo cambio de
 * aceite contado en dos mensajes, o el mismo mensaje procesado dos veces, es un solo
 * registro (`on conflict do nothing`). El de un correctivo lleva además lo que dice: dos
 * daños el mismo día son dos (061/RF-45), y antes el segundo se perdía. Marcar resuelto solo toca los correctivos que
 * siguen pendientes.
 */
import { and, eq, inArray, isNull, lte } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { mantenimientos, tiposVehiculo, vehiculos } from '@/db/servidor/esquema';
import { lecturasAnteriores } from '@/features/bitacoras/servidor/lecturas';
import { fechaDeJornada, medidorDeClase, sumarDias } from '@/shared/rules/jornada';
import { correctivoYaRegistrado, llaveDeMantenimiento } from '@/shared/rules/mantenimiento';
import { faltasDelReporte, type ReporteDelDia } from '@/shared/rules/whatsapp';
import { separarRenglones } from '@/shared/rules/whatsapp-automatico';

import { ACTOR_SISTEMA, type Actor } from './actor';
import { aNoSePudoGuardar, apartar, retirarLosReconocidos } from './apartados';
import { equiposDeOtraObra } from './catalogos';
import { idDeterminista } from './ids';

/** Lo que pasó con los mantenimientos de un mensaje. */
export interface MantenimientosGuardados {
  /** Los ids de los registros nuevos. */
  guardados: string[];
  /** Los que ya estaban registrados (RF-42; 061/RF-46, RF-48 a RF-50). */
  repetidos: number;
  /** Los correctivos que quedaron resueltos (RF-41). */
  resueltos: number;
  /** Los renglones que fueron a «No se pudo guardar» (RF-40). */
  apartados: number;
  /** Los que quedaron sin confirmar en la bitácora de la obra (060/RF-1). */
  sinConfirmar: number;
}

const NADA: MantenimientosGuardados = { guardados: [], repetidos: 0, resueltos: 0, apartados: 0, sinConfirmar: 0 };

/** Un mantenimiento por registrar. */
interface MantenimientoPorRegistrar {
  vehiculoId: string;
  clase: string;
  fecha: string;
  descripcion: string;
}

/** El id fijo del mantenimiento de esa máquina, clase y día, y del texto si es un correctivo (RF-42; 061/RF-45). */
function idDeMantenimiento(m: MantenimientoPorRegistrar): Promise<string> {
  return idDeterminista(m.vehiculoId, `mantenimiento-${llaveDeMantenimiento(m)}`, m.fecha);
}

/**
 * El id de cada uno y si ya está registrado, también si se anuló (061/RF-46, RF-50), en el mismo
 * orden. Lo usan el guardado y las cuentas de la recuperación, para que digan lo mismo.
 */
export async function conSuRegistro<M extends MantenimientoPorRegistrar>(
  lista: readonly M[],
): Promise<(M & { id: string; registrado: boolean })[]> {
  if (lista.length === 0) return [];
  const [ids, registrados] = await Promise.all([
    Promise.all(lista.map(idDeMantenimiento)),
    baseServidor()
      .select({
        id: mantenimientos.id,
        vehiculoId: mantenimientos.vehiculoId,
        clase: mantenimientos.clase,
        fecha: mantenimientos.fecha,
        nota: mantenimientos.nota,
      })
      .from(mantenimientos)
      .where(
        and(
          inArray(mantenimientos.vehiculoId, [...new Set(lista.map((m) => m.vehiculoId))]),
          inArray(mantenimientos.fecha, [...new Set(lista.map((m) => m.fecha))]),
        ),
      ),
  ]);
  const yaEstan = new Set(registrados.map((r) => r.id));
  return lista.map((m, i) => ({ ...m, id: ids[i], registrado: yaEstan.has(ids[i]) || correctivoYaRegistrado(m, registrados) }));
}

/**
 * La obra y la lectura registrada de cada equipo, para los mantenimientos de un mensaje
 * que no es de una obra (spec 038, RF-9h): el grupo de OCC habla de equipos de todas.
 */
async function obraYLecturaDeLosEquipos(ids: readonly string[]) {
  if (ids.length === 0) return new Map<string, { obraId: string | null; valor: number | null }>();
  const filas = await baseServidor()
    .select({
      id: vehiculos.id,
      obraId: vehiculos.obraId,
      clase: tiposVehiculo.claseMedidor,
      odometroKm: vehiculos.odometroKm,
      horometroH: vehiculos.horometroH,
    })
    .from(vehiculos)
    .innerJoin(tiposVehiculo, eq(tiposVehiculo.id, vehiculos.tipoVehiculoId))
    .where(inArray(vehiculos.id, [...ids]));
  return new Map(
    filas.map((f) => [
      f.id,
      { obraId: f.obraId, valor: medidorDeClase(f.clase) === 'odometro' ? f.odometroKm : f.horometroH },
    ]),
  );
}

/**
 * Guarda los mantenimientos del reporte (RF-36 a RF-42). Sin fecha válida no se sabe
 * de qué día son: no se guarda nada aquí, y el mensaje entero se aparta por la fecha
 * cuando se arma su día.
 *
 * `actor` es quien queda como autor: el sistema al procesar el mensaje, o la persona
 * que completa el renglón en «No se pudo guardar» (RF-40). El origen sigue siendo
 * WhatsApp: el dato salió del mensaje.
 *
 * Sin `obraId` —un mensaje del grupo de OCC (spec 038, RF-9h)— cada mantenimiento queda en
 * la obra donde está su equipo, que es de donde sale el alcance del residente, y la lectura
 * que el mensaje no dijo es la registrada del equipo.
 */
export async function guardarMantenimientos(datos: {
  mensajeId: string;
  obraId: string | null;
  reporte: ReporteDelDia;
  actor?: Actor;
}): Promise<MantenimientosGuardados> {
  const { mensajeId, obraId, reporte } = datos;
  const actor = datos.actor ?? ACTOR_SISTEMA;
  const lista = reporte.mantenimientos ?? [];
  const fecha = reporte.fecha;
  if (lista.length === 0 || !fecha || fecha > fechaDeJornada()) return NADA;

  // Solo las faltas de esta sección: las demás las aparta el día al armarse.
  const faltas = faltasDelReporte(reporte, {
    hoy: fechaDeJornada(),
    claseDeMedidor: () => 'horometro',
    // El grupo de una empresa sí habla de equipos de todas las obras.
    deOtraObra: obraId ? await equiposDeOtraObra(obraId, lista.map((m) => m.vehiculoId)) : undefined,
  }).filter((f) => f.seccion === 'mantenimientos');
  const { excepciones } = separarRenglones(reporte, faltas);
  // Los del grupo de una empresa ya pasaron por su bitácora: aquí no deja nada sin confirmar.
  await apartar(mensajeId, obraId ? excepciones : aNoSePudoGuardar(excepciones));
  // Solo al leer el mensaje entero: una persona guarda un renglón, y los demás siguen igual.
  if (obraId && !datos.actor) await retirarLosReconocidos(mensajeId, excepciones, ['mantenimientos']);
  const fuera = new Set(excepciones.map((e) => e.renglon));

  // La lectura que no dijo el mensaje es la última registrada hasta ese día (RF-38).
  const lecturas = obraId ? await lecturasAnteriores(obraId, sumarDias(fecha, 1)) : {};
  const deLosEquipos = obraId
    ? null
    : await obraYLecturaDeLosEquipos(lista.flatMap((m) => (m.vehiculoId ? [m.vehiculoId] : [])));

  const porRegistrar = lista.flatMap((m, renglon) =>
    !fuera.has(renglon) && m.vehiculoId && m.clase
      ? [{ renglon, vehiculoId: m.vehiculoId, clase: m.clase, fecha, descripcion: m.descripcion }]
      : [],
  );
  const registroDe = new Map((await conSuRegistro(porRegistrar)).map((m) => [m.renglon, m]));

  const db = baseServidor();
  const resultado: MantenimientosGuardados = {
    ...NADA,
    guardados: [],
    ...(obraId ? { sinConfirmar: excepciones.length } : { apartados: excepciones.length }),
  };
  for (const [renglon, m] of lista.entries()) {
    if (fuera.has(renglon) || !m.vehiculoId) continue;

    const registro = registroDe.get(renglon);
    if (m.clase && registro?.registrado) resultado.repetidos++;
    else if (m.clase && registro) {
      const [nuevo] = await db
        .insert(mantenimientos)
        .values({
          id: registro.id,
          vehiculoId: m.vehiculoId,
          obraId: obraId ?? deLosEquipos?.get(m.vehiculoId)?.obraId ?? null,
          clase: m.clase,
          fecha,
          lectura: m.lectura ?? lecturas[m.vehiculoId]?.valor ?? deLosEquipos?.get(m.vehiculoId)?.valor ?? null,
          nota: m.descripcion,
          origen: 'whatsapp',
          mensajeId,
          registradoPor: actor.id,
        })
        .onConflictDoNothing()
        .returning({ id: mantenimientos.id });
      if (nuevo) resultado.guardados.push(nuevo.id);
      else resultado.repetidos++;
    }

    // «Ya quedó reparada»: cierra lo que esté pendiente de esa máquina hasta ese día,
    // incluido el correctivo que acaba de registrar el mismo mensaje (RF-41). Si no hay
    // ninguno, no hay nada que hacer: no se aparta.
    if (m.resuelto) {
      const resueltos = await db
        .update(mantenimientos)
        .set({
          resueltoEn: fecha,
          resueltoPor: actor.id,
          notaResuelto: m.descripcion || 'Resuelto por WhatsApp.',
        })
        .where(
          and(
            eq(mantenimientos.vehiculoId, m.vehiculoId),
            eq(mantenimientos.clase, 'correctivo'),
            lte(mantenimientos.fecha, fecha),
            isNull(mantenimientos.resueltoEn),
            isNull(mantenimientos.anuladoEn),
          ),
        )
        .returning({ id: mantenimientos.id });
      resultado.resueltos += resueltos.length;
    }
  }
  return resultado;
}
