import { celularesActivos, requerirAccesoACelulares } from '@/features/auth/servidor/celulares';
import { ok, responder } from '@/features/servidor/respuestas';

/** Los celulares activos de una persona. `GET /api/panel/personas/:id/celulares` (spec 062, RF-66, RF-67). */
export async function GET(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirAccesoACelulares(peticion, id);
    if (sesion instanceof Response) return sesion;

    return ok(await celularesActivos(id));
  });
}
