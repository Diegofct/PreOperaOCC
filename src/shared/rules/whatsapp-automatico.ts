/**
 * El guardado automático de lo que llega por WhatsApp (spec 024). Reglas puras: sin
 * I/O ni dependencias, como todo `shared/rules`.
 *
 * Aquí viven las listas cerradas que la base y las reglas comparten —si cada una
 * tuviera la suya, un día discreparían sin que nada falle a la vista—, y las
 * reglas que deciden qué se guarda, cuándo se repite un viaje y cuándo está
 * completo un día.
 */
import { DESTINO_OBRA, mismoVale, valeLimpio } from './cantera';
import { diaDeLaSemana, esDominicalOFestivo } from './festivos';
import type { HorarioDeObra } from './horas';
import { DESFASE_COLOMBIA_MS, motivoDeFechaPosterior, type LecturaAnterior } from './jornada';
import type { Cargo } from '../catalogos/cargos';
import { claseMasGrave, type ClaseSinConfirmar } from './por-confirmar';
import { normalizar } from './texto';
import {
  cargoDeHoja,
  horaDeTexto,
  posiblesCoincidencias,
  reconocerMaquina,
  reconocerPersona,
  type PersonaConocida,
  type ReporteDelDia,
  type VehiculoConocido,
  type ViajeDelReporte,
} from './whatsapp';

/**
 * Los reportes que la bitácora de un día puede esperar (RF-38). `viajes` cuenta
 * con cualquier vale o renglón de viajes de ese día.
 */
export const TIPOS_DE_REPORTE_DE_OBRA = [
  'reporte_diario',
  'personal',
  'control_calidad',
  'inicio_actividades',
  'viajes',
] as const;

/**
 * Los que espera la bitácora de OCC (spec 038, RF-16, D8): la lista «Equipos operativos –
 * para el día X» y el informe diario del personal de mantenimiento. Aparte de los de
 * obra, para que una obra no los ofrezca ni una empresa espere un reporte diario.
 */
export const TIPOS_DE_REPORTE_DE_EMPRESA = ['lista_equipos', 'informe_mantenimiento'] as const;

/** Todos: los valores del enum de la base. Cada lugar ofrece solo los suyos. */
export const TIPOS_DE_REPORTE = [...TIPOS_DE_REPORTE_DE_OBRA, ...TIPOS_DE_REPORTE_DE_EMPRESA] as const;

export type TipoDeReporte = (typeof TIPOS_DE_REPORTE)[number];

/** Cómo se nombra cada reporte esperado en el panel (RF-38, RF-55). */
export const ETIQUETAS_DE_REPORTE: Record<TipoDeReporte, string> = {
  reporte_diario: 'Reporte diario',
  personal: 'Reporte de personal',
  control_calidad: 'Control de calidad',
  inicio_actividades: 'Inicio de actividades',
  viajes: 'Viajes de cantera',
  lista_equipos: 'Lista de equipos operativos',
  informe_mantenimiento: 'Informe de mantenimiento',
};

/**
 * En qué va la bitácora de un día armada desde WhatsApp (RF-56). Cerrada no está
 * aquí: se lee de la bitácora misma, que es la que manda.
 *
 *  · `en_espera` — hay mensajes del día y faltan reportes esperados.
 *  · `armada` — se armó con todos los esperados (RF-43).
 *  · `incompleta` — se armó sin alguno: por la hora límite o a mano (RF-46 a RF-48).
 */
export const ESTADOS_DEL_DIA = ['en_espera', 'armada', 'incompleta'] as const;

export type EstadoDelDia = (typeof ESTADOS_DEL_DIA)[number];

/** Un renglón que no se pudo guardar: pendiente, o ya guardado o descartado (RF-60 a RF-63). */
export const ESTADOS_DE_EXCEPCION = ['pendiente', 'guardada', 'descartada'] as const;

export type EstadoDeExcepcion = (typeof ESTADOS_DE_EXCEPCION)[number];

/** Lo que el sistema puede registrar solo (RF-22 a RF-31). */
export const TIPOS_CREADOS = [
  'persona',
  'vehiculo',
  'material_cantera',
  'sitio_cantera',
  'material_almacen',
] as const;

export type TipoCreado = (typeof TIPOS_CREADOS)[number];

/**
 * El usuario de sistema «IA WhatsApp»: el autor de lo que se guarda sin una persona
 * (RF-10). Fijo, porque la migración lo inserta y el código lo nombra.
 */
