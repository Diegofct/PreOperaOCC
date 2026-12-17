/**
 * Lo sin confirmar en los reportes de una obra: los dos totales, y lo que no entró en ninguno
 * (spec 060, RF-29 a RF-33, RF-35, RF-55). Funciones puras, sin I/O.
 *
 * Las cuentas de `reportes.ts` no cambian: son el total **confirmado**. Aquí se les suma lo que
 * reportaron por WhatsApp y todavía no está confirmado, y lo que llegó después del cierre. Lo usan
 * la pantalla, el Excel y el asistente, para que los tres den las mismas cifras.
 *
 * Las medidas de los totales y las de cada fila pueden ser distintas: las cantidades de dos ítems del
 * presupuesto no se suman entre sí, así que Actividades no tiene total, solo el de cada ítem.
 *
 * ── Una máquina o una persona no suma dos veces en un día ──
 *
 * La bitácora lleva una sola fila de cada una por día, y completar un renglón reemplaza la que
 * haya. Sumar los dos daría un total que la bitácora nunca va a tener. Por eso lo que ya está
 * ese día queda por fuera, dicho con su motivo: si está confirmado, o si ya lo sumó otro renglón.
 *
 * Con lo que no se sabe qué es, dos nombres iguales del **mismo** mensaje son dos —nadie escribe
 * dos veces la misma en su lista— y los de mensajes distintos son uno, el reporte que se reenvió.
 *
 * Las actividades, los ensayos y los viajes sí se repiten en un día, y suman todos. De los viajes, el
 * que trae un vale que ya se contó no (RF-18).
 */
import { nombreDeEnsayo } from '@/shared/catalogos/bitacora';
import { CLAVE_OTRA_ACTIVIDAD } from '@/shared/catalogos/presupuesto';
import { TIPOS_VEHICULO_POR_ID } from '@/shared/catalogos/tipos-vehiculo';

import { actividadDelCatalogo, type CatalogoDeActividades } from './actividades-de-obra';
import { lecturaDelApartadoDeObra, type NombresDeLaObra } from './apartados-de-obra';
import { mismoVale } from './cantera';
import { horasDeLaPersona, type PersonaConHoras } from './horas';
import { avanceDeMedidor, medidorDeClase, type ClaseDeMedidor } from './jornada';
import { totalesReportados, type EstadoSinConfirmar, type RenglonDelDiaSinConfirmar, type TotalesReportados } from './por-confirmar';
import { claveDeCantidad, CONDICION_LLUVIA, type ActividadFueraDelPresupuesto, type CantidadDeItem } from './reportes';
import { claveDeNombreEnWhatsapp } from './whatsapp';
import type { RenglonReconocidoDeObra } from './whatsapp-automatico';

type Datos = Record<string, unknown>;

/** Una bitácora del periodo, con lo que tiene sin confirmar y lo que llegó después de cerrarla. */
export interface DiaDeObraSinConfirmar {
  fecha: string;
  sinConfirmar: readonly RenglonDelDiaSinConfirmar[];
  anexo: readonly RenglonDelDiaSinConfirmar[];
}

/** Los dos totales de una medida, con sus partes. */
export type CuentaDeObra = Omit<TotalesReportados, 'fuera'>;

/** Por qué un renglón no entró en el total reportado. */
export const MOTIVOS_DE_FUERA = ['por_revisar', 'posible_repetido', 'repetido', 'ya_estaba', 'sin_cantidad'] as const;
export type MotivoDeFuera = (typeof MOTIVOS_DE_FUERA)[number];

export const NOMBRE_DE_MOTIVO_DE_FUERA: Record<MotivoDeFuera, string> = {
  por_revisar: 'Por revisar',
  posible_repetido: 'Posible repetido',
  repetido: 'Repetido',
  ya_estaba: 'Ya se contó',
  sin_cantidad: 'Sin una cantidad que se pueda sumar',
};

/** Un renglón que no está confirmado, o que llegó después del cierre. */
export interface RenglonSinConfirmar {
  id: string;
  fecha: string;
  seccion: string;
  /** `null` si se reconoció todo y solo llegó tarde. */
  estado: EstadoSinConfirmar | null;
  /** Llegó después del cierre (RF-55). */
  delAnexo: boolean;
  /** Qué es, con lo que escribieron (RF-30). */
  titulo: string;
  detalle: string;
  motivo: string;
  reportadoPor: string;
  recibidoEn: string;
}

