/**
 * La recuperación de lo apartado antes de la spec 060, en las obras (RF-58 a RF-62). **Solo
 * servidor.** La corre `scripts/recuperar-por-confirmar.ts --etapa=obras`; las reglas están en
 * `rules/recuperar-obras.ts`, y lo de OCC en `recuperar.ts`.
 *
 *  1. `planDeObras` solo lee: qué se lleva, qué mensajes se vuelven a leer, qué se deja y por qué.
 *  2. `aplicarEnObras` hace tres cosas, en este orden:
 *     a. marca los renglones como de la bitácora de su día;
 *     b. vuelve a leer los mensajes rechazados enteros, del más viejo al más nuevo, por el mismo
 *        camino del pulso. Va antes que confirmar: exige que el día esté vacío;
 *     c. confirma los renglones que hoy ya no tienen falta.
 *
 * ── Dos veces es lo mismo que una (RF-62) ──
 *
 * El renglón es la misma fila y solo cambia de lista, y los ids de lo que se confirma salen del
 * mensaje y del renglón. Si se corta en medio, lo que falte por confirmar queda a la vista en la
 * bitácora, sin confirmar, y lo que falte por llevar lo recoge la siguiente corrida.
 */
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { partesDeObra, whatsappExcepciones, whatsappGrupos, whatsappMensajes } from '@/db/servidor/esquema';
import { reporteCorregido } from '@/features/panel/contratos';
import { equipoQueAhoraSeReconoceEnObra, seCompletaEnObra, type SeccionQueSeCompleta } from '@/shared/rules/completar-de-obra';
import { fechaDeJornada } from '@/shared/rules/jornada';
import type { ClaseSinConfirmar } from '@/shared/rules/por-confirmar';
import { diaDeObraPara, llaveUnica, porQueSeDejaEnObra, seVuelveALeer, sigueEnElReporte } from '@/shared/rules/recuperar-obras';
import type { MotivoDeDejar } from '@/shared/rules/recuperar-occ';
import type { ReporteDelDia } from '@/shared/rules/whatsapp';
import { conCandidatosDeMaquina, loReconocidoDeObra, reporteDeUnDiaPosterior } from '@/shared/rules/whatsapp-automatico';

import { ACTOR_SISTEMA } from './actor';
import { dejarSinConfirmar, resolverApartado } from './apartados';
import { anotarFalloDelProceso, procesarMensaje } from './automatico';
import { completarRenglonDeObra, mirarRenglonDeObra, type RenglonDeObra } from './completar-de-obra';
import { leerSinCrear, SECCIONES_DE_LA_BITACORA } from './dias';
import { equiposConocidos } from './empresa';
import { conSuRegistro } from './mantenimientos';
import { diaDelMensaje, enProceso, obraDelMensaje } from './obra';

/** Lo que se vuelve a leer con el mensaje: los viajes y el almacén no, que van a su módulo. */
const SECCIONES_QUE_SE_RELEEN: readonly string[] = [...SECCIONES_DE_LA_BITACORA, 'mantenimientos'];

/** Cuántos renglones se miran o se escriben a la vez: cada uno son varias peticiones. */
const A_LA_VEZ = 8;

interface RenglonPorLlevar {
  id: string;
  fecha: string;
  clase: ClaseSinConfirmar;
  motivo: string;
  datos: Record<string, unknown> | null;
  /** Con lo registrado hoy no le falta nada: se confirma después de llevarlo. */
  confirmable: RenglonDeObra | null;
}

interface MensajePorLeer {
  excepcionId: string;
  mensajeId: string;
  obraId: string;
  fecha: string;
  /** Su día tiene que seguir sin clima, máquinas ni personal. */
  exigeDiaVacio: boolean;
  /** Cuántos renglones entran confirmados y cuántos sin confirmar. */
  confirma: number;
  sinConfirmar: number;
}

export interface GrupoDeObrasDelPlan {
  grupo: string;
  lleva: RenglonPorLlevar[];
  relee: MensajePorLeer[];
  deja: Partial<Record<MotivoDeDejar, number>>;
  /** De los renglones que lleva, cuántos quedan confirmados y cuántos como posible repetido. */
  confirmados: number;
  repetidos: number;
  /** Los que se crearían en Mantenimientos, sin los que ya están. */
  mantenimientos: number;
  /** Las personas y máquinas que se registrarían al volver a leer los mensajes. */
  porCrear: string[];
}