export const USUARIO_IA_WHATSAPP = {
  id: '00000000-0000-5000-8000-000000000024',
  usuario: 'sistema.ia-whatsapp',
  nombreCompleto: 'IA WhatsApp',
} as const;

/* ── Qué reporte es un mensaje ─────────────────────────────────────────── */

/** Un reporte que no trae más que su sección de personal: el archivo de horas del día. */
function soloTraePersonal(reporte: ReporteDelDia): boolean {
  return (
    reporte.personal.length > 0 &&
    reporte.clima.length === 0 &&
    reporte.actividades.length === 0 &&
    reporte.maquinaria.length === 0 &&
    reporte.ensayos.length === 0 &&
    reporte.viajes.length === 0 &&
    reporte.notas.trim() === ''
  );
}

/**
 * A cuál de los reportes esperados cuenta un mensaje (RF-38), o `null` si a
 * ninguno: un incidente o un reporte de almacén no completan la bitácora de nadie.
 * El reporte diario que solo trae personal es el reporte de personal (el Excel de
 * horas de la spec 023).
 */
export function tipoDeReporte(
  categoria: string | null | undefined,
  reporte: ReporteDelDia,
): TipoDeReporte | null {
  switch (categoria) {
    case 'reporte_diario':
    case 'reporte_actividades':
      return soloTraePersonal(reporte) ? 'personal' : 'reporte_diario';
    case 'laboratorio':
      return 'control_calidad';
    case 'inicio_actividades':
      return 'inicio_actividades';
    case 'suministro_cantera':
      return 'viajes';
    default:
      return null;
  }
}

/**
 * A cuál de los reportes esperados de una empresa cuenta un mensaje de su grupo (spec
 * 038, RF-16), o `null` si a ninguno: una foto de un trabajo no completa la bitácora.
 */
export function tipoDeReporteDeEmpresa(categoria: string | null | undefined): TipoDeReporte | null {
  if (categoria === 'lista_equipos') return 'lista_equipos';
  if (categoria === 'informe_mantenimiento') return 'informe_mantenimiento';
  return null;
}

/* ── Lo que le falta a un viaje ────────────────────────────────────────── */

/** «HH:MM» en Colombia de un instante. */
function horaDeColombia(instanteMs: number): string {
  return new Date(instanteMs - DESFASE_COLOMBIA_MS).toISOString().slice(11, 16);
}

/**
 * El viaje con lo que se puede suponer sin inventar (RF-16, RF-17):
 *
 *  · sin hora, la de la marca de agua de la foto y, sin ella, la del mensaje en
 *    Colombia: el vale se manda poco después del viaje, y es la mejor hora que hay;
 *  · sin destino **escrito**, la obra: un vale de despacho que no dice adónde va es
 *    material para la obra. Un destino escrito que no se reconoció («Vía las
 *    Margaritas») no se toca: decide qué hacer con él quien lo crea (RF-29).
 */
export function completarViaje(
  viaje: ViajeDelReporte,
  contexto: { horaFoto: string | null | undefined; enviadoEn: number },
): ViajeDelReporte {
  return {
    ...viaje,
    hora: viaje.hora ?? horaDeTexto(contexto.horaFoto) ?? horaDeColombia(contexto.enviadoEn),
    destino: viaje.destino ?? (viaje.destinoEscrito ? null : DESTINO_OBRA),
  };
}

/* ── Crear una volqueta ────────────────────────────────────────────────── */

/** Menos letras y cifras que esto es una placa cortada o mal leída, no una placa. */
const LARGO_MINIMO_DE_PLACA = 5;

/**
 * La placa con la que se puede registrar una volqueta nueva (RF-30, RF-31): solo
 * letras y cifras, en mayúsculas. `null` si tiene menos de cinco: «TFO4…», de una
 * foto cortada, crearía una volqueta que no existe.
 */
