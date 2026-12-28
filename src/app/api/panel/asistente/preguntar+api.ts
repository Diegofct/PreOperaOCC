import { and, eq, isNull } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { obras } from '@/db/servidor/esquema';
import { preguntar } from '@/features/asistente/servidor/preguntar';
import { formularioDelCuerpo, type ArchivoDelFormulario } from '@/features/servidor/cuerpo';
import { requerirPermiso } from '@/features/servidor/guardia';
import { errorDePeticion, noEncontrado, responder } from '@/features/servidor/respuestas';
import {
  ADJUNTOS_MAXIMOS,
  alcanceDelAsistente,
  BYTES_MAXIMOS_POR_ADJUNTO,
  obraAlAlcance,
} from '@/shared/rules/asistente';

/** Los cinco adjuntos en su máximo, y holgura para la pregunta y los nombres. Uno solo de más de 10 MB
 * se sigue rechazando con su nombre, más adentro. */
const MAXIMO_DE_LA_PREGUNTA = ADJUNTOS_MAXIMOS * BYTES_MAXIMOS_POR_ADJUNTO + 256 * 1024;

/**
 * Preguntarle al asistente (spec 028). `POST /api/panel/asistente/preguntar`, en
 * `multipart/form-data`: `pregunta`, `conversacionId` (opcional, para seguir una) y
 * `archivo` repetido por cada adjunto (RF-66).
 *
 * Responde `text/event-stream` (RF-13): `conversacion`, `texto`, `consultando`, `fuente`
 * y al final `fin` o `error`. Antes de empezar puede responder 422 (pregunta vacía o un
 * adjunto que no sirve), 429 (sin cupo hoy, RF-53), 404 o 409 (conversación ajena o
 * fuera de alcance).
 */
export async function POST(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'asistente', 'ver');
    if (sesion instanceof Response) return sesion;

    const formulario = await formularioDelCuerpo(peticion, MAXIMO_DE_LA_PREGUNTA, {
      estado: 413,
      mensaje: 'Los archivos pesan demasiado: puede adjuntar hasta 5, de 10 MB como máximo cada uno.',
    });
    if (!formulario) return errorDePeticion('La pregunta llegó mal formada.');
    const archivos = await Promise.all(
      formulario
        .getAll('archivo')
        .filter((a): a is ArchivoDelFormulario => typeof a !== 'string')
        .map(async (a) => ({ nombre: a.name, tipo: a.type, contenido: new Uint8Array(await a.arrayBuffer()) })),
    );
    const conversacionId = formulario.get('conversacionId');

    // Spec 033, RF-30: preguntada desde una obra, la IA responde sobre ella si no nombra
    // otra. Una obra que no existe o que no alcanza es un 404, como en el resto del panel.
    const obraId = formulario.get('obraId');
    let obraPorDefecto: { id: string; nombre: string } | null = null;
    if (typeof obraId === 'string' && obraId) {
      const [obra] = await baseServidor()
        .select({ id: obras.id, nombre: obras.nombre })
        .from(obras)
        .where(and(eq(obras.id, obraId), isNull(obras.eliminadoEn)))
        .limit(1);
      if (!obra || !obraAlAlcance(alcanceDelAsistente(sesion), obra.id)) return noEncontrado('esa obra');
      obraPorDefecto = obra;
    }

    return preguntar(
      sesion,
      {
        pregunta: String(formulario.get('pregunta') ?? ''),
        conversacionId: typeof conversacionId === 'string' && conversacionId ? conversacionId : null,
        archivos,
        obraPorDefecto,
      },
      peticion.signal,
    );
  });
}
