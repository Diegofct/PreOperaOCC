/**
 * Lo que leen los reportes (spec 030, RF-2, RF-6, RF-11, RF-16). **Solo servidor.**
 *
 * Las reglas que arman cada reporte son puras (`shared/rules/reportes.ts`); aquí se
 * decide de qué obra y de qué periodo se habla, y se leen las filas: las bitácoras no
 * anuladas del periodo (con las horas tal como se reportaron, spec 039), los vehículos de
 * la obra y quién hizo el preoperacional de cada máquina cada día.
 */
import { and, between, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { alias } from 'drizzle-orm/pg-core';

import {
  canteraMateriales,
  canteraSitios,
  canteraViajes,
  obras,
  partesDeObra,
  preoperacionales,
  presupuestos,
  tiposVehiculo,
  usuarios,
  vehiculos,
} from '@/db/servidor/esquema';
import type { RenglonDeLasObrasFila } from '@/features/panel/contratos';
import { veTodasLasObras } from '@/features/servidor/alcance';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { columnasParaNombrar, conNombreDelVehiculo, nombrarVehiculo } from '@/features/servidor/placas';
import { errorDePeticion } from '@/features/servidor/respuestas';
import { sinConfirmarDeLosPartes } from '@/features/whatsapp/servidor/por-confirmar';
import type { NombresDeLaObra } from '@/shared/rules/apartados-de-obra';
import { fechaDeJornada, medidorDeClase } from '@/shared/rules/jornada';
import { diasDe, esTipoDePeriodo, periodoDe, type PeriodoDeReporte } from '@/shared/rules/periodos';
import { listaSinConfirmar } from '@/shared/rules/reportes-sin-confirmar';
import { identificacionDelVehiculo } from '@/shared/rules/vehiculos';
import type { RenglonReconocidoDeObra } from '@/shared/rules/whatsapp-automatico';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export interface PedidoDeReporte {
  obraId: string;
  periodo: PeriodoDeReporte;
  dias: string[];
}

/**
 * La obra y el periodo de la petición (RF-2, RF-4, RF-5), o la respuesta de error.
 *
 *  · El residente, su obra, pida lo que pida. La gerencia, la que pida; sin pedirla
 *    no hay reporte, porque mezclar obras no tiene sentido en un reporte de obra.
 *  · `tipo` día, semana o mes, por defecto la semana; `fecha` la de referencia, por
 *    defecto hoy en la obra.
 */
export function pedidoDeReporte(sesion: PersonaEnSesion, url: URL): PedidoDeReporte | Response {
  const parametros = url.searchParams;
  // La gerencia y el Encargado de OCC (spec 034) eligen la obra; los demás, la suya.
  const todas = veTodasLasObras(sesion);
  const obraId = todas ? parametros.get('obraId') : sesion.obraId;
  if (!obraId) {
    return errorDePeticion(todas ? 'Elija la obra.' : 'Su usuario no tiene obra asignada.');
  }
  const tipo = parametros.get('tipo') ?? 'semana';
  if (!esTipoDePeriodo(tipo)) return errorDePeticion('El periodo es día, semana o mes.');
  const fecha = parametros.get('fecha') ?? fechaDeJornada();
  if (!FECHA.test(fecha)) return errorDePeticion('La fecha va en formato AAAA-MM-DD.');
  const periodo = periodoDe(tipo, fecha);
  return { obraId, periodo, dias: diasDe(periodo) };
}

/** Las bitácoras no anuladas del periodo (RF-6, RF-56). */
export async function partesDelPeriodo(pedido: PedidoDeReporte) {
  const filas = await baseServidor()
    .select({
      id: partesDeObra.id,
      fecha: partesDeObra.fecha,
      cerradoEn: partesDeObra.cerradoEn,
      anuladoEn: partesDeObra.anuladoEn,
      maquinaria: partesDeObra.maquinaria,
      personal: partesDeObra.personal,
      actividades: partesDeObra.actividades,
      clima: partesDeObra.clima,
      laboratorio: partesDeObra.laboratorio,
      sinTrabajo: partesDeObra.sinTrabajo,
      motivoSinTrabajo: partesDeObra.motivoSinTrabajo,
      sinActividades: partesDeObra.sinActividades,
      motivoSinActividades: partesDeObra.motivoSinActividades,
      sinEnsayos: partesDeObra.sinEnsayos,
      motivoSinEnsayos: partesDeObra.motivoSinEnsayos,
      notas: partesDeObra.notas,
      // La copia del cierre (spec 060): de ahí sale qué llegó después.
      sinConfirmar: partesDeObra.sinConfirmar,
    })
    .from(partesDeObra)
    .innerJoin(obras, eq(obras.id, partesDeObra.obraId))
    .where(
      and(
        eq(partesDeObra.obraId, pedido.obraId),
        isNull(partesDeObra.anuladoEn),
        between(partesDeObra.fecha, pedido.periodo.desde, pedido.periodo.hasta),
      ),
    );
  return filas.map((fila) => ({ ...fila, abierta: fila.cerradoEn === null }));
}

export type ParteLeido = Awaited<ReturnType<typeof partesDelPeriodo>>[number];

/** Los campos de un renglón de WhatsApp que traen el id de un equipo o de una persona. */
const DE_EQUIPO = ['vehiculoId'] as const;
const DE_PERSONA = ['usuarioId', 'operadorId', 'conductorId'] as const;

/**
 * Lo que esas bitácoras tienen sin confirmar y lo que les llegó después del cierre (spec 060,
 * RF-28, RF-55), con cómo se llama cada equipo y cada persona que nombran. Puede ser un equipo de
 * otra obra o alguien que ya no está: por eso se buscan por id y no en las listas de la obra.
 */
export async function sinConfirmarDelPeriodo(obraId: string, partes: Parameters<typeof sinConfirmarDeLosPartes>[1]) {
  const dias = await sinConfirmarDeLosPartes(obraId, partes);
  const renglones = dias.flatMap((d) => [...d.sinConfirmar, ...d.anexo]).flatMap(({ datos }) => [
    datos,
    ...(Array.isArray(datos?.renglones) ? (datos.renglones as RenglonReconocidoDeObra[]).map((r) => r.datos) : []),
  ]);
  const ids = (campos: readonly string[]) => [
    ...new Set(renglones.flatMap((d) => campos.map((c) => d?.[c])).filter((id): id is string => typeof id === 'string')),
  ];
  const [deEquipos, dePersonas] = [ids(DE_EQUIPO), ids(DE_PERSONA)];
  const db = baseServidor();
  const [equipos, personas] = await Promise.all([
    deEquipos.length > 0
      ? db
          .select({ id: vehiculos.id, clase: tiposVehiculo.claseMedidor, ...columnasParaNombrar })
          .from(vehiculos)
          .innerJoin(tiposVehiculo, eq(tiposVehiculo.id, vehiculos.tipoVehiculoId))
          .where(inArray(vehiculos.id, deEquipos))
      : [],
    dePersonas.length > 0
      ? db.select({ id: usuarios.id, nombre: usuarios.nombreCompleto }).from(usuarios).where(inArray(usuarios.id, dePersonas))
      : [],
  ]);
  const equipo = new Map(equipos.map(({ id, clase, ...v }) => [id, { nombre: nombrarVehiculo(v), clase: medidorDeClase(clase) }]));
  const persona = new Map(personas.map((p) => [p.id, p.nombre]));
  return {
    dias,
    nombres: { equipo: (id: string) => equipo.get(id)?.nombre, persona: (id: string) => persona.get(id) } satisfies NombresDeLaObra,
    claseDelEquipo: (id: string) => equipo.get(id)?.clase,
  };
}

/**
 * Lo sin confirmar de una sección en las bitácoras de varias obras, lo más reciente primero: «En las
 * obras» de OCC y la Bitácora de Geolab (spec 060, RF-28). Quien llama ya filtró las obras que
 * alcanza quien pregunta (RF-36).
 */
export async function sinConfirmarDeLasObras(
  seccion: string,
  partes: readonly (Parameters<typeof sinConfirmarDeLosPartes>[1][number] & { obraId: string; obraNombre: string })[],
): Promise<RenglonDeLasObrasFila[]> {
  const deCadaObra = new Map(partes.map((p) => [p.obraId, p.obraNombre]));
  const listas = await Promise.all(
    [...deCadaObra].map(async ([obraId, obraNombre]) => {
      const { dias, nombres } = await sinConfirmarDelPeriodo(obraId, partes.filter((p) => p.obraId === obraId));
      return listaSinConfirmar(seccion, dias, nombres).map((r) => ({ ...r, obraId, obraNombre }));
    }),
  );
  return listas.flat().sort((a, b) => b.fecha.localeCompare(a.fecha) || a.obraNombre.localeCompare(b.obraNombre, 'es'));
}

/**
 * Las actividades de todas las bitácoras no anuladas de la obra hasta una fecha (spec 031,
 * RF-68): de ahí sale lo acumulado de cada ítem, no solo lo del periodo.
 */
export async function actividadesHasta(obraId: string, hasta: string) {
  return baseServidor()
    .select({ fecha: partesDeObra.fecha, actividades: partesDeObra.actividades })
    .from(partesDeObra)
    .where(and(eq(partesDeObra.obraId, obraId), isNull(partesDeObra.anuladoEn), lte(partesDeObra.fecha, hasta)));
}

/** Lo contratado por «capítulo|ítem» en el presupuesto vigente de la obra, o vacío (spec 031, RF-68). */
export async function contratadoDeLaObra(obraId: string): Promise<Map<string, number>> {
  const [vigente] = await baseServidor()
    .select({ estructura: presupuestos.estructura })
    .from(presupuestos)
    .where(and(eq(presupuestos.obraId, obraId), eq(presupuestos.estado, 'vigente')))
    .limit(1);
  const contratado = new Map<string, number>();
  for (const g of vigente?.estructura.grupos ?? []) {
    for (const c of g.capitulos) for (const i of c.items) contratado.set(`${c.id}|${i.item}`, i.cantidad ?? 0);
  }
  return contratado;
}

/** Los vehículos vigentes de la obra, con su tipo, su medidor, su estado y su lectura (RF-11, RF-30). */
export async function vehiculosDeLaObra(obraId: string) {
  const filas = await baseServidor()
    .select({
      id: vehiculos.id,
      placa: vehiculos.placa,
      marca: vehiculos.marca,
      modelo: vehiculos.modelo,
      tipoId: vehiculos.tipoVehiculoId,
      tipo: tiposVehiculo.nombre,
      clase: tiposVehiculo.claseMedidor,
      estado: vehiculos.estado,
      odometroKm: vehiculos.odometroKm,
      horometroH: vehiculos.horometroH,
    })
    .from(vehiculos)
    .innerJoin(tiposVehiculo, eq(tiposVehiculo.id, vehiculos.tipoVehiculoId))
    .where(and(eq(vehiculos.obraId, obraId), isNull(vehiculos.eliminadoEn)));
  return filas.map((v) => {
    const claseMedidor = medidorDeClase(v.clase);
    return {
      ...v,
      // Spec 032, RF-13: la máquina por su placa, o su descripción si no tiene.
      codigo: identificacionDelVehiculo(v),
      claseMedidor,
      lectura: (claseMedidor === 'odometro' ? v.odometroKm : v.horometroH) ?? null,
    };
  });
}

/** El día de Colombia del preoperacional, en SQL, como en WhatsApp (`catalogos.ts`). */
const diaDelPreoperacional = sql<string>`to_char(${preoperacionales.iniciadoEn} at time zone 'America/Bogota', 'YYYY-MM-DD')`;

/** Quién hizo el preoperacional de cada máquina de la obra cada día del periodo (RF-16). */
export async function preoperacionalesDelPeriodo(pedido: PedidoDeReporte) {
  return baseServidor()
    .select({
      vehiculoId: preoperacionales.vehiculoId,
      fecha: diaDelPreoperacional,
      operadorNombre: usuarios.nombreCompleto,
    })
    .from(preoperacionales)
    .innerJoin(usuarios, eq(usuarios.id, preoperacionales.usuarioId))
    .innerJoin(vehiculos, eq(vehiculos.id, preoperacionales.vehiculoId))
    .where(
      and(
        // El de la obra; uno sin obra, por la obra de su vehículo, como en WhatsApp.
        or(
          eq(preoperacionales.obraId, pedido.obraId),
          and(isNull(preoperacionales.obraId), eq(vehiculos.obraId, pedido.obraId)),
        ),
        isNull(preoperacionales.anuladoEn),
        between(diaDelPreoperacional, pedido.periodo.desde, pedido.periodo.hasta),
      ),
    );
}

const origen = alias(canteraSitios, 'origen');
const destino = alias(canteraSitios, 'destino');

/**
 * Los viajes vigentes de la obra en el periodo, con los nombres ya resueltos (RF-53).
 * Los anulados no cuentan. La volqueta se nombra por su placa, que es como la conoce
 * la obra, o por su código si no tiene; los que van a la obra cuentan como «Obra».
 */
export async function viajesDelPeriodo(pedido: PedidoDeReporte) {
  const filas = await baseServidor()
    .select({
      fecha: canteraViajes.fecha,
      vehiculoId: canteraViajes.vehiculoId,
      nombrable: columnasParaNombrar,
      material: canteraMateriales.nombre,
      origen: origen.nombre,
      destino: destino.nombre,
      destinoObra: canteraViajes.destinoObra,
    })
    .from(canteraViajes)
    .innerJoin(vehiculos, eq(vehiculos.id, canteraViajes.vehiculoId))
    .innerJoin(canteraMateriales, eq(canteraMateriales.id, canteraViajes.materialId))
    .innerJoin(origen, eq(origen.id, canteraViajes.origenId))
    .leftJoin(destino, eq(destino.id, canteraViajes.destinoId))
    .where(
      and(
        eq(canteraViajes.obraId, pedido.obraId),
        isNull(canteraViajes.anuladoEn),
        between(canteraViajes.fecha, pedido.periodo.desde, pedido.periodo.hasta),
      ),
    );
  return conNombreDelVehiculo(filas, 'volqueta').map((v) => ({
    fecha: v.fecha,
    vehiculoId: v.vehiculoId,
    volqueta: v.volqueta,
    material: v.material,
    origen: v.origen,
    // A la obra van a muchas abscisas; contadas una por una partirían la tabla.
    destino: v.destinoObra ? 'Obra' : (v.destino ?? 'Obra'),
  }));
}

