/**
 * Los renglones de WhatsApp que quedan en la bitácora **sin confirmar** (spec 060).
 * Funciones puras, sin I/O.
 *
 * ── Por qué existen ──
 *
 * Hasta la 060, un renglón que no coincidía con lo registrado se apartaba en «No se pudo
 * guardar» y esperaba a que alguien lo completara. Nadie lo hacía, y ese trabajo no salía
 * ni en la bitácora ni en los informes. Ahora se muestra en su sección con una marca que
 * dice por qué no está confirmado, y no mueve ningún medidor, inventario ni avance.
 *
 * ── Por qué una clase y no solo el motivo ──
 *
 * El motivo es una frase para quien lee. De la clase dependen los totales, y sacarla del
 * texto haría que cambiar una palabra de un mensaje cambiara una cifra. Por eso la pone la
 * misma regla que encuentra la falta.
 */
import { TIPOS_VEHICULO } from '@/shared/catalogos/tipos-vehiculo';

import { redondearCantidad } from './presupuesto';
import { normalizar } from './texto';
import {
  claveDeNombreEnWhatsapp,
  LARGO_MAXIMO_DE_NOMBRE_EN_WHATSAPP,
  limpiarNombresEnWhatsapp,
  MAXIMO_DE_NOMBRES_EN_WHATSAPP,
  reconocerEquipoDeEmpresa,
  type VehiculoConocido,
} from './whatsapp';

/**
 * Las clases, **de la más grave a la menos grave**: `claseMasGrave` depende de este orden.
 *
 *  · `por_revisar`: trae una cifra imposible. Va primero porque esa cifra no se puede
 *    sumar, se sepa o no de qué equipo es (RF-9).
 *  · `posible_repetido`: puede estar ya en otro renglón del día; tampoco se suma.
 *  · `sin_identificar`: no se sabe a qué equipo, persona, ítem o material corresponde.
 *  · `por_completar`: se sabe de qué se trata, pero falta un dato obligatorio.
 */
export const CLASES_SIN_CONFIRMAR = ['por_revisar', 'posible_repetido', 'sin_identificar', 'por_completar'] as const;
export type ClaseSinConfirmar = (typeof CLASES_SIN_CONFIRMAR)[number];

/** Cómo se lee cada clase en la marca del renglón (RF-4). */
export const NOMBRE_DE_CLASE: Record<ClaseSinConfirmar, string> = {
  por_revisar: 'Por revisar',
  posible_repetido: 'Posible repetido',
  sin_identificar: 'Sin identificar',
  por_completar: 'Por completar',
};

/**
 * La clase de un renglón con varias faltas: la más grave (RF-4, RF-9). `null` si no tiene
 * ninguna, que es estar confirmado.
 */
export function claseMasGrave(clases: readonly ClaseSinConfirmar[]): ClaseSinConfirmar | null {
  return CLASES_SIN_CONFIRMAR.find((clase) => clases.includes(clase)) ?? null;
}

/* ── El posible repetido (RF-16 a RF-22, RF-68) ────────────────────────── */

/** Un renglón sin confirmar, con lo que hace falta para saber cómo se muestra y si suma. */
export interface RenglonSinConfirmar {
  seccion: string;
  /** La que puso la regla que encontró la falta. */
  clase: ClaseSinConfirmar;
  /** Los equipos que puede ser, si son varios; vacío si no se parece a ninguno. */
  candidatos: readonly string[];
  /** Lo que decidió una persona: sí es repetido, no lo es, o nadie ha dicho (`null`). */
  repetido: boolean | null;
}

/** Un renglón confirmado del mismo día, con el que se puede repetir. */
export interface RenglonConfirmado {
  id: string;
  seccion: string;
  vehiculoId: string | null;
}

/** Las cuatro clases, más el repetido que confirmó una persona: se ve, pero no suma (RF-22). */
export type EstadoSinConfirmar = ClaseSinConfirmar | 'repetido';

/** La marca de cada renglón, también la del que una persona dijo que sí es repetido (RF-4). */
export const NOMBRE_DE_ESTADO_SIN_CONFIRMAR: Record<EstadoSinConfirmar, string> = {
  ...NOMBRE_DE_CLASE,
  repetido: 'Repetido',
};

