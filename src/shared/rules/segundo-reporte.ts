/**
 * El segundo reporte diario de una obra con la misma fecha (spec 061).
 *
 * Hasta la 061 reemplazaba las máquinas, el personal y el clima del primero, y a veces era el
 * de otro día con el título sin actualizar: se perdía un día de trabajo sin que nadie lo
 * notara. Ahora queda entero por revisar hasta que una persona diga qué es.
 *
 * Aquí van las reglas, puras. Buscar el primero y escribir lo decidido es del servidor.
 */
import { CLAVE_OTRA_ACTIVIDAD } from '@/shared/catalogos/presupuesto';

import { mismoVale } from './cantera';
import { erroresDeFranjas } from './horas';
import { diaCorto, esFechaReal } from './jornada';
import { claveDelCorrectivo } from './mantenimiento';
import type { RenglonDelDiaSinConfirmar, SinConfirmarDelDia } from './por-confirmar';
import { normalizar } from './texto';
import type { ReporteDelDia } from './whatsapp';
import { viajeRepetido } from './whatsapp-automatico';

/** Las categorías de un reporte de la jornada. Un incidente o un vale no lo son. */
export const CATEGORIAS_DE_REPORTE: readonly string[] = ['reporte_diario', 'reporte_actividades'];

/** Cuántas de las cuatro secciones hacen falta para ser un reporte diario (D13). */
const SECCIONES_MINIMAS = 2;

/**
 * ¿Es un reporte diario? (D13). La categoría sola no alcanza: la IA también clasifica así las
 * fotos y los mensajes cortos. El 8-oct llegó uno con una sola máquina y una hora después el
 * completo; si el primero contara, el completo habría quedado por revisar.
 */
export function esReporteDiario(categoria: string | null | undefined, reporte: ReporteDelDia): boolean {
  if (!categoria || !CATEGORIAS_DE_REPORTE.includes(categoria)) return false;
  const secciones = [reporte.clima, reporte.maquinaria, reporte.personal, reporte.actividades];
  return secciones.filter((s) => s.length > 0).length >= SECCIONES_MINIMAS;
}

/**
 * Un valor como se compara: el texto sin mayúsculas, tildes ni espacios de sobra, y sin los
 * campos vacíos, porque un campo que no vino y uno en `null` dicen lo mismo.
 */
function comparable(valor: unknown): unknown {
  if (typeof valor === 'string') return normalizar(valor).replace(/\s+/g, ' ');
  if (Array.isArray(valor)) return valor.map(comparable);
  if (typeof valor !== 'object' || valor === null) return valor;
  return Object.entries(valor)
    .map(([campo, v]) => [campo, comparable(v)] as const)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .sort(([a], [b]) => (a < b ? -1 : 1));
}

/** Una sección sin importar el orden de sus renglones. Uno repetido sí cuenta dos veces. */
function seccionComparable(renglones: readonly unknown[] | undefined): string[] {
  return (renglones ?? []).map((r) => JSON.stringify(comparable(r))).sort();
}

/**
 * ¿Los dos reportes dicen lo mismo? (RF-61). Pasa cuando reenvían el mensaje: no hay nada que
 * revisar. La fecha no se mira, porque quien llama ya sabe que son del mismo día.
 *
 * Los dos tienen que venir **recién leídos de la IA** y con los mismos catálogos. El que ya se
 * guardó trae lecturas iniciales, horas y personas que puso el sistema, y nunca sería igual al
 * que acaba de llegar.
 */
export function mismoReporte(uno: ReporteDelDia, otro: ReporteDelDia): boolean {
  const huella = (r: ReporteDelDia) =>
    JSON.stringify([
      seccionComparable(r.clima),
      seccionComparable(r.actividades),
      seccionComparable(r.maquinaria),
      seccionComparable(r.personal),
      seccionComparable(r.ensayos),
      seccionComparable(r.viajes),
      seccionComparable(r.almacen),
      seccionComparable(r.mantenimientos),
      comparable(r.notas),
    ]);
  return huella(uno) === huella(otro);
}

/** Otro mensaje de la misma obra y el mismo día, también recién leído de la IA. */
export interface OtroReporte {
  id: string;
  categoria: string | null;
  reporte: ReporteDelDia;
  /**
   * Está en la bitácora del día, o en espera de entrar. Los que no cuentan —un segundo sin decidir, o uno
   * descartado— no son el primero de nadie, pero si llega otro igual tampoco hay nada nuevo que revisar.
   */
  cuenta: boolean;
}

