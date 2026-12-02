import { corregirBorrador } from '@/features/correo/servidor/borradores';
import { correccionDeBorrador } from '@/features/panel/contratos';
import { esDeSusObras } from '@/features/servidor/alcance';
import { requerirPermiso } from '@/features/servidor/guardia';
import { cuerpoJson, ok, responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Corregir el texto de un borrador. `PATCH /api/panel/correo/borradores/:id` con `{ texto }` (spec
 * 053, RF-37, RF-38).
 *
 * Con el permiso `correo` → `escribir`: también el residente, que corrige pero no envía (D2). Queda
 * quién y cuándo; lo que propuso la IA no cambia. 404 si es de otra obra; 409 si no está listo.
 */
export async function PATCH(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'escribir');
    if (sesion instanceof Response) return sesion;
    const { texto } = await cuerpoJson(peticion, correccionDeBorrador);
    const r = await corregirBorrador(sesion, idDeLaRuta(id), texto, (obraId) => esDeSusObras(sesion, obraId));
    return r instanceof Response ? r : ok(r);
  });
}