/**
 * Dónde un mismo equipo dos veces es una repetición: en el estado del día de OCC y en la
 * maquinaria de una obra, que llevan un renglón por equipo. En los trabajos no: dos
 * trabajos del mismo equipo en un día son dos trabajos (RF-68).
 */
const SECCIONES_DE_UN_RENGLON_POR_EQUIPO: readonly string[] = ['estado_equipos', 'maquinaria'];

/**
 * Cómo queda un renglón sin confirmar junto a los confirmados de su día, y con cuál puede
 * estar repetido (RF-16, RF-17). Se calcula al leer y no al guardar, porque el otro
 * renglón puede llegar después.
 *
 * Lo que decidió una persona manda. Si dijo que no es repetido, vuelve a su clase (RF-20);
 * y si esa clase era la propia repetición —un vale que ya está en otro viaje (RF-18)—, lo
 * que queda es un número de vale por corregir.
 */
export function estadoSinConfirmarDe(
  renglon: RenglonSinConfirmar,
  delDia: readonly RenglonConfirmado[],
): { estado: EstadoSinConfirmar; repiteA: string | null } {
  const otro = SECCIONES_DE_UN_RENGLON_POR_EQUIPO.includes(renglon.seccion)
    ? delDia.find(
        (r) => r.seccion === renglon.seccion && r.vehiculoId !== null && renglon.candidatos.includes(r.vehiculoId),
      )
    : undefined;

  if (renglon.repetido === true) return { estado: 'repetido', repiteA: otro?.id ?? null };
  if (renglon.repetido === false) {
    return { estado: renglon.clase === 'posible_repetido' ? 'por_completar' : renglon.clase, repiteA: null };
  }
  const estado = (otro && claseMasGrave([renglon.clase, 'posible_repetido'])) || renglon.clase;
  return { estado, repiteA: estado === 'posible_repetido' ? (otro?.id ?? null) : null };
}

/**
 * ¿Se puede decir si este renglón es repetido? Solo del que está marcado como posible (RF-19,
 * RF-21) y del que alguien ya decidió, para poder corregirse.
 */
export function sePuedeDecidirRepetido(estado: EstadoSinConfirmar | null, repetido: boolean | null): boolean {
  return estado === 'posible_repetido' || repetido !== null;
}

/** Lo que se puede hacer con un renglón sin confirmar, con su día abierto. */
export type AccionDelRenglon = 'identificar' | 'completar' | 'es_repetido' | 'no_es_repetido' | 'descartar';

/**
 * Los botones de cada estado (RF-19, RF-21, RF-37, RF-47, RF-48). El posible repetido también se
 * puede identificar: quien sabe que es la otra motoniveladora no tiene que contestar dos veces.
 * `null` es lo del anexo, que no se toca.
 */
export function accionesDelRenglon(estado: EstadoSinConfirmar | null): readonly AccionDelRenglon[] {
  switch (estado) {
    case null:
      return [];
    case 'repetido':
      return ['no_es_repetido', 'descartar'];
    case 'posible_repetido':
      return ['identificar', 'es_repetido', 'no_es_repetido', 'descartar'];
    case 'sin_identificar':
      return ['identificar', 'descartar'];
    case 'por_completar':
    case 'por_revisar':
      return ['completar', 'descartar'];
  }
}

/**
 * Lo que se le dice a quien guardó un renglón: si quedó confirmado o qué le falta, si el nombre se
 * recordó, y cuántos más se corrigieron (RF-39, RF-43).
 */
export function avisoDeGuardado(como: {
  guardado: string;
  motivo?: string;
  recordado?: string | null;
  tambien?: number;
}): string {
  const otros = como.tambien ?? 0;
  return [
    como.guardado === 'sin_confirmar'
      ? `Se guardó, pero sigue sin confirmar. ${como.motivo ?? ''}`.trim()
      : 'El renglón quedó confirmado.',
    como.recordado ? `«${como.recordado}» quedó como nombre de ese equipo.` : '',
    otros === 1 ? 'También se confirmó 1 renglón más.' : otros > 1 ? `También se confirmaron ${otros} renglones más.` : '',
  ]
    .filter((f) => f !== '')
    .join(' ');
}