/**
 * Qué es un reporte que llega a un día (RF-1, RF-61): `null` si es el primero o no es un reporte
 * diario; `identico` si dice lo mismo que otro; `segundo` en lo demás. `otros` viene en el orden en
 * que se enviaron. Sin ninguno que cuente no hay segundo: el día está vacío y este lo llena.
 */
export function queReporteEs(
  nuevo: { categoria: string | null; reporte: ReporteDelDia },
  otros: readonly OtroReporte[],
): { tipo: 'segundo' | 'identico'; de: string } | null {
  if (!esReporteDiario(nuevo.categoria, nuevo.reporte)) return null;
  const diarios = otros.filter((o) => esReporteDiario(o.categoria, o.reporte));
  const primero = diarios.find((o) => o.cuenta);
  if (!primero) return null;
  const igual = diarios.find((o) => mismoReporte(nuevo.reporte, o.reporte));
  return igual ? { tipo: 'identico', de: igual.id } : { tipo: 'segundo', de: primero.id };
}

/** Dónde está un mensaje del día, para saber si es su primer reporte. */
export interface LugarDelReporte {
  id: string;
  /** ISO 8601. */
  enviadoEn: string;
  estado: string;
  parteId: string | null;
  segundoDe: string | null;
  decisionesDeSegundo: readonly Pick<DecisionDeSegundo, 'decision'>[] | null;
  /** Llegó con la bitácora cerrada (060/RF-52). */
  enAnexo: boolean;
  /** La del reporte guardado; `null` si nunca se ha leído. */
  fechaGuardada: string | null;
}

/** ¿Lo enviaron antes? El id desempata: con la misma hora, los dos tienen que ver el mismo orden. */
function seEnvioAntes(uno: Pick<LugarDelReporte, 'id' | 'enviadoEn'>, otro: Pick<LugarDelReporte, 'id' | 'enviadoEn'>): boolean {
  const [a, b] = [Date.parse(uno.enviadoEn), Date.parse(otro.enviadoEn)];
  return a === b ? uno.id < otro.id : a < b;
}

/**
 * ¿Ese mensaje puede ser el primer reporte del día frente a otro que se está guardando? Lo es si está en
 * la bitácora vigente o en el anexo. De los que todavía van a entrar:
 *
 *  · el que espera a la bitácora ya llegó antes que uno nuevo. Pero si los dos esperan, porque llegaron
 *    en el mismo instante y ninguno vio al otro, es el que se envió primero (`nuevo.espera`);
 *  · el que vuelve del anexo, al abrirse otra bitácora, cuenta si se envió primero: sin eso el segundo
 *    entraría en su lugar mientras el pulso lo toma.
 *
 * Lo que se quedó en una bitácora anulada no cuenta: no está en el día.
 */
export function puedeSerElPrimero(
  otro: LugarDelReporte,
  nuevo: { id: string; enviadoEn: string; espera: boolean },
  dia: { fecha: string; parteId: string | null },
): boolean {
  const ultima = otro.decisionesDeSegundo?.at(-1)?.decision;
  if (otro.segundoDe !== null || ultima === 'descarta' || ultima === 'identico') return false;
  if (otro.estado === 'en_espera') return !nuevo.espera || seEnvioAntes(otro, nuevo);
  // El que habla de un día posterior queda en el de su envío, y no es el reporte de ese día (060/RF-63).
  const esDeEseDia = otro.fechaGuardada === dia.fecha;
  if (otro.estado === 'pendiente') return esDeEseDia && seEnvioAntes(otro, nuevo);
  if (otro.parteId !== null) return otro.parteId === dia.parteId;
  return otro.enAnexo && esDeEseDia;
}

/** Por qué están por revisar los renglones de un segundo reporte (RF-1). */
export function motivoDelSegundo(fecha: string): string {
  return `Ya había un reporte del ${diaCorto(fecha)}. Falta decidir qué hacer con este.`;
}

/* ── La decisión: qué pasa con cada renglón ────────────────────────────── */

/** Las dos decisiones que mezclan el segundo reporte con su día (RF-15 a RF-19). */
export type DecisionDeMezcla = 'corrige' | 'complementa';

