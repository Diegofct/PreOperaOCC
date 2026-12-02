/**
 * Los diagramas de Gantt de la obra (spec 055). Reglas puras: sin I/O, como todo `shared/rules`.
 *
 * ── El Gantt mensual es el programa de obra ──
 *
 * Una fila por ítem de la versión que se mira, agrupadas por capítulo (RF-29), con su barra desde el mes
 * de inicio hasta su último mes (RF-30). Es lo que la interventoría llama «programa de obra»: va por
 * meses porque la planificación va por meses; fechas por día quedan fuera de alcance.
 *
 * El avance de cada ítem es su cantidad: lo ejecutado a hoy sobre su medida real (RF-77). Aquí no hace
 * falta ponderar por plata, porque es un solo ítem en una sola unidad. Puede pasar de 100 (RF-34): se
 * muestra tal cual, porque esconderlo sería esconder que se ejecutó de más.
 *
 * Un mes marcado como cumplido al aprobar la primera planificación suma su programado, no sus partes
 * (RF-97, D14), igual que en la curva S: la obra empezó antes de Kontrola y esos meses no tienen partes.
 *
 * ── Cuándo un ítem va atrasado ──
 *
 * Si a hoy le faltan 5 puntos o más de lo programado (RF-78, D12). Lo programado a hoy cuenta los meses
 * anteriores enteros y, del mes en curso, la parte de sus días de reparto que ya pasaron: el mismo
 * reparto de lunes a sábado sin festivos del informe de cumplimiento (`diasDeReparto`).
 *
 * ── El Gantt de un plan semanal ──
 *
 * Una fila por actividad y una celda por día de lunes a sábado (RF-83). Lo programado es la cantidad
 * del día en el plan; lo ejecutado, lo de los partes de ese día para el ítem, y solo hasta hoy (RF-43).
 * Un día pasado con menos de lo programado se marca no cumplido (RF-44). Hoy no se marca todavía:
 * el parte del día puede no estar cerrado.
 *
 * El parte dice el ítem, no el frente de trabajo. Por eso dos actividades del mismo ítem se comparan
 * juntas: lo ejecutado del ítem contra la suma de lo que programaron entre las dos, con una nota en
 * cada una (RF-89, RF-90, D9). Repartirlo entre frentes sería inventar una cifra que el parte no da.
 *
 * Los días que el plan no trabaja dicen «no se trabaja» (RF-85). Si aun así hubo trabajo ahí, o en
 * domingo, se muestra como «fuera del plan» (RF-86); el domingo solo aparece como columna cuando lo hubo.
 * Lo que no es un ítem y los rubros no tienen con qué medirse en el parte: «no se mide» (RF-45).
 *
 * ── Las cinco semanas y el % de cumplimiento ──
 *
 * La vista de «lo que viene» es la semana en curso y las cuatro siguientes (RF-37), las mismas que se
 * pueden planear (`semanasPermitidas`). Cada una muestra su plan aprobado (RF-87); si no lo hay, su
 * borrador marcado «sin aprobar» (RF-40); si tampoco, vacía (RF-41). Un plan anulado ya no rige y no se
 * muestra. Si se aprobó después del lunes, se dice cuándo (RF-88).
 *
 * El % de cumplimiento es el PPC del Last Planner: de las actividades comprometidas, cuántas se
 * cumplieron (RF-46). Solo para un plan aprobado cuya semana ya terminó (RF-50). Se cuenta por ítem,
 * no por fila: dos frentes del mismo ítem son una sola actividad, cumplida si lo ejecutado del ítem en
 * la semana alcanza la suma de sus metas (RF-91, D9). Lo que no es un ítem y los rubros no entran
 * (RF-48), porque el parte no los mide.
 */
import { diasDeReparto, ejecutadoPorDiaYLlave, type ParteMedido } from './cumplimiento-de-obra';
import { sumarDias } from './jornada';
import {
  diasDeLaSemana,
  semanasPermitidas,
  semanaTerminada,
  type ActividadDelPlan,
  type EstadoDePlanSemanal,
  type EstructuraDelPlan,
} from './plan-semanal';
import {
  llaveDeItemPlanificado,
  sumarMeses,
  type ItemDeLaPlanificacion,
  type RubroDeLaPlanificacion,
} from './planificacion';
import { mesesDelPeriodo } from './planificacion-reparto';

export interface FilaDelGanttMensual {
  llave: string;
  item: string;
  descripcion: string;
  unidad: string | null;
  /** Los meses de su barra, `YYYY-MM`. */
  meses: string[];
  /** % de la medida real ejecutado a hoy, con un decimal; `null` sin medida real. */
  avance: number | null;
  /** % de la medida real que debía llevar a hoy, con un decimal; `null` sin medida real. */
  programadoAHoy: number | null;
  atrasado: boolean;
}

