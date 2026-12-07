/**
 * Tesorería de Elemental con lo aprobado (spec 058). Reglas puras: sin I/O, como todo `shared/rules`.
 *
 * ── Por qué un estado aparte ──
 *
 * Cada clase de requisición tiene su propio estado, que dice en qué va su trámite: una de compra
 * está Aprobada, Comprada o Recibida (036, 046); una de pago, Aprobada o Pagada (037); una de OCC,
 * Autorizada o Pagada (047). Ninguno de esos dice lo que la Auxiliar necesita saber para llevar el
 * control: si falta comprar, si falta pagar o si ya se pagó. Una compra Recibida puede seguir sin
 * pagarse, y una Aprobada puede tener ya una parte comprada y pagada. Por eso Tesorería mira, para
 * todas las clases, **lo comprado y lo pagado**, y no el estado del trámite.
 *
 * El estado en Tesorería **se calcula, no se guarda**: sale de los renglones, las compras y los
 * pagos vigentes. Guardarlo obligaría a mantenerlo al día en cada compra, pago y anulación, y sin
 * transacciones en Neon eso es un desfase esperando a ocurrir.
 *
 * ── Por comprar gana ──
 *
 * Mientras a una de compra le falte algún renglón por comprar, está Por comprar, aunque ya tenga
 * compras y pagos (D6). Lo que la Auxiliar tiene pendiente con ella es comprar, y eso no se puede
 * esconder detrás de un «Pagada en parte».
 */
import { normalizar } from './texto';

/** Los estados en Tesorería (RF-8). En Aprobadas solo están los tres primeros; Pagada va en Pagadas (D14). */
export type EstadoEnTesoreria = 'por_comprar' | 'por_pagar' | 'pagada_en_parte' | 'pagada';

export const NOMBRE_DEL_ESTADO_EN_TESORERIA: Record<EstadoEnTesoreria, string> = {
  por_comprar: 'Por comprar',
  por_pagar: 'Por pagar',
  pagada_en_parte: 'Pagada en parte',
  pagada: 'Pagada',
};

/** Las tres clases que llegan a Tesorería (RF-7). */
export type ClaseEnTesoreria = 'compra' | 'pago' | 'occ';

/**
 * Lo que hace falta saber de una requisición para su estado. En una de compra, la cantidad
 * aprobada de cada renglón (0 si se recortó al aprobar) y si tiene compra vigente, y cada compra
 * vigente con su valor y lo pagado. En una de pago, lo aprobado y lo pagado. En una de OCC, cada
 * línea con su respuesta, su valor y lo pagado.
 */
export type ParaElEstadoEnTesoreria =
  | {
      clase: 'compra';
      renglones: readonly { aprobada: number; conCompraVigente: boolean }[];
      compras: readonly { valor: number; pagado: number }[];
    }
  | { clase: 'pago'; aprobado: number; pagado: number }
  | {
      clase: 'occ';
      lineas: readonly { respuesta: 'autorizada' | 'no_autorizada' | null; valor: number; pagado: number }[];
    };

/** Lo que va por pagar y lo pagado, como en la 037 (`estadoTrasPagos`): nada pagado, una parte o todo. */
function segunLoPagado(porPagar: number, pagado: number): EstadoEnTesoreria {
  if (pagado <= 0) return 'por_pagar';
  return pagado >= porPagar ? 'pagada' : 'pagada_en_parte';
}

const sumar = (valores: readonly number[]) => valores.reduce((total, v) => total + v, 0);

/** El estado en Tesorería de una requisición aprobada o autorizada (RF-8 a RF-12, D6). */
export function estadoEnTesoreria(r: ParaElEstadoEnTesoreria): EstadoEnTesoreria {
  switch (r.clase) {
    case 'compra': {
      // RF-9, D6: un renglón aprobado sin compra vigente la deja Por comprar. El recortado a 0 no cuenta.
      if (r.renglones.some((x) => x.aprobada > 0 && !x.conCompraVigente)) return 'por_comprar';
      return segunLoPagado(sumar(r.compras.map((c) => c.valor)), sumar(r.compras.map((c) => c.pagado)));
    }
    case 'pago':
      return segunLoPagado(r.aprobado, r.pagado);
    case 'occ': {
      // RF-10b: solo cuentan las líneas autorizadas (047).
      const autorizadas = r.lineas.filter((l) => l.respuesta === 'autorizada');
      return segunLoPagado(sumar(autorizadas.map((l) => l.valor)), sumar(autorizadas.map((l) => l.pagado)));
    }
  }
}

/* ── La bandeja: vencida, orden, cifras y filtros (T2) ── */

/**
 * Una fila de Aprobadas o de Pagadas, de cualquier clase. `codigo`: «RQ-0041», «SC-0577»…;
 * `textos`: qué se pide o a quién se paga, para buscar; `paraCuando`: en OCC, el viernes de entrega
 * (`YYYY-MM-DD`); `valor`: lo aprobado o lo autorizado (D8); `porPagar`: lo que les falta a sus
 * compras, a su valor aprobado o a sus líneas autorizadas; `ultimoPago`: el día del último pago
 * vigente, para Pagadas.
 */
export interface FilaEnTesoreria {
  clase: ClaseEnTesoreria;
  codigo: string;
  lugar: { id: string; nombre: string };
  textos: readonly string[];
  paraCuando: string | null;
  urgente: boolean;
  valor: number;
  porPagar: number;
  estado: EstadoEnTesoreria;
  ultimoPago: string | null;
}

