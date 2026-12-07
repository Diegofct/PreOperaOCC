import { requerirPermiso } from '@/features/servidor/guardia';
import { ok, responder } from '@/features/servidor/respuestas';
import { aprobadasYPagadas } from '@/features/tesoreria/servidor/aprobadas';

/**
 * Tesorería de Elemental, spec 058 (RF-1 a RF-15f): Aprobadas y Pagadas de las tres clases, con el
 * resumen. `GET /api/panel/tesoreria/aprobadas`, sin parámetros: los filtros se aplican en la
 * pantalla con la misma regla pura. La ven quienes tienen Tesorería (RF-36): la Auxiliar
 * Administrativa, la Administradora y la Gerencia. Es del grupo entero, como el resto de Tesorería.
 */
export async function GET(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'tesoreria', 'listar');
    if (sesion instanceof Response) return sesion;
    return ok(await aprobadasYPagadas());
  });
}