export async function enTandas<T, R>(lista: readonly T[], hacer: (uno: T) => Promise<R>): Promise<R[]> {
  const hechos: R[] = [];
  for (let i = 0; i < lista.length; i += A_LA_VEZ) hechos.push(...(await Promise.all(lista.slice(i, i + A_LA_VEZ).map(hacer))));
  return hechos;
}

/** Los renglones pendientes de «No se pudo guardar», del mensaje más viejo al más nuevo. */
async function leerPendientes() {
  return baseServidor()
    .select({
      id: whatsappExcepciones.id,
      mensajeId: whatsappExcepciones.mensajeId,
      seccion: whatsappExcepciones.seccion,
      renglon: whatsappExcepciones.renglon,
      motivo: whatsappExcepciones.motivo,
      datos: whatsappExcepciones.datos,
      repetido: whatsappExcepciones.repetido,
      grupo: whatsappGrupos.nombre,
      grupoId: whatsappGrupos.id,
      obraId: sql<string | null>`${obraDelMensaje}`,
      estadoDelMensaje: whatsappMensajes.estado,
      autorNombre: whatsappMensajes.autorNombre,
      enviadoEn: whatsappMensajes.enviadoEn,
      propuesta: whatsappMensajes.propuesta,
      propuestaIa: whatsappMensajes.propuestaIa,
      fechaDelReporte: sql<string>`(${diaDelMensaje})::text`,
    })
    .from(whatsappExcepciones)
    .innerJoin(whatsappMensajes, eq(whatsappMensajes.id, whatsappExcepciones.mensajeId))
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .where(and(eq(whatsappExcepciones.estado, 'pendiente'), eq(whatsappExcepciones.enBitacora, false)))
    .orderBy(asc(whatsappMensajes.enviadoEn), asc(whatsappExcepciones.seccion), asc(whatsappExcepciones.renglon));
}

