/**
 * El resumen de un periodo de la Bitácora de OCC (spec 060, RF-29 a RF-33, RF-35, RF-55).
 * Funciones puras, sin I/O.
 *
 * Lo usan la pestaña de Reportes, su Excel y el asistente: una sola cuenta, para que los tres den
 * las mismas cifras (RF-35).
 *
 * ── Qué se cuenta ──
 *
 * El grupo de OCC casi no trae horas. Se cuentan dos cosas, cada una con su total confirmado y su
 * total reportado:
 *
 *  · **trabajos** de mantenimiento: cada renglón es uno;
 *  · **días de equipo**, operativo o inoperativo: un equipo en un día es uno, como quedó al final.
 *
 * Una lectura de medidor no se suma —es una marca, no una cantidad—, y las actividades y los
 * pendientes son texto. Lo que no se suma se nombra igual en la lista (RF-33).
 *
 * ── Un equipo no se cuenta dos veces en el mismo día ──
 *
 * «Grúa inoperativa» en la lista y «la grúa volvió» más tarde son un equipo. El cambio corrige cómo
 * quedó el renglón de su mismo día y no suma otro. En cambio, dos renglones de **una lista** con el
 * mismo nombre sin reconocer son dos equipos: nadie escribe dos veces el mismo en su lista.
 *
 * Lo del anexo no corrige nada de su día: la bitácora cerrada no cambia (RF-51). Solo suma si ese
 * equipo no estaba.
 */
import {
  bloqueDelApartado,
  cambioDeEstadoDeTexto,
  claveDelEquipo,
  equipoDelApartado,
  estadoActual,
  estadoDeEquipoDeTexto,
  lecturaDelApartado,
  NOMBRE_DE_TIPO_DE_TRABAJO,
  TIPOS_DE_TRABAJO,
  tipoDeTrabajoDeTexto,
  type EquipoDelRenglon,
  type EstadoDeEquipo,
  type EstadoDelEquipo,
  type RenglonReconocido,
  type TipoDeTrabajo,
  type TrabajoDeMantenimiento,
} from './bitacora-occ';
import { totalesReportados, type EstadoSinConfirmar, type RenglonDelDiaSinConfirmar, type TotalesReportados } from './por-confirmar';

/** Un día con su bitácora vigente, y lo que tiene sin confirmar. */
export interface DiaParaResumir {
  fecha: string;
  cerrada: boolean;
  estadoEquipos: readonly EstadoDelEquipo[];
  trabajos: readonly TrabajoDeMantenimiento[];
  sinConfirmar: readonly RenglonDelDiaSinConfirmar[];
  anexo: readonly RenglonDelDiaSinConfirmar[];
}

/** Los dos totales de una medida, con sus partes. */
export type Cuenta = Omit<TotalesReportados, 'fuera'>;

export interface FilaDeEquipoOcc {
  clave: string;
  vehiculoId: string | null;
  /** Su nombre en Vehículos o, si no se sabe cuál es, como lo escribieron (RF-30). */
  nombre: string;
  sinIdentificar: boolean;
  trabajos: Cuenta;
  diasOperativo: Cuenta;
  diasInoperativo: Cuenta;
}

export interface TrabajoDelResumen {
  id: string;
  fecha: string;
  hora: string;
  equipo: string;
  sinIdentificar: boolean;
  tipo: TipoDeTrabajo;
  descripcion: string;
  reportadoPor: string;
}

/** Un renglón que no está confirmado, o que llegó después del cierre. */
export interface SinConfirmarDelResumen {
  id: string;
  fecha: string;
  seccion: string;
  /** `null` si se reconoció todo y solo llegó tarde. */
  estado: EstadoSinConfirmar | null;
  /** Llegó después del cierre (RF-55). */
  delAnexo: boolean;
  /** El equipo por su nombre si ya se sabe cuál es; si no, lo que escribieron. */
  titulo: string;
  detalle: string;
  motivo: string;
  reportadoPor: string;
  recibidoEn: string;
  /** En qué total reportado entró, o `null` si no sumó en ninguno. */
  suma: 'trabajos' | 'equipos' | null;
}

export interface ResumenDeOcc {
  desde: string;
  hasta: string;
  /** Solo los días con bitácora vigente. */
  dias: { fecha: string; cerrada: boolean; sinConfirmar: number; anexo: number }[];
  trabajos: Cuenta;
  diasOperativo: Cuenta;
  diasInoperativo: Cuenta;
  porEquipo: FilaDeEquipoOcc[];
  /** `tipo` nulo: no se entendió cuál es. Solo los que tienen algo. */
  porTipo: (Cuenta & { tipo: TipoDeTrabajo | null; nombre: string })[];
  /** Los trabajos que están en la bitácora. */
  listaDeTrabajos: TrabajoDelResumen[];
  listaSinConfirmar: SinConfirmarDelResumen[];
  /** Cuántos renglones no entraron en ningún total (RF-31 a RF-33). */
  fuera: { por_revisar: number; posible_repetido: number; repetido: number; sin_sumar: number };
}

/* ── Lo que aporta cada renglón ────────────────────────────────────────── */

