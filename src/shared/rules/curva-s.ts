/**
 * La curva S de una obra (spec 055): lo programado acumulado contra lo ejecutado acumulado, en pesos a
 * precio contractual y en %. Reglas puras: sin I/O, como todo `shared/rules`.
 *
 * ── Por qué no se arma con el informe de cumplimiento ──
 *
 * La curva es la obra entera, día por día; el informe es un periodo. Pedirle al informe 24 meses o 104
 * semanas sería recorrer todos los partes en cada llamada. Pero tampoco se copia su cuenta: se usan las
 * mismas piezas —`versionQueRige`, `planQueRige`, `diasDeReparto`, `esDiaDeReparto`,
 * `ejecutadoPorDiaYLlave`— para que la curva y el informe no puedan decir dos cosas distintas del mismo
 * día (principio 3).
 *
 * ── Dos líneas programadas ──
 *
 * La **programada** está «cosida» (RF-66, D7): cada día con la versión que regía ese día, y de ahí en
 * adelante con la vigente, que es lo que `versionQueRige` ya devuelve para los días futuros. Así una v2
 * que reescribe meses pasados no cambia lo que la curva dijo de ellos, igual que no cambia el informe.
 * Si rige un plan semanal aprobado, su meta del día manda (RF-19), en la curva mensual y en la semanal:
 * es una sola serie, para que el selector no parezca cambiar la obra.
 *
 * La **línea base** es la primera versión aprobada que no se anuló (RF-11, D5), entera y sin planes
 * semanales (RF-20): es el compromiso original, y contra ella se ve cuánto se ha corrido la obra.
 *
 * ── Pesos a precio contractual ──
 *
 * Cada ítem pesa por lo que vale (RF-1, D1): cantidad × precio contractual de la versión que se usa ese
 * día. Un ítem sin precio contractual, o en cero, no pesa: no suma en ninguna línea, y se avisa cuántos
 * hay (RF-94).
 *
 * ── Lo ejecutado ──
 *
 * Sale solo de los partes de obra, con `ejecutadoPorDiaYLlave` (sin anulados, RF-55), y cada día vale
 * con el precio de la versión que regía ese día (RF-61, D8): una v2 con otro precio no revalora lo ya
 * hecho, igual que «A cobrar» en el informe. Lo de un ítem que no estaba en esa versión no suma y se
 * cuenta aparte (RF-64, RF-7). Los partes abiertos cuentan, con aviso (RF-56).
 *
 * Un mes marcado como cumplido al aprobar la primera planificación (043/RF-121) cuenta como ejecutado
 * lo que tenía programado, y sus partes no se suman encima (RF-95, D14): la obra empezó antes de usar
 * Kontrola y esos meses no tienen partes, así que sin esto la curva mostraría un atraso que no existe.
 *
 * ── El % y la diferencia ──
 *
 * Las tres líneas van en % sobre un mismo total, el de la vigente (RF-62, D11): con la misma vara se ve
 * si la obra creció (la base termina por debajo de 100) o se redujo (por encima). La diferencia de hoy
 * es el ejecutado menos el programado, en puntos (RF-71); su estado tiene cortes en 5 y 15 puntos de
 * atraso (RF-72 a RF-74, D13). Se escribe aquí una vez para que la pantalla y el Excel digan lo mismo.
 *
 * ── Sin plata no es plata oculta ──
 *
 * `curvaSinPlata` arma otro objeto campo por campo, como `sinPlata` del informe: si mañana la curva gana
 * un campo con pesos, al Residente no le llega por omisión (RF-17, RF-67).
 */
import {
  diasDeReparto,
  ejecutadoPorDiaYLlave,
  esDiaDeReparto,
  versionQueRige,
  type ParteMedido,
  type PlanSemanalParaMedir,
  type VersionMedible,
} from './cumplimiento-de-obra';
import { diasDe, periodoDe, periodoVecino } from './periodos';
import type { EstadoDePlanificacion } from './planificacion';
import { planQueRige } from './plan-semanal';

/** Una versión que alguna vez se aprobó, con su estado: el estado decide cuál es la vigente y cuál la base. */
export interface VersionDeLaCurva extends VersionMedible {
  estado: EstadoDePlanificacion;
}