export interface RenglonSinConfirmarDelReporte extends RenglonSinConfirmar {
  /** Por qué no sumó, o `null` si está en el total reportado. */
  fuera: MotivoDeFuera | null;
}

/** Una máquina, una persona, un ítem… con algo sin confirmar, y sus dos totales en cada medida. */
export interface FilaConDosTotales<M extends string> {
  clave: string;
  /** Su nombre en Kontrola o, si no se sabe cuál es, como lo escribieron (RF-30). */
  nombre: string;
  sinIdentificar: boolean;
  /** En qué se mide, si cada fila tiene la suya. */
  unidad?: string;
  totales: Record<M, CuentaDeObra>;
}

export interface SinConfirmarDelReporte<T extends string, F extends string = T> {
  totales: Record<T, CuentaDeObra>;
  /** Solo las que suman algo que no está confirmado. */
  filas: FilaConDosTotales<F>[];
  lista: RenglonSinConfirmarDelReporte[];
  /** Cuántos quedaron por fuera de los totales, por motivo (RF-31 a RF-33). */
  fuera: Record<MotivoDeFuera, number>;
}

/** Con lo que hace falta para contarlo. */
interface RenglonSuelto extends RenglonSinConfirmar {
  mensajeId: string;
  datos: Datos | null;
}

/** Los renglones de unas secciones, o de todas con `null`, también los que vienen dentro de un mensaje del anexo. */
function renglonesDe(
  secciones: readonly string[] | null,
  dias: readonly DiaDeObraSinConfirmar[],
  nombres: NombresDeLaObra,
): RenglonSuelto[] {
  const esDeEllas = (seccion: string) => secciones === null || secciones.includes(seccion);
  const enOrden = [...dias].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const sueltos = (dia: DiaDeObraSinConfirmar, r: RenglonDelDiaSinConfirmar, delAnexo: boolean): RenglonSuelto[] => {
    const suelto = (id: string, seccion: string, datos: Datos | null): RenglonSuelto => ({
      id,
      fecha: dia.fecha,
      seccion,
      estado: r.estado,
      delAnexo,
      ...lecturaDelApartadoDeObra(seccion, datos, nombres),
      motivo: r.motivo,
      reportadoPor: r.reportadoPor,
      recibidoEn: r.recibidoEn,
      mensajeId: r.mensajeId,
      datos,
    });
    // Un mensaje entero que llegó tarde: sus renglones van juntos en uno (RF-52).
    if (Array.isArray(r.datos?.renglones)) {
      return (r.datos.renglones as RenglonReconocidoDeObra[]).flatMap((x, n) =>
        esDeEllas(x.seccion) ? [suelto(`${r.id}-${n}`, x.seccion, x.datos)] : [],
      );
    }
    return esDeEllas(r.seccion) ? [suelto(r.id, r.seccion, r.datos)] : [];
  };
  return enOrden.flatMap((dia) => [
    ...dia.sinConfirmar.flatMap((r) => sueltos(dia, r, false)),
    ...dia.anexo.flatMap((r) => sueltos(dia, r, true)),
  ]);
}

/**
 * Los renglones sin confirmar de una sección, sin contarlos: lo que muestran «En las obras» de OCC y
 * la Bitácora de Geolab, que son listas y no tienen totales (RF-28). Sin sección, los de todas: la
 * bitácora de un día, para el asistente.
 */
export function listaSinConfirmar(
  seccion: string | null,
  dias: readonly DiaDeObraSinConfirmar[],
  nombres: NombresDeLaObra,
): RenglonSinConfirmar[] {
  return renglonesDe(seccion === null ? null : [seccion], dias, nombres).map(({ mensajeId: _, datos: __, ...renglon }) => renglon);
}