/** Lo que se decide de un segundo reporte entero (RF-9). `identico` lo pone el sistema (RF-61). */
export const DECISIONES_DE_SEGUNDO = ['otro_dia', 'corrige', 'complementa', 'descarta', 'identico'] as const;

/**
 * Una decisión, como queda en la historia del mensaje (RF-24, RF-25). Se guardan todas: un reporte
 * que era de otro día puede resultar segundo también allá.
 */
export interface DecisionDeSegundo {
  decision: (typeof DECISIONES_DE_SEGUNDO)[number];
  /** El mensaje del primer reporte de ese día; en `identico`, el que dice lo mismo. */
  primero: string;
  /** `YYYY-MM-DD`, solo en «es de otro día». */
  dia?: string;
  /** Solo al descartar, que lo exige (RF-20). */
  motivo?: string;
  /** El id de quien decidió. */
  por: string;
  /** ISO 8601. */
  en: string;
}

/**
 * El día al que una persona pasó el reporte (RF-10), o `null` si nadie lo movió. Vale más que el escrito
 * cada vez que se vuelve a leer. Cuenta el último: en el día nuevo también pudo resultar segundo.
 */
export function diaDecidido(decisiones: readonly Pick<DecisionDeSegundo, 'decision' | 'dia'>[] | null): string | null {
  return decisiones?.findLast((d) => d.decision === 'otro_dia')?.dia ?? null;
}

/**
 * Qué se hace con un renglón del segundo reporte:
 *
 *  · `entra`: el día no lo tiene. Sigue el camino de siempre, con sus validaciones (RF-23).
 *  · `reemplaza`: corrige al que dice `sobre`.
 *  · `omite`: ya está igual.
 *  · `por_revisar`: choca con lo que hay, o puede ser más de uno.
 */
export type AccionDelSegundo = 'entra' | 'reemplaza' | 'omite' | 'por_revisar';

type Seccion = 'clima' | 'actividades' | 'maquinaria' | 'personal' | 'ensayos' | 'viajes' | 'almacen' | 'mantenimientos';
type Fila<S extends Seccion> = NonNullable<ReporteDelDia[S]>[number];

/**
 * Lo que el día ya tiene, con la forma de un reporte y el id de cada fila. Sale de la bitácora,
 * Control Cantera, el almacén y Mantenimientos, y no del mensaje del primero: alguien pudo
 * corregirlo a mano.
 */
export type LoQueHay = { [S in Seccion]: (Fila<S> & { id: string })[] } & { notas: string };

export interface RenglonDecidido {
  seccion: Seccion | 'notas';
  /** Su posición en el segundo reporte. */
  renglon: number;
  accion: AccionDelSegundo;
  /** El id de la fila con la que coincide, si es una sola. */
  sobre: string | null;
}

interface ReglaDeSeccion<S extends Seccion> {
  /** ¿Hablan de lo mismo? (RF-68, RF-69). */
  coincide: (nuevo: Fila<S>, hay: Fila<S>) => boolean;
  /** Los datos que, si cambian, lo hacen distinto. */
  datos: (fila: Fila<S>) => object;
  /** Corregir lo cambia. Lo ya registrado en otro módulo no se toca (RF-71, D14). */
  seReemplaza: boolean;
  /**
   * En el día solo cabe uno: una máquina tiene una fila. De un ítem, en cambio, puede haber
   * varios tramos, y uno de más es nuevo.
   */
  unico: boolean;
}

const mismoId = (a: string | null, b: string | null) => a !== null && a === b;
const mismoTexto = (a: unknown, b: unknown) => JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));

