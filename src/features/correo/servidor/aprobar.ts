/**
 * Aprobar un borrador: la respuesta queda **por enviar** (spec 053, RF-39, RF-41, RF-42, RF-44 a
 * RF-51, D7, D9). **Solo servidor.** La llama `POST /api/panel/correo/borradores/:id/aprobar`.
 *
 * ── Una sola respuesta, sin transacción ──
 *
 * Neon por HTTP no da transacciones interactivas, y dos personas pueden aprobar el mismo borrador
 * a la vez (RF-41). Por eso aprobar es **una sola sentencia**: un `update` que pasa el borrador de
 * `listo` a `aprobado` y, en el mismo `with`, el `insert` del envío a partir de lo que ese
 * `update` devolvió. Si el borrador ya no estaba `listo`, el `update` no devuelve nada y no se
 * inserta nada; y el índice único de `correo_envios.borrador_id` es la segunda cerradura: aunque
 * algo fallara arriba, una segunda respuesta del mismo borrador no cabe en la tabla. Quien llega
 * segundo recibe 409 con quién lo hizo y cuándo (RF-42).
 *
 * ── Lo que sale ──
 *
 * El texto del borrador tal como quedó (con las correcciones, RF-37) y **la firma de quien
 * aprueba** (D9). Los destinatarios, limpios (`destinatariosDeLaRespuesta`). Los adjuntos, solo
 * documentos del Drive o de Documentos **de esa misma obra** (RF-48), y entre todos hasta 25 MB,
 * lo que admite Gmail. Lo que queda en `correo_envios` es el registro: texto exacto, a quién,
 * qué, quién aprobó y cuándo (RF-50); esa fila ya no cambia salvo su estado de envío (RF-51).
 *
 * Nada sale de aquí hacia Gmail: n8n recoge lo `por_enviar` (T20). Así nunca sale nada que una
 * persona no haya aprobado (RF-44).
 */
import { eq, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import { correoBorradores, correoBuzones, correoEnvios, correoHilos, obras, usuarios } from '@/db/servidor/esquema';
import type { aprobacionDeBorrador, EnvioAprobado } from '@/features/panel/contratos';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { errorDePeticion, noEncontrado } from '@/features/servidor/respuestas';
import {
  destinatariosDeLaRespuesta,
  firmaDeLaRespuesta,
  puedeEnviarse,
  TAMANO_MAXIMO_DE_ADJUNTO,
  textoConFirma,
  type EstadoDeBorrador,
} from '@/shared/rules/correo';
import { ORIGENES_DE_CARPETA, seMuestraElOrigen } from '@/shared/rules/drive';

import type { z } from 'zod';

/**
 * Una lista de texto de Postgres, `array[…]::text[]`. En una sentencia escrita a mano Drizzle
 * pasa una lista de JavaScript como un solo valor, y Postgres la rechaza («malformed array
 * literal»): visto al probar esta ruta. Vacía también vale (`array[]::text[]`).
 */
function listaDeTexto(valores: readonly string[]) {
  return sql`array[${sql.join(
    valores.map((v) => sql`${v}`),
    sql`, `,
  )}]::text[]`;
}

/** Cuándo, para los mensajes: «el 25-nov a las 15:10», en Colombia. */
function cuando(fecha: Date): string {
  const dia = fecha.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' }).replace('.', '');
  const hora = fecha.toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false });
  return `el ${dia} a las ${hora}`;
}

/** RF-42: por qué este borrador ya no se puede aprobar, con quién y cuándo si alguien lo hizo. */
async function porQueNo(borradorId: string, estado: EstadoDeBorrador): Promise<string> {
  const db = baseServidor();
  if (estado === 'aprobado') {
    const [envio] = await db
      .select({ quien: usuarios.nombreCompleto, en: correoEnvios.aprobadoEn })
      .from(correoEnvios)
      .innerJoin(usuarios, eq(usuarios.id, correoEnvios.aprobadoPor))
      .where(eq(correoEnvios.borradorId, borradorId))
      .limit(1);
    return envio ? `Esta respuesta ya la aprobó ${envio.quien} ${cuando(envio.en)}.` : 'Esta respuesta ya se aprobó.';
  }
  if (estado === 'descartado') {
    const [d] = await db
      .select({ quien: usuarios.nombreCompleto, en: correoBorradores.descartadoEn })
      .from(correoBorradores)
      .innerJoin(usuarios, eq(usuarios.id, correoBorradores.descartadoPor))
      .where(eq(correoBorradores.id, borradorId))
      .limit(1);
    return d?.en ? `Este borrador lo descartó ${d.quien} ${cuando(d.en)}.` : 'Este borrador se descartó.';
  }
  if (estado === 'fuera_de_kontrola') return 'Este correo ya se respondió desde Gmail: no se envía otra respuesta.';
  if (estado === 'reemplazado') return 'Llegó otro correo al hilo y este borrador fue reemplazado: abra el vigente.';
  if (estado === 'no_se_pudo') return 'Este borrador no se pudo redactar: pida que se redacte otra vez.';
  return 'Este borrador todavía se está redactando.';
}

/** Los orígenes de carpeta de los que se adjunta (spec 059, RF-47): hoy, solo SharePoint. */
const ORIGENES_MOSTRADOS = ORIGENES_DE_CARPETA.filter(seMuestraElOrigen);