/** Lo que cambia de un reporte a otro. */
interface Pedido<T extends string, F extends string> {
  secciones: readonly string[];
  medidas: readonly T[];
  /** Las de cada fila. Vacías, el reporte no lleva filas. */
  medidasDeFila: readonly F[];
  dias: readonly DiaDeObraSinConfirmar[];
  nombres: NombresDeLaObra;
  /** El total confirmado del reporte, como ya lo da `reportes.ts`. */
  confirmado: Record<T, number>;
  /** Lo confirmado de cada fila. */
  confirmadoDe: (id: string) => Partial<Record<F, number>>;
  /** Solo en lo que va una vez por día: ¿ya está confirmado ese día? Sin esto, suma cada vez. */
  yaEsta?: (fecha: string, id: string) => boolean;
  /** ¿Es lo mismo que otro renglón que ya se contó? */
  esElMismo?: (a: Datos, b: Datos) => boolean;
  deQuien: (datos: Datos) => { id: string | null; nombre: string | undefined; escrito: string; unidad?: string };
  /** Lo que suma, o `null` si no trae una cantidad legible (RF-33). */
  cantidades: (datos: Datos, id: string | null, seccion: string) => Partial<Record<T | F, number>> | null;
}

const esId = (valor: unknown): valor is string => typeof valor === 'string' && valor !== '';
const textoDe = (valor: unknown): string => (typeof valor === 'string' ? valor.trim() : '');

function conDosTotales<T extends string, F extends string>(pedido: Pedido<T, F>): SinConfirmarDelReporte<T, F> {
  interface Aporte {
    clave: string;
    id: string | null;
    nombre: string;
    unidad?: string;
    fecha: string;
    mensajeId: string;
    delAnexo: boolean;
    datos: Datos;
    cantidades: Partial<Record<T | F, number>>;
  }
  const aportes: Aporte[] = [];
  const fuera: Record<MotivoDeFuera, number> = { por_revisar: 0, posible_repetido: 0, repetido: 0, ya_estaba: 0, sin_cantidad: 0 };

  const lista = renglonesDe(pedido.secciones, pedido.dias, pedido.nombres).map((r): RenglonSinConfirmarDelReporte => {
    const { mensajeId, datos: leidos, ...renglon } = r;
    const datos = leidos ?? {};
    const motivo = ((): MotivoDeFuera | null => {
      if (r.estado === 'por_revisar' || r.estado === 'posible_repetido' || r.estado === 'repetido') return r.estado;
      const { id, nombre, escrito, unidad } = pedido.deQuien(datos);
      const cantidades = pedido.cantidades(datos, id, r.seccion);
      if (!cantidades) return 'sin_cantidad';
      const clave = id ?? `e:${claveDeNombreEnWhatsapp(escrito)}`;
      const yaSumo =
        pedido.yaEsta !== undefined &&
        aportes.some((a) => a.fecha === r.fecha && a.clave === clave && (id !== null || (escrito !== '' && a.mensajeId !== mensajeId)));
      if (yaSumo || (id !== null && pedido.yaEsta?.(r.fecha, id))) return 'ya_estaba';
      if (aportes.some((a) => pedido.esElMismo?.(a.datos, datos))) return 'ya_estaba';
      const { fecha, delAnexo } = r;
      aportes.push({ clave, id, nombre: nombre ?? (escrito || 'Sin indicar'), unidad, fecha, mensajeId, delAnexo, datos, cantidades });
      return null;
    })();
    if (motivo) fuera[motivo]++;
    return { ...renglon, fuera: motivo };
  });

  const cuentas = <M extends T | F>(medidas: readonly M[], confirmado: Partial<Record<M, number>>, suyos: readonly Aporte[]) =>
    Object.fromEntries(
      medidas.map((m) => {
        const { fuera: _, ...cuenta } = totalesReportados(
          [{ cantidad: confirmado[m] ?? 0 }],
          suyos.flatMap((a) => {
            const cantidad = a.cantidades[m];
            return cantidad === undefined ? [] : [{ estado: null, cantidad, delAnexo: a.delAnexo }];
          }),
        );
        return [m, cuenta];
      }),
    ) as Record<M, CuentaDeObra>;

  const porClave = new Map<string, Aporte[]>();
  if (pedido.medidasDeFila.length > 0) {
    for (const a of aportes) porClave.set(a.clave, [...(porClave.get(a.clave) ?? []), a]);
  }
  const filas = [...porClave].map(([clave, suyos]) => ({
    clave,
    nombre: suyos[0].nombre,
    sinIdentificar: suyos[0].id === null,
    ...(suyos[0].unidad ? { unidad: suyos[0].unidad } : {}),
    totales: cuentas(pedido.medidasDeFila, suyos[0].id ? pedido.confirmadoDe(suyos[0].id) : {}, suyos),
  }));
  filas.sort(
    (a, b) => Number(a.sinIdentificar) - Number(b.sinIdentificar) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }),
  );

  return { totales: cuentas(pedido.medidas, pedido.confirmado, aportes), filas, lista, fuera };
}