export function placaRegistrable(texto: string | null | undefined): string | null {
  const placa = (texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return placa.length >= LARGO_MINIMO_DE_PLACA ? placa : null;
}

/* ── Viajes sin duplicar ───────────────────────────────────────────────── */

/** Lo que hace falta de un viaje para saber si ya está guardado. */
export interface ViajeComparable {
  vale: string | null;
  vehiculoId: string | null;
  hora: string | null;
}

/** Hasta cuántos minutos de diferencia la misma volqueta sin vale es el mismo viaje (RF-12). */
const MINUTOS_DEL_MISMO_VIAJE = 30;

function minutosDelDia(hora: string | null): number | null {
  const partes = /^(\d{2}):(\d{2})$/.exec(hora ?? '');
  return partes ? Number(partes[1]) * 60 + Number(partes[2]) : null;
}

/**
 * El viaje ya guardado ese día en la obra que es este mismo, o `null` (RF-11 a
 * RF-13). `guardados` son los del mismo día y la misma obra.
 *
 *  · Con número de vale, solo cuenta el vale: dos fotos del mismo vale son el mismo
 *    viaje aunque la IA lea distinta la hora, y dos vales distintos son dos viajes
 *    aunque sean de la misma volqueta a la misma hora.
 *  · Sin vale —un renglón del reporte diario—, la misma volqueta a 30 minutos o
 *    menos, tenga o no vale el guardado: es el vale que alguien ya mandó en foto.
 *
 * Los anulados no cuentan: anular un viaje mal guardado y volver a mandarlo tiene que
 * guardarlo otra vez.
 */
export function viajeRepetido(
  viaje: ViajeComparable,
  guardados: readonly (ViajeComparable & { id: string; anulado: boolean })[],
): string | null {
  const vigentes = guardados.filter((g) => !g.anulado);
  if (valeLimpio(viaje.vale) !== null) {
    return vigentes.find((g) => mismoVale(g.vale, viaje.vale))?.id ?? null;
  }

  const minutos = minutosDelDia(viaje.hora);
  if (!viaje.vehiculoId || minutos === null) return null;
  return (
    vigentes.find((g) => {
      const suyos = minutosDelDia(g.hora);
      return (
        g.vehiculoId === viaje.vehiculoId &&
        suyos !== null &&
        Math.abs(suyos - minutos) <= MINUTOS_DEL_MISMO_VIAJE
      );
    })?.id ?? null
  );
}

/** Un viaje vigente de la obra, con lo que se compara de su vale. */
export interface ViajeConVale extends Pick<
  ViajeDelReporte,
  'vale' | 'vehiculoId' | 'materialId' | 'origenId' | 'destino' | 'pr' | 'metros' | 'hora'
> {
  fecha: string;
  /** Cómo se nombra su volqueta. */
  volqueta: string;
}

/**
 * En qué se diferencian dos viajes con el mismo vale. La hora y el conductor no cuentan: dos
 * fotos del mismo vale dan horas distintas, y el conductor casi siempre lo propone el
 * sistema. Un dato que falta en uno tampoco es una diferencia.
 */
function diferenciasDeViaje(a: Omit<ViajeConVale, 'volqueta'>, b: Omit<ViajeConVale, 'volqueta'>): string[] {
  const distinto = (x: string | number | null, y: string | number | null) => x !== null && y !== null && x !== y;
  return [
    distinto(a.fecha, b.fecha) ? 'otro día' : '',
    distinto(a.vehiculoId, b.vehiculoId) ? 'otra volqueta' : '',
    distinto(a.materialId, b.materialId) ? 'otro material' : '',
    distinto(a.origenId, b.origenId) ? 'otro origen' : '',
    distinto(a.destino, b.destino) ? 'otro destino' : '',
    distinto(a.pr, b.pr) || distinto(a.metros, b.metros) ? 'otra abscisa' : '',
  ].filter((d) => d !== '');
}

/**
 * Los viajes del reporte cuyo vale ya está en otro viaje vigente de la obra, de cualquier
 * día, o en uno anterior del mismo reporte (spec 060, RF-18). `guardados` son los de la obra
 * que no salieron de este mensaje; `conFaltas`, los renglones que no se van a guardar.
 *
 * Un viaje **completo** con el mismo vale y los mismos datos no tiene falta: es el mismo
 * viaje mandado otra vez, y no se guarda de nuevo (024/RF-11). A uno incompleto sí se le
 * marca aunque no contradiga nada: con datos que faltan no se puede asegurar que sea el mismo.
 */
export function valesRepetidos(
  reporte: Pick<ReporteDelDia, 'fecha' | 'viajes'>,
  guardados: readonly ViajeConVale[],
  conFaltas: ReadonlySet<number>,
): FaltaDeRenglon[] {
  const { fecha } = reporte;
  if (!fecha) return [];
  const faltas: FaltaDeRenglon[] = [];
  const anteriores: { renglon: number; viaje: Omit<ViajeConVale, 'volqueta'> }[] = [];
  reporte.viajes.forEach((v, renglon) => {
    const viaje = { ...v, fecha };
    const conElVale = [
      ...guardados
        .filter((g) => mismoVale(g.vale, v.vale))
        .map((g) => ({ otro: g, donde: `en el viaje del ${g.fecha} a las ${g.hora} (${g.volqueta})` })),
      ...anteriores
        .filter((a) => mismoVale(a.viaje.vale, v.vale))
        .map((a) => ({ otro: a.viaje, donde: `en el viaje ${a.renglon + 1} de este mismo reporte` })),
    ].map(({ otro, donde }) => ({ donde, diferencias: diferenciasDeViaje(viaje, otro) }));
    const igual = conElVale.find((c) => c.diferencias.length === 0);
    const incompleto = conFaltas.has(renglon);

    if (conElVale.length > 0 && (incompleto || !igual)) {
      const { donde, diferencias } = igual ?? conElVale[0];
      const como = diferencias.length > 0 ? `, con ${diferencias.join(', ')}` : '';
      faltas.push({
        seccion: 'viajes',
        renglon,
        clase: 'posible_repetido',
        mensaje: `El vale ${valeLimpio(v.vale)} ya está ${donde}${como}.`,
      });
    } else if (!incompleto && !igual) {
      anteriores.push({ renglon, viaje });
    }
  });
  return faltas;
}

/**
 * Cuántos viajes de un renglón agregado («TFO420 – 4 viajes») faltan por guardar,
 * contando los de esa volqueta que ya están guardados ese día (RF-14). Nunca menos
 * de cero: si ya hay más, el reporte no los quita.
 */
export function viajesQueFaltan(cantidad: number, yaGuardados: number): number {
  return Math.max(0, cantidad - yaGuardados);
}

/* ── Personas que no se reconocen ──────────────────────────────────────── */

/** Qué hacer con el nombre de una persona del reporte (RF-22 a RF-26). */
export type DecisionDePersona =
  /** Es una persona registrada (021/RF-74, RF-79). */
  | { tipo: 'reconocida'; usuarioId: string }
  /** Una sola persona comparte dos o más palabras de su nombre: es ella (RF-23). */
  | { tipo: 'coincidencia'; usuarioId: string }
  /** Varias pueden ser: no se registra a nadie y se elige (RF-24). */
  | { tipo: 'ambigua'; candidatos: string[] }
  /** Nadie se le parece: se registra en la obra, sin acceso (RF-22). */
  | { tipo: 'crear'; nombre: string; cargo: Cargo | null };

/** Las palabras de un nombre, sin tildes, mayúsculas ni signos. */
function palabrasDe(texto: string): string[] {
  return normalizar(texto)
    .replace(/[^a-z0-9ñ ]/g, ' ')
    .split(' ')
    .filter((p) => p !== '');
}

/**
 * Qué hacer con una persona que nombra el reporte (RF-22 a RF-26), en este orden:
 *
 *  1. reconocida, como siempre (`reconocerPersona`);
 *  2. si todas las palabras escritas están en el nombre de **dos o más** personas
 *     («Diego» con dos Diegos), es ambigua: registrar a un «Diego» nuevo sería un
 *     tercero que no existe;
 *  3. si una sola persona comparte dos o más palabras de su nombre, es ella (RF-23);
 *     si son varias, ambigua (RF-24);
 *  4. si no, se registra: conductor si viene de un viaje o de una volqueta (RF-25), y
 *     del archivo de personal con el cargo de su hoja, o «sin definir» (RF-26).
 *
 * `personas` son las registradas que pueden ser: las vigentes de la obra.
 */
export function decisionDePersona(
  nombre: string | null | undefined,
  personas: readonly PersonaConocida[],
  origen: { seccion: 'viajes' | 'maquinaria' | 'personal'; hoja?: string | null },
): DecisionDePersona | null {
  const escrito = (nombre ?? '').replace(/\s+/g, ' ').trim();
  if (escrito === '') return null;

  const reconocida = reconocerPersona(escrito, personas);
  if (reconocida) return { tipo: 'reconocida', usuarioId: reconocida };

  const escritas = palabrasDe(escrito);
  const contienenTodo = personas.filter((p) => {
    const delNombre = palabrasDe(p.nombreCompleto);
    return escritas.every((palabra) => delNombre.includes(palabra));
  });
  if (contienenTodo.length > 1) return { tipo: 'ambigua', candidatos: contienenTodo.map((p) => p.id) };

  const parecidas = posiblesCoincidencias(escrito, personas);
  if (parecidas.length === 1) return { tipo: 'coincidencia', usuarioId: parecidas[0].id };
  if (parecidas.length > 1) return { tipo: 'ambigua', candidatos: parecidas.map((p) => p.id) };

  const cargo: Cargo | null =
    origen.seccion === 'personal' ? cargoDeHoja(origen.hoja) : 'conductor';
  return { tipo: 'crear', nombre: escrito, cargo };
}

/* ── Cuándo se arma la bitácora del día ────────────────────────────────── */

/** Un reporte que la bitácora de la obra espera (RF-37, RF-39). */
export interface ReporteEsperado {
  tipoReporte: TipoDeReporte;
  /** El `lid` de WhatsApp de quien lo manda, o `null` si vale cualquiera. */
  autorId: string | null;
  autorNombre: string | null;
}

/** «280036280139944@lid» y «280036280139944» son el mismo autor. */
function mismoAutor(a: string | null, b: string | null): boolean {
  const limpio = (x: string | null) => (x ?? '').split('@')[0].trim();
  return limpio(a) !== '' && limpio(a) === limpio(b);
}

const SABADO = 6;

/**
 * ¿La obra trabaja ese día según su horario? (RF-40). Los domingos y festivos no:
 * su horario solo dice cuál es la jornada de referencia para el recargo (spec 016),
 * no que se trabaje. El sábado, si la obra tiene jornada de sábado.
 */
function trabajaEseDia(horario: HorarioDeObra, fecha: string): boolean {
  if (esDominicalOFestivo(fecha)) return false;
  return diaDeLaSemana(fecha) === SABADO ? horario.sabado.length > 0 : horario.semana.length > 0;
}

/**
 * Si el día de una obra ya tiene sus reportes, y cuáles faltan (RF-39 a RF-43).
 *
 *  · Sin ningún mensaje, nunca: no hay bitácora que armar (RF-49).
 *  · Sin lista, o en un día que la obra no trabaja según su horario, basta el primer
 *    mensaje (RF-40, RF-41).
 *  · Si no, cada reporte esperado tiene que tener al menos un mensaje de su tipo, y
 *    de su autor si se dijo quién lo manda (RF-39).
 */
export function diaCompleto(entrada: {
  esperados: readonly ReporteEsperado[];
  recibidos: readonly { tipoReporte: TipoDeReporte | null; autorId: string }[];
  horario: HorarioDeObra;
  fecha: string;
}): { completo: boolean; faltan: ReporteEsperado[] } {
  const { esperados, recibidos, horario, fecha } = entrada;
  if (recibidos.length === 0) return { completo: false, faltan: [...esperados] };
  if (esperados.length === 0 || !trabajaEseDia(horario, fecha)) {
    return { completo: true, faltan: [] };
  }
  const faltan = esperados.filter(
    (e) =>
      !recibidos.some(
        (r) => r.tipoReporte === e.tipoReporte && (e.autorId === null || mismoAutor(e.autorId, r.autorId)),
      ),
  );
  return { completo: faltan.length === 0, faltan };
}

/** La hora del día siguiente a la que la bitácora se arma con lo que haya (RF-46). */
const HORA_LIMITE_DEL_DIA_SIGUIENTE = 12;

/**
 * ¿Ya pasó la hora límite del día? Las 12:00 m del día siguiente, en Colombia
 * (RF-46). Una fecha mal escrita nunca vence: no se arma nada con ella.
 */
export function diaVencido(fecha: string, ahoraMs: number): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const limite =
    Date.parse(`${fecha}T00:00:00Z`) +
    (24 + HORA_LIMITE_DEL_DIA_SIGUIENTE) * 60 * 60 * 1000 +
    DESFASE_COLOMBIA_MS;
  return ahoraMs >= limite;
}