export interface CapituloDelGantt {
  nombre: string;
  filas: FilaDelGanttMensual[];
}

export interface RubroDelGantt {
  nombre: string;
  meses: string[];
  /** RF-80: sin mes de inicio no tiene barra. */
  sinMeses: boolean;
}

export interface GanttMensual {
  /** Las columnas: del primer mes con barra al último, sin huecos. */
  meses: string[];
  /** RF-33. */
  mesActual: string;
  capitulos: CapituloDelGantt[];
  rubros: RubroDelGantt[];
}

export interface PedidoDeGanttMensual {
  items: readonly ItemDeLaPlanificacion[];
  rubros: readonly RubroDeLaPlanificacion[];
  partes: readonly ParteMedido[];
  /** `YYYY-MM`. */
  mesesCumplidos: readonly string[];
  /** `YYYY-MM-DD`, fecha de Colombia. */
  hoy: string;
}

const unDecimal = (n: number) => Math.round(n * 10) / 10;

/** RF-30: los meses de la barra. Una versión sin mes de inicio (043) usa los meses con algo programado. */
function mesesDeLaBarra(item: ItemDeLaPlanificacion): string[] {
  const delPeriodo = mesesDelPeriodo({ mesInicio: item.mesInicio, tiempoEjecucion: item.tiempoEjecucion });
  if (delPeriodo.length > 0) return delPeriodo;
  return item.programacion.filter((p) => p.valor > 0 || (p.cantidad ?? 0) > 0).map((p) => p.mes).sort();
}

/** La cantidad programada a hoy: los meses anteriores enteros y lo que va del mes en curso. */
function programadoHastaHoy(item: ItemDeLaPlanificacion, hoy: string): number {
  const mesActual = hoy.slice(0, 7);
  let suma = 0;
  for (const { mes, cantidad } of item.programacion) {
    if (cantidad === null || mes > mesActual) continue;
    if (mes < mesActual) {
      suma += cantidad;
      continue;
    }
    const dias = diasDeReparto(mes);
    if (dias.length > 0) suma += (cantidad * dias.filter((d) => d <= hoy).length) / dias.length;
  }
  return suma;
}

/** RF-28 a RF-34, RF-77 a RF-80, RF-97: el Gantt mensual de una versión de la planificación. */
export function ganttMensual(pedido: PedidoDeGanttMensual): GanttMensual {
  const { hoy, mesesCumplidos } = pedido;
  const marcado = (fecha: string) => mesesCumplidos.includes(fecha.slice(0, 7));

  // Lo ejecutado por ítem hasta hoy, sin los días de los meses marcados.
  const ejecutado = new Map<string, number>();
  for (const [fecha, delDia] of ejecutadoPorDiaYLlave(pedido.partes)) {
    if (fecha > hoy || marcado(fecha)) continue;
    for (const [llave, cantidad] of delDia) ejecutado.set(llave, (ejecutado.get(llave) ?? 0) + cantidad);
  }

  const capitulos: CapituloDelGantt[] = [];
  const todosLosMeses: string[] = [];
  for (const item of pedido.items) {
    const llave = llaveDeItemPlanificado(item);
    const meses = mesesDeLaBarra(item);
    todosLosMeses.push(...meses);
    const marcadoDelItem = item.programacion.filter((p) => mesesCumplidos.includes(p.mes)).reduce((s, p) => s + (p.cantidad ?? 0), 0);
    const medida = item.medidaReal !== null && item.medidaReal > 0 ? item.medidaReal : null;
    const avance = medida === null ? null : unDecimal((((ejecutado.get(llave) ?? 0) + marcadoDelItem) / medida) * 100);
    const programadoAHoy = medida === null ? null : unDecimal((programadoHastaHoy(item, hoy) / medida) * 100);
    const nombre = item.delPresupuesto?.capitulo ?? item.capitulo;
    let capitulo = capitulos.find((c) => c.nombre === nombre);
    if (!capitulo) {
      capitulo = { nombre, filas: [] };
      capitulos.push(capitulo);
    }
    capitulo.filas.push({
      llave,
      item: item.delPresupuesto?.item ?? item.item,
      descripcion: item.descripcion,
      unidad: item.unidad,
      meses,
      avance,
      programadoAHoy,
      atrasado: avance !== null && programadoAHoy !== null && unDecimal(programadoAHoy - avance) >= 5,
    });
  }

  const rubros = pedido.rubros.map((rubro): RubroDelGantt => {
    const meses = mesesDelPeriodo({ mesInicio: rubro.mesInicio ?? null, tiempoEjecucion: rubro.tiempoEjecucion ?? null });
    todosLosMeses.push(...meses);
    return { nombre: rubro.nombre, meses, sinMeses: meses.length === 0 };
  });

  const ordenados = [...new Set(todosLosMeses)].sort();
  const meses: string[] = [];
  if (ordenados.length > 0) {
    for (let mes = ordenados[0]; mes <= ordenados[ordenados.length - 1]; mes = sumarMeses(mes, 1)) meses.push(mes);
  }
  return { meses, mesActual: hoy.slice(0, 7), capitulos, rubros };
}

