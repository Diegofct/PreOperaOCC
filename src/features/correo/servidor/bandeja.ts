/**
 * La bandeja del correo de la obra y cada hilo, para el panel (spec 053, RF-7, RF-20, RF-24, RF-25,
 * RF-33 a RF-36, RF-43, RF-50, RF-56 a RF-58, RF-65). **Solo servidor.**
 *
 * ── Una fila por hilo, no por correo ──
 *
 * La bandeja muestra cada hilo con su **último correo recibido** y el estado de su **borrador
 * vigente**, el último que no fue reemplazado. Con una fila por correo, un «gracias» que llega
 * después de un oficio taparía el borrador del oficio, que sigue esperando aprobación; y un hilo
 * de diez correos llenaría diez filas. El estado sale de `estadoDelCorreo` (regla pura, T3): el
 * envío si lo hay, si no el borrador, si no la clasificación del último correo.
 *
 * Lo que llegó como historial y lo que escribió el buzón no hacen fila: se ven dentro del hilo
 * (RF-9, RF-56). Un hilo que solo tiene eso no aparece en la bandeja.
 *
 * ── Buscar sin tildes ni mayúsculas (RF-36) ──
 *
 * En la base, sobre el remitente, el asunto y el texto de **todos** los correos del hilo, con
 * `translate(lower(…))` para quitar las tildes del español: el término ya llega normalizado con
 * `normalizar`. No hace falta la extensión `unaccent`.
 *
 * ── Quién ve qué (RF-57, RF-58) ──
 *
 * La ruta exige `correo` → `listar` o `ver`; la obra la decide `obraDelContrato`, como el Drive.
 * Un hilo de otra obra es un 404, sin decir si existe; uno de un buzón sin obra, solo para la
 * gerencia (RF-13).
 */