/** Qué haría la recuperación, por grupo (RF-61). No escribe nada. */
export async function planDeObras(): Promise<GrupoDeObrasDelPlan[]> {
  const db = baseServidor();
  const [pendientes, partes, equipos] = await Promise.all([
    leerPendientes(),
    db
      .select({
        obraId: partesDeObra.obraId,
        fecha: partesDeObra.fecha,
        cerradoEn: partesDeObra.cerradoEn,
        filas: sql<number>`jsonb_array_length(${partesDeObra.maquinaria}) + jsonb_array_length(${partesDeObra.personal}) + jsonb_array_length(${partesDeObra.clima})`,
      })
      .from(partesDeObra)
      .where(isNull(partesDeObra.anuladoEn)),
    equiposConocidos(),
  ]);
  const diaDe = new Map(partes.map((p) => [`${p.obraId}|${p.fecha}`, { cerrado: !!p.cerradoEn, vacio: Number(p.filas) === 0 }]));

  const grupos = new Map<string, GrupoDeObrasDelPlan>();
  const grupoDe = (p: { grupoId: string; grupo: string }) => {
    const ya = grupos.get(p.grupoId);
    if (ya) return ya;
    const nuevo: GrupoDeObrasDelPlan = { grupo: p.grupo, lleva: [], relee: [], deja: {}, confirmados: 0, repetidos: 0, mantenimientos: 0, porCrear: [] };
    grupos.set(p.grupoId, nuevo);
    return nuevo;
  };

  const enteros: { p: (typeof pendientes)[number]; obraId: string; fecha: string }[] = [];
  const renglones: { p: (typeof pendientes)[number]; obraId: string; fecha: string; seccion: SeccionQueSeCompleta; renglon: number }[] = [];
  for (const p of pendientes) {
    const grupo = grupoDe(p);
    const fecha = diaDeObraPara(p.fechaDelReporte, fechaDeJornada(p.enviadoEn.getTime()));
    const dia = diaDe.get(`${p.obraId}|${fecha}`) ?? null;
    const deja = porQueSeDejaEnObra({ ...p, enProceso: p.estadoDelMensaje === 'pendiente' || p.estadoDelMensaje === 'en_espera', dia });
    if (deja || !p.obraId || !dia) {
      if (deja) grupo.deja[deja] = (grupo.deja[deja] ?? 0) + 1;
    } else if (seVuelveALeer(p)) {
      enteros.push({ p, obraId: p.obraId, fecha });
      // Dos rechazados del mismo día: el primero lo llena, así que el segundo ya no puede entrar.
      if (p.seccion === 'bitacora') dia.vacio = false;
    } else if (p.renglon !== null && seCompletaEnObra(p.seccion)) {
      renglones.push({ p, obraId: p.obraId, fecha, seccion: p.seccion, renglon: p.renglon });
    }
  }

  // Lo que ya va a tener su fila cuando les toque a los siguientes.
  const tomadas = new Set<string>();
  const tomar = (seccion: string, obraId: string, fecha: string, datos: Record<string, unknown>) => {
    const llave = llaveUnica(seccion, obraId, fecha, datos);
    if (!llave) return true;
    if (tomadas.has(llave)) return false;
    tomadas.add(llave);
    return true;
  };

  // Los renglones sin resolver de esos mensajes, también los que una corrida anterior ya llevó.
  const suyos =
    enteros.length > 0
      ? await db
          .select({
            mensajeId: whatsappExcepciones.mensajeId,
            seccion: whatsappExcepciones.seccion,
            renglon: whatsappExcepciones.renglon,
            datos: whatsappExcepciones.datos,
          })
          .from(whatsappExcepciones)
          .where(
            and(
              inArray(whatsappExcepciones.mensajeId, enteros.map((e) => e.p.mensajeId)),
              inArray(whatsappExcepciones.seccion, [...SECCIONES_QUE_SE_RELEEN]),
              eq(whatsappExcepciones.estado, 'pendiente'),
            ),
          )
      : [];

  const releidos = new Set<string>();
  for (const { p, obraId, fecha } of enteros) {
    const grupo = grupoDe(p);
    const leido = reporteCorregido.safeParse(p.propuesta);
    if (!leido.success) {
      grupo.deja.error_tecnico = (grupo.deja.error_tecnico ?? 0) + 1;
      continue;
    }
    const reporte = leido.data as ReporteDelDia;
    const mensaje = { excepcionId: p.id, mensajeId: p.mensajeId, obraId, fecha, exigeDiaVacio: p.seccion === 'bitacora' };
    if (p.seccion === 'fecha') {
      const resumen = (p.propuestaIa as { resumen?: string | null }).resumen ?? '';
      const porRevisar = reporteDeUnDiaPosterior(reporte, fechaDeJornada(p.enviadoEn.getTime()), resumen);
      grupo.relee.push({ ...mensaje, confirma: 0, sinConfirmar: porRevisar?.length ?? 0 });
      continue;
    }
    if (!suyos.every((x) => x.mensajeId !== p.mensajeId || sigueEnElReporte(reporte, x))) {
      grupo.deja.no_coincide = (grupo.deja.no_coincide ?? 0) + 1;
      continue;
    }
    releidos.add(p.mensajeId);
    const { guardable, apartados, porCrear } = await leerSinCrear({
      mensajeId: p.mensajeId,
      obraId,
      fecha,
      reporte,
      secciones: SECCIONES_DE_LA_BITACORA,
    });
    const entra = guardable ? loReconocidoDeObra(guardable) : [];
    for (const r of entra) tomar(r.seccion, obraId, fecha, r.datos);
    grupo.relee.push({ ...mensaje, confirma: entra.length, sinConfirmar: apartados.length });
    grupo.porCrear = [...new Set([...grupo.porCrear, ...porCrear])];
  }

  const mirados = await enTandas(renglones, async ({ p, obraId, fecha, seccion, renglon }) => {
    // Al volver a leer su mensaje se decide solo: aquí únicamente cambia de lista.
    const deRelectura = releidos.has(p.mensajeId) && SECCIONES_QUE_SE_RELEEN.includes(seccion);
    const conCandidatos = (clase: ClaseSinConfirmar) =>
      conCandidatosDeMaquina([{ seccion, renglon, motivo: p.motivo, datos: p.datos, clase }], equipos, obraId)[0].datos as typeof p.datos;
    const vehiculoId = equipoQueAhoraSeReconoceEnObra({ seccion, estado: 'sin_identificar', datos: conCandidatos('sin_identificar') }, equipos, obraId);
    const pedido: RenglonDeObra = {
      mensajeId: p.mensajeId,
      obraId,
      fecha,
      seccion,
      renglon,
      guardado: p.datos,
      correccion: vehiculoId ? { vehiculoId, ...(p.datos?.conflicto === true ? { conflicto: false } : {}) } : {},
      enBitacora: true,
      repetido: p.repetido,
      autorNombre: p.autorNombre,
      enviadoEn: p.enviadoEn,
      actor: ACTOR_SISTEMA,
    };
    return { p, obraId, fecha, seccion, deRelectura, conCandidatos, vehiculoId, pedido, hecho: await mirarRenglonDeObra(pedido) };
  });

  const nuevos: { grupo: GrupoDeObrasDelPlan; vehiculoId: string; clase: string; fecha: string; descripcion: string }[] = [];
  for (const { p, obraId, fecha, seccion, deRelectura, conCandidatos, vehiculoId, pedido, hecho } of mirados) {
    const grupo = grupoDe(p);
    const base = { id: p.id, fecha };
    if ('falta' in hecho) {
      const { clase, motivo, datos } = hecho.falta;
      if (clase === 'posible_repetido' && !deRelectura) grupo.repetidos++;
      grupo.lleva.push({ ...base, clase, motivo, datos: vehiculoId ? datos : conCandidatos(clase), confirmable: null });
      continue;
    }
    // Si se corta antes de confirmarlo, así lo recoge la corrección de siempre (`reevaluarDeObras`).
    const clase: ClaseSinConfirmar = vehiculoId ? 'sin_identificar' : 'por_completar';
    const seConfirma = 'corregido' in hecho && !deRelectura;
    grupo.lleva.push({ ...base, clase, motivo: p.motivo, datos: p.datos, confirmable: seConfirma ? pedido : null });
    if (!('corregido' in hecho)) continue;
    if (!deRelectura) {
      if (!tomar(seccion, obraId, fecha, hecho.corregido)) {
        grupo.repetidos++;
        continue;
      }
      grupo.confirmados++;
    }
    const { vehiculoId: equipo, clase: deMantenimiento, descripcion } = hecho.corregido;
    if (seccion === 'mantenimientos' && typeof equipo === 'string' && typeof deMantenimiento === 'string') {
      nuevos.push({
        grupo,
        vehiculoId: equipo,
        clase: deMantenimiento,
        fecha,
        descripcion: typeof descripcion === 'string' ? descripcion : '',
      });
    }
  }
  const contados = new Set<string>();
  for (const { grupo, id, registrado } of await conSuRegistro(nuevos)) {
    if (registrado || contados.has(id)) continue;
    contados.add(id);
    grupo.mantenimientos++;
  }
  return [...grupos.values()].sort((a, b) => a.grupo.localeCompare(b.grupo, 'es'));
}