type Medida = 'trabajos' | 'operativo' | 'inoperativo';
type Parte = 'confirmado' | 'sinConfirmar' | 'delAnexo';

/** Una unidad de una medida: un trabajo, o un equipo en un día. */
interface Aporte {
  medida: Medida;
  parte: Parte;
  equipo: EquipoDelRenglon;
  tipo?: TipoDeTrabajo | null;
}

/** Se sabe cuál es: ni sin reconocer, ni con la placa mal escrita (038/RF-12a). */
const identificado = (e: EquipoDelRenglon) => e.vehiculoId !== null && e.posiblePlaca === null;

function cuentaDe(aportes: readonly Aporte[]): Cuenta {
  const { confirmado, sinConfirmar, delAnexo, reportado } = totalesReportados(
    aportes.filter((a) => a.parte === 'confirmado').map((a) => ({ cantidad: 1, sinIdentificar: !identificado(a.equipo) })),
    aportes
      .filter((a) => a.parte !== 'confirmado')
      .map((a) => ({ estado: null, cantidad: 1, delAnexo: a.parte === 'delAnexo' })),
  );
  return { confirmado, sinConfirmar, delAnexo, reportado };
}

/** Un renglón sin confirmar, o cada uno de los que trae un mensaje entero del anexo (RF-52). */
interface RenglonSuelto extends SinConfirmarDelResumen {
  equipo: EquipoDelRenglon;
  datos: Record<string, unknown> | null;
}

function renglonesSueltos(r: RenglonDelDiaSinConfirmar, fecha: string, delAnexo: boolean): RenglonSuelto[] {
  const suelto = (
    id: string,
    seccion: string,
    datos: Record<string, unknown> | null,
    equipo: Pick<EquipoDelRenglon, 'vehiculoId' | 'posiblePlaca'>,
  ): RenglonSuelto => ({
    id,
    fecha,
    seccion,
    estado: r.estado,
    delAnexo,
    ...lecturaDelApartado(seccion, datos),
    motivo: r.motivo,
    reportadoPor: r.reportadoPor,
    recibidoEn: r.recibidoEn,
    suma: null,
    equipo: { ...equipo, escrito: typeof datos?.escrito === 'string' ? datos.escrito.trim() : '' },
    datos,
  });
  if (Array.isArray(r.datos?.renglones)) {
    return (r.datos.renglones as RenglonReconocido[]).map((x, n) =>
      suelto(`${r.id}-${n}`, x.seccion, x.datos, {
        vehiculoId: x.vehiculoId,
        posiblePlaca: x.posiblePlaca ? { vehiculoId: '', placa: x.posiblePlaca } : null,
      }),
    );
  }
  return [suelto(r.id, r.seccion, r.datos, { vehiculoId: equipoDelApartado(r.datos), posiblePlaca: null })];
}

/** ¿Puede sumar? Lo «por revisar» y lo repetido, nunca (RF-31, RF-32). */
const puedeSumar = (r: RenglonSuelto) => r.estado === null || r.estado === 'sin_identificar' || r.estado === 'por_completar';

/** Cómo dice un renglón que quedó el equipo, o `null` si no se entiende. */
function comoQuedo(r: RenglonSuelto): EstadoDeEquipo | null {
  const escrito = typeof r.datos?.estado === 'string' ? r.datos.estado : '';
  if (r.seccion === 'estado_equipos') return estadoDeEquipoDeTexto(escrito);
  const cambio = cambioDeEstadoDeTexto(escrito);
  return cambio ? (cambio === 'operativo' ? 'operativo' : 'inoperativo') : null;
}

/** Los equipos de un día, una vez cada uno. Marca en los renglones cuáles sumaron. */
function equiposDelDia(dia: DiaParaResumir, sueltos: readonly RenglonSuelto[]): Aporte[] {
  const confirmados = dia.estadoEquipos.flatMap((e): Aporte[] => {
    const estado = estadoActual(e);
    return estado ? [{ medida: estado, parte: 'confirmado', equipo: e }] : [];
  });
  const enElDia = new Set(confirmados.map((a) => claveDelEquipo(a.equipo)));
  const nuevos: Aporte[] = [];

  const delBloque = sueltos.filter((r) => bloqueDelApartado(r.seccion) === 'equipos' && puedeSumar(r));
  // Primero lo del día y después lo del anexo; en cada uno, las listas antes que los cambios.
  const orden = (r: RenglonSuelto) => Number(r.delAnexo) * 2 + Number(r.seccion === 'cambios');
  for (const r of [...delBloque].sort((a, b) => orden(a) - orden(b))) {
    const estado = comoQuedo(r);
    if (!estado) continue;
    const clave = claveDelEquipo(r.equipo);
    const sinNombre = clave === 'e:';
    const ya = sinNombre ? undefined : nuevos.findLast((a) => claveDelEquipo(a.equipo) === clave);
    if (r.seccion === 'cambios' && ya) {
      if (!r.delAnexo || ya.parte === 'delAnexo') ya.medida = estado;
      continue;
    }
    if (!sinNombre && enElDia.has(clave)) continue;
    // Dos del mismo nombre en la misma lista son dos equipos; el mismo vehículo, o uno que repite el anexo, no.
    if (ya && (r.equipo.vehiculoId || (r.delAnexo && ya.parte !== 'delAnexo'))) continue;
    nuevos.push({ medida: estado, parte: r.delAnexo ? 'delAnexo' : 'sinConfirmar', equipo: r.equipo });
    r.suma = 'equipos';
  }
  return [...confirmados, ...nuevos];
}

