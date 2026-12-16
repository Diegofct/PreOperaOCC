/**
 * La bitácora diaria de OCC, armada desde su grupo de WhatsApp (spec 038). Funciones
 * puras, sin I/O.
 *
 * ── Por qué no es la bitácora de una obra ──
 *
 * El grupo de OCC es el del **mantenimiento de los equipos** (297 mensajes leídos, D1):
 * cada noche la lista «Equipos operativos – para el día X», el informe diario del
 * auxiliar de mantenimiento, fotos de reparaciones y varadas, y conversaciones con las
 * obras. Casi nunca trae operador, obra, horómetro ni kilometraje. Por eso sus secciones
 * son otras —estado de los equipos, trabajos, actividades del personal, pendientes y
 * fotos— y no caben en `partes_de_obra` (plan, decisiones).
 *
 * ── Por qué la fecha no es la del envío ──
 *
 * La lista llega la noche **anterior** al día que describe, y el informe del auxiliar
 * llega hasta un día después. Si contaran por el día de envío, cada bitácora mostraría
 * los equipos de mañana y las actividades de ayer. Cuenta la fecha que dice el mensaje
 * (RF-9a, RF-9e); si no dice ninguna, la del envío, como en las obras (024).
 *
 * Viven aquí, y no junto al servidor que las usa, por la constitución (3 y 5): son
 * reglas de negocio y llevan sus casos en `scripts/verificar-reglas.ts`.
 */
import { DESFASE_COLOMBIA_MS, diaCorto, esFechaReal, faltaContraElVehiculo, fechaDeJornada, type ClaseDeMedidor } from './jornada';
import { leerLectura } from './lecturas';
import { candidatosDe, claseMasGrave, type ClaseSinConfirmar, type EstadoSinConfirmar } from './por-confirmar';
import { normalizar } from './texto';
import {
  reconocerEquipoDeEmpresa,
  unidadDeMedidor,
  type MantenimientoDelReporte,
  type PlacaParecida,
  type VehiculoConocido,
} from './whatsapp';

/* ── Las secciones (RF-8) ──────────────────────────────────────────────── */

/** Cómo quedó un equipo en la lista del día (RF-9). */
export const ESTADOS_DE_EQUIPO = ['operativo', 'inoperativo'] as const;
export type EstadoDeEquipo = (typeof ESTADOS_DE_EQUIPO)[number];

export const NOMBRE_DEL_ESTADO: Record<EstadoDeEquipo, string> = { operativo: 'Operativo', inoperativo: 'Inoperativo' };

/** Lo que el grupo dice de un equipo durante el día (RF-9c). */
export const CAMBIOS_DE_ESTADO = ['varado', 'en_mantenimiento', 'operativo'] as const;
export type CambioDeEstado = (typeof CAMBIOS_DE_ESTADO)[number];

export const NOMBRE_DEL_CAMBIO: Record<CambioDeEstado, string> = {
  varado: 'Varado',
  en_mantenimiento: 'En mantenimiento',
  operativo: 'Operativo',
};

/** El tipo de un trabajo de mantenimiento (RF-9d). */
export const TIPOS_DE_TRABAJO = [
  'dano',
  'reparacion',
  'preventivo',
  'llantas',
  'repuesto_o_compra',
  'suministro',
] as const;
export type TipoDeTrabajo = (typeof TIPOS_DE_TRABAJO)[number];

export const NOMBRE_DE_TIPO_DE_TRABAJO: Record<TipoDeTrabajo, string> = {
  dano: 'Daño',
  reparacion: 'Reparación',
  preventivo: 'Mantenimiento preventivo',
  llantas: 'Llantas',
  repuesto_o_compra: 'Repuesto o compra',
  suministro: 'Suministro de aceites o combustible',
};

/**
 * El equipo de un renglón, como lo dejó `reconocerEquipoDeEmpresa`: ligado
 * (`vehiculoId`), o con la placa tal cual la escribieron y la probable (RF-12a).
 */
export interface EquipoDelRenglon {
  vehiculoId: string | null;
  /** Lo escrito en el mensaje, siempre: es lo que se muestra si no se ligó. */
  escrito: string;
  posiblePlaca: PlacaParecida | null;
}

/** Quién lo dijo y desde qué mensaje: lo que hace falta para el historial (RF-30). */
export interface Origen {
  mensajeId: string;
  /** Como se llama en WhatsApp, o la persona registrada. */
  reportadoPor: string;
  /** `HH:MM` en hora de Colombia. */
  hora: string;
}

export interface CambioDelDia extends Origen {
  estado: CambioDeEstado;
  texto: string;
}

/** Un renglón de «Estado de los equipos» (RF-9, RF-9c). */
export interface EstadoDelEquipo extends EquipoDelRenglon {
  id: string;
  /** Nulo si el equipo no estaba en la lista y solo hubo cambios en el día. */
  estado: EstadoDeEquipo | null;
  motivo: string;
  /** Quién mandó la lista; nulo si no estaba en ella. */
  origen: Origen | null;
  cambios: CambioDelDia[];
}

/** Un renglón de «Trabajos de mantenimiento» (RF-9d). */
export interface TrabajoDeMantenimiento extends EquipoDelRenglon, Origen {
  id: string;
  tipo: TipoDeTrabajo;
  descripcion: string;
}

/** Una viñeta del informe del personal de mantenimiento (RF-9e). */
export interface ActividadDeMantenimiento extends Origen {
  id: string;
  /** La persona que firma el informe («Actividades realizadas por …»). */
  persona: string;
  descripcion: string;
  /** El equipo, si la viñeta nombra uno. */
  equipo: EquipoDelRenglon | null;
}

/** Una nota de la lista del día (RF-9f). */
export interface PendienteDelDia extends Origen {
  id: string;
  texto: string;
  equipo: EquipoDelRenglon | null;
}

/** De qué mensaje salió una lista, y cuándo llegó a Kontrola. */
export interface OrigenDeLista extends Origen {
  /** ISO 8601. Falta en las listas de antes de la spec 060. */
  recibidoEn?: string;
}

/** Una lista reemplazada por otra del mismo día, para el historial (RF-9b). */
export interface ListaReemplazada extends OrigenDeLista {
  estadoEquipos: EstadoDelEquipo[];
  pendientes: PendienteDelDia[];
  reemplazadaEn: string;
}

/** Las secciones de la bitácora de OCC de un día, tal como se guardan. */
export interface SeccionesDeLaBitacoraOcc {
  estadoEquipos: EstadoDelEquipo[];
  trabajos: TrabajoDeMantenimiento[];
  actividades: ActividadDeMantenimiento[];
  pendientes: PendienteDelDia[];
  /** De qué mensaje salió la lista vigente; nula si todavía no llegó ninguna. */
  lista: OrigenDeLista | null;
  listas: ListaReemplazada[];
  /** La lista vigente dice un día dudoso (D12). */
  fechaDudosa: boolean;
}

export const BITACORA_OCC_VACIA: SeccionesDeLaBitacoraOcc = {
  estadoEquipos: [],
  trabajos: [],
  actividades: [],
  pendientes: [],
  lista: null,
  listas: [],
  fechaDudosa: false,
};

/* ── El día de un mensaje (RF-9a, RF-9e, D12) ──────────────────────────── */

/** Qué clase de mensaje es, para saber de qué día es. */
export type ClaseDeMensajeDeEmpresa = 'lista_equipos' | 'informe_mantenimiento' | 'otro';

/**
 * Desde qué hora una lista enviada **para el mismo día** es dudosa (D12): la lista de
 * la mañana describe ese día, pero la de la noche se manda para el siguiente.
 */
export const HORA_DE_LA_LISTA_DE_LA_NOCHE = 18;

export interface DiaDelMensaje {
  fecha: string;
  /** Una lista (D12), o un mensaje con una fecha posterior a la del envío (060/RF-63). */
  dudosa: boolean;
  /** Por qué nada de este mensaje se confirma: solo con una fecha posterior (060/RF-63). */
  porRevisar?: string;
}

