import { confirmarEnvio, recogerEnvios } from '@/features/correo/servidor/salida';
import { confirmacionDeSalida } from '@/features/panel/contratos';
import { requerirIntegracion } from '@/features/servidor/guardia-integracion';
import { cuerpoJson, ok, responder } from '@/features/servidor/respuestas';

/**
 * La salida del correo de la obra (spec 053, RF-44, RF-45, RF-50 a RF-53, D7). Abre con **el token
 * del correo** (RF-4, RF-5): es el que deja enviar en nombre del consorcio.
 *
 *  · `GET`: n8n la llama cada minuto. Responde las respuestas aprobadas por enviar, que pasan a
 *    «Enviando» y no se vuelven a dar; antes, cierra como «No se envió» lo que lleva más de 15
 *    minutos sin confirmar.
 *  · `POST { id, gmailId } | { id, error }`: n8n avisa cómo le fue. 200; 404 si el envío no existe;
 *    409 si ya estaba «Enviado» (n8n puede tomarlo como éxito: la respuesta salió).
 */
export async function GET(peticion: Request) {
  return responder(async () => {
    const rechazo = await requerirIntegracion(peticion, 'TOKEN_INTEGRACION_CORREO');
    if (rechazo) return rechazo;
    return ok(await recogerEnvios());
  });
}

export async function POST(peticion: Request) {
  return responder(async () => {
    const rechazo = await requerirIntegracion(peticion, 'TOKEN_INTEGRACION_CORREO');
    if (rechazo) return rechazo;
    const confirmado = await confirmarEnvio(await cuerpoJson(peticion, confirmacionDeSalida));
    return confirmado instanceof Response ? confirmado : ok(confirmado);
  });
}