export interface LineasDeLaCurva {
  vigente: VersionDeLaCurva;
  /** RF-11: la primera aprobada que no está anulada. */
  base: VersionDeLaCurva;
  /** RF-12: la base es la misma vigente, y se dibuja una sola línea programada. */
  mismaLinea: boolean;
}

/** Un tramo de días, `YYYY-MM-DD`, ambos incluidos. */
export interface EjeDeLaCurva {
  desde: string;
  hasta: string;
}

/** RF-11, RF-12, RF-57: la vigente y la línea base; `null` si la obra no tiene planificación vigente. */
export function lineasDeLaCurva(versiones: readonly VersionDeLaCurva[]): LineasDeLaCurva | null {
  const vigente = versiones.find((v) => v.estado === 'vigente');
  if (!vigente) return null;
  const base =
    [...versiones]
      .filter((v) => v.estado !== 'anulada')
      .sort((a, b) => a.rigeDesde.localeCompare(b.rigeDesde) || a.numeroVersion - b.numeroVersion)[0] ?? vigente;
  return { vigente, base, mismaLinea: base.id === vigente.id };
}

/** Los meses `YYYY-MM` en que una versión tiene algo programado, en orden. */
function mesesConProgramado(version: VersionMedible): string[] {
  const meses = new Set<string>();
  for (const delItem of version.cantidades.values()) for (const mes of delItem.keys()) meses.add(mes);
  return [...meses].sort();
}

/**
 * RF-65, RF-76: del primer día del primer mes con programado de la base o de la vigente, al último día
 * del último; o hasta hoy, si la obra ya pasó de ese mes.
 */
export function ejeDeLaCurva(lineas: LineasDeLaCurva, hoy: string): EjeDeLaCurva {
  const meses = [...new Set([...mesesConProgramado(lineas.base), ...mesesConProgramado(lineas.vigente)])].sort();
  if (meses.length === 0) return { desde: hoy, hasta: hoy };
  const desde = `${meses[0]}-01`;
  const fin = periodoDe('mes', `${meses[meses.length - 1]}-01`).hasta;
  return { desde, hasta: hoy > fin ? hoy : fin };
}

/** El precio contractual con que pesa un ítem en una versión, o `null` si no pesa (RF-1, RF-94). */
function precioQuePesa(version: VersionMedible, llave: string): number | null {
  const contractual = version.precios.get(llave)?.contractual ?? null;
  return contractual !== null && contractual > 0 ? contractual : null;
}

/**
 * Los pesos de un día de reparto con el reparto del mes de una versión: lo de cada ítem en el mes entre
 * los días de reparto del mes (RF-70), por su precio. Se guarda por versión y mes, porque se repite en
 * cada día del mes.
 */
function repartoDelDia(version: VersionMedible, dia: string, memoria: Map<string, number>): number {
  if (!esDiaDeReparto(dia)) return 0;
  const mes = dia.slice(0, 7);
  const clave = `${version.id}|${mes}`;
  const guardado = memoria.get(clave);
  if (guardado !== undefined) return guardado;
  let pesosDelMes = 0;
  for (const [llave, delItem] of version.cantidades) {
    const cantidad = delItem.get(mes);
    const precio = precioQuePesa(version, llave);
    if (cantidad !== undefined && precio !== null) pesosDelMes += cantidad * precio;
  }
  const delDia = pesosDelMes / diasDeReparto(mes).length;
  memoria.set(clave, delDia);
  return delDia;
}

/**
 * RF-66, RF-19, RF-70: la línea programada, día por día, en pesos. Cada día con la versión que regía; si
 * rige un plan semanal aprobado, con su meta del día, y un ítem que el plan no pide ese día no tiene
 * programado, igual que en la meta del informe.
 */
export function programadoCosido(
  eje: EjeDeLaCurva,
  versiones: readonly VersionMedible[],
  planes: readonly PlanSemanalParaMedir[],
): Map<string, number> {
  const memoria = new Map<string, number>();
  const serie = new Map<string, number>();
  for (const dia of diasDe(eje)) {
    const version = versionQueRige(dia, versiones);
    if (!version) {
      serie.set(dia, 0);
      continue;
    }
    const plan = planes.length > 0 ? planQueRige(dia, planes) : null;
    if (!plan) {
      serie.set(dia, repartoDelDia(version, dia, memoria));
      continue;
    }
    let pesos = 0;
    for (const [llave, cantidad] of plan.metasPorDia.get(dia) ?? []) {
      const precio = precioQuePesa(version, llave);
      if (precio !== null) pesos += cantidad * precio;
    }
    serie.set(dia, pesos);
  }
  return serie;
}