/**
 * ¿Es un día que todavía no llega? (spec 029, RF-33). Un mensaje que habla de un
 * plan («el sábado mandamos el vibro») trae un día del hecho futuro: ese día no se
 * crea ni se arma. `hoy` es `fechaDeJornada()`.
 */
export function diaPorVenir(fecha: string, hoy: string): boolean {
  return fecha > hoy;
}

/**
 * Llena la lectura inicial de las máquinas que el reporte trae solo con la final,
 * con la lectura anterior de cada una (spec 029, RF-7). No pisa una inicial escrita
 * ni llena la de una máquina sin final ni sin equipo reconocido. Si con esa inicial
 * el avance no cuadra, lo dirá `faltasDelReporte`, como con una escrita (RF-8).
 */
export function completarIniciales(
  reporte: ReporteDelDia,
  anteriores: Readonly<Record<string, LecturaAnterior>>,
): ReporteDelDia {
  return {
    ...reporte,
    maquinaria: reporte.maquinaria.map((m) => {
      if (m.medidorInicial !== null || m.medidorFinal === null || !m.vehiculoId) return m;
      const anterior = anteriores[m.vehiculoId];
      return anterior ? { ...m, medidorInicial: anterior.valor, inicialCompletada: true } : m;
    }),
  };
}