/**
 * RF-48: los adjuntos tienen que ser documentos de esa obra —una versión de su carpeta de
 * SharePoint o un documento vigente de Documentos— y entre todos caber en un correo de Gmail.
 *
 * Spec 059 (RF-47, RF-48, D12): una copia del Drive no se adjunta. Las que se quedaron porque ya
 * salieron con una respuesta (RF-48) siguen en `media`, y sin el filtro por origen se podrían
 * volver a mandar conociendo su id. Se exporta para comprobarlo por script sin crear un envío.
 */
export async function adjuntosDeLaObra(obraId: string, ids: readonly string[]): Promise<string | null> {
  if (ids.length === 0) return null;
  const filas = await baseServidor().execute<{ id: string; bytes: number | null }>(sql`
    select md.id, md.bytes from media md
    where md.id in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})
      and (
        exists (
          select 1 from drive_versiones v
          join drive_archivos a on a.id = v.archivo_id
          join drive_carpetas c on c.id = a.carpeta_id
          where v.media_id = md.id and c.obra_id = ${obraId}
            and c.origen in (${sql.join(ORIGENES_MOSTRADOS.map((o) => sql`${o}`), sql`, `)})
        )
        or exists (
          select 1 from documentos_del_grupo d
          where d.media_id = md.id and d.obra_id = ${obraId} and d.anulado_en is null
        )
      )
  `);
  if (filas.rows.length !== new Set(ids).size) return 'Solo se adjuntan documentos de SharePoint o de Documentos de esta obra.';
  const total = filas.rows.reduce((suma, f) => suma + Number(f.bytes ?? 0), 0);
  if (total > TAMANO_MAXIMO_DE_ADJUNTO) return 'Los adjuntos pasan de 25 MB entre todos, lo que admite Gmail. Quite alguno.';
  return null;
}

export async function aprobarBorrador(
  sesion: PersonaEnSesion,
  borradorId: string,
  pedido: z.output<typeof aprobacionDeBorrador>,
  alcanzaLaObra: (obraId: string) => boolean,
): Promise<EnvioAprobado | Response> {
  const db = baseServidor();
  const [borrador] = await db
    .select({
      estado: correoBorradores.estado,
      texto: correoBorradores.texto,
      buzon: correoBuzones.id,
      obraId: correoBuzones.obraId,
      obraNombre: obras.nombre,
    })
    .from(correoBorradores)
    .innerJoin(correoHilos, eq(correoHilos.id, correoBorradores.hiloId))
    .innerJoin(correoBuzones, eq(correoBuzones.id, correoHilos.buzonId))
    .leftJoin(obras, eq(obras.id, correoBuzones.obraId))
    .where(eq(correoBorradores.id, borradorId))
    .limit(1);
  // RF-58: un borrador de otra obra no existe para quien pide. Sin obra, no se responde (RF-14).
  if (!borrador || !borrador.obraId || !alcanzaLaObra(borrador.obraId)) return noEncontrado('ese borrador');
  if (!puedeEnviarse(borrador.estado)) return errorDePeticion(await porQueNo(borradorId, borrador.estado), 409);
  if (!borrador.texto?.trim()) return errorDePeticion('El borrador está vacío.', 422);

  const { para, copia } = destinatariosDeLaRespuesta(pedido.para, pedido.copia, borrador.buzon);
  if (para.length === 0) return errorDePeticion('Falta a quién enviar la respuesta.', 422);
  const adjuntos = [...new Set(pedido.adjuntos)];
  const malAdjuntos = await adjuntosDeLaObra(borrador.obraId, adjuntos);
  if (malAdjuntos) return errorDePeticion(malAdjuntos, 422);

  // D9: la firma de quien aprueba, con el nombre de la obra como el consorcio.
  const texto = textoConFirma(borrador.texto, firmaDeLaRespuesta(sesion, borrador.obraNombre ?? ''));

  // RF-41: en una sola sentencia, el borrador pasa a `aprobado` y nace su envío; o no pasa nada.
  const creado = await db.execute<{ id: string; aprobado_en: string }>(sql`
    with tomado as (
      update correo_borradores set estado = 'aprobado'
      where id = ${borradorId} and estado = 'listo'
      returning id
    )
    insert into correo_envios (id, borrador_id, texto, para, copia, adjuntos, aprobado_por)
    select ${uuidv7()}, tomado.id, ${texto}, ${listaDeTexto(para)}, ${listaDeTexto(copia)}, ${listaDeTexto(adjuntos)}, ${sesion.id}
    from tomado
    on conflict (borrador_id) do nothing
    returning id, aprobado_en
  `);
  const envio = creado.rows[0];
  if (!envio) {
    // Otra persona se adelantó por poco (RF-41, RF-42): se le dice quién.
    const [ahora] = await db.select({ estado: correoBorradores.estado }).from(correoBorradores).where(eq(correoBorradores.id, borradorId));
    return errorDePeticion(await porQueNo(borradorId, ahora?.estado ?? 'aprobado'), 409);
  }
  return {
    envioId: envio.id,
    estado: 'por_enviar',
    texto,
    para,
    copia,
    adjuntos,
    aprobadoEn: new Date(envio.aprobado_en).toISOString(),
  };
}