const REGLAS: { [S in Seccion]: ReglaDeSeccion<S> } = {
  clima: {
    coincide: (a, b) => erroresDeFranjas([a, b]).some((e) => e.tipo === 'solape'),
    datos: ({ condicion, desde, hasta }) => ({ condicion, desde, hasta }),
    seReemplaza: true,
    unico: true,
  },
  actividades: {
    coincide: (a, b) =>
      mismoId(a.clave, b.clave) &&
      (a.clave === CLAVE_OTRA_ACTIVIDAD
        ? mismoTexto(a.texto || a.descripcion, b.texto || b.descripcion)
        : (a.capituloId ?? null) === (b.capituloId ?? null)),
    datos: ({ cantidad, unidad, descripcion, longitud, ancho, alto }) => ({ cantidad, unidad, descripcion, longitud, ancho, alto }),
    seReemplaza: true,
    unico: false,
  },
  maquinaria: {
    coincide: (a, b) => mismoId(a.vehiculoId, b.vehiculoId),
    datos: ({ operadorId, medidorInicial, medidorFinal, observaciones }) => ({ operadorId, medidorInicial, medidorFinal, observaciones }),
    seReemplaza: true,
    unico: true,
  },
  personal: {
    coincide: (a, b) => mismoId(a.usuarioId, b.usuarioId),
    datos: ({ entrada, salida, horasLaboradas, extraDiurnas, extraNocturnas, novedad, observaciones }) => ({
      entrada, salida, horasLaboradas, extraDiurnas, extraNocturnas, novedad, observaciones,
    }),
    seReemplaza: true,
    unico: true,
  },
  ensayos: {
    coincide: (a, b) => mismoId(a.ensayo, b.ensayo) && mismoTexto(a.ubicacion, b.ubicacion),
    datos: ({ horaInicio, horaFin, responsable, observacion, edadDias, resultado, unidad, cumple }) => ({
      horaInicio, horaFin, responsable, observacion, edadDias, resultado, unidad, cumple,
    }),
    seReemplaza: true,
    unico: true,
  },
  viajes: {
    // Con vale, solo el vale; sin él, la misma volqueta a una hora cercana (024/RF-11 a RF-13).
    coincide: (a, b) => mismoVale(a.vale, b.vale) || viajeRepetido(a, [{ ...b, id: 'uno', anulado: false }]) !== null,
    datos: ({ vehiculoId, materialId, origenId, destino, pr, metros, hora, conductorId, conductorPor }) => ({
      vehiculoId, materialId, origenId, destino, pr, metros, hora,
      // El que supuso el sistema no lo dijo el reporte.
      conductorId: conductorPor === 'escrito' ? conductorId : null,
    }),
    seReemplaza: false,
    unico: true,
  },
  almacen: {
    coincide: (a, b) => a.tipo === b.tipo && mismoId(a.materialId, b.materialId),
    datos: ({ cantidad, responsable, paraQue, observacion }) => ({ cantidad, responsable, paraQue, observacion }),
    seReemplaza: false,
    unico: true,
  },
  mantenimientos: {
    // Dos daños distintos el mismo día son dos correctivos (RF-45).
    coincide: (a, b) =>
      mismoId(a.vehiculoId, b.vehiculoId) &&
      mismoId(a.clase, b.clase) &&
      (a.clase !== 'correctivo' || claveDelCorrectivo(a.descripcion) === claveDelCorrectivo(b.descripcion)),
    datos: ({ clase, lectura, descripcion, resuelto }) => ({
      lectura,
      descripcion: clase === 'correctivo' ? null : descripcion,
      resuelto: resuelto || null,
    }),
    seReemplaza: false,
    unico: true,
  },
};

/** ¿El nuevo dice algo que la fila no dice? Lo que calla no la contradice. */
function diceLoMismo(nuevo: object, hay: object): boolean {
  const suyos = new Map(Object.entries(hay));
  return Object.entries(nuevo).every(
    ([campo, valor]) => valor === null || valor === undefined || valor === '' || mismoTexto(valor, suyos.get(campo)),
  );
}

function decidirSeccion<S extends Seccion>(
  seccion: S,
  decision: DecisionDeMezcla,
  nuevos: readonly Fila<S>[],
  hay: readonly (Fila<S> & { id: string })[],
): RenglonDecidido[] {
  const regla: ReglaDeSeccion<S> = REGLAS[seccion];
  // Primero lo idéntico, cada uno con el suyo: «4 viajes» otra vez son los mismos cuatro, y de lo
  // que queda ya no se duda con cuál coincide.
  const iguales = new Map<number, string>();
  const tomadas = new Set<string>();
  nuevos.forEach((nuevo, i) => {
    const igual = hay.find(
      (h) => !tomadas.has(h.id) && regla.coincide(nuevo, h) && diceLoMismo(regla.datos(nuevo), regla.datos(h)),
    );
    if (!igual) return;
    tomadas.add(igual.id);
    iguales.set(i, igual.id);
  });

  return nuevos.map((nuevo, renglon): RenglonDecidido => {
    const igual = iguales.get(renglon);
    if (igual) return { seccion, renglon, accion: 'omite', sobre: igual };
    const coinciden = hay.filter((h) => (regla.unico || !tomadas.has(h.id)) && regla.coincide(nuevo, h));
    if (coinciden.length === 0) return { seccion, renglon, accion: 'entra', sobre: null };
    const [una] = coinciden;
    // Con varias no se elige (RF-70). Y si otro renglón del reporte confirma esa fila, los dos
    // se contradicen.
    const clara = coinciden.length === 1 && !tomadas.has(una.id);
    const accion = clara && decision === 'corrige' && regla.seReemplaza ? 'reemplaza' : 'por_revisar';
    return { seccion, renglon, accion, sobre: coinciden.length === 1 ? una.id : null };
  });
}