/** La hora del día en Colombia (0–23) de un instante. */
function horaEnColombia(ms: number): number {
  return new Date(ms - DESFASE_COLOMBIA_MS).getUTCHours();
}

/**
 * De qué día es un mensaje del grupo de una empresa:
 *
 *  · la fecha que dice el mensaje, si es una fecha real —la lista «para el día X»
 *    (RF-9a), el informe «Fecha dd/mm/aaaa» (RF-9e) o la que leyó la IA—;
 *  · si no dice ninguna, el día en que se envió (024).
 *
 * Una lista es **dudosa** (D12) si el día que queda ya había pasado al enviarla, o si es
 * el mismo día y se envió de noche: el 28-oct a las 22:59 llegó una segunda lista «para
 * el día 28» que era para el 29. Se guarda igual en el día que dice; la marca es para que
 * el Encargado de OCC la revise y la mueva si hace falta.
 *
 * En los demás mensajes, una fecha **posterior** a la del envío no es de un trabajo hecho:
 * suele ser un plan, o un error al escribirla. Queda en el día del envío y todo lo que
 * trae, por revisar (060/RF-63).
 */
export function diaDeEmpresa(datos: {
  clase: ClaseDeMensajeDeEmpresa;
  /** `YYYY-MM-DD`, como la leyó la IA; nula o vacía si el mensaje no dice. */
  fechaQueDice: string | null | undefined;
  /** El instante de envío, en milisegundos. */
  enviadoEn: number;
}): DiaDelMensaje {
  const diaDeEnvio = fechaDeJornada(datos.enviadoEn);
  const dicha = datos.fechaQueDice?.trim() ?? '';
  const fecha = esFechaReal(dicha) ? dicha : diaDeEnvio;
  if (datos.clase !== 'lista_equipos') {
    if (fecha <= diaDeEnvio) return { fecha, dudosa: false };
    const ano = fecha.slice(0, 4);
    const dia = ano === diaDeEnvio.slice(0, 4) ? diaCorto(fecha) : `${diaCorto(fecha)} de ${ano}`;
    return { fecha: diaDeEnvio, dudosa: true, porRevisar: `El mensaje dice el ${dia}, posterior al día en que se envió.` };
  }

  const yaPaso = fecha < diaDeEnvio;
  const mismoDiaDeNoche = fecha === diaDeEnvio && horaEnColombia(datos.enviadoEn) >= HORA_DE_LA_LISTA_DE_LA_NOCHE;
  return { fecha, dudosa: yaPaso || mismoDiaDeNoche };
}

/* ── Llevar un mensaje al día (RF-9b, RF-9c, RF-9f, RF-15) ─────────────── */

/**
 * La llave de un equipo dentro del día: el equipo ligado, o lo escrito si no se ligó
 * («LVY 499» y «lvy499» son el mismo renglón). Así un cambio del día y la lista hablan
 * del mismo renglón aunque uno diga «TFO 429» y la otra «TFO429».
 */
export function claveDelEquipo(equipo: EquipoDelRenglon): string {
  return equipo.vehiculoId ? `v:${equipo.vehiculoId}` : `e:${normalizar(equipo.escrito).replace(/[^a-z0-9]/g, '')}`;
}