/* ── El aviso antes de cerrar (RF-49) ──────────────────────────────────── */

/** Cuántos renglones hay de cada estado, y en total. */
export type ConteoPorEstado = Record<EstadoSinConfirmar, number> & { total: number };

/** Cuántos renglones sin confirmar hay de cada estado. Trae siempre los cinco, en cero si no hay. */
export function conteoPorEstado(renglones: readonly { estado: EstadoSinConfirmar | null }[]): ConteoPorEstado {
  const conteo: ConteoPorEstado = {
    por_revisar: 0,
    posible_repetido: 0,
    sin_identificar: 0,
    por_completar: 0,
    repetido: 0,
    total: renglones.length,
  };
  for (const { estado } of renglones) if (estado) conteo[estado]++;
  return conteo;
}

/** Cómo se cuenta cada estado en una frase: «1 posible repetido», «2 posibles repetidos». */
const EN_LA_CUENTA: Record<EstadoSinConfirmar, { uno: string; varios: string }> = {
  por_revisar: { uno: 'por revisar', varios: 'por revisar' },
  posible_repetido: { uno: 'posible repetido', varios: 'posibles repetidos' },
  sin_identificar: { uno: 'sin identificar', varios: 'sin identificar' },
  por_completar: { uno: 'por completar', varios: 'por completar' },
  repetido: { uno: 'repetido', varios: 'repetidos' },
};

/**
 * Lo que se le dice a quien va a cerrar el día, o `null` si no queda nada sin confirmar (RF-49).
 * Los segundos reportes se nombran aparte (061/RF-26): son un día entero que nadie ha mirado.
 */
export function avisoDeSinConfirmar(
  renglones: readonly { estado: EstadoSinConfirmar | null; mensajeId?: string; segundoDe?: string }[],
): string | null {
  const conteo = conteoPorEstado(renglones);
  if (conteo.total === 0) return null;
  const partes = ([...CLASES_SIN_CONFIRMAR, 'repetido'] as const)
    .filter((e) => conteo[e] > 0)
    .map((e) => `${conteo[e]} ${conteo[e] === 1 ? EN_LA_CUENTA[e].uno : EN_LA_CUENTA[e].varios}`);
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0];
  const aviso = `Hay ${conteo.total} ${conteo.total === 1 ? 'renglón' : 'renglones'} sin confirmar: ${lista}.`;
  const deSegundos = renglones.filter((r) => r.segundoDe);
  if (deSegundos.length === 0) return aviso;
  const reportes = new Set(deSegundos.map((r) => r.mensajeId)).size;
  return `${aviso} ${deSegundos.length === 1 ? 'Uno es' : `${deSegundos.length} son`} de ${
    reportes === 1 ? 'un segundo reporte del mismo día' : `${reportes} reportes más del mismo día`
  }, y nadie ha decidido qué hacer con ${reportes === 1 ? 'él' : 'ellos'}.`;
}

/* ── Lo que llega después del cierre (RF-52) ───────────────────────────── */

/**
 * ¿Este renglón llegó después de cerrar la bitácora de su día? `copia` es lo que había sin
 * confirmar al cerrarla, o `null` si sigue abierta.
 *
 * Se deduce de la copia en vez de marcarlo al guardar: entre mirar si el día está abierto y
 * escribir el renglón, alguien puede cerrarlo, y con una marca ese renglón no saldría ni en
 * la bitácora ni en el anexo.
 */
export function esDelAnexo(id: string, copia: readonly { id: string }[] | null): boolean {
  return copia !== null && !copia.some((r) => r.id === id);
}

/* ── Los dos totales (RF-29 a RF-33, RF-55) ────────────────────────────── */

/** Lo que suma un renglón de las secciones de la bitácora, como lo leen hoy los reportes. */
export interface CantidadConfirmada {
  cantidad: number | null;
  /**
   * Está en la bitácora con una placa que solo se parece a una registrada (038/RF-12a):
   * no se sabe de qué equipo es, así que no es confirmado.
   */
  sinIdentificar?: boolean;
}

