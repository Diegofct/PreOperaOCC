/**
 * La copia de un adjunto de un correo de la obra (spec 053, RF-2, RF-3, RF-6).
 *
 * ── Primero lo que se sabe, después R2, al final las filas ──
 *
 * Antes de tocar el almacén se comprueba que el adjunto vino en una entrega y que no tiene ya
 * su copia: así un reintento de n8n no sube nada (RF-6). Luego va **primero R2 y después la
 * fila**, como en el Drive (`drive/servidor/subida.ts`): un corte entre las dos deja un objeto
 * huérfano en el bucket, que no se ve en ninguna parte; al revés quedaría un adjunto que apunta
 * a una copia que no existe.
 *
 * Las filas van en dos sentencias: `media` y luego el adjunto, que toma la copia solo si
 * todavía no tiene (`where media_id is null`). Si dos subidas del mismo adjunto se cruzan, la
 * segunda no pisa a la primera y responde `ya_estaba`; su fila de `media` queda sin adjunto que
 * la use, y no sale por ninguna parte, porque la copia de un adjunto se entrega solo a través de
 * su adjunto.
 *
 * El dueño de la copia es **el adjunto** (`dueno_id` = su id), y por él se llega al buzón y a la
 * obra para decidir quién la ve (RF-58).
 *
 * Solo servidor.
 */
import { and, eq, isNull } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import { correoAdjuntos, correoHilos, correoMensajes, media } from '@/db/servidor/esquema';
import { claveDeObjeto, guardar } from '@/features/media/servidor/almacen';
import type { subidaDeAdjunto } from '@/features/panel/contratos';
import { aHex } from '@/shared/cripto/formato-pbkdf2';

import type { z } from 'zod';

export type ResultadoDeAdjunto =
  | { estado: 'guardado'; adjuntoId: string }
  | { estado: 'ya_estaba'; adjuntoId: string }
  | { estado: 'demasiado_grande' }
  | { estado: 'sin_adjunto' };

/** El tipo de la copia: el de la petición, o el de la entrega si n8n no lo mandó. */
function tipoDeLaCopia(cabecera: string | null, deLaEntrega: string): string {
  const base = cabecera?.split(';')[0].trim().toLowerCase();
  return base && base !== 'application/octet-stream' ? base : deLaEntrega;
}

export async function guardarAdjunto(
  subida: z.output<typeof subidaDeAdjunto>,
  contenido: Uint8Array<ArrayBuffer>,
  tipoDeLaPeticion: string | null,
): Promise<ResultadoDeAdjunto> {
  const db = baseServidor();
  const [adjunto] = await db
    .select({ id: correoAdjuntos.id, mime: correoAdjuntos.mime, mediaId: correoAdjuntos.mediaId, estado: correoAdjuntos.estado })
    .from(correoAdjuntos)
    .innerJoin(correoMensajes, eq(correoMensajes.id, correoAdjuntos.mensajeId))
    .innerJoin(correoHilos, eq(correoHilos.id, correoMensajes.hiloId))
    .where(
      and(
        eq(correoHilos.buzonId, subida.buzon),
        eq(correoMensajes.gmailId, subida.mensaje),
        eq(correoAdjuntos.gmailAdjuntoId, subida.adjunto),
      ),
    )
    .limit(1);
  // Un adjunto que nunca vino en una entrega no tiene de qué correo ni de qué obra ser.
  if (!adjunto) return { estado: 'sin_adjunto' };
  if (adjunto.mediaId) return { estado: 'ya_estaba', adjuntoId: adjunto.id };
  // La entrega lo marcó de más de 25 MB: no se copia aunque n8n lo mande (RF-2).
  if (adjunto.estado === 'no_se_pudo') return { estado: 'demasiado_grande' };

  const mediaId = uuidv7();
  const tipo = tipoDeLaCopia(tipoDeLaPeticion, adjunto.mime);
  const clave = claveDeObjeto('correo', adjunto.id, mediaId, tipo);
  await guardar(clave, contenido, tipo);

  await db.insert(media).values({
    id: mediaId,
    duenoTipo: 'correo',
    duenoId: adjunto.id,
    proposito: 'evidencia',
    mime: tipo,
    bytes: contenido.byteLength,
    sha256: aHex(new Uint8Array(await crypto.subtle.digest('SHA-256', contenido))),
    claveR2: clave,
    subidoEn: new Date(),
  });

  const tomadas = await db
    .update(correoAdjuntos)
    .set({ mediaId, bytes: contenido.byteLength })
    .where(and(eq(correoAdjuntos.id, adjunto.id), isNull(correoAdjuntos.mediaId)))
    .returning({ id: correoAdjuntos.id });
  // Otra subida del mismo adjunto ganó por poco.
  return { estado: tomadas.length > 0 ? 'guardado' : 'ya_estaba', adjuntoId: adjunto.id };
}
