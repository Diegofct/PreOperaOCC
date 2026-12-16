import { resumenDeEmpresa } from '@/features/reportes/servidor/occ';
import { requerirSesion } from '@/features/servidor/guardia';
import { ok, responder } from '@/features/servidor/respuestas';

/**
 * El resumen de la Bitácora de OCC en un periodo. `GET /api/panel/empresas/occ/resumen?desde=&hasta=`
 * (spec 060, RF-29 a RF-33, RF-35, RF-55): lo confirmado y lo reportado, por equipo y por tipo de
 * trabajo, y lo que quedó fuera de los totales.
 *
 * 400 sin fechas o con más de 3 meses; 404 si la empresa no está al alcance de la sesión.
 */
export async function GET(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirSesion(peticion);
    if (sesion instanceof Response) return sesion;
    const parametros = new URL(peticion.url).searchParams;
    const resumen = await resumenDeEmpresa(sesion, id, { desde: parametros.get('desde'), hasta: parametros.get('hasta') });
    return resumen instanceof Response ? resumen : ok(resumen);
  });
}