/** Un renglón con sus cambios del día en orden de hora, sin repetir el mismo dos veces. */
function conCambios(renglon: EstadoDelEquipo, cambios: readonly CambioDelDia[]): EstadoDelEquipo {
  const vistos = new Set<string>();
  const unicos = cambios.filter((c) => {
    const clave = `${c.mensajeId}|${c.estado}`;
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
  return { ...renglon, cambios: [...unicos].sort((a, b) => a.hora.localeCompare(b.hora)) };
}

/**
 * La lista «Equipos operativos – para el día X» en el día (RF-9, RF-9b, RF-9f):
 *
 *  · reemplaza el estado de los equipos y los pendientes con los de la lista nueva, y
 *    deja la anterior en el historial, sin borrarla (RF-30);
 *  · **conserva los cambios del día** (RF-9c): la TFO 429 que se varó a las 08:48 sigue
 *    con su cambio aunque llegue otra lista, y un equipo que solo tuvo cambios y no está
 *    en la lista nueva sigue en el día, sin estado de lista;
 *  · la misma lista entregada otra vez, o una que ya fue reemplazada, no cambia nada
 *    (RF-15): n8n y el pulso reintentan;
 *  · una que **llegó antes** que la vigente va directo al historial. Pasa con lo del anexo, que
 *    entra a la bitácora nueva después del mensaje que la abrió (060/RF-66): la segunda lista
 *    es la última que llegó, no la última que se procesó.
 */
export function reemplazarLista(
  bitacora: SeccionesDeLaBitacoraOcc,
  lista: {
    origen: Origen;
    estadoEquipos: readonly EstadoDelEquipo[];
    pendientes: readonly PendienteDelDia[];
    dudosa: boolean;
    /** Cuándo llegó el mensaje, ISO 8601. */
    recibidoEn?: string;
  },
  /** Cuándo se reemplazó la anterior, ISO 8601, para el historial. */
  ahora: string,
): SeccionesDeLaBitacoraOcc {
  const id = lista.origen.mensajeId;
  if (bitacora.lista?.mensajeId === id || bitacora.listas.some((l) => l.mensajeId === id)) return bitacora;

  const origen: OrigenDeLista = { ...lista.origen, ...(lista.recibidoEn ? { recibidoEn: lista.recibidoEn } : {}) };
  const vigente = bitacora.lista?.recibidoEn;
  if (vigente && lista.recibidoEn && lista.recibidoEn < vigente) {
    const vieja: ListaReemplazada = {
      ...origen,
      estadoEquipos: lista.estadoEquipos.map((r) => ({ ...r, origen: lista.origen })),
      pendientes: [...lista.pendientes],
      reemplazadaEn: ahora,
    };
    return { ...bitacora, listas: [...bitacora.listas, vieja] };
  }

  const cambiosDe = new Map<string, CambioDelDia[]>();
  for (const r of bitacora.estadoEquipos) cambiosDe.set(claveDelEquipo(r), r.cambios);

  const nuevos = lista.estadoEquipos.map((r) =>
    conCambios({ ...r, origen: lista.origen }, [...r.cambios, ...(cambiosDe.get(claveDelEquipo(r)) ?? [])]),
  );
  const enLaLista = new Set(nuevos.map(claveDelEquipo));
  const soloConCambios = bitacora.estadoEquipos
    .filter((r) => r.cambios.length > 0 && !enLaLista.has(claveDelEquipo(r)))
    .map((r) => ({ ...r, estado: null, motivo: '', origen: null }));

  const anterior: ListaReemplazada[] = bitacora.lista
    ? [
        {
          ...bitacora.lista,
          estadoEquipos: bitacora.estadoEquipos.filter((r) => r.origen),
          pendientes: bitacora.pendientes,
          reemplazadaEn: ahora,
        },
      ]
    : [];

  return {
    ...bitacora,
    estadoEquipos: [...nuevos, ...soloConCambios],
    pendientes: [...lista.pendientes],
    lista: origen,
    listas: [...bitacora.listas, ...anterior],
    fechaDudosa: lista.dudosa,
  };
}

/**
 * Lo que alguien dice de un equipo durante el día —quedó varado, entró a mantenimiento,
 * volvió a estar operativo o disponible— (RF-9c). Se anota en su renglón con la hora,
 * sin tocar lo que dijo la lista; si el equipo no tiene renglón todavía (la lista no ha
 * llegado o no lo nombra), se crea con `id` y sin estado de lista (RF-15).
 */
export function anotarCambio(
  bitacora: SeccionesDeLaBitacoraOcc,
  equipo: EquipoDelRenglon,
  cambio: CambioDelDia,
  /** El id del renglón si hay que crearlo: lo da el servidor, fijo por mensaje. */
  id: string,
): SeccionesDeLaBitacoraOcc {
  const clave = claveDelEquipo(equipo);
  const existente = bitacora.estadoEquipos.find((r) => claveDelEquipo(r) === clave);
  if (existente) {
    return {
      ...bitacora,
      estadoEquipos: bitacora.estadoEquipos.map((r) => (r === existente ? conCambios(r, [...r.cambios, cambio]) : r)),
    };
  }
  const nuevo: EstadoDelEquipo = { ...equipo, id, estado: null, motivo: '', origen: null, cambios: [cambio] };
  return { ...bitacora, estadoEquipos: [...bitacora.estadoEquipos, nuevo] };
}

/**
 * Los trabajos o las actividades de un mensaje en los del día (RF-9d, RF-9e, RF-15):
 * cada renglón trae un id fijo (mensaje y número de renglón), así que el mismo mensaje
 * procesado dos veces reemplaza sus renglones en vez de sumarlos. Los de otros mensajes
 * se suman: dos trabajos el mismo día en la misma máquina son dos trabajos.
 */
export function mezclarRenglones<R extends { id: string }>(actuales: readonly R[], nuevos: readonly R[]): R[] {
  const porId = new Map(nuevos.map((r) => [r.id, r]));
  const reemplazados = actuales.map((r) => porId.get(r.id) ?? r);
  const yaEstaban = new Set(actuales.map((r) => r.id));
  return [...reemplazados, ...nuevos.filter((r) => !yaEstaban.has(r.id))];
}

/**
 * Cómo quedó un equipo al final de lo reportado (RF-24): el último cambio del día, si
 * hubo; si no, lo que dijo la lista. Nulo si no hay ni lista ni cambio.
 */
export function estadoActual(renglon: EstadoDelEquipo): EstadoDeEquipo | null {
  const ultimo = renglon.cambios.at(-1);
  if (ultimo) return ultimo.estado === 'operativo' ? 'operativo' : 'inoperativo';
  return renglon.estado;
}

/** Cuántos equipos quedaron operativos e inoperativos en el día (RF-24). */
export function conteoDelDia(bitacora: Pick<SeccionesDeLaBitacoraOcc, 'estadoEquipos'>): {
  operativos: number;
  inoperativos: number;
} {
  const estados = bitacora.estadoEquipos.map(estadoActual);
  return {
    operativos: estados.filter((e) => e === 'operativo').length,
    inoperativos: estados.filter((e) => e === 'inoperativo').length,
  };
}

/* ── Lo que va también a Mantenimientos (RF-9h, cambio del 2026-11-03) ──── */

/** Solo un equipo ligado de verdad: ni sin reconocer, ni con placa mal escrita (RF-12a). */
function estaLigado(equipo: EquipoDelRenglon): equipo is EquipoDelRenglon & { vehiculoId: string } {
  return equipo.vehiculoId !== null && equipo.posiblePlaca === null;
}

/**
 * El mantenimiento que un trabajo del grupo de OCC registra también en el módulo
 * Mantenimientos (RF-9h), con la misma forma que el de un grupo de obra (spec 030), para
 * guardarlo con la misma función:
 *
 *  · preventivo → `aceite` si habla de aceite («Cambio de aceite motor, filtro aire…»),
 *    si no `preventivo`;
 *  · daño o reparación → `correctivo`;
 *  · llantas, repuesto o compra y suministro → nada: no son mantenimientos con intervalo
 *    ni una falla de la máquina, y se quedan solo en la bitácora de OCC.
 *
 * Un renglón sin equipo ligado no va nunca: con la placa mal escrita no se sabe a qué
 * máquina reiniciarle el intervalo.
 */
export function mantenimientosDelTrabajo(trabajo: TrabajoDeMantenimiento): MantenimientoDelReporte[] {
  if (!estaLigado(trabajo)) return [];
  const clase =
    trabajo.tipo === 'preventivo'
      ? /aceite/.test(normalizar(trabajo.descripcion))
        ? 'aceite'
        : 'preventivo'
      : trabajo.tipo === 'dano' || trabajo.tipo === 'reparacion'
        ? 'correctivo'
        : null;
  if (!clase) return [];
  return [
    {
      vehiculoId: trabajo.vehiculoId,
      escrito: trabajo.escrito,
      clase,
      resuelto: false,
      lectura: null,
      descripcion: trabajo.descripcion,
    },
  ];
}

/**
 * «Vehículo TFO 420 OPERATIVO»: cierra los correctivos pendientes de ese equipo en
 * Mantenimientos (RF-9h, como 030/RF-41). Sin clase: no registra un mantenimiento nuevo,
 * solo resuelve. Varado o en mantenimiento no registran nada: lo que se le hizo llega
 * como trabajo.
 */
export function mantenimientoDelCambio(
  equipo: EquipoDelRenglon,
  cambio: Pick<CambioDelDia, 'estado' | 'texto'>,
): MantenimientoDelReporte[] {
  if (!estaLigado(equipo) || cambio.estado !== 'operativo') return [];
  return [
    {
      vehiculoId: equipo.vehiculoId,
      escrito: equipo.escrito,
      clase: null,
      resuelto: true,
      lectura: null,
      descripcion: cambio.texto,
    },
  ];
}

/* ── Leer un mensaje del grupo de una empresa (RF-9 a RF-12c) ───────────── */

/** Un equipo como lo nombra la IA: lo escrito, y el tipo y la marca si los separó. */
export interface EquipoDeIa {
  equipo?: string | null;
  tipo?: string | null;
  marca?: string | null;
}

/**
 * Lo que la IA lee de un mensaje del grupo de OCC (el bloque `occ` de la propuesta). Todo
 * opcional y como texto: la IA es de afuera y cambia, y lo que no se entiende tiene que
 * quedar vacío, no adivinado (como 021).
 */
export interface PropuestaDeEmpresa {
  lista?: {
    /** «para el día X», `YYYY-MM-DD`. */
    fecha?: string | null;
    equipos?: readonly (EquipoDeIa & { estado?: string | null; motivo?: string | null })[] | null;
    notas?: readonly { texto?: string | null; equipo?: string | null }[] | null;
  } | null;
  cambios?: readonly (EquipoDeIa & { estado?: string | null; texto?: string | null })[] | null;
  trabajos?: readonly (EquipoDeIa & { tipo_trabajo?: string | null; descripcion?: string | null })[] | null;
  informe?: {
    /** «Fecha dd/mm/aaaa», `YYYY-MM-DD`. */
    fecha?: string | null;
    persona?: string | null;
    actividades?: readonly { descripcion?: string | null; equipo?: string | null }[] | null;
  } | null;
  /** Un kilometraje o un horómetro dicho de un equipo: «Km final 74609 LVY002» (RF-14). */
  lecturas?: readonly (EquipoDeIa & { valor?: number | string | null; unidad?: string | null })[] | null;
}

/** Por qué un renglón no se confirma: su clase y la frase que se lee (060/RF-4, RF-5). */
interface FaltaDelRenglon {
  clase: ClaseSinConfirmar;
  motivo: string;
}

/**
 * Un renglón que no se pudo confirmar solo, con la forma de «No se pudo guardar» (024). La
 * clase dice por qué (060/RF-4), y los candidatos, qué equipos puede ser (060/RF-6).
 */
export interface RenglonDeEmpresaApartado {
  /** Las dos últimas, solo con una fecha posterior: su equipo es opcional (060/RF-63). */
  seccion: 'estado_equipos' | 'cambios' | 'trabajos' | 'lecturas' | 'actividades' | 'pendientes';
  renglon: number;
  motivo: string;
  clase: ClaseSinConfirmar;
  datos: Record<string, unknown> & { candidatos: string[] };
}

/** Lo que un mensaje lleva a la bitácora del día, ya reconocido. */
export interface LecturaDelMensaje {
  lista: { estadoEquipos: EstadoDelEquipo[]; pendientes: PendienteDelDia[] } | null;
  cambios: { id: string; equipo: EquipoDelRenglon; cambio: CambioDelDia }[];
  trabajos: TrabajoDeMantenimiento[];
  actividades: ActividadDeMantenimiento[];
  /** Las lecturas de equipos ligados, para sus medidores (RF-14, RF-12b). */
  lecturas: { vehiculoId: string; escrito: string; clase: 'odometro' | 'horometro'; valor: number }[];
  apartados: RenglonDeEmpresaApartado[];
}

/** «HH:MM» en Colombia de un instante: la hora de un reporte del grupo. */
export function horaDeColombia(instanteMs: number): string {
  return new Date(instanteMs - DESFASE_COLOMBIA_MS).toISOString().slice(11, 16);
}

/** «9-dic-2026, 21:30» en Colombia de un instante. */
export function momentoEnColombia(instanteMs: number): string {
  const fecha = fechaDeJornada(instanteMs);
  return `${diaCorto(fecha)}-${fecha.slice(0, 4)}, ${horaDeColombia(instanteMs)}`;
}

/** Desde cuánta demora vale la pena decir que el mensaje se escribió antes de llegar. */
const DEMORA_QUE_SE_DICE_MS = 5 * 60_000;

/**
 * Cuándo llegó un reporte del anexo (060/RF-53). Manda la llegada y no el envío: escrito sin
 * señal a las 4 y entregado a las 9, con la hora de envío parecería de antes del cierre. Si
 * hubo esa demora, se dice también cuándo lo escribieron.
 */
export function llegadaDelReporte(enviadoEn: string, recibidoEn: string): { llego: string; escrito: string | null } {
  const [enviado, recibido] = [Date.parse(enviadoEn), Date.parse(recibidoEn)];
  return {
    llego: momentoEnColombia(recibido),
    escrito: recibido - enviado >= DEMORA_QUE_SE_DICE_MS ? momentoEnColombia(enviado) : null,
  };
}

/** «operativo», «Disponible» → operativo; «inoperativo», «varado», «dañado» → inoperativo. */
export function estadoDeEquipoDeTexto(texto: string | null | undefined): EstadoDeEquipo | null {
  const t = normalizar(texto ?? '');
  if (/inoperativ|no operativ|varad|dan[oa]|fuera de servicio/.test(t)) return 'inoperativo';
  if (/operativ|disponible/.test(t)) return 'operativo';
  return null;
}

/** «ingresa varado», «En Mantenimiento», «Vehículo disponible»… (RF-9c). */
export function cambioDeEstadoDeTexto(texto: string | null | undefined): CambioDeEstado | null {
  const t = normalizar(texto ?? '');
  if ((CAMBIOS_DE_ESTADO as readonly string[]).includes(t)) return t as CambioDeEstado;
  if (/varad/.test(t)) return 'varado';
  if (/mantenimiento|taller/.test(t)) return 'en_mantenimiento';
  if (/operativ|disponible/.test(t)) return 'operativo';
  return null;
}

/** El tipo de un trabajo, como lo dijo la IA o con las palabras del grupo (RF-9d). */
export function tipoDeTrabajoDeTexto(texto: string | null | undefined): TipoDeTrabajo | null {
  const t = normalizar(texto ?? '');
  if ((TIPOS_DE_TRABAJO as readonly string[]).includes(t)) return t as TipoDeTrabajo;
  if (/llanta/.test(t)) return 'llantas';
  if (/suministr|combustible|acpm/.test(t)) return 'suministro';
  if (/repuesto|compra/.test(t)) return 'repuesto_o_compra';
  if (/preventiv/.test(t)) return 'preventivo';
  if (/dano|falla|averia/.test(t)) return 'dano';
  if (/repar|correctiv/.test(t)) return 'reparacion';
  return null;
}

/* ── Lo sin confirmar, en la pantalla del día (spec 060) ───────────────── */

/** Cómo se nombra cada sección de un mensaje de empresa en las listas, los reportes y sus archivos. */
export const NOMBRE_DE_SECCION_DE_EMPRESA: Record<string, string> = {
  estado_equipos: 'Equipo de la lista',
  cambios: 'Cambio de estado',
  trabajos: 'Trabajo de mantenimiento',
  lecturas: 'Lectura de medidor',
  actividades: 'Actividad del personal de mantenimiento',
  pendientes: 'Pendiente',
  bitacora_empresa: 'Bitácora de OCC',
};

/** Las partes del día donde se muestra un renglón sin confirmar. */
export type BloqueDelDia = 'equipos' | 'trabajos' | 'lecturas' | 'actividades' | 'pendientes' | 'otros';

/**
 * Dónde va un renglón apartado: en la sección donde iría si estuviera confirmado (060/RF-1).
 * Las lecturas confirmadas van al medidor del equipo y no tienen sección, así que las que no
 * tienen equipo llevan su propio bloque. Lo que no se conoce va a «otros» y no se pierde.
 */
export function bloqueDelApartado(seccion: string): BloqueDelDia {
  switch (seccion) {
    case 'estado_equipos':
    case 'cambios':
      return 'equipos';
    case 'trabajos':
    case 'lecturas':
    case 'actividades':
    case 'pendientes':
      return seccion;
    default:
      return 'otros';
  }
}

/**
 * Lo que dice un renglón apartado, para leerlo sin abrir el mensaje. Lo que se entendió sale
 * con el nombre del panel («en taller» → «En mantenimiento»); lo que no, como lo escribieron.
 */
export function lecturaDelApartado(
  seccion: string,
  datos: Record<string, unknown> | null,
): { titulo: string; detalle: string } {
  const de = (campo: string) => {
    const valor = datos?.[campo];
    return typeof valor === 'string' || typeof valor === 'number' ? String(valor).trim() : '';
  };
  if (seccion === 'bitacora_empresa' && Array.isArray(datos?.renglones)) {
    // Un mensaje entero del anexo: una línea por renglón, cada una con esta misma función (060/RF-52).
    const lineas = (datos.renglones as RenglonReconocido[]).map((r) => {
      const { titulo, detalle } = lecturaDelApartado(r.seccion, r.datos);
      return `${titulo}${r.posiblePlaca ? ` (posiblemente ${r.posiblePlaca})` : ''}: ${detalle}`;
    });
    return { titulo: 'Lo que se reconoció del mensaje', detalle: lineas.join('\n') };
  }
  if (seccion === 'actividades') {
    const equipo = de('escrito');
    return { titulo: de('persona'), detalle: `${de('descripcion')}${equipo ? ` (${equipo})` : ''}` };
  }
  if (seccion === 'pendientes') return { titulo: de('escrito') || 'Pendiente', detalle: de('texto') };

  const partes: string[] = [];
  if (seccion === 'estado_equipos') {
    const estado = estadoDeEquipoDeTexto(de('estado'));
    partes.push(estado ? NOMBRE_DEL_ESTADO[estado] : de('estado'), de('motivo'));
  } else if (seccion === 'cambios') {
    const cambio = cambioDeEstadoDeTexto(de('estado'));
    partes.push(cambio ? NOMBRE_DEL_CAMBIO[cambio] : de('estado'), de('texto'));
  } else if (seccion === 'trabajos') {
    const tipo = tipoDeTrabajoDeTexto(de('tipo'));
    partes.push(tipo ? NOMBRE_DE_TIPO_DE_TRABAJO[tipo] : de('tipo'), de('descripcion'));
  } else if (seccion === 'lecturas' && de('valor')) {
    partes.push(`Lectura: ${de('valor')} ${de('unidad')}`.trim());
  }
  return { titulo: de('escrito') || 'Equipo sin indicar', detalle: partes.filter((p) => p !== '').join(' — ') };
}

/** El motivo de un equipo que no quedó ligado ni con placa parecida (RF-12c, 060/RF-7). */
function motivoSinEquipo(escrito: string, candidatos: readonly string[]): string {
  if (!escrito) return 'El mensaje no dice de qué equipo es.';
  return candidatos.length > 1
    ? `«${escrito}» puede ser más de un equipo: elija cuál es.`
    : `No se reconoció el equipo «${escrito}»: no está registrado.`;
}

/**
 * Por qué una lectura no cuadra con la registrada, o `null` (060/RF-9). Un medidor nunca retrocede, así que
 * una lectura absurda que llegue a Vehículos deja por fuera las buenas que lleguen después. Con el
 * equipo y el día vale la misma regla de las obras (038/RF-14).
 */
function lecturaImposible(
  valor: number | null,
  clase: ClaseDeMedidor | null,
  vehiculo: VehiculoConocido | undefined,
  fecha: string | null,
): string | null {
  const registrada = clase && vehiculo?.medidores?.[clase];
  return registrada && fecha ? faltaContraElVehiculo(clase, valor, registrada, fecha) : null;
}

/**
 * Lee un mensaje del grupo de una empresa contra los equipos registrados (RF-9 a
 * RF-12c). Pura: recibe la propuesta de la IA, los equipos y de quién y a qué hora es el
 * mensaje, y devuelve lo que va a cada sección y lo que va a «No se pudo guardar».
 *
 *  · El estado, los cambios y los trabajos **son** de un equipo: si no se reconoce ni se
 *    parece a una placa registrada, el renglón se aparta (RF-12c). Con placa parecida se
 *    guarda tal cual, con la nota (RF-12a).
 *  · En las actividades y los pendientes el equipo es un dato más: si no se reconoce, la
 *    viñeta se guarda igual, con lo escrito y sin ligar. Perder «se llevan 4 llantas a…»
 *    por no reconocer el equipo sería perder el trabajo del día.
 *
 * Los ids son fijos por mensaje y renglón (`<mensaje>#<sección>-<n>`): procesar otra vez
 * el mismo mensaje reemplaza sus renglones en vez de sumarlos (RF-15). Viven solo dentro
 * de la bitácora, así que no necesitan forma de UUID.
 *
 * `elegidoId` es el equipo que escogió una persona al identificar **un** renglón: queda
 * ligado a ese, y conserva lo que escribieron (060/RF-46). Va aparte de la propuesta para
 * que nada de lo que mande la IA pueda elegir un equipo.
 *
 * `porRevisar` es por qué no se confirma nada del mensaje (060/RF-63): su fecha es posterior a
 * la del envío. Todo lo que trae queda apartado con ese motivo, también lo reconocido, y por
 * eso no llega a ningún medidor ni a Mantenimientos.
 *
 * `fecha` es el día del mensaje: con ella cada lectura se compara con la registrada en el
 * vehículo, como en una obra (060/RF-9). Sin ella solo se revisa que sea mayor que cero.
 */
export function leerMensajeDeEmpresa(
  propuesta: PropuestaDeEmpresa,
  vehiculos: readonly VehiculoConocido[],
  origen: Origen,
  elegidoId: string | null = null,
  porRevisar: string | null = null,
  fecha: string | null = null,
): LecturaDelMensaje {
  const id = (seccion: string, n: number) => `${origen.mensajeId}#${seccion}-${n}`;
  const apartados: RenglonDeEmpresaApartado[] = [];
  /** Con varias faltas, la clase es la más grave (060/RF-4) y el motivo, el de la primera. */
  const aparta = (
    seccion: RenglonDeEmpresaApartado['seccion'],
    renglon: number,
    propias: readonly FaltaDelRenglon[],
    datos: RenglonDeEmpresaApartado['datos'],
  ) => {
    const faltas = porRevisar ? [{ clase: 'por_revisar' as const, motivo: porRevisar }, ...propias] : propias;
    const clase = claseMasGrave(faltas.map((f) => f.clase));
    if (clase) apartados.push({ seccion, renglon, motivo: faltas.find((f) => f.clase === clase)!.motivo, clase, datos });
    return clase !== null;
  };
  const elegido = elegidoId ? vehiculos.find((v) => v.id === elegidoId) : undefined;
  const reconocer = (e: EquipoDeIa) => {
    const escrito = e.equipo?.trim() ?? '';
    if (elegido) {
      const texto = escrito || (elegido.placa ?? elegido.codigoInterno);
      const equipo: EquipoDelRenglon = { vehiculoId: elegido.id, escrito: texto, posiblePlaca: null };
      return { escrito: texto, equipo, ligado: true, candidatos: [], faltas: [], elQueEs: { vehiculoId: elegido.id } };
    }
    const r = reconocerEquipoDeEmpresa(escrito, vehiculos, { tipo: e.tipo, marca: e.marca });
    const equipo: EquipoDelRenglon = { vehiculoId: r.vehiculoId, escrito, posiblePlaca: r.posiblePlaca };
    const ligado = r.vehiculoId !== null || r.posiblePlaca !== null;
    const faltas: FaltaDelRenglon[] = ligado ? [] : [{ clase: 'sin_identificar', motivo: motivoSinEquipo(escrito, r.candidatos) }];
    // Si falta otra cosa, el equipo reconocido se guarda: al completarla no hay que volver a elegirlo.
    return { escrito, equipo, ligado, candidatos: r.candidatos, faltas, elQueEs: r.vehiculoId ? { vehiculoId: r.vehiculoId } : {} };
  };
  /** Para actividades y pendientes: el equipo si lo nombran, sin apartar si no se reconoce. */
  const equipoOpcional = (escrito: string | null | undefined): EquipoDelRenglon | null => {
    if (!escrito?.trim() && !elegido) return null;
    return reconocer({ equipo: escrito }).equipo;
  };

  // La lista del día (RF-9, RF-9f). Un equipo nombrado dos veces queda con lo último que dice.
  // La IA manda siempre el bloque, con listas vacías si el mensaje no es una lista: solo cuenta
  // si trae algo. Una lista vacía reemplazaría la del día y la dejaría sin equipos (RF-9b).
  let lista: LecturaDelMensaje['lista'] = null;
  if (propuesta.lista && (propuesta.lista.equipos?.length ?? 0) + (propuesta.lista.notas?.length ?? 0) > 0) {
    const porEquipo = new Map<string, EstadoDelEquipo>();
    (propuesta.lista.equipos ?? []).forEach((e, n) => {
      const r = reconocer(e);
      const estado = estadoDeEquipoDeTexto(e.estado);
      const datos = { escrito: r.escrito, estado: e.estado ?? null, motivo: e.motivo ?? '', candidatos: r.candidatos, ...r.elQueEs };
      // Sin equipo, solo es un renglón si dice algo más (060/RF-1).
      if (!r.escrito && !e.motivo?.trim()) return;
      const faltas = [...r.faltas];
      if (!estado) {
        faltas.push({ clase: 'por_completar', motivo: `No se entendió si «${r.escrito}» está operativo o inoperativo.` });
      }
      if (aparta('estado_equipos', n, faltas, datos) || !estado) return;
      porEquipo.set(claveDelEquipo(r.equipo), {
        ...r.equipo,
        id: id('estado', n),
        estado,
        motivo: e.motivo?.trim() ?? '',
        origen: null,
        cambios: [],
      });
    });
    const pendientes: PendienteDelDia[] = (propuesta.lista.notas ?? [])
      .map((nota, n) => ({ nota, n }))
      .filter(({ nota }) => !!nota.texto?.trim())
      .filter(({ nota, n }) => !aparta('pendientes', n, [], { escrito: nota.equipo?.trim() ?? '', texto: nota.texto!.trim(), candidatos: [] }))
      .map(({ nota, n }) => ({ ...origen, id: id('pendiente', n), texto: nota.texto!.trim(), equipo: equipoOpcional(nota.equipo) }));
    // Apartada entera no es una lista vacía: esa dejaría sin equipos la que ya tiene el día.
    lista = porRevisar ? null : { estadoEquipos: [...porEquipo.values()], pendientes };
  }

  // Lo que cambió en el día (RF-9c).
  const cambios: LecturaDelMensaje['cambios'] = [];
  (propuesta.cambios ?? []).forEach((c, n) => {
    const r = reconocer(c);
    const estado = cambioDeEstadoDeTexto(c.estado);
    const datos = { escrito: r.escrito, estado: c.estado ?? null, texto: c.texto ?? '', candidatos: r.candidatos, ...r.elQueEs };
    if (!r.escrito && !c.texto?.trim()) return;
    const faltas = [...r.faltas];
    if (!estado) faltas.push({ clase: 'por_completar', motivo: `No se entendió qué pasó con «${r.escrito}».` });
    if (aparta('cambios', n, faltas, datos) || !estado) return;
    cambios.push({ id: id('cambio', n), equipo: r.equipo, cambio: { ...origen, estado, texto: c.texto?.trim() ?? '' } });
  });

  // Los trabajos de mantenimiento (RF-9d).
  const trabajos: TrabajoDeMantenimiento[] = [];
  (propuesta.trabajos ?? []).forEach((t, n) => {
    const r = reconocer(t);
    const tipo = tipoDeTrabajoDeTexto(t.tipo_trabajo);
    const descripcion = t.descripcion?.trim() ?? '';
    const datos = { escrito: r.escrito, tipo: t.tipo_trabajo ?? null, descripcion, candidatos: r.candidatos, ...r.elQueEs };
    const faltas: FaltaDelRenglon[] = r.escrito
      ? [...r.faltas]
      : [{ clase: 'sin_identificar', motivo: 'Falta a qué equipo se le hizo el trabajo.' }];
    if (!tipo) faltas.push({ clase: 'por_completar', motivo: 'No se entendió qué tipo de trabajo fue.' });
    if (!descripcion) faltas.push({ clase: 'por_completar', motivo: 'Falta qué se hizo.' });
    if (aparta('trabajos', n, faltas, datos) || !tipo) return;
    trabajos.push({ ...r.equipo, ...origen, id: id('trabajo', n), tipo, descripcion });
  });

  // El informe del personal de mantenimiento: una actividad por viñeta (RF-9e).
  const persona = propuesta.informe?.persona?.trim() || origen.reportadoPor;
  const actividades: ActividadDeMantenimiento[] = (propuesta.informe?.actividades ?? [])
    .map((a, n) => ({ a, n }))
    .filter(({ a }) => !!a.descripcion?.trim())
    .filter(
      ({ a, n }) =>
        !aparta('actividades', n, [], {
          escrito: a.equipo?.trim() ?? '',
          persona,
          descripcion: a.descripcion!.trim(),
          candidatos: [],
        }),
    )
    .map(({ a, n }) => ({
      ...origen,
      id: id('actividad', n),
      persona,
      descripcion: a.descripcion!.trim(),
      equipo: equipoOpcional(a.equipo),
    }));

  // Las lecturas, solo de un equipo ligado (RF-14). Con la placa mal escrita no se sabe de
  // qué máquina es: no se lleva a ningún medidor (RF-12b) y se avisa, para no perderla.
  const lecturas: LecturaDelMensaje['lecturas'] = [];
  (propuesta.lecturas ?? []).forEach((l, n) => {
    const r = reconocer(l);
    const valor = leerLectura(l.valor ?? null);
    const clase = unidadDeMedidor(l.unidad, typeof l.valor === 'string' ? l.valor : null);
    const datos = { escrito: r.escrito, valor: l.valor ?? null, unidad: l.unidad ?? null, candidatos: r.candidatos, ...r.elQueEs };
    // Sin cifra no hay lectura; una que trae números y no se entiende, sí (060/RF-1).
    const ilegible = valor === null && typeof l.valor === 'string' && /\d/.test(l.valor);
    // `leerLectura` no lee una negativa, pero esa sí trae una cifra: se guarda como llegó (060/RF-9).
    const negativa = typeof l.valor === 'number' ? l.valor < 0 : /^\s*-\d/.test(l.valor ?? '');
    if (!ilegible && !negativa && valor === null) return;
    const ligado = r.equipo.posiblePlaca ? null : r.equipo.vehiculoId;
    const imposible =
      valor === 0 || negativa
        ? `La lectura (${l.valor}) tiene que ser mayor que cero.`
        : lecturaImposible(valor, clase, vehiculos.find((v) => v.id === ligado), fecha);
    if (!porRevisar && !imposible && ligado && clase && valor !== null) {
      lecturas.push({ vehiculoId: ligado, escrito: r.escrito, clase, valor });
      return;
    }
    const faltas = [...r.faltas];
    if (imposible) faltas.push({ clase: 'por_revisar', motivo: imposible });
    if (r.equipo.posiblePlaca) {
      faltas.push({
        clase: 'sin_identificar',
        motivo: `La lectura de «${r.escrito}» no se llevó a ningún medidor: esa placa no está registrada (posiblemente sea ${r.equipo.posiblePlaca.placa}).`,
      });
    }
    if (ilegible) faltas.push({ clase: 'por_completar', motivo: `No se entendió la lectura «${l.valor}» de «${r.escrito}».` });
    if (!clase) {
      faltas.push({ clase: 'por_completar', motivo: `No se sabe si la lectura de «${r.escrito}» es de kilómetros o de horas.` });
    }
    aparta('lecturas', n, faltas, datos);
  });

  return { lista, cambios, trabajos, actividades, lecturas, apartados };
}

/**
 * Lo que el mensaje registra también en Mantenimientos (RF-9h): sus trabajos con clase y
 * los «operativo» que resuelven correctivos, con la forma de la spec 030.
 */
export function mantenimientosDelMensaje(lectura: Pick<LecturaDelMensaje, 'trabajos' | 'cambios'>): MantenimientoDelReporte[] {
  return [
    ...lectura.trabajos.flatMap(mantenimientosDelTrabajo),
    ...lectura.cambios.flatMap((c) => mantenimientoDelCambio(c.equipo, c.cambio)),
  ];
}

/**
 * Lleva lo leído de un mensaje a la bitácora del día (RF-9b a RF-9f, RF-15), con las
 * reglas de arriba: la lista reemplaza, los cambios se anotan, los trabajos y las
 * actividades se mezclan por id. La misma función la usa el servidor al procesar el
 * mensaje y al reintentar, así que repetir da lo mismo que una vez.
 */
export function llevarAlDia(
  bitacora: SeccionesDeLaBitacoraOcc,
  lectura: LecturaDelMensaje,
  datos: { origen: Origen; dudosa: boolean; ahora: string; recibidoEn?: string },
): SeccionesDeLaBitacoraOcc {
  let dia = bitacora;
  if (lectura.lista) {
    dia = reemplazarLista(dia, { ...lectura.lista, origen: datos.origen, dudosa: datos.dudosa, recibidoEn: datos.recibidoEn }, datos.ahora);
  }
  for (const c of lectura.cambios) dia = anotarCambio(dia, c.equipo, c.cambio, c.id);
  return {
    ...dia,
    trabajos: mezclarRenglones(dia.trabajos, lectura.trabajos),
    actividades: mezclarRenglones(dia.actividades, lectura.actividades),
  };
}

/**
 * ¿El mensaje no trae nada para la bitácora? Entonces no se abre un día por él. Lo que queda sin
 * confirmar sí lo abre (060/RF-67): si no, no se vería en ningún lado.
 */
export function lecturaVacia(lectura: LecturaDelMensaje): boolean {
  return (
    !lectura.lista &&
    lectura.cambios.length === 0 &&
    lectura.trabajos.length === 0 &&
    lectura.actividades.length === 0 &&
    lectura.apartados.length === 0
  );
}

/* ── Lo que llega a un día cerrado (060/RF-52) ─────────────────────────── */

/** Un renglón reconocido de un mensaje que llegó con el día cerrado. */
export interface RenglonReconocido {
  seccion: RenglonDeEmpresaApartado['seccion'];
  vehiculoId: string | null;
  posiblePlaca: string | null;
  /** Con los mismos campos de un renglón apartado: se leen con `lecturaDelApartado`. */
  datos: Record<string, unknown>;
}

/**
 * Lo que un mensaje habría llevado a la bitácora y a los medidores, para guardarlo en el anexo
 * si el día ya está cerrado (060/RF-52). Lo apartado no va: cada uno ya tiene su renglón.
 */
export function loReconocido(lectura: LecturaDelMensaje): RenglonReconocido[] {
  const renglon = (
    seccion: RenglonReconocido['seccion'],
    equipo: Pick<EquipoDelRenglon, 'vehiculoId' | 'escrito' | 'posiblePlaca'> | null,
    datos: Record<string, unknown>,
  ): RenglonReconocido => ({
    seccion,
    vehiculoId: equipo?.vehiculoId ?? null,
    posiblePlaca: equipo?.posiblePlaca?.placa ?? null,
    datos: { escrito: equipo?.escrito ?? '', ...datos },
  });
  return [
    ...(lectura.lista?.estadoEquipos ?? []).map((e) => renglon('estado_equipos', e, { estado: e.estado, motivo: e.motivo })),
    ...(lectura.lista?.pendientes ?? []).map((p) => renglon('pendientes', p.equipo, { texto: p.texto })),
    ...lectura.cambios.map((c) => renglon('cambios', c.equipo, { estado: c.cambio.estado, texto: c.cambio.texto })),
    ...lectura.trabajos.map((t) => renglon('trabajos', t, { tipo: t.tipo, descripcion: t.descripcion })),
    ...lectura.actividades.map((a) => renglon('actividades', a.equipo, { persona: a.persona, descripcion: a.descripcion })),
    ...lectura.lecturas.map((l) =>
      renglon('lecturas', { vehiculoId: l.vehiculoId, escrito: l.escrito, posiblePlaca: null }, {
        valor: l.valor,
        unidad: l.clase === 'odometro' ? 'km' : 'horas',
      }),
    ),
  ];
}

/* ── Identificar y completar un renglón (060/RF-37 a RF-47) ────────────── */

/** Lo que corrige quien identifica un renglón: solo lo que cambia. */
export type CorreccionDelApartado = Record<string, unknown> & { vehiculoId?: string | null };

/** Qué decir cuando, con el equipo puesto, el renglón se quedó sin nada que guardar. */
const FALTA_DEL_RENGLON: Record<RenglonDeEmpresaApartado['seccion'], string> = {
  estado_equipos: 'Falta si está operativo o inoperativo.',
  cambios: 'Falta qué pasó con el equipo.',
  trabajos: 'Falta qué se hizo.',
  lecturas: 'Falta la lectura.',
  actividades: 'Falta qué se hizo.',
  pendientes: 'Falta qué queda pendiente.',
};

/** Las secciones con renglones que se pueden identificar o completar. */
export function seIdentifica(seccion: string): seccion is RenglonDeEmpresaApartado['seccion'] {
  return Object.hasOwn(FALTA_DEL_RENGLON, seccion);
}

/** El equipo que ya se sabe que es un renglón apartado, aunque le falte otra cosa. */
export function equipoDelApartado(datos: Record<string, unknown> | null): string | null {
  return typeof datos?.vehiculoId === 'string' ? datos.vehiculoId : null;
}

/**
 * El equipo que un renglón sin confirmar nombra, si con los equipos de ahora ya se reconoce: se
 * aprendió el nombre o se registró el equipo (060/RF-39, RF-44). `null` si no hay nada que
 * corregir solo:
 *
 *  · está «por revisar», lo marcaron repetido, o ya se sabe qué equipo es y le falta otra cosa;
 *  · podía ser de varios y ahora parece ser uno que no estaba entre ellos (RF-41). La IA pudo
 *    leer el tipo o la marca en otra parte del mensaje, y aquí solo queda el nombre. Vale si lo
 *    dice la placa o un nombre en WhatsApp, que alguien escribió para ese equipo.
 */
export function equipoQueAhoraSeReconoce(
  renglon: { seccion: string; estado: EstadoSinConfirmar | null; datos: Record<string, unknown> | null },
  vehiculos: readonly VehiculoConocido[],
): string | null {
  const { seccion, estado, datos } = renglon;
  if (!seIdentifica(seccion) || estado === null || estado === 'por_revisar' || estado === 'repetido') return null;
  if (equipoDelApartado(datos) || typeof datos?.escrito !== 'string') return null;
  const { vehiculoId, como } = reconocerEquipoDeEmpresa(datos.escrito, vehiculos);
  if (!vehiculoId) return null;
  const candidatos = candidatosDe(datos);
  const loDiceElNombre = como === 'placa' || como === 'nombre_whatsapp';
  return loDiceElNombre || candidatos.length === 0 || candidatos.includes(vehiculoId) ? vehiculoId : null;
}

/**
 * Vuelve a leer un renglón apartado con lo que corrigió una persona (060/RF-42, RF-43), con las
 * mismas reglas que si hubiera llegado así. Pura.
 *
 *  · Lo que no viene en la corrección se queda como estaba: se puede mandar solo el equipo.
 *  · Lo escrito en el mensaje sale siempre de lo guardado, nunca de la corrección (RF-46).
 *  · Si pasa, devuelve la lectura para llevarla al día. Si no, el renglón con lo corregido, su
 *    clase y su motivo nuevos; `original` es cómo estaba antes de que alguien lo tocara.
 */
export function corregirApartado(
  seccion: RenglonDeEmpresaApartado['seccion'],
  datos: Record<string, unknown> | null,
  correccion: CorreccionDelApartado,
  vehiculos: readonly VehiculoConocido[],
  origen: Origen,
  fecha: string,
): { lectura: LecturaDelMensaje } | { falta: Pick<RenglonDeEmpresaApartado, 'clase' | 'motivo' | 'datos'> } {
  const de = (campo: string, enLosDatos = campo): string => {
    const valor = correccion[campo] === undefined ? datos?.[enLosDatos] : correccion[campo];
    return typeof valor === 'string' ? valor : '';
  };
  const numero = correccion.valor === undefined ? datos?.valor : correccion.valor;
  const valor = typeof numero === 'number' || typeof numero === 'string' ? numero : null;
  const pedido = correccion.vehiculoId === undefined ? equipoDelApartado(datos) : correccion.vehiculoId;
  const vehiculoId = vehiculos.some((v) => v.id === pedido) ? pedido : null;
  const equipo = typeof datos?.escrito === 'string' ? datos.escrito : '';

  const leer = (): { propuesta: PropuestaDeEmpresa; campos: Record<string, unknown> } => {
    switch (seccion) {
      case 'estado_equipos': {
        const campos = { estado: de('estado'), motivo: de('motivo') };
        return { propuesta: { lista: { equipos: [{ equipo, ...campos }] } }, campos };
      }
      case 'cambios': {
        const campos = { estado: de('estado'), texto: de('texto') };
        return { propuesta: { cambios: [{ equipo, ...campos }] }, campos };
      }
      case 'trabajos': {
        const tipo = de('tipo_trabajo', 'tipo');
        const descripcion = de('descripcion');
        return { propuesta: { trabajos: [{ equipo, tipo_trabajo: tipo, descripcion }] }, campos: { tipo, descripcion } };
      }
      case 'lecturas': {
        const campos = { valor, unidad: de('unidad') };
        return { propuesta: { lecturas: [{ equipo, ...campos }] }, campos };
      }
      case 'actividades': {
        const campos = { persona: de('persona'), descripcion: de('descripcion') };
        return {
          propuesta: { informe: { persona: campos.persona, actividades: [{ equipo, descripcion: campos.descripcion }] } },
          campos,
        };
      }
      case 'pendientes': {
        const campos = { texto: de('texto') };
        return { propuesta: { lista: { notas: [{ equipo, ...campos }] } }, campos };
      }
    }
  };
  const { propuesta, campos } = leer();
  const lectura = leerMensajeDeEmpresa(propuesta, vehiculos, origen, vehiculoId, null, fecha);
  const [apartado] = lectura.apartados;
  if (!apartado && loReconocido(lectura).length > 0) return { lectura };
  return {
    falta: {
      clase: apartado?.clase ?? 'por_completar',
      motivo: apartado?.motivo ?? FALTA_DEL_RENGLON[seccion],
      datos: {
        ...datos,
        ...campos,
        escrito: equipo,
        candidatos: apartado?.datos.candidatos ?? [],
        vehiculoId,
        original: datos?.original ?? datos,
      },
    },
  };
}

/**
 * El estado de un equipo que ya tiene el suyo ese día (060/RF-16): confirmarlo reemplazaría lo
 * que dijo la lista, así que sigue sin confirmar hasta que alguien diga que no es repetido.
 * `null` si no se repite.
 *
 *  · Esa decisión vale para los equipos de los que se tomó. Si después eligen otro equipo que
 *    también tiene su estado, se vuelve a preguntar.
 *  · El estado que escribió este mismo renglón no cuenta: es un reintento.
 */
export function faltaPorRepetido(
  bitacora: Pick<SeccionesDeLaBitacoraOcc, 'estadoEquipos'>,
  lectura: LecturaDelMensaje,
  renglon: { datos: Record<string, unknown> | null; repetido: boolean | null; origen: Origen },
): Pick<RenglonDeEmpresaApartado, 'clase' | 'motivo' | 'datos'> | null {
  const { datos, repetido, origen } = renglon;
  const nuevo = lectura.lista?.estadoEquipos[0];
  const vehiculoId = nuevo?.vehiculoId;
  if (!nuevo || !vehiculoId) return null;
  if (repetido === false && [equipoDelApartado(datos), ...candidatosDe(datos)].includes(vehiculoId)) return null;
  const yaEsta = bitacora.estadoEquipos.some(
    (e) => e.vehiculoId === vehiculoId && e.estado !== null && e.origen?.mensajeId !== origen.mensajeId,
  );
  if (!yaEsta) return null;
  return {
    clase: 'posible_repetido',
    motivo: 'Ese equipo ya tiene su estado en este día.',
    datos: {
      ...datos,
      estado: nuevo.estado,
      motivo: nuevo.motivo,
      candidatos: [vehiculoId],
      vehiculoId,
      original: datos?.original ?? datos,
    },
  };
}

/**
 * Lleva al día un renglón identificado (060/RF-42). Como `llevarAlDia`, pero el estado de un
 * equipo y un pendiente entran junto a los que hay: uno solo no es una lista nueva, que
 * reemplazaría la del día.
 */
export function llevarRenglonAlDia(
  bitacora: SeccionesDeLaBitacoraOcc,
  lectura: LecturaDelMensaje,
  datos: { origen: Origen; ahora: string },
): SeccionesDeLaBitacoraOcc {
  const dia = llevarAlDia(bitacora, { ...lectura, lista: null }, { ...datos, dudosa: false });
  const conEstado = (lectura.lista?.estadoEquipos ?? []).reduce(
    (antes, renglon) => agregarEstadoAlDia(antes, { ...renglon, origen: datos.origen }),
    dia,
  );
  return { ...conEstado, pendientes: mezclarRenglones(conEstado.pendientes, lectura.lista?.pendientes ?? []) };
}

/* ── La bitácora en el panel (RF-18 a RF-24) ───────────────────────────── */

/** Cómo se ve un día en la lista (RF-23): el armado de la 024, o cerrada, o anulada. */
export type EstadoDelDiaDeEmpresa = 'en_espera' | 'armada' | 'incompleta' | 'cerrada' | 'anulada';

/**
 * El estado de un día de la bitácora de una empresa (RF-23). Anulada gana a todo —lo
 * anulado no es lo que pasó—, después cerrada, y si no, lo que diga el armado del día
 * (`whatsapp_dias_empresa`). Sin armado todavía, en espera.
 */
export function estadoDelDiaDeEmpresa(dia: {
  anulada: boolean;
  cerrada: boolean;
  armado: 'en_espera' | 'armada' | 'incompleta' | null;
}): EstadoDelDiaDeEmpresa {
  if (dia.anulada) return 'anulada';
  if (dia.cerrada) return 'cerrada';
  return dia.armado ?? 'en_espera';
}

/**
 * El día filtrado por equipo y por estado (RF-24). El equipo es su llave dentro del día
 * (`claveDelEquipo`: el ligado, o lo escrito); el estado, cómo quedó al final
 * (`estadoActual`). Filtrar por estado deja los trabajos, actividades y pendientes de los
 * equipos que quedaron así; sin filtros, el día entero.
 */
export function filtrarDia<S extends Pick<SeccionesDeLaBitacoraOcc, 'estadoEquipos' | 'trabajos' | 'actividades' | 'pendientes'>>(
  dia: S,
  filtro: { equipo?: string | null; estado?: EstadoDeEquipo | null },
): S {
  const { equipo, estado } = filtro;
  if (!equipo && !estado) return dia;
  const estados = dia.estadoEquipos.filter(
    (r) => (!equipo || claveDelEquipo(r) === equipo) && (!estado || estadoActual(r) === estado),
  );
  const claves = estado ? new Set(estados.map(claveDelEquipo)) : null;
  const pasa = (e: EquipoDelRenglon | null) =>
    !!e && (!equipo || claveDelEquipo(e) === equipo) && (!claves || claves.has(claveDelEquipo(e)));
  return {
    ...dia,
    estadoEquipos: estados,
    trabajos: dia.trabajos.filter(pasa),
    actividades: dia.actividades.filter((a) => pasa(a.equipo)),
    pendientes: dia.pendientes.filter((p) => pasa(p.equipo)),
  };
}

/**
 * Lo que impide guardar una corrección del panel (RF-18), o `null`. Lo que el contrato ya
 * revisa —tipos, textos vacíos— no se repite aquí: esto es lo que mira entre renglones.
 * Dos renglones con el mismo id se pisarían al volver a procesar un mensaje (RF-15), y un
 * equipo dos veces en el estado del día no se sabe cómo quedó.
 */
export function faltaDeLaCorreccion(
  dia: Partial<Pick<SeccionesDeLaBitacoraOcc, 'estadoEquipos' | 'trabajos' | 'actividades' | 'pendientes'>>,
): string | null {
  const ids = [
    ...(dia.estadoEquipos ?? []),
    ...(dia.trabajos ?? []),
    ...(dia.actividades ?? []),
    ...(dia.pendientes ?? []),
  ].map((r) => r.id);
  if (new Set(ids).size !== ids.length) return 'Hay dos renglones con el mismo id: recargue la bitácora y vuelva a corregir.';
  const claves = (dia.estadoEquipos ?? []).map(claveDelEquipo);
  const repetida = claves.find((c, i) => claves.indexOf(c) !== i);
  if (repetida) {
    const renglon = (dia.estadoEquipos ?? []).find((r) => claveDelEquipo(r) === repetida)!;
    return `«${renglon.escrito}» está dos veces en el estado de los equipos.`;
  }
  return null;
}

/**
 * Un equipo de la lista que quedó en «No se pudo guardar» y alguien completó (RF-11): entra
 * al estado del día sin reemplazar la lista. Si el equipo ya tiene renglón (llegó por un
 * cambio del día), toma el estado y el motivo y conserva sus cambios.
 */
export function agregarEstadoAlDia(
  bitacora: SeccionesDeLaBitacoraOcc,
  renglon: EstadoDelEquipo,
): SeccionesDeLaBitacoraOcc {
  const clave = claveDelEquipo(renglon);
  const existente = bitacora.estadoEquipos.find((r) => claveDelEquipo(r) === clave);
  if (!existente) return { ...bitacora, estadoEquipos: [...bitacora.estadoEquipos, renglon] };
  return {
    ...bitacora,
    estadoEquipos: bitacora.estadoEquipos.map((r) =>
      r === existente ? { ...r, estado: renglon.estado, motivo: renglon.motivo, origen: renglon.origen ?? r.origen } : r,
    ),
  };
}