/* ── Máquinas ──────────────────────────────────────────────────────────── */

const MEDIDAS_DE_MAQUINAS = ['horas', 'kilometros'] as const;
export type MedidaDeMaquinas = (typeof MEDIDAS_DE_MAQUINAS)[number];

const MEDIDA_DE: Record<ClaseDeMedidor, MedidaDeMaquinas> = { horometro: 'horas', odometro: 'kilometros' };

/** Con un decimal, como lo confirmado (`usoDeMaquinas`): si no, los dos totales no casarían. */
const conUnDecimal = (n: number) => Math.round(n * 10) / 10;

/**
 * Las horas y los kilómetros reportados. Una máquina conocida va en la medida de su medidor, igual
 * que lo confirmado; una sin identificar, en la que diga el mensaje o la de su tipo. Si no se sabe si
 * son horas o kilómetros, no se suma.
 */
export function maquinasSinConfirmar(datos: {
  dias: readonly DiaDeObraSinConfirmar[];
  partes: readonly { fecha: string; maquinaria: readonly { vehiculoId: string }[] }[];
  maquinas: readonly { vehiculoId: string; claseMedidor: ClaseDeMedidor; total: number }[];
  cifras: Record<MedidaDeMaquinas, number>;
  nombres: NombresDeLaObra;
  /** El medidor de un equipo que no sale en el reporte, si se conoce: el de otra obra. */
  claseDelEquipo: (id: string) => ClaseDeMedidor | undefined;
}): SinConfirmarDelReporte<MedidaDeMaquinas> {
  const { nombres } = datos;
  return conDosTotales({
    secciones: ['maquinaria'],
    medidas: MEDIDAS_DE_MAQUINAS,
    medidasDeFila: MEDIDAS_DE_MAQUINAS,
    dias: datos.dias,
    nombres,
    confirmado: datos.cifras,
    confirmadoDe: (id) => {
      const m = datos.maquinas.find((x) => x.vehiculoId === id);
      return m ? { [MEDIDA_DE[m.claseMedidor]]: m.total } : {};
    },
    yaEsta: (fecha, id) => datos.partes.some((p) => p.fecha === fecha && p.maquinaria.some((m) => m.vehiculoId === id)),
    deQuien: (d) => {
      const id = esId(d.vehiculoId) ? d.vehiculoId : null;
      return { id, nombre: id ? nombres.equipo(id) : undefined, escrito: textoDe(d.escrito) };
    },
    cantidades: (d, id) => {
      const dicha = d.unidad === 'odometro' || d.unidad === 'horometro' ? d.unidad : undefined;
      const delReporte = id ? datos.maquinas.find((m) => m.vehiculoId === id)?.claseMedidor : undefined;
      const tipo = esId(d.tipoId) ? TIPOS_VEHICULO_POR_ID.get(d.tipoId) : undefined;
      const clase =
        delReporte ?? (id ? datos.claseDelEquipo(id) : undefined) ?? dicha ?? (tipo ? medidorDeClase(tipo.claseMedidor) : undefined);
      const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
      const avance = avanceDeMedidor(numero(d.medidorInicial), numero(d.medidorFinal));
      return clase && avance !== null ? { [MEDIDA_DE[clase]]: conUnDecimal(avance) } : null;
    },
  });
}

/* ── Personal ──────────────────────────────────────────────────────────── */

/** En minutos, como el reporte. */
const MEDIDAS_DE_PERSONAL = ['laboradas', 'extraDiurna', 'extraNocturna'] as const;
export type MedidaDePersonal = (typeof MEDIDAS_DE_PERSONAL)[number];

