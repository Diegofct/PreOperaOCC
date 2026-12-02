import { ganttDeLaPlanificacion } from '@/features/planificacion/servidor/gantt';
import { planificacionAlAlcance } from '@/features/planificacion/servidor/planificaciones';
import { requerirPermiso } from '@/features/servidor/guardia';
import { noEncontrado, ok, responder } from '@/features/servidor/respuestas';

/**
 * El Gantt mensual de una versión de la planificación (spec 055, RF-28 a RF-36, RF-59, RF-77 a RF-80,
 * RF-97).
 *
 * `GET /api/panel/planificaciones/:id/gantt`: los ítems agrupados por capítulo con los meses de su
 * barra, su avance y su programado a hoy y si van atrasados; los rubros, con sus meses o «sin meses»;
 * las columnas y el mes en curso. De cualquier versión que se mire, también un borrador. Mismo permiso
 * que ver la planificación: la Gerencia y los directores; el Residente, 403. Una de otra obra, 404.
 */
export async function GET(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'planificacion', 'ver');
    if (sesion instanceof Response) return sesion;

    const fila = await planificacionAlAlcance(sesion, id);
    if (!fila) return noEncontrado('esa planificación');

    return ok(await ganttDeLaPlanificacion(fila));
  });
}
