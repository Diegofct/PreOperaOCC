import { agregarALaListaFija, listaFijaDeLaObra } from '@/features/correo/servidor/buzones';
import { remitenteDeListaFija } from '@/features/panel/contratos';
import { esDeSusObras } from '@/features/servidor/alcance';
import { requerirPermiso } from '@/features/servidor/guardia';
import { cuerpoJson, errorDePeticion, noEncontrado, ok, responder } from '@/features/servidor/respuestas';
import { puedeCambiarLaListaFija } from '@/shared/rules/correo';

/**
 * La lista fija de una obra: los remitentes que siempre llevan borrador (spec 053, RF-18, RF-19, D10).
 *
 *  · `GET ?obraId=`: la ven todos los que ven el correo de esa obra (`correo` → `ver`).
 *  · `POST { obraId, patron }`: la cambian la gerencia, el director de proyectos y el director de obra
 *    (`puedeCambiarLaListaFija`); al residente, 403 con quién lo hace. 422 si no es una dirección ni un
 *    dominio; 409 si ya está.
 *
 * La obra se comprueba con el alcance: de otra obra, 404.
 */
const NO_CAMBIA = 'No puede cambiar la lista fija: lo hacen la gerencia, el director de proyectos y el director de obra.';

export async function GET(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'ver');
    if (sesion instanceof Response) return sesion;
    const obraId = new URL(peticion.url).searchParams.get('obraId');
    if (!obraId || !esDeSusObras(sesion, obraId)) return noEncontrado('esa obra');
    return ok({ remitentes: await listaFijaDeLaObra(obraId), puedeCambiar: puedeCambiarLaListaFija(sesion.rol) });
  });
}

export async function POST(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'ver');
    if (sesion instanceof Response) return sesion;
    if (!puedeCambiarLaListaFija(sesion.rol)) return errorDePeticion(NO_CAMBIA, 403);
    const { obraId, patron } = await cuerpoJson(peticion, remitenteDeListaFija);
    if (!esDeSusObras(sesion, obraId)) return noEncontrado('esa obra');
    const r = await agregarALaListaFija(sesion, obraId, patron);
    return r instanceof Response ? r : ok(r, 201);
  });
}