/**
 * Qué pasa con cada renglón del segundo reporte según la decisión (RF-15 a RF-19, RF-67 a RF-73).
 * La vista previa y la escritura usan esta misma función, para que se haga lo que se mostró.
 *
 * Lo que el primero trae y el segundo no, no sale aquí: se queda como está (RF-17).
 */
export function decidirRenglones(decision: DecisionDeMezcla, segundo: ReporteDelDia, hay: LoQueHay): RenglonDecidido[] {
  const notas = String(comparable(segundo.notas));
  const yaEstan = String(comparable(hay.notas)).includes(notas);
  return [
    ...decidirSeccion('clima', decision, segundo.clima, hay.clima),
    ...decidirSeccion('actividades', decision, segundo.actividades, hay.actividades),
    ...decidirSeccion('maquinaria', decision, segundo.maquinaria, hay.maquinaria),
    ...decidirSeccion('personal', decision, segundo.personal, hay.personal),
    ...decidirSeccion('ensayos', decision, segundo.ensayos, hay.ensayos),
    ...decidirSeccion('viajes', decision, segundo.viajes, hay.viajes),
    ...decidirSeccion('almacen', decision, segundo.almacen, hay.almacen),
    ...decidirSeccion('mantenimientos', decision, segundo.mantenimientos ?? [], hay.mantenimientos),
    ...(notas === '' ? [] : [{ seccion: 'notas' as const, renglon: 0, accion: yaEstan ? ('omite' as const) : ('entra' as const), sobre: null }]),
  ];
}

/**
 * Lo mismo, para un reporte que pasa a un día que no tiene ninguno: entra como el primero que llega
 * (RF-11), con la mezcla de siempre. Una máquina o una persona que alguien puso a mano se reemplaza, el
 * clima se cambia entero y lo demás se suma. Si un viaje o un mantenimiento ya está lo dice su módulo.
 */
export function decidirComoPrimero(reporte: ReporteDelDia, hay: LoQueHay): RenglonDecidido[] {
  return decidirRenglones('corrige', reporte, hay).map((r): RenglonDecidido => {
    if (r.seccion === 'maquinaria' || r.seccion === 'personal' || r.seccion === 'notas') return r;
    if (r.seccion !== 'clima') return { ...r, accion: 'entra', sobre: null };
    return r.accion === 'omite' || hay.clima.length === 0 ? r : { ...r, accion: 'reemplaza' };
  });
}

/** Lo que se puede decidir de un segundo reporte; `identico` solo lo pone el sistema (RF-9). */
export type DecisionDePersona = Exclude<(typeof DECISIONES_DE_SEGUNDO)[number], 'identico'>;

/**
 * Lo que la vista previa dice de un renglón (RF-22). Además de las de la mezcla: `anexo`, si el día
 * al que pasa está cerrado (RF-13), y `descarta`.
 */
export type AccionDeLaVista = AccionDelSegundo | 'anexo' | 'descarta';

/** Cuántos renglones hay de cada acción, para decir qué se hizo. */
export function cuantosDeCada(renglones: readonly { accion: AccionDeLaVista }[]): Partial<Record<AccionDeLaVista, number>> {
  const cuantos: Partial<Record<AccionDeLaVista, number>> = {};
  for (const { accion } of renglones) cuantos[accion] = (cuantos[accion] ?? 0) + 1;
  return cuantos;
}

/** Las acciones como se leen en la vista previa: primero lo que cambia algo, al final lo que queda igual. */
export const ACCIONES_EN_ORDEN = ['reemplaza', 'entra', 'por_revisar', 'anexo', 'descarta', 'omite'] as const satisfies readonly AccionDeLaVista[];