/** Hace lo del plan. Lo que cambió entre tanto —alguien lo resolvió, o cerró el día— se queda como está. */
export async function aplicarEnObras(
  plan: readonly GrupoDeObrasDelPlan[],
): Promise<{ llevados: number; releidos: number; confirmados: number; fallos: string[] }> {
  const fallos: string[] = [];
  const lleva = plan.flatMap((g) => g.lleva);
  const llevados = (await enTandas(lleva, llevarALaBitacora)).filter(Boolean).length;

  let releidos = 0;
  for (const m of plan.flatMap((g) => g.relee).sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    if (!(await pedirOtraLectura(m))) continue;
    try {
      await procesarMensaje(m.mensajeId);
      releidos++;
    } catch (fallo) {
      // Sigue pendiente: lo reintenta el pulso, como a cualquier mensaje que falla.
      await anotarFalloDelProceso(m.mensajeId, fallo);
      fallos.push(`mensaje ${m.mensajeId}: ${fallo instanceof Error ? fallo.message : String(fallo)}`);
    }
  }

  // Uno tras otro y del más viejo al más nuevo: de eso depende cuál queda como repetido.
  let confirmados = 0;
  const porConfirmar = lleva.flatMap((r) => (r.confirmable ? [{ id: r.id, pedido: r.confirmable }] : []));
  const esperan = await enProceso(porConfirmar.map((r) => r.pedido.mensajeId));
  const siguen = new Set(await pendientesEnBitacora(porConfirmar.map((r) => r.id)));
  for (const { id, pedido } of porConfirmar) {
    if (esperan.has(pedido.mensajeId) || !siguen.has(id)) continue;
    try {
      const hecho = await completarRenglonDeObra(pedido);
      if ('falta' in hecho) await dejarSinConfirmar(ACTOR_SISTEMA, id, hecho.falta);
      else if ('guardado' in hecho) confirmados += (await resolverApartado(ACTOR_SISTEMA, id, 'guardada')) ? 1 : 0;
      else fallos.push(`renglón ${id}: ${((await hecho.respuesta.json()) as { error?: string }).error ?? 'no se pudo guardar'}`);
    } catch (fallo) {
      fallos.push(`renglón ${id}: ${fallo instanceof Error ? fallo.message : String(fallo)}`);
    }
  }
  return { llevados, releidos, confirmados, fallos };
}