/** Vencida (RF-13a, D8): el «para cuándo» (en OCC, el viernes) ya pasó y no está pagada. */
export function estaVencidaEnTesoreria(f: Pick<FilaEnTesoreria, 'paraCuando' | 'estado'>, hoy: string): boolean {
  return f.paraCuando !== null && f.paraCuando < hoy && f.estado !== 'pagada';
}

/**
 * El orden de Aprobadas (RF-15): las vencidas primero, después las urgentes, después la que se
 * necesita antes, y las que no tienen fecha al final. OCC no tiene urgencia: va por su viernes. El
 * número desempata, para que la lista no baile.
 */
export function ordenDeAprobadas<T extends FilaEnTesoreria>(lista: readonly T[], hoy: string): T[] {
  const peso = (f: T) => (estaVencidaEnTesoreria(f, hoy) ? 0 : f.urgente ? 1 : 2);
  return [...lista].sort(
    (a, b) =>
      peso(a) - peso(b) ||
      (a.paraCuando ?? '9999-12-31').localeCompare(b.paraCuando ?? '9999-12-31') ||
      a.codigo.localeCompare(b.codigo),
  );
}

/** El orden de Pagadas (RF-15d): la de último pago más reciente primero. */
export function ordenDePagadas<T extends FilaEnTesoreria>(lista: readonly T[]): T[] {
  return [...lista].sort((a, b) => (b.ultimoPago ?? '').localeCompare(a.ultimoPago ?? '') || a.codigo.localeCompare(b.codigo));
}

/** Las cifras de encima de Aprobadas (RF-13), siempre de la lista entera: no cambian al filtrar. */
export interface ResumenDeAprobadas {
  porComprar: number;
  /** Por pagar o pagadas en parte. */
  porPagar: number;
  /** Lo que les falta por pagar a esas. */
  valorPorPagar: number;
  vencidas: number;
}

export function resumenDeAprobadas(lista: readonly FilaEnTesoreria[], hoy: string): ResumenDeAprobadas {
  const porPagar = lista.filter((f) => f.estado === 'por_pagar' || f.estado === 'pagada_en_parte');
  return {
    porComprar: lista.filter((f) => f.estado === 'por_comprar').length,
    porPagar: porPagar.length,
    valorPorPagar: sumar(porPagar.map((f) => f.porPagar)),
    vencidas: lista.filter((f) => estaVencidaEnTesoreria(f, hoy)).length,
  };
}

/** Los filtros de Aprobadas (RF-14). `null` o vacío: sin ese filtro. Las fechas, del «para cuándo». */
export interface FiltrosDeAprobadas {
  lugar: string | null;
  clase: ClaseEnTesoreria | null;
  estado: EstadoEnTesoreria | null;
  desde: string | null;
  hasta: string | null;
  texto: string;
}

export const SIN_FILTROS_DE_APROBADAS: FiltrosDeAprobadas = { lugar: null, clase: null, estado: null, desde: null, hasta: null, texto: '' };

/** Los filtros de Pagadas (RF-15c). Las fechas, del último pago. */
export type FiltrosDePagadas = Omit<FiltrosDeAprobadas, 'estado'>;

export const SIN_FILTROS_DE_PAGADAS: FiltrosDePagadas = { lugar: null, clase: null, desde: null, hasta: null, texto: '' };

/**
 * ¿Responde a lo buscado? Por número («RQ-0041», «rq41», «41»), por lo que se pide o a quién se paga
 * y por el lugar, sin distinguir mayúsculas ni tildes.
 */
function coincideEnTesoreria(f: FilaEnTesoreria, texto: string): boolean {
  const buscado = normalizar(texto);
  if (!buscado) return true;
  const numero = /^([a-z]{2}-?\s*)?0*(\d+)$/.exec(buscado);
  const delCodigo = /(\d+)$/.exec(f.codigo);
  if (numero && delCodigo && Number(numero[2]) === Number(delCodigo[1])) return true;
  return [f.codigo, f.lugar.nombre, ...f.textos].some((campo) => normalizar(campo).includes(buscado));
}

/** ¿La fecha está en el rango? Sin fecha no pasa cuando el rango tiene alguna punta. */
function enElRango(fecha: string | null, desde: string | null, hasta: string | null): boolean {
  if (!desde && !hasta) return true;
  if (!fecha) return false;
  return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
}

/** ¿Pasa los filtros de Aprobadas? (RF-14). */
export function pasaLosFiltrosDeAprobadas(f: FilaEnTesoreria, filtros: FiltrosDeAprobadas): boolean {
  if (filtros.lugar && f.lugar.id !== filtros.lugar) return false;
  if (filtros.clase && f.clase !== filtros.clase) return false;
  if (filtros.estado && f.estado !== filtros.estado) return false;
  if (!enElRango(f.paraCuando, filtros.desde, filtros.hasta)) return false;
  return coincideEnTesoreria(f, filtros.texto);
}

/** ¿Pasa los filtros de Pagadas? (RF-15c). */
export function pasaLosFiltrosDePagadas(f: FilaEnTesoreria, filtros: FiltrosDePagadas): boolean {
  if (filtros.lugar && f.lugar.id !== filtros.lugar) return false;
  if (filtros.clase && f.clase !== filtros.clase) return false;
  if (!enElRango(f.ultimoPago, filtros.desde, filtros.hasta)) return false;
  return coincideEnTesoreria(f, filtros.texto);
}
