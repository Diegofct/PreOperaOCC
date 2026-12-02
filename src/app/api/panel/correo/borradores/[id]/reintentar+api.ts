import { reintentarEnvio } from '@/features/correo/servidor/salida';
import { esDeSusObras } from '@/features/servidor/alcance';
import { requerirPermiso } from '@/features/servidor/guardia';
import { ok, responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Reintentar una respuesta que no se envió. `POST /api/panel/correo/borradores/:id/reintentar`
 * (spec 053, RF-52, RF-53).
 *
 * Con el permiso `correo` → `aprobar`, como enviar. Vuelve a «Enviando» y n8n la recoge en el minuto
 * siguiente. 404 si es de otra obra; 409 si no está «No se envió», o si el hilo ya tiene una
 * respuesta en Gmail posterior a la aprobación (puede ser esta misma, salida sin confirmar).
 */
export async function POST(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'aprobar');
    if (sesion instanceof Response) return sesion;
    const r = await reintentarEnvio(idDeLaRuta(id), (obraId) => esDeSusObras(sesion, obraId));
    return r instanceof Response ? r : ok(r);
  });
}