/* ── El resumen ────────────────────────────────────────────────────────── */

/** El resumen de los días de un periodo. `nombres`: cada equipo como se llama en Vehículos. */
export function resumenDeOcc(
  periodo: { desde: string; hasta: string },
  dias: readonly DiaParaResumir[],
  nombres: Readonly<Record<string, string>>,
): ResumenDeOcc {
  const nombreDe = (e: EquipoDelRenglon) => (e.vehiculoId && nombres[e.vehiculoId]) || e.escrito || 'Equipo sin indicar';
  const enOrden = [...dias].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const aportes: Aporte[] = [];
  const sinConfirmar: RenglonSuelto[] = [];

  for (const dia of enOrden) {
    const sueltos = [
      ...dia.sinConfirmar.flatMap((r) => renglonesSueltos(r, dia.fecha, false)),
      ...dia.anexo.flatMap((r) => renglonesSueltos(r, dia.fecha, true)),
    ];
    aportes.push(...equiposDelDia(dia, sueltos));
    for (const t of dia.trabajos) aportes.push({ medida: 'trabajos', parte: 'confirmado', equipo: t, tipo: t.tipo });
    for (const r of sueltos) {
      if (r.seccion !== 'trabajos' || !puedeSumar(r)) continue;
      const tipo = tipoDeTrabajoDeTexto(typeof r.datos?.tipo === 'string' ? r.datos.tipo : '');
      aportes.push({ medida: 'trabajos', parte: r.delAnexo ? 'delAnexo' : 'sinConfirmar', equipo: r.equipo, tipo });
      r.suma = 'trabajos';
    }
    sinConfirmar.push(...sueltos);
  }

  const de = (medida: Medida, entre: readonly Aporte[] = aportes) => cuentaDe(entre.filter((a) => a.medida === medida));

  const deCadaEquipo = new Map<string, Aporte[]>();
  for (const a of aportes) {
    const clave = claveDelEquipo(a.equipo);
    deCadaEquipo.set(clave, [...(deCadaEquipo.get(clave) ?? []), a]);
  }
  const porEquipo = [...deCadaEquipo].map(([clave, suyos]): FilaDeEquipoOcc => {
    const { equipo } = suyos[0];
    return {
      clave,
      vehiculoId: equipo.vehiculoId,
      nombre: nombreDe(equipo),
      sinIdentificar: !identificado(equipo),
      trabajos: de('trabajos', suyos),
      diasOperativo: de('operativo', suyos),
      diasInoperativo: de('inoperativo', suyos),
    };
  });
  porEquipo.sort((a, b) => Number(a.sinIdentificar) - Number(b.sinIdentificar) || a.nombre.localeCompare(b.nombre, 'es'));

  const fuera = { por_revisar: 0, posible_repetido: 0, repetido: 0, sin_sumar: 0 };
  for (const r of sinConfirmar) {
    if (r.estado === 'por_revisar' || r.estado === 'posible_repetido' || r.estado === 'repetido') fuera[r.estado]++;
    else if (r.suma === null) fuera.sin_sumar++;
  }

  return {
    ...periodo,
    dias: enOrden.map((d) => ({ fecha: d.fecha, cerrada: d.cerrada, sinConfirmar: d.sinConfirmar.length, anexo: d.anexo.length })),
    trabajos: de('trabajos'),
    diasOperativo: de('operativo'),
    diasInoperativo: de('inoperativo'),
    porEquipo,
    porTipo: [...TIPOS_DE_TRABAJO, null].flatMap((tipo) => {
      const suyos = aportes.filter((a) => a.medida === 'trabajos' && a.tipo === tipo);
      if (suyos.length === 0) return [];
      return [{ tipo, nombre: tipo ? NOMBRE_DE_TIPO_DE_TRABAJO[tipo] : 'Sin tipo', ...cuentaDe(suyos) }];
    }),
    listaDeTrabajos: enOrden.flatMap((d) =>
      [...d.trabajos]
        .sort((a, b) => a.hora.localeCompare(b.hora))
        .map((t) => ({
          id: t.id,
          fecha: d.fecha,
          hora: t.hora,
          equipo: nombreDe(t),
          sinIdentificar: !identificado(t),
          tipo: t.tipo,
          descripcion: t.descripcion,
          reportadoPor: t.reportadoPor,
        })),
    ),
    listaSinConfirmar: sinConfirmar.map(({ equipo, datos, ...r }) => ({
      ...r,
      // En una actividad el título es la persona, no el equipo.
      titulo: r.seccion !== 'actividades' && equipo.vehiculoId ? nombreDe(equipo) : r.titulo,
    })),
    fuera,
  };
}