/** Las horas reportadas: las que dice el mensaje, nunca las que salen de la entrada y la salida (039/RF-9). */
export function personalSinConfirmar(datos: {
  dias: readonly DiaDeObraSinConfirmar[];
  partes: readonly { fecha: string; personal: readonly { usuarioId: string }[] }[];
  personas: readonly ({ usuarioId: string } & Record<MedidaDePersonal, number>)[];
  cifras: Record<MedidaDePersonal, number>;
  nombres: NombresDeLaObra;
}): SinConfirmarDelReporte<MedidaDePersonal> {
  const { nombres } = datos;
  return conDosTotales({
    secciones: ['personal'],
    medidas: MEDIDAS_DE_PERSONAL,
    medidasDeFila: MEDIDAS_DE_PERSONAL,
    dias: datos.dias,
    nombres,
    confirmado: datos.cifras,
    confirmadoDe: (id) => datos.personas.find((p) => p.usuarioId === id) ?? {},
    yaEsta: (fecha, id) => datos.partes.some((p) => p.fecha === fecha && p.personal.some((x) => x.usuarioId === id)),
    deQuien: (d) => {
      const id = esId(d.usuarioId) ? d.usuarioId : null;
      return { id, nombre: id ? nombres.persona(id) : undefined, escrito: textoDe(d.escrito) };
    },
    cantidades: (d) => {
      const horas = horasDeLaPersona(d as PersonaConHoras);
      if (!horas || [horas.trabajados, horas.extraDiurna, horas.extraNocturna].some((n) => !(n >= 0))) return null;
      return { laboradas: horas.trabajados, extraDiurna: horas.extraDiurna, extraNocturna: horas.extraNocturna };
    },
  });
}

/* ── Actividades ───────────────────────────────────────────────────────── */

/** Las de «Otra actividad» se juntan por su nombre y su unidad, como se leen. */
const claveDeOtra = (nombre: string, unidad: string) => `otra|${claveDeNombreEnWhatsapp(nombre)}|${unidad}`;

/**
 * Las cantidades reportadas de cada ítem. No hay total: metros cúbicos y metros lineales no se
 * suman. El avance contra lo contratado sigue siendo solo de lo confirmado (RF-25).
 */
export function actividadesSinConfirmar(datos: {
  dias: readonly DiaDeObraSinConfirmar[];
  items: readonly CantidadDeItem[];
  otras: readonly ActividadFueraDelPresupuesto[];
  nombres: NombresDeLaObra;
  catalogo: CatalogoDeActividades;
}): SinConfirmarDelReporte<never, 'cantidad'> {
  const delItem = (d: Datos) =>
    esId(d.clave) ? actividadDelCatalogo(datos.catalogo, d.clave, esId(d.capituloId) ? d.capituloId : null) : undefined;
  return conDosTotales({
    secciones: ['actividades'],
    medidas: [],
    medidasDeFila: ['cantidad'],
    dias: datos.dias,
    nombres: datos.nombres,
    confirmado: {},
    confirmadoDe: (id) => {
      const item = datos.items.find((i) => claveDeCantidad(i) === id);
      if (item) return { cantidad: item.cantidad };
      const iguales = datos.otras.filter((o) => claveDeOtra(o.nombre, o.unidad ?? '') === id);
      return { cantidad: iguales.reduce((suma, o) => suma + (o.cantidad ?? 0), 0) };
    },
    deQuien: (d) => {
      const item = delItem(d);
      if (item) {
        const nombre = [item.item, item.descripcion, item.capitulo, item.grupo].filter(Boolean).join(' · ');
        return { id: claveDeCantidad(item), nombre, escrito: '', unidad: item.unidad };
      }
      const unidad = textoDe(d.unidad);
      const texto = textoDe(d.texto);
      if (d.clave === CLAVE_OTRA_ACTIVIDAD && texto) return { id: claveDeOtra(texto, unidad), nombre: texto, escrito: texto, unidad };
      const codigo = textoDe(d.itemEscrito);
      return { id: null, nombre: undefined, escrito: codigo ? `Ítem ${codigo}` : textoDe(d.descripcion), unidad };
    },
    cantidades: (d) => (typeof d.cantidad === 'number' && d.cantidad >= 0 ? { cantidad: d.cantidad } : null),
  });
}

/* ── Cantera ───────────────────────────────────────────────────────────── */

