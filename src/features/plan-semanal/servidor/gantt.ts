/**
 * El Gantt del plan semanal (spec 055, RF-37 a RF-50, RF-81, RF-87, RF-88). **Solo servidor.**
 *
 * Junta datos y llama a la regla (`shared/rules/gantt.ts`). Dos vistas:
 *  · las cinco semanas, de la en curso a la cuarta siguiente, cada una con su plan aprobado, su
 *    borrador «sin aprobar» o vacía (RF-37, RF-40, RF-41, RF-87);
 *  · un plan elegido de la lista, aunque sea de una semana pasada, con su comparación y su % (RF-81).
 *
 * Lo ejecutado sale de los mismos partes que lee el informe de cumplimiento (`partesHasta`), hasta hoy.
 * No lleva plata para nadie: la regla arma cada actividad sin el valor de los rubros (RF-17), así que el
 * Residente recibe lo mismo que los demás.
 */
import { eq } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { planesSemanales } from '@/db/servidor/esquema';
import type { GanttSemanalRespuesta } from '@/features/panel/plan-semanal';
import { partesHasta } from '@/features/planificacion/servidor/cumplimiento';
import { cincoSemanas, semanaDelGantt, type PlanDeLaSemana } from '@/shared/rules/gantt';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { semanasPermitidas } from '@/shared/rules/plan-semanal';

import type { FilaDelPlan } from './planes';

function paraElGantt(p: FilaDelPlan): PlanDeLaSemana {
  return { id: p.id, semana: p.semana, estado: p.estado, rigeDesde: p.rigeDesde, estructura: p.estructura };
}

/** RF-37, RF-40, RF-41, RF-87, RF-88: la semana en curso y las cuatro siguientes. */
export async function ganttDeLasSemanas(obraId: string): Promise<GanttSemanalRespuesta> {
  const hoy = fechaDeJornada();
  const semanas = new Set(semanasPermitidas(hoy));
  const [filas, partes] = await Promise.all([
    baseServidor().select().from(planesSemanales).where(eq(planesSemanales.obraId, obraId)),
    partesHasta(obraId, hoy),
  ]);
  const planes = filas.filter((p) => semanas.has(p.semana)).map(paraElGantt);
  return { semanas: cincoSemanas(planes, partes, hoy), calculadoEn: new Date().toISOString() };
}

/** RF-81: el Gantt de un plan elegido de la lista, con lo ejecutado y su % si su semana terminó. */
export async function ganttDelPlanElegido(p: FilaDelPlan): Promise<GanttSemanalRespuesta> {
  const hoy = fechaDeJornada();
  const partes = await partesHasta(p.obraId, hoy);
  return { semanas: [semanaDelGantt(paraElGantt(p), partes, hoy)], calculadoEn: new Date().toISOString() };
}