/**
 * Después de fusionar el reporte en la bitácora (spec 039, RF-22): una máquina cuya
 * inicial puso `completarIniciales` conserva la inicial que ya tenía escrita en la
 * bitácora. Sin esto, el reporte con solo la final pisaba la inicial del residente con
 * la lectura anterior. Las demás filas quedan como las dejó la fusión.
 */
export function respetarInicialesEscritas<M extends { vehiculoId: string; medidorInicial?: number | null }>(
  antes: readonly { vehiculoId?: string; medidorInicial?: number | null }[],
  fusionadas: M[],
  completadas: ReadonlySet<string>,
): M[] {
  const escritas = new Map(
    antes
      .filter((m) => m.vehiculoId && m.medidorInicial !== null && m.medidorInicial !== undefined)
      .map((m) => [m.vehiculoId!, m.medidorInicial!] as const),
  );
  return fusionadas.map((m) =>
    completadas.has(m.vehiculoId) && escritas.has(m.vehiculoId)
      ? { ...m, medidorInicial: escritas.get(m.vehiculoId)! }
      : m,
  );
}

/** Cuánto se espera el archivo de un mensaje antes de guardarlo sin él (026/RF-47). */
export const MINUTOS_DE_ESPERA_DEL_ARCHIVO = 30;

