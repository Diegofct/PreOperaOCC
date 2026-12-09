/**
 * La salida del correo de la obra: lo aprobado, de camino a Gmail (spec 053, RF-44, RF-45, RF-48,
 * RF-50 a RF-53, D7). **Solo servidor.**
 *
 * ── Quién llama a quién ──
 *
 * Kontrola no llama a n8n: n8n viene cada minuto por lo aprobado (`recogerEnvios`), lo responde en
 * el hilo con el nodo de Gmail y avisa cómo le fue (`confirmarEnvio`). Así Kontrola no necesita
 * saber dónde vive n8n, y nada sale sin que una persona lo haya aprobado antes (RF-44): aquí solo
 * llega lo que `aprobar.ts` dejó `por_enviar`.
 *
 * ── Los estados de un envío ──
 *
 *   por_enviar ──recoger──▶ enviando ──confirmar──▶ enviado          (no cambia más, RF-51)
 *        ▲                     │  └──error / 15 min sin confirmar──▶ no_se_envio
 *        └────reintentar───────┴──────────────────────────────────────────┘
 *
 * Cada paso es una sola sentencia con su `where` sobre el estado: dos n8n a la vez no se llevan el
 * mismo envío (`for update skip locked`), y un `enviado` no lo toca nada (`estado <> 'enviado'`).
 *
 * ── Lo que no se confirmó ──
 *
 * Un envío tomado hace más de 15 minutos sin confirmar pasa a «No se envió», con el aviso de mirar
 * Gmail **antes** de reintentar: puede haber salido (n8n envió y se cayó antes de avisar), y un
 * reintento a ciegas mandaría dos respuestas (riesgo 2). Si salió, la entrada siguiente lo trae como
 * saliente, `recepcion.ts` lo reconoce (`esLaRespuestaEnviada`) y lo pasa a «Enviado». Por eso
 * tampoco se reintenta solo, y reintentar se niega si el hilo ya tiene una respuesta posterior.
 */
