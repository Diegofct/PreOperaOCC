import { darDeBajaCelular, requerirAccesoACelulares } from '@/features/auth/servidor/celulares';
import { errorDePeticion, noEncontrado, ok, responder } from '@/features/servidor/respuestas';

/**
 * Da de baja un solo celular. `DELETE /api/panel/personas/:id/celulares/:celularId` (spec 062).
 *
 * No borra la fila: escribe cuándo y quién (RF-72, RF-73). Los demás celulares de la
 * persona siguen entrando (RF-69), y lo que este tuviera sin subir se queda en él.
 */
export async function DELETE(
  peticion: Request,
  { id, celularId }: { id: string; celularId: string },
) {
  return responder(async () => {
    const sesion = await requerirAccesoACelulares(peticion, id);
    if (sesion instanceof Response) return sesion;

    const resultado = await darDeBajaCelular(id, celularId, sesion.id);
    if (resultado === 'no_existe') return noEncontrado('ese celular');
    if (resultado === 'ya_estaba') return errorDePeticion('Ese celular ya estaba dado de baja.', 409);
    return ok({ id: celularId });
  });
}
