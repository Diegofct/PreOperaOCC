import { hiloDelCorreo } from '@/features/correo/servidor/bandeja';
import { esDeSusObras } from '@/features/servidor/alcance';
import { requerirPermiso } from '@/features/servidor/guardia';
import { ok, responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Un hilo del correo de la obra. `GET /api/panel/correo/hilos/:id` (spec 053, RF-7, RF-24, RF-25,
 * RF-50, RF-56 a RF-58, RF-65).
 *
 * Con el permiso `correo` → `ver`. Trae todos los correos del hilo en orden, también los del
 * historial y los que se respondieron desde Gmail, con sus adjuntos; los borradores del más nuevo al
 * más viejo, con el vigente marcado, sus fuentes, sus correcciones y su envío; y a quién se propone
 * responder. De otra obra, 404 sin decir si existe; de un buzón sin obra, solo la gerencia.
 */
export async function GET(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'ver');
    if (sesion instanceof Response) return sesion;
    const hilo = await hiloDelCorreo(sesion, idDeLaRuta(id), (obraId) => esDeSusObras(sesion, obraId));
    return hilo instanceof Response ? hilo : ok(hilo);
  });
}