export const NOMBRE_DE_ACCION: Record<AccionDeLaVista, string> = {
  reemplaza: 'Reemplazan lo que está',
  entra: 'Se añaden',
  por_revisar: 'Quedan por revisar',
  anexo: 'Van a «Llegó después del cierre»',
  descarta: 'Se descartan',
  omite: 'Ya están, no se repiten',
};

/** Lo que se le dice a quien decidió, con lo que de verdad se hizo. */
export function avisoDeDecision(hecho: {
  decision: DecisionDePersona;
  dia: string;
  renglones: Partial<Record<AccionDeLaVista, number>>;
  enProceso: boolean;
}): string {
  if (hecho.decision === 'descarta') return 'El reporte quedó descartado.';
  if (hecho.enProceso) return 'La decisión quedó guardada, pero no se pudo aplicar ahora. Se aplica sola en unos 15 minutos.';
  const que = {
    otro_dia: `El reporte pasó al ${diaCorto(hecho.dia)}.`,
    corrige: 'El primer reporte quedó corregido.',
    complementa: 'El primer reporte quedó complementado.',
  }[hecho.decision];
  const cuentas = ACCIONES_EN_ORDEN.flatMap((a) => (hecho.renglones[a] ? [`${NOMBRE_DE_ACCION[a]}: ${hecho.renglones[a]}.`] : []));
  return [que, ...cuentas].join(' ');
}

/** Por qué queda por revisar un renglón que coincide con lo que ya está en el día (RF-19, RF-70, RF-73). */
export function motivoDelChoque(r: Pick<RenglonDecidido, 'sobre'>): string {
  return r.sobre === null
    ? 'Puede ser más de uno de los que ya están ese día.'
    : 'Ya está ese día con otros datos.';
}

/**
 * Por qué no se puede pasar un reporte a ese día, o `null` (RF-10, RF-14). `actual` es el día en el que
 * está.
 */
export function reparoDelOtroDia(dia: string | null | undefined, actual: string, hoy: string): string | null {
  if (!dia || !esFechaReal(dia)) return 'Diga de qué día es el reporte.';
  if (dia > hoy) return 'El día del reporte no puede ser posterior a hoy.';
  if (dia === actual) return 'El reporte ya está en ese día. Elija otro.';
  return null;
}

/* ── Cómo se ve en su día (RF-5 a RF-7) ────────────────────────────────── */

/** Un segundo reporte que espera una decisión, como sale en la bitácora de su día. */
export interface SegundoDelDia {
  /** El mensaje: con él se decide. */
  id: string;
  /** El mensaje del primer reporte. */
  primero: string;
  /** `YYYY-MM-DD`, la que leyó la IA en el título; `null` si no traía (RF-6). */
  fechaEscrita: string | null;
  /** ISO 8601 (RF-7). */
  enviadoEn: string;
  reportadoPor: string;
  /** Quien decide manda la que vio: si otra persona se adelantó, recibe un 409. */
  version: number;
  /** Los ids de sus renglones, que siguen en `sinConfirmar` o en `anexo`. */
  renglones: string[];
}

/** Los segundos reportes de un día, en el orden en que se enviaron, cada uno con sus renglones. */
export function segundosDelDia(
  dia: SinConfirmarDelDia,
  mensajes: ReadonlyMap<string, { fechaEscrita: string | null; version: number }>,
): SegundoDelDia[] {
  const porMensaje = new Map<string, RenglonDelDiaSinConfirmar[]>();
  for (const r of [...dia.sinConfirmar, ...dia.anexo]) {
    if (r.segundoDe) porMensaje.set(r.mensajeId, [...(porMensaje.get(r.mensajeId) ?? []), r]);
  }
  return [...porMensaje]
    .flatMap(([id, renglones]) => {
      const mensaje = mensajes.get(id);
      const [uno] = renglones;
      return mensaje && uno.segundoDe
        ? [{ id, primero: uno.segundoDe, ...mensaje, enviadoEn: uno.enviadoEn, reportadoPor: uno.reportadoPor, renglones: renglones.map((r) => r.id) }]
        : [];
    })
    .sort((a, b) => a.enviadoEn.localeCompare(b.enviadoEn));
}
