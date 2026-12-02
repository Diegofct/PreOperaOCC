/**
 * El Gantt mensual de una versión de la planificación (spec 055, RF-28 a RF-36, RF-77 a RF-80, RF-97).
 * **Solo servidor.**
 *
 * Junta datos y llama a la regla (`shared/rules/gantt.ts`), que hace toda la cuenta. Se puede pedir el
 * de cualquier versión que se esté mirando, también un borrador (RF-28): el avance de cada ítem es el
 * de la obra a hoy, con los mismos partes y meses cumplidos que leen el informe y la curva
 * (`partesHasta`, `mesesCumplidosDeLaObra`), para que las tres vistas cuenten lo mismo.
 *
 * No lleva plata: solo meses, cantidades y porcentajes de cada ítem.
 */
import type { planificaciones } from '@/db/servidor/esquema';
import type { GanttMensualRespuesta } from '@/features/panel/planificacion';
import { ganttMensual } from '@/shared/rules/gantt';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { normalizarLegada } from '@/shared/rules/planificacion-borrador';

import { mesesCumplidosDeLaObra, partesHasta } from './cumplimiento';

type FilaDePlanificacion = typeof planificaciones.$inferSelect;

/** RF-28 a RF-36, RF-77 a RF-80, RF-97: el Gantt de esa versión, con la hora del cálculo. */
export async function ganttDeLaPlanificacion(p: FilaDePlanificacion): Promise<GanttMensualRespuesta> {
  const hoy = fechaDeJornada();
  const [partes, mesesCumplidos] = await Promise.all([partesHasta(p.obraId, hoy), mesesCumplidosDeLaObra(p.obraId)]);
  const estructura = normalizarLegada(p.estructura);
  const gantt = ganttMensual({ items: estructura.items, rubros: estructura.rubros, partes, mesesCumplidos, hoy });
  return { ...gantt, calculadoEn: new Date().toISOString() };
}