/** Lo que suma un renglón sin confirmar, o uno que llegó después del cierre. */
export interface CantidadSinConfirmar {
  /** `null` si se reconoció todo: solo pasa en lo que llegó después del cierre. */
  estado: EstadoSinConfirmar | null;
  /** Lo que se reportó, o `null` si no se puede leer. */
  cantidad: number | null;
  delAnexo: boolean;
}

export interface TotalesReportados {
  confirmado: number;
  /** Lo que no está confirmado, sin contar lo que llegó después del cierre. */
  sinConfirmar: number;
  /** Lo que llegó después del cierre, aparte para poder señalarlo (RF-55). */
  delAnexo: number;
  /** Los tres anteriores juntos. */
  reportado: number;
  /** Cuántos renglones no entraron en ningún total, y por qué (RF-31 a RF-33). */
  fuera: { por_revisar: number; posible_repetido: number; repetido: number; sin_cantidad: number };
}

/** Una cantidad que se puede sumar. Una negativa no existe en la obra: está mal leída. */
function esLegible(cantidad: number | null): cantidad is number {
  return cantidad !== null && Number.isFinite(cantidad) && cantidad >= 0;
}

/**
 * El total confirmado y el reportado de una misma medida —horas, viajes, trabajos—, y lo
 * que quedó por fuera (RF-29 a RF-33, RF-55). Quien llama no mezcla medidas: las horas y
 * los kilómetros son dos llamadas.
 *
 * Reportes y el asistente usan esta misma función, para que den las mismas cifras (RF-35).
 */
export function totalesReportados(
  confirmados: readonly CantidadConfirmada[],
  sinConfirmar: readonly CantidadSinConfirmar[],
): TotalesReportados {
  let confirmado = 0;
  let pendiente = 0;
  let delAnexo = 0;
  const fuera = { por_revisar: 0, posible_repetido: 0, repetido: 0, sin_cantidad: 0 };

  for (const { cantidad, sinIdentificar } of confirmados) {
    if (sinIdentificar) pendiente += cantidad ?? 0;
    else confirmado += cantidad ?? 0;
  }
  for (const { estado, cantidad, delAnexo: tarde } of sinConfirmar) {
    if (estado === 'por_revisar' || estado === 'posible_repetido' || estado === 'repetido') fuera[estado]++;
    else if (!esLegible(cantidad)) fuera.sin_cantidad++;
    else if (tarde) delAnexo += cantidad;
    else pendiente += cantidad;
  }

  return {
    confirmado: redondearCantidad(confirmado),
    sinConfirmar: redondearCantidad(pendiente),
    delAnexo: redondearCantidad(delAnexo),
    reportado: redondearCantidad(confirmado + pendiente + delAnexo),
    fuera,
  };
}

/* ── Qué nombre se puede recordar (RF-39, RF-41) ───────────────────────── */

/** Palabras que no distinguen un equipo de otro. */
const RELLENO = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'equipo', 'maquina', 'maquinaria']);

/** Las palabras que sí dicen algo, sin tildes ni signos. */
function palabrasUtiles(texto: string): string[] {
  return normalizar(texto)
    .split(/[^a-z0-9ñ]+/)
    .filter((p) => p !== '' && !RELLENO.has(p));
}

/** «motoniveladora», «motoniveladoras», «niveladora» o «moto»: solo dice qué tipo de equipo es. */
function soloDiceElTipo(clave: string): boolean {
  return TIPOS_VEHICULO.some(({ nombre }) => {
    const tipo = claveDeNombreEnWhatsapp(palabrasUtiles(nombre).join(' '));
    return tipo.includes(clave) || (clave.startsWith(tipo.slice(0, -1)) && clave.length - tipo.length <= 2);
  });
}

/**
 * El nombre que se guarda en el equipo cuando alguien identifica un renglón, o `null` si
 * esa identificación vale solo para ese renglón (RF-39, RF-41) o no hay nada que recordar.
 *
 * Es estricta a propósito. El reconocimiento busca el nombre **dentro** de lo escrito, antes
 * que el tipo y la marca: recordar «motoniveladora» mandaría ahí los trabajos y las lecturas
 * de todas, ya como confirmados. Un nombre que no se recuerda cuesta identificarlo otra vez,
 * y siempre se puede escribir a mano en Vehículos.
 */