/** RF-10, RF-20: la línea base, día por día, en pesos: su reparto del mes, sin planes semanales. */
export function programadoDeLaBase(eje: EjeDeLaCurva, base: VersionMedible): Map<string, number> {
  const memoria = new Map<string, number>();
  return new Map(diasDe(eje).map((dia) => [dia, repartoDelDia(base, dia, memoria)]));
}

/** RF-94: cuántos ítems de una versión no pesan en el avance, porque no tienen precio contractual o es cero. */
export function itemsSinPeso(version: VersionMedible): number {
  return [...version.precios.keys()].filter((llave) => precioQuePesa(version, llave) === null).length;
}

export interface PedidoDeEjecutado {
  eje: EjeDeLaCurva;
  /** `YYYY-MM-DD`, fecha de Colombia. */
  hoy: string;
  versiones: readonly VersionMedible[];
  partes: readonly ParteMedido[];
  /** `YYYY-MM`: los meses marcados como cumplidos al aprobar la primera planificación. */
  mesesCumplidos: readonly string[];
  /** La línea programada día por día (`programadoCosido`): lo que vale cada día de un mes marcado. */
  programado: ReadonlyMap<string, number>;
}

export interface EjecutadoDeLaCurva {
  /** `fecha → pesos`, solo los días del eje hasta hoy. */
  serie: Map<string, number>;
  /** RF-7: cuántos ítems distintos se ejecutaron sin estar en la versión de su día. */
  fuera: number;
  /** RF-96: los meses del eje, hasta hoy, que se contaron con lo programado. */
  mesesContados: string[];
  /** RF-56: cuántos días del eje, hasta hoy, tienen un parte abierto. */
  diasAbiertos: number;
}

/**
 * RF-61, RF-64, RF-7, RF-55, RF-56, RF-95, RF-96: lo ejecutado de la obra, día por día, en pesos a
 * precio contractual. Un parte anterior al eje suma en su primer día: lo hecho antes de que empiece lo
 * programado sigue siendo avance.
 */
export function ejecutadoDeLaCurva(pedido: PedidoDeEjecutado): EjecutadoDeLaCurva {
  const { eje, hoy, versiones, mesesCumplidos, programado } = pedido;
  const hasta = hoy < eje.hasta ? hoy : eje.hasta;
  const dias = eje.desde <= hasta ? diasDe({ desde: eje.desde, hasta }) : [];
  const serie = new Map(dias.map((dia) => [dia, 0]));
  const marcado = (dia: string) => mesesCumplidos.includes(dia.slice(0, 7));

  const fuera = new Set<string>();
  for (const [fecha, delDia] of ejecutadoPorDiaYLlave(pedido.partes)) {
    if (fecha > hasta || marcado(fecha)) continue;
    const dia = fecha < eje.desde ? eje.desde : fecha;
    if (!serie.has(dia)) continue;
    const version = versionQueRige(fecha, versiones);
    for (const [llave, cantidad] of delDia) {
      if (!version || !version.precios.has(llave)) {
        fuera.add(llave);
        continue;
      }
      const precio = precioQuePesa(version, llave);
      if (precio !== null) serie.set(dia, (serie.get(dia) ?? 0) + cantidad * precio);
    }
  }

  const mesesContados = new Set<string>();
  for (const dia of dias) {
    if (!marcado(dia)) continue;
    serie.set(dia, programado.get(dia) ?? 0);
    mesesContados.add(dia.slice(0, 7));
  }

  const abiertos = new Set(
    pedido.partes.filter((p) => !p.anulado && !p.cerrado && serie.has(p.fecha) && !marcado(p.fecha)).map((p) => p.fecha),
  );
  return { serie, fuera: fuera.size, mesesContados: [...mesesContados].sort(), diasAbiertos: abiertos.size };
}

export interface ValorDeLaCurva {
  pesos: number;
  /** Sobre el total de la vigente, con dos decimales (RF-62). */
  porcentaje: number;
}