export interface CeldaDelGanttSemanal {
  fecha: string;
  /** La cantidad del día en el plan; `null` si ese día no se trabaja. */
  programado: number | null;
  /** Lo de los partes ese día para el ítem; `null` después de hoy o si la actividad no se mide. */
  ejecutado: number | null;
  noSeTrabaja: boolean;
  noCumplida: boolean;
  fueraDelPlan: boolean;
}

/**
 * De una actividad, solo lo que el Gantt dibuja. Se arma campo por campo: la actividad del plan trae
 * el valor de un rubro en pesos, y el Gantt no lleva plata para nadie (RF-17). Si mañana la actividad
 * gana un campo con plata, aquí no entra por omisión.
 */
export interface ActividadEnElGantt {
  tipo: ActividadDelPlan['tipo'];
  frenteDeTrabajo: string;
  item: string;
  descripcion: string;
  unidad: string;
  metaSemana: number | null;
}

export interface FilaDelGanttSemanal {
  actividad: ActividadEnElGantt;
  /** RF-90: comparte ítem con otra actividad del plan; lo ejecutado es de todos sus frentes. */
  compartido: boolean;
  /** RF-45: no es un ítem (o es un rubro) y no tiene con qué medirse en el parte. */
  noSeMide: boolean;
  celdas: CeldaDelGanttSemanal[];
}

export interface GanttDeUnPlan {
  semana: string;
  dias: { fecha: string; marcado: boolean }[];
  filas: FilaDelGanttSemanal[];
}

export interface PedidoDeGanttDelPlan {
  /** El lunes de la semana. */
  semana: string;
  estructura: Pick<EstructuraDelPlan, 'dias' | 'actividades'>;
  /** Los partes de la obra; aquí se usan solo los de la semana hasta hoy. */
  partes: readonly ParteMedido[];
  hoy: string;
}

/** La llave por la que se mide una actividad, o `null` si no se mide (RF-45). */
function llaveQueSeMide(actividad: ActividadDelPlan): string | null {
  return actividad.tipo === 'item' && actividad.llave ? actividad.llave : null;
}

/** RF-43 a RF-45, RF-83 a RF-86, RF-89, RF-90: el Gantt de un plan semanal, día por día. */
export function ganttDelPlan(pedido: PedidoDeGanttDelPlan): GanttDeUnPlan {
  const { semana, estructura, hoy } = pedido;
  const domingo = sumarDias(semana, 6);
  const marcados = new Set(estructura.dias);
  const ejecutado = ejecutadoPorDiaYLlave(pedido.partes.filter((p) => p.fecha >= semana && p.fecha <= domingo && p.fecha <= hoy));

  // RF-89: cuántas actividades miden cada ítem, y cuánto programan entre todas cada día.
  const porLlave = new Map<string, ActividadDelPlan[]>();
  for (const actividad of estructura.actividades) {
    const llave = llaveQueSeMide(actividad);
    if (llave) porLlave.set(llave, [...(porLlave.get(llave) ?? []), actividad]);
  }
  const programadoDelGrupo = (llave: string, fecha: string) =>
    (porLlave.get(llave) ?? []).reduce((suma, a) => suma + (a.cantidades[fecha] ?? 0), 0);

  // RF-86: el domingo solo es columna si se trabajó en un ítem del plan.
  const huboDomingo = [...(ejecutado.get(domingo)?.keys() ?? [])].some((llave) => porLlave.has(llave));
  const fechas = [...diasDeLaSemana(semana), ...(huboDomingo ? [domingo] : [])];

  const filas = estructura.actividades.map((actividad): FilaDelGanttSemanal => {
    const llave = llaveQueSeMide(actividad);
    const celdas = fechas.map((fecha): CeldaDelGanttSemanal => {
      const marcado = marcados.has(fecha);
      const delDia = llave && fecha <= hoy ? (ejecutado.get(fecha)?.get(llave) ?? 0) : null;
      const programado = marcado ? (actividad.cantidades[fecha] ?? 0) : null;
      const fueraDelPlan = !marcado && delDia !== null && delDia > 0;
      const comparado = llave ? programadoDelGrupo(llave, fecha) : 0;
      return {
        fecha,
        programado,
        ejecutado: delDia,
        noSeTrabaja: !marcado && !fueraDelPlan,
        noCumplida: marcado && fecha < hoy && delDia !== null && delDia < comparado,
        fueraDelPlan,
      };
    });
    return {
      actividad: {
        tipo: actividad.tipo,
        frenteDeTrabajo: actividad.frenteDeTrabajo,
        item: actividad.item,
        descripcion: actividad.descripcion,
        unidad: actividad.unidad,
        metaSemana: actividad.metaSemana,
      },
      compartido: llave !== null && (porLlave.get(llave)?.length ?? 0) > 1,
      noSeMide: llave === null,
      celdas,
    };
  });

  return { semana, dias: fechas.map((fecha) => ({ fecha, marcado: marcados.has(fecha) })), filas };
}

