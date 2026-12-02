import { asociarBuzon } from '@/features/correo/servidor/buzones';
import { buzonAsociado } from '@/features/panel/contratos';
import { requerirPermiso } from '@/features/servidor/guardia';
import { cuerpoJson, ok, responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Asociar un buzón de correo a una obra, o cambiarla. `PATCH /api/panel/correo/buzones/:id` con
 * `{ obraId }` (spec 053, RF-11, RF-12).
 *
 * Solo la gerencia (`activar`). 409 si la obra ya tiene otro buzón: una obra, un buzón. Quitarle la
 * obra no se ofrece: su bandeja dejaría de verse donde ya se veía.
 */
export async function PATCH(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'activar');
    if (sesion instanceof Response) return sesion;
    const { obraId } = await cuerpoJson(peticion, buzonAsociado);
    const buzon = await asociarBuzon(sesion, idDeLaRuta(id), obraId);
    return buzon instanceof Response ? buzon : ok(buzon);
  });
}