export interface PuntoDeLaCurva {
  /** El primer día del periodo: el 1 del mes, o el lunes de la semana. */
  periodo: string;
  /** El último día del periodo, incluido. */
  hasta: string;
  programado: ValorDeLaCurva;
  /** `null` si la base es la misma vigente (RF-12). */
  base: ValorDeLaCurva | null;
  /** `null` en los periodos que empiezan después de hoy. En el de hoy, lo acumulado hasta hoy. */
  ejecutado: ValorDeLaCurva | null;
}

export type EstadoDeLaObra = 'al_dia' | 'alerta' | 'critico';

export interface HoyEnLaCurva {
  fecha: string;
  programado: ValorDeLaCurva;
  ejecutado: ValorDeLaCurva;
  /** Ejecutado menos programado, en puntos de %, con un decimal (RF-71). Negativo es atraso. */
  diferencia: number;
  estado: EstadoDeLaObra;
}

export interface AvisosDeLaCurva {
  fuera: number;
  sinPeso: number;
  mesesContados: string[];
  diasAbiertos: number;
}

export interface CurvaDeLaObra {
  sinPlanificacion: false;
  tipo: 'mes' | 'semana';
  mismaLinea: boolean;
  /** El valor a precio contractual de la vigente: el 100 % (RF-62). */
  total: number;
  puntos: PuntoDeLaCurva[];
  hoy: HoyEnLaCurva;
  avisos: AvisosDeLaCurva;
}

export interface SinPlanificacionEnLaCurva {
  sinPlanificacion: true;
  tipo: 'mes' | 'semana';
}

export type RespuestaDeLaCurva = CurvaDeLaObra | SinPlanificacionEnLaCurva;

export interface PedidoDeCurva {
  tipo: 'mes' | 'semana';
  hoy: string;
  versiones: readonly VersionDeLaCurva[];
  /** Los planes semanales que alguna vez se aprobaron (vigentes y anulados), como en el informe. */
  planes: readonly PlanSemanalParaMedir[];
  partes: readonly ParteMedido[];
  mesesCumplidos: readonly string[];
}

/** RF-72 a RF-74: el estado según los puntos de atraso. Un adelanto es «al día». */
export function estadoDeLaObra(diferencia: number): EstadoDeLaObra {
  const atraso = -diferencia;
  if (atraso < 5) return 'al_dia';
  return atraso <= 15 ? 'alerta' : 'critico';
}

/** RF-62: lo que vale la vigente entera, a precio contractual. */
function totalDeLaVersion(version: VersionMedible): number {
  let total = 0;
  for (const [llave, delItem] of version.cantidades) {
    const precio = precioQuePesa(version, llave);
    if (precio === null) continue;
    for (const cantidad of delItem.values()) total += cantidad * precio;
  }
  return total;
}

const dosDecimales = (n: number) => Math.round(n * 100) / 100;

/** `dia → acumulado hasta ese día, incluido`, recorriendo la serie una sola vez en orden. */
function acumuladoPorDia(serie: ReadonlyMap<string, number>): Map<string, number> {
  const acumulado = new Map<string, number>();
  let suma = 0;
  for (const [dia, pesos] of [...serie].sort(([a], [b]) => a.localeCompare(b))) {
    suma += pesos;
    acumulado.set(dia, suma);
  }
  return acumulado;
}

/** Lo acumulado hasta `dia`: el del último día de la serie que no lo pasa, o 0 si no hay ninguno. */
function hastaElDia(acumulado: ReadonlyMap<string, number>, dias: readonly string[], dia: string): number {
  let valor = 0;
  for (const d of dias) {
    if (d > dia) break;
    valor = acumulado.get(d) ?? valor;
  }
  return valor;
}

/**
 * La curva S de la obra (RF-8 a RF-25, RF-61 a RF-67, RF-71 a RF-76, RF-94 a RF-96): sus puntos por mes o
 * por semana, lo de hoy y los avisos. La misma serie diaria da los dos tipos de punto.
 */