import { and, eq, inArray, ne, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { correoBorradores, correoBuzones, correoEnvios, correoHilos, correoMensajes, media } from '@/db/servidor/esquema';
import { leer, type ArchivoLeido } from '@/features/media/servidor/almacen';
import type { confirmacionDeSalida, EnvioPorSalir } from '@/features/panel/contratos';
import { errorDePeticion, noEncontrado } from '@/features/servidor/respuestas';
import { asuntoDeLaRespuesta, CONFIRMACION_MAXIMA_MS, MOTIVO_SIN_CONFIRMACION } from '@/shared/rules/correo';

import type { z } from 'zod';

/** Envíos que se entregan por vuelta: n8n viene cada minuto. */
const ENVIOS_POR_VUELTA = 20;

/** 15 minutos sin confirmar: «No se envió», con el aviso de mirar Gmail (D7). */
async function cerrarSinConfirmar() {
  await baseServidor()
    .update(correoEnvios)
    .set({ estado: 'no_se_envio', motivo: MOTIVO_SIN_CONFIRMACION, enviandoDesde: null })
    .where(
      and(
        eq(correoEnvios.estado, 'enviando'),
        sql`${correoEnvios.enviandoDesde} < now() - make_interval(secs => ${CONFIRMACION_MAXIMA_MS / 1000})`,
      ),
    );
}

/** El nombre de cada archivo adjunto: el de SharePoint (o el del Drive, si salió antes de la spec 059) o el de Documentos (RF-48). */
export async function nombresDeLosAdjuntos(ids: string[]): Promise<Map<string, { nombre: string; mime: string }>> {
  if (ids.length === 0) return new Map();
  const filas = await baseServidor().execute<{ id: string; nombre: string | null; mime: string }>(sql`
    select md.id, md.mime,
      coalesce(
        (select a.nombre from drive_versiones v join drive_archivos a on a.id = v.archivo_id where v.media_id = md.id limit 1),
        (select d.nombre_archivo from documentos_del_grupo d where d.media_id = md.id limit 1)
      ) as nombre
    from media md where md.id in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})
  `);
  return new Map(filas.rows.map((f) => [f.id, { nombre: f.nombre ?? 'adjunto', mime: f.mime }]));
}

/**
 * `GET salida`: cierra lo que no se confirmó y toma lo `por_enviar`, que pasa a `enviando` y no se
 * vuelve a dar (D7). Lo que devuelve es lo que n8n necesita para responder en el hilo.
 */
export async function recogerEnvios(): Promise<{ envios: EnvioPorSalir[] }> {
  const db = baseServidor();
  await cerrarSinConfirmar();

  const tomados = await db.execute<{ id: string }>(sql`
    update correo_envios set estado = 'enviando', enviando_desde = now()
    where id in (
      select id from correo_envios where estado = 'por_enviar'
      order by aprobado_en limit ${ENVIOS_POR_VUELTA}
      for update skip locked
    )
    returning id
  `);
  const ids = tomados.rows.map((t) => t.id);
  if (ids.length === 0) return { envios: [] };

  const filas = await db
    .select({
      id: correoEnvios.id,
      texto: correoEnvios.texto,
      para: correoEnvios.para,
      copia: correoEnvios.copia,
      adjuntos: correoEnvios.adjuntos,
      buzon: correoBuzones.id,
      hiloId: correoHilos.gmailHiloId,
      asunto: correoHilos.asunto,
      respondeA: correoMensajes.gmailId,
      asuntoDelCorreo: correoMensajes.asunto,
      encabezados: correoMensajes.encabezados,
    })
    .from(correoEnvios)
    .innerJoin(correoBorradores, eq(correoBorradores.id, correoEnvios.borradorId))
    .innerJoin(correoMensajes, eq(correoMensajes.id, correoBorradores.respondeA))
    .innerJoin(correoHilos, eq(correoHilos.id, correoBorradores.hiloId))
    .innerJoin(correoBuzones, eq(correoBuzones.id, correoHilos.buzonId))
    .where(inArray(correoEnvios.id, ids));
  const nombres = await nombresDeLosAdjuntos([...new Set(filas.flatMap((f) => f.adjuntos))]);

  return {
    envios: filas.map((f) => {
      const mensajeId = Object.entries(f.encabezados).find(([k]) => k.toLowerCase() === 'message-id')?.[1] ?? null;
      return {
        id: f.id,
        buzon: f.buzon,
        hiloId: f.hiloId,
        respondeA: f.respondeA,
        mensajeId,
        asunto: asuntoDeLaRespuesta(f.asuntoDelCorreo || f.asunto),
        texto: f.texto,
        para: f.para,
        copia: f.copia,
        adjuntos: f.adjuntos.map((id) => ({ id, ...(nombres.get(id) ?? { nombre: 'adjunto', mime: 'application/octet-stream' }) })),
      };
    }),
  };
}

/**
 * `POST salida`: n8n avisa cómo le fue (RF-50, RF-52). Con `gmailId`, «Enviado» con la hora; con
 * `error`, «No se envió» con el motivo. Un envío que ya estaba «Enviado» no cambia más (RF-51): 409.
 */
export async function confirmarEnvio(c: z.output<typeof confirmacionDeSalida>): Promise<{ id: string; estado: 'enviado' | 'no_se_envio' } | Response> {
  const db = baseServidor();
  const cambiados =
    'gmailId' in c
      ? await db
          .update(correoEnvios)
          .set({ estado: 'enviado', gmailId: c.gmailId, enviadoEn: sql`now()`, motivo: null, enviandoDesde: null })
          .where(and(eq(correoEnvios.id, c.id), ne(correoEnvios.estado, 'enviado')))
          .returning({ id: correoEnvios.id })
      : await db
          .update(correoEnvios)
          .set({ estado: 'no_se_envio', motivo: c.error.slice(0, 2000), enviandoDesde: null })
          .where(and(eq(correoEnvios.id, c.id), ne(correoEnvios.estado, 'enviado')))
          .returning({ id: correoEnvios.id });
  if (cambiados.length > 0) return { id: c.id, estado: 'gmailId' in c ? 'enviado' : 'no_se_envio' };

  const [envio] = await db.select({ estado: correoEnvios.estado }).from(correoEnvios).where(eq(correoEnvios.id, c.id));
  if (!envio) return noEncontrado('ese envío');
  return errorDePeticion('Ese envío ya está «Enviado» y no cambia más.', 409);
}

/** `GET salida/:id/adjuntos/:adjunto`: los bytes de un adjunto, solo si es de ese envío (RF-48). */
export async function adjuntoDelEnvio(envioId: string, mediaId: string): Promise<ArchivoLeido | Response> {
  const db = baseServidor();
  const [fila] = await db
    .select({ clave: media.claveR2 })
    .from(correoEnvios)
    .innerJoin(media, eq(media.id, mediaId))
    .where(and(eq(correoEnvios.id, envioId), sql`${mediaId} = any(${correoEnvios.adjuntos})`))
    .limit(1);
  if (!fila?.clave) return noEncontrado('ese adjunto');
  const archivo = await leer(fila.clave);
  return archivo ?? noEncontrado('ese adjunto');
}

/**
 * Reintentar un envío que no salió (RF-53): vuelve a `por_enviar`. Se niega si el hilo ya tiene una
 * respuesta saliente posterior a la aprobación que no es de Kontrola: puede ser esta misma, enviada
 * sin confirmar, y reintentar mandaría dos (riesgo 2).
 */
export async function reintentarEnvio(
  borradorId: string,
  alcanzaLaObra: (obraId: string) => boolean,
): Promise<{ envioId: string; estado: 'por_enviar' } | Response> {
  const db = baseServidor();
  const [envio] = await db
    .select({ id: correoEnvios.id, estado: correoEnvios.estado, aprobadoEn: correoEnvios.aprobadoEn, hiloId: correoBorradores.hiloId, obraId: correoBuzones.obraId })
    .from(correoEnvios)
    .innerJoin(correoBorradores, eq(correoBorradores.id, correoEnvios.borradorId))
    .innerJoin(correoHilos, eq(correoHilos.id, correoBorradores.hiloId))
    .innerJoin(correoBuzones, eq(correoBuzones.id, correoHilos.buzonId))
    .where(eq(correoEnvios.borradorId, borradorId))
    .limit(1);
  if (!envio || !envio.obraId || !alcanzaLaObra(envio.obraId)) return noEncontrado('ese envío');
  if (envio.estado !== 'no_se_envio') {
    return errorDePeticion(envio.estado === 'enviado' ? 'Esa respuesta ya salió.' : 'Esa respuesta está saliendo: espere a que n8n confirme.', 409);
  }

  const [posterior] = await db
    .select({ id: correoMensajes.id })
    .from(correoMensajes)
    .where(
      and(
        eq(correoMensajes.hiloId, envio.hiloId),
        eq(correoMensajes.saliente, true),
        sql`${correoMensajes.fecha} >= ${envio.aprobadoEn}`,
        sql`not exists (select 1 from correo_envios e where e.gmail_id = ${correoMensajes.gmailId})`,
      ),
    )
    .limit(1);
  if (posterior) return errorDePeticion('El hilo ya tiene una respuesta en Gmail posterior a la aprobación: revísela antes de reintentar.', 409);

  const cambiados = await db
    .update(correoEnvios)
    .set({ estado: 'por_enviar', motivo: null, enviandoDesde: null })
    .where(and(eq(correoEnvios.id, envio.id), eq(correoEnvios.estado, 'no_se_envio')))
    .returning({ id: correoEnvios.id });
  if (cambiados.length === 0) return errorDePeticion('Otra persona ya lo reintentó.', 409);
  return { envioId: envio.id, estado: 'por_enviar' };
}