/**
 * ¿Hay que esperar el archivo de este mensaje antes de llevarlo a la bitácora?
 * (026/RF-46, RF-47). La integración manda primero el mensaje y después sus bytes,
 * y un reporte que se guarda en ese hueco queda sin foto del día. Solo se esperan
 * imágenes y documentos: un video pesado puede no subir nunca. Y no más de 30
 * minutos desde que llegó: un archivo que no subió no detiene el reporte.
 */
export function esperaArchivo(
  mensaje: { tipo: string | null; tieneArchivo: boolean; recibidoEnMs: number },
  ahoraMs: number,
): boolean {
  if (mensaje.tieneArchivo) return false;
  if (mensaje.tipo !== 'imagen' && mensaje.tipo !== 'documento') return false;
  return ahoraMs - mensaje.recibidoEnMs < MINUTOS_DE_ESPERA_DEL_ARCHIVO * 60 * 1000;
}

/* ── Lo que se guarda y lo que no ──────────────────────────────────────── */

/** Una falta de `faltasDelReporte`: de un renglón, o de una sección entera si `renglon` es nulo. */
export interface FaltaDeRenglon {
  seccion: string;
  renglon: number | null;
  mensaje: string;
  /** La marca con la que quedaría (060/RF-4). Sin ella, el renglón sigue siendo de «No se pudo guardar». */
  clase?: ClaseSinConfirmar;
}

/** Lo que va a «No se pudo guardar»: el renglón, por qué y cómo quedó (RF-60). */
export interface RenglonApartado {
  seccion: string;
  renglon: number | null;
  motivo: string;
  datos: unknown;
  /** La más grave de sus faltas (060/RF-4, RF-9). Ausente si ninguna trae. */
  clase?: ClaseSinConfirmar;
}

/** Las secciones del reporte que son listas de renglones. */
const SECCIONES_CON_RENGLONES = [
  'clima',
  'actividades',
  'maquinaria',
  'personal',
  'ensayos',
  'viajes',
  'almacen',
  'mantenimientos',
] as const;

type SeccionConRenglones = (typeof SECCIONES_CON_RENGLONES)[number];

function esSeccionConRenglones(seccion: string): seccion is SeccionConRenglones {
  return (SECCIONES_CON_RENGLONES as readonly string[]).includes(seccion);
}

/** El motivo y la clase de un renglón con varias faltas: todos los motivos, y la clase más grave. */
function juntarFaltas(faltas: readonly FaltaDeRenglon[]): { motivo: string; clase?: ClaseSinConfirmar } {
  const clase = claseMasGrave(faltas.flatMap((f) => (f.clase ? [f.clase] : [])));
  return { motivo: faltas.map((f) => f.mensaje).join(' '), ...(clase ? { clase } : {}) };
}

/**
 * Parte el reporte en lo que se puede guardar y lo que va a «No se pudo guardar»
 * (RF-19, RF-20, RF-21). `faltas` son las de `faltasDelReporte` y las de las
 * opciones de la obra.
 *
 *  · La falta de un renglón aparta ese renglón, con todos sus motivos juntos.
 *  · La de una sección entera aparta la sección. Ninguna regla la da hoy: los tramos de
 *    clima que se cruzan son una falta de cada uno (060/T29).
 *  · Sin fecha no se sabe a qué día va nada: no se guarda nada (`guardable` nulo).
 *
 * Los renglones apartados conservan su número en el reporte original, que es el que
 * se completa después.
 */