/**
 * Los viajes reportados. Cada renglón es uno, aunque le falte el material o la hora: eso es lo que
 * hay que completar, no que el viaje no se haya hecho.
 */
export function viajesSinConfirmar(datos: {
  dias: readonly DiaDeObraSinConfirmar[];
  viajes: readonly { vehiculoId: string }[];
  nombres: NombresDeLaObra;
}): SinConfirmarDelReporte<'viajes'> {
  return conDosTotales({
    secciones: ['viajes'],
    medidas: ['viajes'],
    medidasDeFila: ['viajes'],
    dias: datos.dias,
    nombres: datos.nombres,
    confirmado: { viajes: datos.viajes.length },
    confirmadoDe: (id) => ({ viajes: datos.viajes.filter((v) => v.vehiculoId === id).length }),
    esElMismo: (a, b) => mismoVale(textoDe(a.vale), textoDe(b.vale)),
    deQuien: (d) => {
      const id = esId(d.vehiculoId) ? d.vehiculoId : null;
      return { id, nombre: id ? datos.nombres.equipo(id) : undefined, escrito: textoDe(d.placaEscrita) };
    },
    cantidades: () => ({ viajes: 1 }),
  });
}

/* ── Control de calidad ────────────────────────────────────────────────── */

const MEDIDAS_DE_CALIDAD = ['ensayos', 'cumplen', 'noCumplen', 'sinDato'] as const;
export type MedidaDeCalidad = (typeof MEDIDAS_DE_CALIDAD)[number];

/** Los ensayos reportados, y cuántos dicen que cumplen. Cada renglón es uno. */
export function ensayosSinConfirmar(datos: {
  dias: readonly DiaDeObraSinConfirmar[];
  cifras: Record<MedidaDeCalidad, number>;
  porEnsayo: readonly { ensayo: string; total: number; cumplen: number; noCumplen: number; sinDato: number }[];
  nombres: NombresDeLaObra;
}): SinConfirmarDelReporte<MedidaDeCalidad> {
  return conDosTotales({
    secciones: ['ensayos'],
    medidas: MEDIDAS_DE_CALIDAD,
    medidasDeFila: MEDIDAS_DE_CALIDAD,
    dias: datos.dias,
    nombres: datos.nombres,
    confirmado: datos.cifras,
    confirmadoDe: (id) => {
      const suyo = datos.porEnsayo.find((e) => e.ensayo === id);
      return suyo ? { ensayos: suyo.total, cumplen: suyo.cumplen, noCumplen: suyo.noCumplen, sinDato: suyo.sinDato } : {};
    },
    deQuien: (d) => {
      const id = esId(d.ensayo) ? d.ensayo : null;
      return { id, nombre: id ? nombreDeEnsayo(id) : undefined, escrito: textoDe(d.escrito) };
    },
    cantidades: (d) => ({ ensayos: 1, [d.cumple === 'si' ? 'cumplen' : d.cumple === 'no' ? 'noCumplen' : 'sinDato']: 1 }),
  });
}

/* ── Clima y novedades ─────────────────────────────────────────────────── */

/**
 * Los días con lluvia reportados: un día es uno, llueva una o tres veces. Los demás tramos y las
 * notas no suman nada y se nombran igual (RF-33).
 */
export function climaSinConfirmar(datos: {
  dias: readonly DiaDeObraSinConfirmar[];
  delPeriodo: readonly { fecha: string; lluvia: boolean }[];
  nombres: NombresDeLaObra;
}): SinConfirmarDelReporte<'diasConLluvia', never> {
  const conLluvia = datos.delPeriodo.filter((d) => d.lluvia).map((d) => d.fecha);
  return conDosTotales({
    secciones: ['clima', 'notas'],
    medidas: ['diasConLluvia'],
    medidasDeFila: [],
    dias: datos.dias,
    nombres: datos.nombres,
    confirmado: { diasConLluvia: conLluvia.length },
    confirmadoDe: () => ({}),
    yaEsta: (fecha) => conLluvia.includes(fecha),
    deQuien: () => ({ id: CONDICION_LLUVIA, nombre: undefined, escrito: '' }),
    cantidades: (d, _, seccion) => (seccion === 'clima' && d.condicion === CONDICION_LLUVIA ? { diasConLluvia: 1 } : null),
  });
}