export function curvaDeLaObra(pedido: PedidoDeCurva): RespuestaDeLaCurva {
  const { tipo, hoy, versiones } = pedido;
  const lineas = lineasDeLaCurva(versiones);
  if (!lineas) return { sinPlanificacion: true, tipo };

  const eje = ejeDeLaCurva(lineas, hoy);
  const programado = programadoCosido(eje, versiones, pedido.planes);
  const base = programadoDeLaBase(eje, lineas.base);
  const ejecutado = ejecutadoDeLaCurva({ eje, hoy, versiones, partes: pedido.partes, mesesCumplidos: pedido.mesesCumplidos, programado });

  const total = totalDeLaVersion(lineas.vigente);
  const valor = (pesos: number): ValorDeLaCurva => ({
    pesos: Math.round(pesos),
    porcentaje: total > 0 ? dosDecimales((pesos / total) * 100) : 0,
  });
  const dias = diasDe(eje);
  const acumProgramado = acumuladoPorDia(programado);
  const acumBase = acumuladoPorDia(base);
  const acumEjecutado = acumuladoPorDia(ejecutado.serie);

  const puntos: PuntoDeLaCurva[] = [];
  for (let periodo = periodoDe(tipo, eje.desde); periodo.desde <= eje.hasta; periodo = periodoVecino(periodo, 1)) {
    puntos.push({
      periodo: periodo.desde,
      hasta: periodo.hasta,
      programado: valor(hastaElDia(acumProgramado, dias, periodo.hasta)),
      base: lineas.mismaLinea ? null : valor(hastaElDia(acumBase, dias, periodo.hasta)),
      ejecutado: periodo.desde > hoy ? null : valor(hastaElDia(acumEjecutado, dias, periodo.hasta)),
    });
  }

  const programadoHoy = valor(hastaElDia(acumProgramado, dias, hoy));
  const ejecutadoHoy = valor(hastaElDia(acumEjecutado, dias, hoy));
  const diferencia = total > 0 ? Math.round(((ejecutadoHoy.pesos - programadoHoy.pesos) / total) * 1000) / 10 : 0;
  return {
    sinPlanificacion: false,
    tipo,
    mismaLinea: lineas.mismaLinea,
    total: Math.round(total),
    puntos,
    hoy: { fecha: hoy, programado: programadoHoy, ejecutado: ejecutadoHoy, diferencia, estado: estadoDeLaObra(diferencia) },
    avisos: {
      fuera: ejecutado.fuera,
      sinPeso: itemsSinPeso(lineas.vigente),
      mesesContados: ejecutado.mesesContados,
      diasAbiertos: ejecutado.diasAbiertos,
    },
  };
}

/** Lo que ve el Residente: solo el % de la línea programada y del ejecutado (RF-17, RF-67). */
export interface CurvaEnPorcentaje {
  sinPlanificacion: false;
  tipo: 'mes' | 'semana';
  puntos: { periodo: string; hasta: string; programado: { porcentaje: number }; ejecutado: { porcentaje: number } | null }[];
  hoy: { fecha: string; programado: { porcentaje: number }; ejecutado: { porcentaje: number }; diferencia: number; estado: EstadoDeLaObra };
  avisos: AvisosDeLaCurva;
}

export type RespuestaDeLaCurvaEnPorcentaje = CurvaEnPorcentaje | SinPlanificacionEnLaCurva;

/** RF-17, RF-67: la curva del Residente, armada campo por campo. */
export function curvaSinPlata(curva: RespuestaDeLaCurva): RespuestaDeLaCurvaEnPorcentaje {
  if (curva.sinPlanificacion) return { sinPlanificacion: true, tipo: curva.tipo };
  return {
    sinPlanificacion: false,
    tipo: curva.tipo,
    puntos: curva.puntos.map((p) => ({
      periodo: p.periodo,
      hasta: p.hasta,
      programado: { porcentaje: p.programado.porcentaje },
      ejecutado: p.ejecutado ? { porcentaje: p.ejecutado.porcentaje } : null,
    })),
    hoy: {
      fecha: curva.hoy.fecha,
      programado: { porcentaje: curva.hoy.programado.porcentaje },
      ejecutado: { porcentaje: curva.hoy.ejecutado.porcentaje },
      diferencia: curva.hoy.diferencia,
      estado: curva.hoy.estado,
    },
    avisos: {
      fuera: curva.avisos.fuera,
      sinPeso: curva.avisos.sinPeso,
      mesesContados: [...curva.avisos.mesesContados],
      diasAbiertos: curva.avisos.diasAbiertos,
    },
  };
}