/**
 * La posición en el reporte de cada actividad y cada ensayo que quedó en `guardable`,
 * para que sus ids salgan del renglón y no de su lugar en la lista ya filtrada. Sin esto,
 * reprocesar un mensaje cuyos renglones apartados cambiaron corre los ids: la fusión
 * descarta las filas nuevas que caen sobre un id ya usado y duplica las demás (visto el
 * 2026-10-13 con las humedades del 9-oct).
 */
export function renglonesGuardados(
  reporte: Pick<ReporteDelDia, 'actividades' | 'ensayos'>,
  excepciones: readonly RenglonApartado[],
): { actividades: number[]; ensayos: number[] } {
  const quedan = (seccion: 'actividades' | 'ensayos') => {
    const apartados = excepciones.filter((e) => e.seccion === seccion);
    if (apartados.some((e) => e.renglon === null)) return [];
    const fuera = new Set(apartados.map((e) => e.renglon));
    return reporte[seccion].map((_, i) => i).filter((i) => !fuera.has(i));
  };
  return { actividades: quedan('actividades'), ensayos: quedan('ensayos') };
}

export function separarRenglones(
  reporte: ReporteDelDia,
  faltas: readonly FaltaDeRenglon[],
): { guardable: ReporteDelDia | null; excepciones: RenglonApartado[] } {
  const deFecha = faltas.filter((f) => f.seccion === 'fecha');
  if (deFecha.length > 0) {
    return {
      guardable: null,
      excepciones: [
        { seccion: 'fecha', renglon: null, ...juntarFaltas(deFecha), datos: null },
      ],
    };
  }

  const excepciones: RenglonApartado[] = [];
  const guardable: ReporteDelDia = { ...reporte };
  for (const seccion of SECCIONES_CON_RENGLONES) {
    const suyas = faltas.filter((f) => f.seccion === seccion);
    if (suyas.length === 0) continue;
    // `mantenimientos` es opcional: lo de antes de la spec 030 no lo trae.
    const renglones = (reporte[seccion] ?? []) as readonly unknown[];

    const deLaSeccion = suyas.filter((f) => f.renglon === null);
    if (deLaSeccion.length > 0) {
      excepciones.push({
        seccion,
        renglon: null,
        ...juntarFaltas(deLaSeccion),
        datos: { renglones },
      });
      (guardable[seccion] as unknown[]) = [];
      continue;
    }

    const apartados = [...new Set(suyas.map((f) => f.renglon as number))].sort((a, b) => a - b);
    for (const renglon of apartados) {
      excepciones.push({
        seccion,
        renglon,
        ...juntarFaltas(suyas.filter((f) => f.renglon === renglon)),
        datos: renglones[renglon] ?? null,
      });
    }
    (guardable[seccion] as unknown[]) = renglones.filter((_, i) => !apartados.includes(i));
  }
  // Una falta de una sección desconocida no se pierde: va entera, como la fecha.
  for (const f of faltas) {
    if (!esSeccionConRenglones(f.seccion) && f.seccion !== 'fecha') {
      excepciones.push({ seccion: f.seccion, renglon: f.renglon, ...juntarFaltas([f]), datos: null });
    }
  }
  return { guardable, excepciones };
}

/**
 * Los renglones de un reporte que habla de un día posterior al de su envío (spec 060, RF-63), o `null` si no es
 * el caso. Suele ser un plan o un error al escribir la fecha, así que **nada** de él se
 * confirma: cada renglón queda «por revisar» en el día del envío, sin registrar personas,
 * máquinas, viajes ni mantenimientos. Quien llama no debe pasarlo por lo que crea.
 */
export function reporteDeUnDiaPosterior(
  reporte: ReporteDelDia,
  diaDeEnvio: string,
  resumen: string,
): RenglonApartado[] | null {
  if (!reporte.fecha || reporte.fecha <= diaDeEnvio) return null;
  return todoPorRevisar(reporte, motivoDeFechaPosterior(reporte.fecha, diaDeEnvio), resumen);
}

/**
 * Cada renglón de un reporte, «por revisar» con el mismo motivo: nada de él se confirma mientras una
 * persona no lo mire. Es lo del reporte de un día posterior y lo del segundo reporte de un día (061/RF-1).
 *
 * Las notas van en su propio renglón: muchas veces el mensaje es solo un texto, y sin él no se vería en
 * ningún lado. `resumen` es lo que se muestra si no trae nada más.
 */