export function nombreRecordable(
  texto: string,
  vehiculoId: string,
  vehiculos: readonly VehiculoConocido[],
  /** Los equipos que podía ser el renglón; la IA pudo leer la marca fuera del nombre. */
  candidatos: readonly string[],
): string | null {
  const equipo = vehiculos.find((v) => v.id === vehiculoId);
  // La lista del día pone la cantidad delante («1 Vibrocompactador dynapac»), y quien conversa, el
  // artículo. Se busca dentro de lo escrito: «la Pajarita vía» no estaría en «Pajarita vía».
  const sinCantidad = texto.trim().replace(/^\d{1,2}\s+(?=[^\d\s])/, '');
  const [nombre] = limpiarNombresEnWhatsapp([sinCantidad.replace(/^(el|la|los|las|un|una)\s+/i, '')]);
  if (!equipo || !nombre || nombre.length > LARGO_MAXIMO_DE_NOMBRE_EN_WHATSAPP) return null;
  if ((equipo.nombresWhatsapp?.length ?? 0) >= MAXIMO_DE_NOMBRES_EN_WHATSAPP) return null;

  // Ya se reconoce —como este equipo o como otro—, o puede ser de varios.
  const reconocido = reconocerEquipoDeEmpresa(nombre, vehiculos);
  if (candidatos.length > 1 || reconocido.vehiculoId || reconocido.candidatos.length > 0) return null;

  const utiles = palabrasUtiles(nombre);
  const clave = claveDeNombreEnWhatsapp(utiles.join(' '));
  if (clave.length < 4 || soloDiceElTipo(clave)) return null;
  // «Volqueta 1» está dentro de «Volqueta 12».
  if (/(^|\D)\d{1,2}$/.test(clave)) return null;

  // Está dentro de algo con lo que se nombra a otro equipo.
  const otros = vehiculos.filter((v) => v.id !== vehiculoId);
  const tipoDe = (v: VehiculoConocido) => TIPOS_VEHICULO.find((t) => t.id === v.tipoId)?.nombre ?? '';
  const esDeOtro = otros.some((v) =>
    [v.placa, v.codigoInterno, v.codigoAnterior, v.modelo, `${tipoDe(v)} ${v.marca ?? ''}`, ...(v.nombresWhatsapp ?? [])].some(
      (n) => n && claveDeNombreEnWhatsapp(n).includes(clave),
    ),
  );
  if (esDeOtro) return null;

  // Un apodo suelto («Pajarita», «Pajarita Case») lo comparten los equipos iguales.
  const marca = palabrasUtiles(equipo.marca ?? '');
  const propias = utiles.filter((p) => !marca.includes(p));
  const diceLaMarca = propias.length < utiles.length;
  const iguales = otros.filter(
    (v) =>
      v.tipoId === equipo.tipoId &&
      (!diceLaMarca || claveDeNombreEnWhatsapp(v.marca ?? '') === claveDeNombreEnWhatsapp(equipo.marca ?? '')),
  );
  return propias.length <= 1 && iguales.length > 0 ? null : nombre;
}

/** Lo de la ficha de un equipo con que se le reconoce en un mensaje. */
type IdentificacionDelEquipo = Pick<VehiculoConocido, 'placa' | 'codigoInterno' | 'codigoAnterior' | 'marca' | 'modelo' | 'tipoId' | 'nombresWhatsapp'>;

/**
 * ¿Cambió algo con que se reconoce el equipo? Solo entonces vale la pena volver a leer lo que
 * está sin confirmar (RF-44): moverlo de obra o corregir su medidor no identifica a nadie.
 */
export function cambiaComoSeReconoce(antes: IdentificacionDelEquipo, despues: IdentificacionDelEquipo): boolean {
  const clave = (e: IdentificacionDelEquipo) =>
    JSON.stringify([
      ...[e.placa, e.codigoInterno, e.codigoAnterior, e.marca, e.modelo, e.tipoId].map((t) => claveDeNombreEnWhatsapp(t ?? '')),
      (e.nombresWhatsapp ?? []).map(claveDeNombreEnWhatsapp).sort(),
    ]);
  return clave(antes) !== clave(despues);
}

