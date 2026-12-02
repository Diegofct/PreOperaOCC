import { quitarDeLaListaFija } from '@/features/correo/servidor/buzones';
import { esDeSusObras } from '@/features/servidor/alcance';
import { requerirPermiso } from '@/features/servidor/guardia';
import { errorDePeticion, ok, responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';
import { puedeCambiarLaListaFija } from '@/shared/rules/correo';

/**
 * Quitar un remitente de la lista fija. `DELETE /api/panel/correo/lista-fija/:id` (spec 053, RF-19,
 * D10). Es una baja lógica (principio 4): queda quién la quitó y cuándo. Mismo permiso que agregar.
 * 404 si es de otra obra; 409 si ya no estaba.
 */
export async function DELETE(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'ver');
    if (sesion instanceof Response) return sesion;
    if (!puedeCambiarLaListaFija(sesion.rol)) {
      return errorDePeticion('No puede cambiar la lista fija: lo hacen la gerencia, el director de proyectos y el director de obra.', 403);
    }
    const r = await quitarDeLaListaFija(sesion, idDeLaRuta(id), (obraId) => esDeSusObras(sesion, obraId));
    return r instanceof Response ? r : ok(r);
  });
}
