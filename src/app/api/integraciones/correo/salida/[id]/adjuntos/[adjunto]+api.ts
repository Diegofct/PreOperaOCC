import { adjuntoDelEnvio } from '@/features/correo/servidor/salida';
import { requerirIntegracion } from '@/features/servidor/guardia-integracion';
import { responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Un adjunto de una respuesta aprobada. `GET /api/integraciones/correo/salida/:id/adjuntos/:adjunto`
 * (spec 053, RF-48).
 *
 * n8n lo baja para adjuntarlo al responder. Con **el token del correo**, y solo si ese archivo es de
 * ese envío: el token no abre cualquier archivo del almacén, y el almacén sigue sin enlace público.
 * 404 si no es de ese envío o no tiene copia.
 */
export async function GET(peticion: Request, { id, adjunto }: { id: string; adjunto: string }) {
  return responder(async () => {
    const rechazo = await requerirIntegracion(peticion, 'TOKEN_INTEGRACION_CORREO');
    if (rechazo) return rechazo;
    const archivo = await adjuntoDelEnvio(idDeLaRuta(id), idDeLaRuta(adjunto));
    if (archivo instanceof Response) return archivo;
    return new Response(archivo.contenido, { headers: { 'Content-Type': archivo.mime, 'Cache-Control': 'no-store' } });
  });
}
