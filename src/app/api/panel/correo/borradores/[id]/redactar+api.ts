import { redactarOtraVez } from '@/features/correo/servidor/borradores';
import { esDeSusObras } from '@/features/servidor/alcance';
import { requerirPermiso } from '@/features/servidor/guardia';
import { ok, responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Pedir que un borrador se redacte otra vez. `POST /api/panel/correo/borradores/:id/redactar` (spec
 * 053, RF-32, RF-65).
 *
 * Con el permiso `correo` → `escribir`. El borrador queda «reemplazado», con sus correcciones, y uno
 * nuevo espera en la cola: lo redacta el pulso siguiente, con el freno del correo (D8). 404 si es de
 * otra obra; 409 si no se puede (se está redactando, ya se aprobó, se respondió desde Gmail).
 */
export async function POST(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'escribir');
    if (sesion instanceof Response) return sesion;
    const r = await redactarOtraVez(sesion, idDeLaRuta(id), (obraId) => esDeSusObras(sesion, obraId));
    return r instanceof Response ? r : ok(r, 201);
  });
}
