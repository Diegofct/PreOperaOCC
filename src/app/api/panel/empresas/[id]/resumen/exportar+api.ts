import { libroDeLaBitacoraDeOcc, TIPO_XLSX } from '@/features/reportes/servidor/excel';
import { resumenDeEmpresa } from '@/features/reportes/servidor/occ';
import { requerirSesion } from '@/features/servidor/guardia';
import { responder } from '@/features/servidor/respuestas';

/**
 * Descargar en Excel el resumen de la Bitácora de OCC (spec 060, RF-29 a RF-35).
 * `GET /api/panel/empresas/occ/resumen/exportar?desde=&hasta=`.
 *
 * El mismo alcance, los mismos límites y la misma función que `GET …/resumen`: el archivo dice lo
 * mismo que la pantalla.
 */
export async function GET(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirSesion(peticion);
    if (sesion instanceof Response) return sesion;
    const parametros = new URL(peticion.url).searchParams;
    const resumen = await resumenDeEmpresa(sesion, id, { desde: parametros.get('desde'), hasta: parametros.get('hasta') });
    if (resumen instanceof Response) return resumen;

    const { archivo, nombre } = await libroDeLaBitacoraDeOcc(resumen);
    return new Response(archivo, {
      status: 200,
      headers: { 'Content-Type': TIPO_XLSX, 'Content-Disposition': `attachment; filename="${nombre}"` },
    });
  });
}
