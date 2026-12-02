import { recibirEntrega } from '@/features/correo/servidor/recepcion';
import { entregaDelCorreo } from '@/features/panel/contratos';
import { requerirIntegracion } from '@/features/servidor/guardia-integracion';
import { cuerpoJson, ok, responder } from '@/features/servidor/respuestas';

/**
 * Los correos del buzón de la obra. `POST /api/integraciones/correo/mensajes` (spec 053, RF-1,
 * RF-6 a RF-10, RF-13, RF-43).
 *
 * La llama n8n cada 5 minutos con los correos de los últimos 2 días, recibidos **y enviados**:
 * así se ve también lo que el consorcio contestó desde Gmail (RF-10). Abre con la puerta de las
 * integraciones y **el token del correo**, no el de WhatsApp ni el del Drive (RF-4, RF-5): con
 * cualquier otra credencial, 401 sin guardar nada.
 *
 * Responde cuántos correos eran nuevos. Repetir la misma entrega es lo normal, y no duplica nada.
 */
export async function POST(peticion: Request) {
  return responder(async () => {
    const rechazo = await requerirIntegracion(peticion, 'TOKEN_INTEGRACION_CORREO');
    if (rechazo) return rechazo;

    const entrega = await cuerpoJson(peticion, entregaDelCorreo);
    return ok(await recibirEntrega(entrega));
  });
}