import { asc, desc, eq, inArray, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import {
  correoAdjuntos,
  correoBorradores,
  correoBuzones,
  correoEnvios,
  correoHilos,
  correoMensajes,
  media,
  obras,
  usuarios,
} from '@/db/servidor/esquema';
import type { BandejaDelCorreo, BorradorDelHiloFila, FilaDeLaBandeja, HiloDelCorreo } from '@/features/panel/contratos';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { noEncontrado } from '@/features/servidor/respuestas';
import {
  destinatariosPropuestos,
  estadoDelCorreo,
  firmaDeLaRespuesta,
  type ClasificacionDelCorreo,
  type EstadoDeBorrador,
  type EstadoDeEnvio,
  type EstadoDelCorreo,
} from '@/shared/rules/correo';
import { alcanza } from '@/shared/rules/permisos';
import { normalizar } from '@/shared/rules/texto';

import { fuentesAlMostrar, mediaDeLaRuta } from '@/shared/rules/drive';

import { nombresDeLosAdjuntos } from './salida';

/** Filas que devuelve la bandeja: los hilos más recientes. */
const FILAS_DE_LA_BANDEJA = 500;

/** Las tildes del español, para comparar sin ellas en la base. */
const CON_TILDE = 'áéíóúüñàèìòùâêîôû';
const SIN_TILDE = 'aeiouunaeiouaeiou';

const iso = (f: Date | string | null) => (f === null ? null : new Date(f).toISOString());

/** La bandeja de un buzón: un hilo por fila, del más reciente al más viejo (RF-33 a RF-36). */
async function filasDelBuzon(buzon: string, buscar: string, estado: EstadoDelCorreo | null): Promise<FilaDeLaBandeja[]> {
  const termino = normalizar(buscar).replace(/[%_\\]/g, '');
  const filtro = termino
    ? sql`and exists (
        select 1 from correo_mensajes m3
        where m3.hilo_id = ult.hilo_id
          and translate(lower(m3.de || ' ' || m3.asunto || ' ' || m3.texto), ${CON_TILDE}, ${SIN_TILDE}) like ${`%${termino}%`}
      )`
    : sql``;
  const filas = await baseServidor().execute<{
    hilo_id: string;
    id: string;
    de: string;
    asunto: string;
    fecha: string;
    clasificacion: ClasificacionDelCorreo;
    motivo_clasificacion: string | null;
    por_lista_fija: boolean;
    borrador_id: string | null;
    borrador_estado: EstadoDeBorrador | null;
    envio_estado: EstadoDeEnvio | null;
    correos: number;
  }>(sql`
    with ult as (
      select distinct on (m.hilo_id) m.hilo_id, m.id, m.de, m.asunto, m.fecha, m.clasificacion, m.motivo_clasificacion, m.por_lista_fija
      from correo_mensajes m
      join correo_hilos h on h.id = m.hilo_id
      where h.buzon_id = ${buzon} and not m.saliente and not m.historial
      order by m.hilo_id, m.fecha desc
    )
    select ult.*, b.id as borrador_id, b.estado as borrador_estado, e.estado as envio_estado,
      (select count(*)::int from correo_mensajes m2 where m2.hilo_id = ult.hilo_id) as correos
    from ult
    left join lateral (
      select id, estado from correo_borradores
      where hilo_id = ult.hilo_id and estado <> 'reemplazado'
      order by creado_en desc limit 1
    ) b on true
    left join correo_envios e on e.borrador_id = b.id
    where true ${filtro}
    order by ult.fecha desc
    limit ${FILAS_DE_LA_BANDEJA}
  `);
  const todas = filas.rows.map(
    (f): FilaDeLaBandeja => ({
      hiloId: f.hilo_id,
      mensajeId: f.id,
      de: f.de,
      asunto: f.asunto,
      fecha: iso(f.fecha)!,
      estado: estadoDelCorreo({ clasificacion: f.clasificacion, borrador: f.borrador_estado, envio: f.envio_estado }),
      motivoClasificacion: f.motivo_clasificacion,
      porListaFija: f.por_lista_fija,
      borradorId: f.borrador_id,
      correos: f.correos,
    }),
  );
  return estado ? todas.filter((f) => f.estado.clave === estado) : todas;
}

/** RF-33, RF-43: la bandeja de la obra, con la última entrega de su buzón. Sin buzón, vacía. */
export async function bandejaDeLaObra(obraId: string, buscar: string, estado: EstadoDelCorreo | null): Promise<BandejaDelCorreo> {
  const [buzon] = await baseServidor()
    .select({ id: correoBuzones.id, obraId: correoBuzones.obraId, ultimaEntregaEn: correoBuzones.ultimaEntregaEn })
    .from(correoBuzones)
    .where(eq(correoBuzones.obraId, obraId))
    .limit(1);
  if (!buzon) return { buzon: null, correos: [] };
  return {
    buzon: { id: buzon.id, obraId: buzon.obraId, ultimaEntregaEn: iso(buzon.ultimaEntregaEn) },
    correos: await filasDelBuzon(buzon.id, buscar, estado),
  };
}

/** RF-13: la bandeja de un buzón **sin obra**, solo para la gerencia (la ruta lo exige). */
export async function bandejaDelBuzonSinObra(buzonId: string, buscar: string, estado: EstadoDelCorreo | null): Promise<BandejaDelCorreo | Response> {
  const [buzon] = await baseServidor()
    .select({ id: correoBuzones.id, obraId: correoBuzones.obraId, ultimaEntregaEn: correoBuzones.ultimaEntregaEn })
    .from(correoBuzones)
    .where(eq(correoBuzones.id, buzonId.toLowerCase()))
    .limit(1);
  if (!buzon || buzon.obraId) return noEncontrado('ese buzón');
  return { buzon: { id: buzon.id, obraId: null, ultimaEntregaEn: iso(buzon.ultimaEntregaEn) }, correos: await filasDelBuzon(buzon.id, buscar, estado) };
}

/** RF-7, RF-24, RF-25, RF-50, RF-56, RF-65: el hilo entero, con sus borradores y sus envíos. */
export async function hiloDelCorreo(
  sesion: PersonaEnSesion,
  hiloId: string,
  alcanzaLaObra: (obraId: string) => boolean,
): Promise<HiloDelCorreo | Response> {
  const db = baseServidor();
  const [hilo] = await db
    .select({ id: correoHilos.id, asunto: correoHilos.asunto, buzon: correoBuzones.id, obraId: correoBuzones.obraId, obraNombre: obras.nombre })
    .from(correoHilos)
    .innerJoin(correoBuzones, eq(correoBuzones.id, correoHilos.buzonId))
    .leftJoin(obras, eq(obras.id, correoBuzones.obraId))
    .where(eq(correoHilos.id, hiloId))
    .limit(1);
  // RF-58: de otra obra no existe; de un buzón sin obra, solo para la gerencia (RF-13).
  const loAlcanza = hilo && (hilo.obraId ? alcanzaLaObra(hilo.obraId) : sesion.rol === 'admin');
  if (!hilo || !loAlcanza) return noEncontrado('ese correo');

  const [mensajes, borradores] = await Promise.all([
    db.select().from(correoMensajes).where(eq(correoMensajes.hiloId, hiloId)).orderBy(asc(correoMensajes.fecha)),
    db
      .select({
        b: correoBorradores,
        corregidoPor: sql<string | null>`(select nombre_completo from usuarios where id = ${correoBorradores.corregidoPor})`,
        descartadoPor: sql<string | null>`(select nombre_completo from usuarios where id = ${correoBorradores.descartadoPor})`,
      })
      .from(correoBorradores)
      .where(eq(correoBorradores.hiloId, hiloId))
      .orderBy(desc(correoBorradores.creadoEn)),
  ]);
  const ids = mensajes.map((m) => m.id);
  const [adjuntos, envios] = await Promise.all([
    ids.length ? db.select().from(correoAdjuntos).where(inArray(correoAdjuntos.mensajeId, ids)).orderBy(asc(correoAdjuntos.creadoEn)) : [],
    borradores.length
      ? db
          .select({ e: correoEnvios, aprobadoPor: usuarios.nombreCompleto })
          .from(correoEnvios)
          .innerJoin(usuarios, eq(usuarios.id, correoEnvios.aprobadoPor))
          .where(inArray(correoEnvios.borradorId, borradores.map((x) => x.b.id)))
      : [],
  ]);
  const nombres = await nombresDeLosAdjuntos([...new Set(envios.flatMap((x) => x.e.adjuntos))]);
  const deKontrola = new Set(envios.map((x) => x.e.gmailId).filter((g): g is string => g !== null));

  // Spec 059 (RF-48b): las fuentes que citan una copia del Drive que ya no existe salen sin
  // enlace. Una sola consulta a `media`, al mostrar; lo guardado no se reescribe.
  const copiaDelDrive = (f: { tipo: string; ruta: string | null; mediaId?: string | null }) =>
    f.tipo === 'drive' ? (f.mediaId ?? mediaDeLaRuta(f.ruta)) : null;
  const citadas = [...new Set(borradores.flatMap((x) => x.b.fuentes.map(copiaDelDrive)).filter((id): id is string => id !== null))];
  const existentes = new Set(citadas.length ? (await db.select({ id: media.id }).from(media).where(inArray(media.id, citadas))).map((f) => f.id) : []);

  const vigente = borradores.find((x) => x.b.estado !== 'reemplazado')?.b.id ?? null;
  const filasDeBorradores = borradores.map(({ b, corregidoPor, descartadoPor }): BorradorDelHiloFila => {
    const envio = envios.find((x) => x.e.borradorId === b.id);
    return {
      id: b.id,
      respondeA: b.respondeA,
      estado: b.estado,
      vigente: b.id === vigente,
      textoPropuesto: b.textoPropuesto,
      texto: b.texto,
      fuentes: fuentesAlMostrar(b.fuentes, copiaDelDrive, existentes),
      faltantes: b.faltantes,
      advertencias: b.advertencias,
      motivo: b.motivo,
      corregidoPor,
      corregidoEn: iso(b.corregidoEn),
      descartadoPor,
      descartadoEn: iso(b.descartadoEn),
      motivoDescarte: b.motivoDescarte,
      creadoEn: iso(b.creadoEn)!,
      envio: envio
        ? {
            id: envio.e.id,
            estado: envio.e.estado,
            texto: envio.e.texto,
            para: envio.e.para,
            copia: envio.e.copia,
            adjuntos: envio.e.adjuntos.map((mediaId) => ({ mediaId, nombre: nombres.get(mediaId)?.nombre ?? 'adjunto' })),
            aprobadoPor: envio.aprobadoPor,
            aprobadoEn: iso(envio.e.aprobadoEn)!,
            enviadoEn: iso(envio.e.enviadoEn),
            motivo: envio.e.motivo,
          }
        : null,
    };
  });

  const respondido = mensajes.find((m) => m.id === borradores.find((x) => x.b.id === vigente)?.b.respondeA);
  return {
    id: hilo.id,
    asunto: hilo.asunto,
    buzon: hilo.buzon,
    obraId: hilo.obraId,
    mensajes: mensajes.map((m) => ({
      id: m.id,
      de: m.de,
      para: m.para,
      copia: m.copia,
      asunto: m.asunto,
      fecha: iso(m.fecha)!,
      texto: m.texto,
      saliente: m.saliente,
      desdeGmail: m.saliente && !deKontrola.has(m.gmailId),
      historial: m.historial,
      clasificacion: m.clasificacion,
      motivoClasificacion: m.motivoClasificacion,
      adjuntos: adjuntos
        .filter((a) => a.mensajeId === m.id)
        .map((a) => ({ id: a.id, nombre: a.nombre, mime: a.mime, bytes: a.bytes, mediaId: a.mediaId, estado: a.estado, motivo: a.motivo })),
    })),
    borradores: filasDeBorradores,
    destinatariosPropuestos: respondido ? destinatariosPropuestos(respondido, hilo.buzon) : null,
    firma: hilo.obraId && alcanza(sesion.rol, 'correo', 'aprobar') ? firmaDeLaRespuesta(sesion, hilo.obraNombre ?? '') : null,
  };
}
