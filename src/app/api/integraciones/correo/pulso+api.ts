import { pulsoDelCorreo } from '@/features/correo/servidor/pulso';
import { requerirIntegracion } from '@/features/servidor/guardia-integracion';
import { ok, responder } from '@/features/servidor/respuestas';

/**
 * El pulso del correo de la obra. `POST /api/integraciones/correo/pulso` (spec 053, RF-2, RF-64;
 * después, RF-16 a RF-18 y RF-22 a RF-32).
 *
 * La llama n8n cada 5 minutos, a los 2 minutos de la entrada, y dura como máximo unos 4: lee los
 * adjuntos que esperan. Clasificar y redactar se suman en las tareas siguientes. Abre con **el
 * token del correo** (RF-4, RF-5).
 *
 * Responde qué hizo. Llamarla dos veces a la vez no lee nada dos veces: cada adjunto se toma con
 * una sentencia que solo uno de los dos gana.
 */
export async function POST(peticion: Request) {
  return responder(async () => {
    const rechazo = await requerirIntegracion(peticion, 'TOKEN_INTEGRACION_CORREO');
    if (rechazo) return rechazo;
    return ok(await pulsoDelCorreo());
  });
}