/** Un plan semanal como lo necesitan las cinco semanas y el % de cumplimiento. */
export interface PlanDeLaSemana {
  id: string;
  /** El lunes de su semana. */
  semana: string;
  estado: EstadoDePlanSemanal;
  /** El día en que se aprobó (fecha de Colombia); `null` si nunca se aprobó. */
  rigeDesde: string | null;
  estructura: Pick<EstructuraDelPlan, 'dias' | 'actividades'>;
}

export interface CumplimientoDelPlan {
  cumplidas: number;
  total: number;
  /** Entero. */
  porcentaje: number;
}

export interface SemanaDelGantt {
  semana: string;
  plan: { id: string; estado: EstadoDePlanSemanal; aprobadoTarde: string | null } | null;
  /** RF-40: el plan de la semana es un borrador. */
  sinAprobar: boolean;
  gantt: GanttDeUnPlan | null;
  cumplimiento: CumplimientoDelPlan | null;
}

/** Lo que se tolera por redondeo al comparar lo ejecutado con la meta (tres decimales, como el plan). */
const TOLERANCIA_DE_LA_META = 0.0005;

/** RF-46 a RF-50, RF-91: el % de actividades cumplidas, o `null` si no corresponde. */
export function cumplimientoDelPlan(plan: PlanDeLaSemana, partes: readonly ParteMedido[], hoy: string): CumplimientoDelPlan | null {
  if (plan.estado !== 'vigente' || !semanaTerminada(plan.semana, hoy)) return null;
  const metas = new Map<string, number>();
  for (const actividad of plan.estructura.actividades) {
    const llave = llaveQueSeMide(actividad);
    if (llave) metas.set(llave, (metas.get(llave) ?? 0) + (actividad.metaSemana ?? 0));
  }
  // Un ítem sin meta no es un compromiso que se pueda cumplir o no.
  const comprometidas = [...metas].filter(([, meta]) => meta > 0);
  if (comprometidas.length === 0) return null;

  const domingo = sumarDias(plan.semana, 6);
  const ejecutado = new Map<string, number>();
  for (const [fecha, delDia] of ejecutadoPorDiaYLlave(partes)) {
    if (fecha < plan.semana || fecha > domingo) continue;
    for (const [llave, cantidad] of delDia) ejecutado.set(llave, (ejecutado.get(llave) ?? 0) + cantidad);
  }
  const cumplidas = comprometidas.filter(([llave, meta]) => (ejecutado.get(llave) ?? 0) >= meta - TOLERANCIA_DE_LA_META).length;
  return { cumplidas, total: comprometidas.length, porcentaje: Math.round((cumplidas / comprometidas.length) * 100) };
}

/** Una semana con su plan: el Gantt del plan, si se aprobó tarde y su % (RF-81, RF-88). */
export function semanaDelGantt(plan: PlanDeLaSemana, partes: readonly ParteMedido[], hoy: string): SemanaDelGantt {
  return {
    semana: plan.semana,
    plan: {
      id: plan.id,
      estado: plan.estado,
      aprobadoTarde: plan.rigeDesde !== null && plan.rigeDesde > plan.semana ? plan.rigeDesde : null,
    },
    sinAprobar: plan.estado === 'borrador',
    gantt: ganttDelPlan({ semana: plan.semana, estructura: plan.estructura, partes, hoy }),
    cumplimiento: cumplimientoDelPlan(plan, partes, hoy),
  };
}

/** RF-37, RF-40, RF-41, RF-87: la semana en curso y las cuatro siguientes, cada una con lo que le toca. */
export function cincoSemanas(planes: readonly PlanDeLaSemana[], partes: readonly ParteMedido[], hoy: string): SemanaDelGantt[] {
  return semanasPermitidas(hoy).map((semana): SemanaDelGantt => {
    const deLaSemana = planes.filter((p) => p.semana === semana);
    const plan = deLaSemana.find((p) => p.estado === 'vigente') ?? deLaSemana.find((p) => p.estado === 'borrador');
    if (!plan) return { semana, plan: null, sinAprobar: false, gantt: null, cumplimiento: null };
    return semanaDelGantt(plan, partes, hoy);
  });
}
