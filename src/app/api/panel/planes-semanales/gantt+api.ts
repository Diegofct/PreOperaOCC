import { obraDelContrato } from '@/features/contratos/servidor/contrato';
import { ganttDelPlanElegido, ganttDeLasSemanas } from '@/features/plan-semanal/servidor/gantt';
import { planAlAlcance } from '@/features/plan-semanal/servidor/planes';
import { requerirPermiso } from '@/features/servidor/guardia';
import { noEncontrado, ok, responder } from '@/features/servidor/respuestas';

/**
 * El Gantt del plan semanal (spec 055, RF-37 a RF-50, RF-59, RF-81, RF-87, RF-88).
 *
 * `GET /api/panel/planes-semanales/gantt?obraId=` responde las cinco semanas, de la en curso a la cuarta
 * siguiente, cada una con su plan aprobado, su borrador «sin aprobar» o vacía. Con `plan=<id>` responde
 * solo la semana de ese plan, aunque sea pasada, con lo ejecutado y su % de cumplimiento; ahí la obra es
 * la del plan, y uno de otra obra responde 404.
 *
 * Mismo permiso que ver el plan semanal: la Gerencia, los directores y el Residente. Sin plata para
 * nadie. Una sola ruta para las dos vistas: las cinco semanas no tienen id, y serían dos formas de lo
 * mismo.
 */
export async function GET(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'plan_semanal', 'listar');
    if (sesion instanceof Response) return sesion;

    const parametros = new URL(peticion.url).searchParams;
    const planId = parametros.get('plan');
    if (planId) {
      const plan = await planAlAlcance(sesion, planId);
      return plan ? ok(await ganttDelPlanElegido(plan)) : noEncontrado('ese plan semanal');
    }

    const obraId = await obraDelContrato(sesion, parametros.get('obraId'));
    if (obraId instanceof Response) return obraId;
    return ok(await ganttDeLasSemanas(obraId));
  });
}
