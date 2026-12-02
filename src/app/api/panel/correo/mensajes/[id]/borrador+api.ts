import { pedirBorrador } from '@/features/correo/servidor/borradores';
import { esDeSusObras } from '@/features/servidor/alcance';
import { requerirPermiso } from '@/features/servidor/guardia';
import { ok, responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Pedir borrador para un correo que se apartó. `POST /api/panel/correo/mensajes/:id/borrador` (spec
 * 053, RF-21).
 *
 * Con el permiso `correo` → `escribir`. Solo para un correo «Sin respuesta necesaria»: pone un
 * borrador en la cola, que redacta el pulso siguiente. 404 si es de otra obra; 409 si el correo no
 * está apartado o ya tiene un borrador vivo.
 */
export async function POST(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'escribir');
    if (sesion instanceof Response) return sesion;
    const r = await pedirBorrador(sesion, idDeLaRuta(id), (obraId) => esDeSusObras(sesion, obraId));
    return r instanceof Response ? r : ok(r, 201);
  });
}