export function todoPorRevisar(reporte: ReporteDelDia, motivo: string, resumen: string): RenglonApartado[] {
  const apartado = (seccion: string, renglon: number, datos: unknown): RenglonApartado => ({
    seccion,
    renglon,
    motivo,
    datos,
    clase: 'por_revisar',
  });
  const excepciones = SECCIONES_CON_RENGLONES.flatMap((seccion) =>
    ((reporte[seccion] ?? []) as readonly unknown[]).map((datos, i) => apartado(seccion, i, datos)),
  );
  const notas = reporte.notas.trim() || (excepciones.length === 0 ? resumen.trim() : '');
  if (notas !== '' || excepciones.length === 0) excepciones.push(apartado('notas', 0, { notas }));
  return excepciones;
}

/** Un renglón reconocido de un mensaje que llegó con la bitácora de la obra cerrada. */
export interface RenglonReconocidoDeObra {
  seccion: SeccionConRenglones | 'notas';
  /** Con los mismos campos de un renglón apartado de esa sección. */
  datos: Record<string, unknown>;
}

/**
 * Lo que un mensaje habría llevado a la bitácora de una obra, para guardarlo en su anexo si el
 * día ya está cerrado (060/RF-52). Lo apartado no va: cada uno ya tiene su renglón.
 */
export function loReconocidoDeObra(guardable: ReporteDelDia): RenglonReconocidoDeObra[] {
  const notas = guardable.notas.trim();
  return [
    ...SECCIONES_CON_RENGLONES.flatMap((seccion) =>
      ((guardable[seccion] ?? []) as readonly unknown[]).map((datos) => ({
        seccion,
        datos: datos as Record<string, unknown>,
      })),
    ),
    ...(notas !== '' ? [{ seccion: 'notas' as const, datos: { notas } }] : []),
  ];
}

/** Solo unas secciones de un reporte; las demás, vacías. Los renglones conservan su número. */
export function soloLasSecciones(reporte: ReporteDelDia, secciones: readonly string[]): ReporteDelDia {
  const solo: ReporteDelDia = { ...reporte, notas: secciones.includes('notas') ? reporte.notas : '' };
  for (const seccion of SECCIONES_CON_RENGLONES) {
    if (!secciones.includes(seccion)) (solo[seccion] as unknown[]) = [];
  }
  return solo;
}

/**
 * Los renglones de maquinaria apartados, con los equipos que puede ser cada uno: de ahí sale al
 * mostrarlos si es un posible repetido y de cuál (060/RF-16, RF-17). Aquí cuentan también los
 * que otro renglón ya tomó: son justo con los que se puede repetir.
 */
export function conCandidatosDeMaquina(
  excepciones: readonly RenglonApartado[],
  vehiculos: readonly VehiculoConocido[],
  obraId: string,
): RenglonApartado[] {
  // Los de otra obra no: no se pueden elegir en esta.
  const deLaObra = vehiculos.filter((v) => v.obraId === null || v.obraId === obraId);
  return excepciones.map((e) => {
    if (e.seccion !== 'maquinaria' || e.renglon === null) return e;
    const maquina = e.datos as ReporteDelDia['maquinaria'][number];
    let candidatos: string[] = [];
    if (!maquina.vehiculoId) {
      const r = reconocerMaquina(maquina.escrito, deLaObra, obraId, { marca: maquina.marcaEscrita });
      candidatos = r.id ? [r.id] : r.candidatos;
    } else if (e.clase === 'posible_repetido' || (maquina.medidorInicial === null && maquina.medidorFinal === null)) {
      // Sin lectura, lo más probable es que su fila venga en otro reporte del día (061/RF-44).
      candidatos = [maquina.vehiculoId];
    }
    return candidatos.length > 0 ? { ...e, datos: { ...maquina, candidatos } } : e;
  });
}

/**
 * La placa colombiana que trae escrita una máquina del reporte —tres letras y tres
 * cifras: «Volqueta Foton LLQ 375» es LLQ375—, para registrarla si no existe (RF-30).
 * `null` si no trae una: un serial de maquinaria amarilla no es una placa, y con él
 * no se registra una volqueta.
 */
export function placaDeLaMaquina(texto: string | null | undefined): string | null {
  const limpio = (texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  const placa = /(?:^|[^A-Z0-9])([A-Z]{3})[\s-]*(\d{3})(?![A-Z0-9])/.exec(limpio);
  return placa ? `${placa[1]}${placa[2]}` : null;
}