/* ── La copia del cierre (RF-51) ───────────────────────────────────────── */

/**
 * Un renglón sin confirmar como se muestra en el día, y como queda fijado al cerrar o
 * anular la bitácora (RF-2 a RF-5, RF-51). Lleva todo lo que se ve —también quién lo
 * reportó—, para que un equipo registrado después no cambie lo que decía el día cerrado.
 */
export interface RenglonDelDiaSinConfirmar {
  /** El del renglón apartado: fijo por mensaje, sección y número de renglón. */
  id: string;
  mensajeId: string;
  seccion: string;
  renglon: number | null;
  /** `null` si se reconoció todo: solo pasa en lo que llegó después del cierre. */
  estado: EstadoSinConfirmar | null;
  motivo: string;
  /** El renglón confirmado con el que puede estar repetido (RF-17). */
  repiteA: string | null;
  /** El renglón como se leyó, con lo escrito y sus candidatos. */
  datos: Record<string, unknown> | null;
  /** El mensaje tal como llegó (RF-2). */
  texto: string | null;
  reportadoPor: string;
  /** ISO del envío del mensaje. */
  enviadoEn: string;
  /** ISO de cuándo llegó a Kontrola: un mensaje escrito sin señal llega más tarde (RF-53). */
  recibidoEn: string;
  /**
   * Es de un segundo reporte del día que nadie ha decidido (spec 061): el mensaje del primero. Se
   * decide el reporte entero, así que el renglón no se toca por separado (061/RF-9).
   */
  segundoDe?: string;
}

/* ── Repartir lo de un día (RF-1 a RF-3, RF-51 a RF-53) ────────────────── */

/** Un renglón apartado de la bitácora, como está guardado. */
export interface RenglonApartadoDelDia extends Omit<RenglonDelDiaSinConfirmar, 'estado' | 'repiteA'> {
  clase: ClaseSinConfirmar | null;
  repetido: boolean | null;
}

/** Lo que no está confirmado de un día: lo suyo, y lo que llegó después de cerrarlo. */
export interface SinConfirmarDelDia {
  sinConfirmar: RenglonDelDiaSinConfirmar[];
  anexo: RenglonDelDiaSinConfirmar[];
}

/** Los equipos que puede ser un renglón, como los dejó la regla que lo apartó. */
export function candidatosDe(datos: Record<string, unknown> | null): string[] {
  const candidatos = datos?.candidatos;
  return Array.isArray(candidatos) ? candidatos.filter((c): c is string => typeof c === 'string') : [];
}

/**
 * Lo sin confirmar de un día, y lo del anexo (RF-51 a RF-53).
 *
 *  · Abierto (`copia` nula), todo lo apartado es del día.
 *  · Cerrado, el día es **la copia tal cual** y lo que no esté en ella es del anexo: así
 *    registrar un equipo después no cambia lo que decía un documento cerrado.
 *  · Los equipos de una lista que otra reemplazó no salen en ninguno: el estado de ese día
 *    es el de la lista vigente (038/RF-9b), y contarlos doblaría los equipos.
 */
export function repartirDelDia(
  apartados: readonly RenglonApartadoDelDia[],
  dia: {
    copia: readonly RenglonDelDiaSinConfirmar[] | null;
    confirmados: readonly RenglonConfirmado[];
    /** Los mensajes cuya lista de equipos se reemplazó. */
    reemplazados: readonly string[];
  },
): SinConfirmarDelDia {
  const vigentes = apartados
    .filter((r) => r.seccion !== 'estado_equipos' || !dia.reemplazados.includes(r.mensajeId))
    .map(({ clase, repetido, ...renglon }): RenglonDelDiaSinConfirmar => {
      const candidatos = candidatosDe(renglon.datos);
      const como = clase
        ? estadoSinConfirmarDe({ seccion: renglon.seccion, clase, candidatos, repetido }, dia.confirmados)
        : { estado: null, repiteA: null };
      return { ...renglon, ...como };
    });
  if (dia.copia === null) return { sinConfirmar: vigentes, anexo: [] };
  return { sinConfirmar: [...dia.copia], anexo: vigentes.filter((r) => esDelAnexo(r.id, dia.copia)) };
}