async function pendientesEnBitacora(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const filas = await baseServidor()
    .select({ id: whatsappExcepciones.id })
    .from(whatsappExcepciones)
    .where(
      and(inArray(whatsappExcepciones.id, ids), eq(whatsappExcepciones.estado, 'pendiente'), eq(whatsappExcepciones.enBitacora, true)),
    );
  return filas.map((f) => f.id);
}

/** Solo si sigue pendiente y su día sigue abierto: alguien pudo cerrarlo después de contar (RF-59). */
async function llevarALaBitacora(r: RenglonPorLlevar): Promise<boolean> {
  const [hecho] = await baseServidor()
    .update(whatsappExcepciones)
    .set({ enBitacora: true, clase: r.clase, motivo: r.motivo, datos: r.datos })
    .where(
      and(
        eq(whatsappExcepciones.id, r.id),
        eq(whatsappExcepciones.estado, 'pendiente'),
        eq(whatsappExcepciones.enBitacora, false),
        sql`exists (
          select 1 from partes_de_obra p, whatsapp_mensajes m, whatsapp_grupos g
          where m.id = ${whatsappExcepciones.mensajeId} and g.id = m.grupo_id
            and p.obra_id = coalesce(m.obra_decidida_id, g.obra_id)
            and p.fecha = ${r.fecha} and p.anulado_en is null and p.cerrado_en is null
        )`,
      ),
    )
    .returning({ id: whatsappExcepciones.id });
  return !!hecho;
}

/**
 * Deja el mensaje como recién llegado y resuelve su aviso, en una sola sentencia: si se cortara entre
 * las dos, el mensaje quedaría sin leer y sin aviso. Se comprueba otra vez que el día sirva. El aviso
 * queda resuelto sin persona: si la bitácora lo rechaza otra vez, `apartar` lo vuelve a mostrar.
 */
async function pedirOtraLectura(m: MensajePorLeer): Promise<boolean> {
  const vacio = m.exigeDiaVacio
    ? sql`and jsonb_array_length(p.maquinaria) + jsonb_array_length(p.personal) + jsonb_array_length(p.clima) = 0`
    : sql``;
  const { rows } = await baseServidor().execute(sql`
    with aviso as (
      update whatsapp_excepciones set estado = 'guardada', resuelta_por = null, resuelta_en = now()
      where id = ${m.excepcionId} and estado = 'pendiente' and not en_bitacora
        and exists (
          select 1 from partes_de_obra p
          where p.obra_id = ${m.obraId} and p.fecha = ${m.fecha} and p.anulado_en is null and p.cerrado_en is null ${vacio}
        )
        and exists (select 1 from whatsapp_mensajes x where x.id = ${m.mensajeId} and x.estado in ('guardado', 'aprobado'))
      returning mensaje_id
    )
    update whatsapp_mensajes w
    set estado = 'pendiente', procesado_en = null, intentos = 0, error_proceso = null, version = w.version + 1
    from aviso where w.id = aviso.mensaje_id
    returning w.id
  `);
  return rows.length > 0;
}
