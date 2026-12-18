/**
 * Identificar y completar un renglón de la bitácora de una obra (spec 060, RF-19 a RF-22, RF-37 a
 * RF-47). Funciones puras, sin I/O. Es lo que `corregirApartado` y `faltaPorRepetido` son para la
 * bitácora de OCC.
 *
 * ── Por qué van aparte ──
 *
 * En una obra el renglón ya tiene la forma del reporte, y sus faltas las dice `faltasDelReporte`,
 * que es la misma regla del mensaje que llega bien. Aquí solo queda lo propio de corregirlo a mano:
 * qué no puede cambiar quien corrige, cuándo se repite con lo que ya está, y qué se reconoce solo
 * cuando alguien enseña un nombre.
 */
import { mismoVale } from './cantera';
import { candidatosDe, type ClaseSinConfirmar, type EstadoSinConfirmar } from './por-confirmar';
import { reconocerMaquina, reconocerVolqueta, type VehiculoConocido } from './whatsapp';
import { valesRepetidos, type FaltaDeRenglon, type ViajeConVale } from './whatsapp-automatico';

type Datos = Record<string, unknown>;

/** Las secciones de una obra cuyo renglón se puede identificar o completar. */
export const SECCIONES_QUE_SE_COMPLETAN = [
  'viajes',
  'personal',
  'maquinaria',
  'clima',
  'actividades',
  'ensayos',
  'almacen',
  'mantenimientos',
  'notas',
] as const;
export type SeccionQueSeCompleta = (typeof SECCIONES_QUE_SE_COMPLETAN)[number];

export function seCompletaEnObra(seccion: string): seccion is SeccionQueSeCompleta {
  return (SECCIONES_QUE_SE_COMPLETAN as readonly string[]).includes(seccion);
}

/**
 * Por qué un viaje o un movimiento no se puede confirmar en una obra sin ese módulo (RF-64): se ve
 * en la bitácora, pero no hay adónde llevarlo.
 */
export const MOTIVO_SIN_MODULO: Partial<Record<string, string>> = {
  viajes: 'Esta obra no lleva Control Cantera: el viaje solo queda en la bitácora.',
  almacen: 'Esta obra no lleva Almacén: el movimiento solo queda en la bitácora.',
};

/** Lo que el mensaje decía en cada sección. Quien corrige no lo cambia (RF-46). */
const LO_ESCRITO: Record<SeccionQueSeCompleta, readonly string[]> = {
  viajes: ['placaEscrita', 'materialEscrito', 'origenEscrito', 'destinoEscrito', 'conductorEscrito'],
  personal: ['escrito', 'hoja'],
  maquinaria: ['escrito', 'operadorEscrito', 'marcaEscrita', 'tipoId'],
  clima: [],
  actividades: ['itemEscrito', 'capituloEscrito'],
  ensayos: ['escrito'],
  almacen: ['escrito', 'unidadEscrita'],
  mantenimientos: ['escrito'],
  notas: [],
};

/**
 * El renglón con lo que corrigió una persona. Lo que no viene se queda como estaba, así que se
 * puede mandar solo el equipo. Lo escrito sale siempre de lo guardado, con una excepción: un
 * operador que no está registrado se puede dejar vacío (026), y eso se dice mandándolo en `null`.
 */
export function corregirDeObra(seccion: SeccionQueSeCompleta, guardado: Datos | null, correccion: Datos): Datos {
  const corregido: Datos = { ...guardado, ...correccion };
  for (const campo of LO_ESCRITO[seccion]) {
    if (guardado?.[campo] === undefined) continue;
    const sinOperador = campo === 'operadorEscrito' && correccion[campo] === null && !corregido.operadorId;
    if (!sinOperador) corregido[campo] = guardado[campo];
  }
  return corregido;
}

/**
 * Lo que se guarda de un renglón que sigue sin confirmar: lo corregido, cómo estaba antes de que
 * alguien lo tocara, y la máquina elegida como la que puede ser. De ahí sale al mostrarlo si se
 * repite con otra del día (`estadoSinConfirmarDe`).
 */
export function datosDelQueSigue(seccion: SeccionQueSeCompleta, guardado: Datos | null, corregido: Datos): Datos {
  const elegida = seccion === 'maquinaria' && typeof corregido.vehiculoId === 'string' ? [corregido.vehiculoId] : null;
  return {
    ...guardado,
    ...corregido,
    ...(seccion === 'maquinaria' ? { candidatos: elegida ?? candidatosDe(guardado) } : {}),
    original: guardado?.original ?? guardado,
  };
}

/** De quién es la fila en las secciones que llevan una sola por equipo o por persona. */
const DE_QUIEN = {
  maquinaria: { campo: 'vehiculoId', mensaje: 'Esa máquina ya tiene su renglón en este día.' },
  personal: { campo: 'usuarioId', mensaje: 'Esa persona ya tiene su renglón en este día.' },
} as const;

/** Las filas de una bitácora de obra con las que un renglón completado se puede repetir. */
export interface FilasDelParte {
  maquinaria: readonly { id?: string; vehiculoId?: string | null }[];
  personal: readonly { id?: string; usuarioId?: string | null }[];
}

/**
 * ¿La decisión «no es repetido» vale para lo que se va a guardar? Solo si es lo mismo de lo que se
 * decidió: si después eligen otra máquina que también tiene su fila, se vuelve a preguntar.
 */
function yaDijeronQueNo(antes: { datos: Datos | null; repetido: boolean | null }, campo: string, id: unknown): boolean {
  return antes.repetido === false && [antes.datos?.[campo], ...candidatosDe(antes.datos)].includes(id);
}

/**
 * La máquina o la persona que ya tiene su fila ese día (RF-16, RF-19): confirmar este renglón la
 * reemplazaría, así que sigue sin confirmar hasta que alguien diga que no es repetido. `null` si no
 * se repite. `idPropio` es la fila que escribió este mismo renglón en un intento anterior.
 */
export function repetidoEnElParte(
  parte: FilasDelParte,
  seccion: string,
  corregido: Datos,
  antes: { datos: Datos | null; repetido: boolean | null },
  idPropio: string,
): FaltaDeRenglon | null {
  if (seccion !== 'maquinaria' && seccion !== 'personal') return null;
  const { campo, mensaje } = DE_QUIEN[seccion];
  const id = corregido[campo];
  if (typeof id !== 'string' || yaDijeronQueNo(antes, campo, id)) return null;
  const filas = parte[seccion] as readonly Record<string, unknown>[];
  return filas.some((f) => f[campo] === id && f.id !== idPropio)
    ? { seccion, renglon: 0, clase: 'posible_repetido', mensaje }
    : null;
}

/**
 * El aviso antes de guardar, para que nadie reemplace una fila sin saberlo: la misma pregunta de
 * `repetidoEnElParte`, hecha con lo que hay en pantalla.
 */
export function avisoDeFilaRepetida(
  parte: FilasDelParte,
  seccion: string,
  id: string,
  antes: { datos: Datos | null; estado: EstadoSinConfirmar | null },
): string | null {
  if (seccion !== 'maquinaria' && seccion !== 'personal') return null;
  const { campo, mensaje } = DE_QUIEN[seccion];
  if (!(parte[seccion] as readonly Record<string, unknown>[]).some((f) => f[campo] === id)) return null;
  // Se repite, y aun así el renglón no tiene la marca: alguien ya dijo que no lo es. En el personal
  // la marca no se calcula al mostrarlo, así que solo se sabe si la regla la puso.
  const decidido =
    seccion === 'maquinaria' &&
    antes.estado !== 'posible_repetido' &&
    antes.estado !== 'por_revisar' &&
    candidatosDe(antes.datos).includes(id);
  return decidido
    ? `${mensaje} Al guardar, este renglón lo reemplaza.`
    : `${mensaje} Este no lo reemplaza hasta que alguien diga que no es repetido.`;
}

/**
 * El vale que ya está en otro viaje de la obra (RF-18). A diferencia del mensaje que llega, aquí
 * también se marca el que tiene los mismos datos: quien completa el renglón tiene que saber que
 * ese viaje ya se contó. Si ya dijeron que no es repetido, vale mientras el vale sea el mismo.
 */
export function valeRepetidoAlCompletar(
  reporte: Parameters<typeof valesRepetidos>[0],
  guardados: readonly ViajeConVale[],
  antes: { datos: Datos | null; repetido: boolean | null },
): FaltaDeRenglon | null {
  const valeDeAntes = typeof antes.datos?.vale === 'string' ? antes.datos.vale : null;
  if (antes.repetido === false && mismoVale(valeDeAntes, reporte.viajes[0]?.vale)) return null;
  return valesRepetidos(reporte, guardados, new Set([0]))[0] ?? null;
}

/** En qué campo quedó escrito el equipo, en las secciones que lo nombran. */
const EQUIPO_ESCRITO: Partial<Record<string, string>> = {
  maquinaria: 'escrito',
  mantenimientos: 'escrito',
  viajes: 'placaEscrita',
};

/** El equipo como lo escribieron en un renglón de obra, o vacío si su sección no lleva equipo. */
export function equipoEscritoEnObra(seccion: string, datos: Datos | null): string {
  const escrito = datos?.[EQUIPO_ESCRITO[seccion] ?? ''];
  return typeof escrito === 'string' ? escrito : '';
}

/**
 * El equipo que un renglón sin confirmar de una obra nombra, si con los de ahora ya se reconoce
 * (RF-39, RF-44). Con los mismos cuidados que en OCC (`equipoQueAhoraSeReconoce`): no toca lo que
 * está por revisar ni lo marcado repetido, y si podía ser de varios solo lo decide la placa o un
 * nombre en WhatsApp.
 */
export function equipoQueAhoraSeReconoceEnObra(
  renglon: { seccion: string; estado: EstadoSinConfirmar | ClaseSinConfirmar | null; datos: Datos | null; segundoDe?: string },
  vehiculos: readonly VehiculoConocido[],
  obraId: string,
): string | null {
  const { seccion, estado, datos } = renglon;
  // Identificar un equipo no decide por nadie qué es un segundo reporte (061/RF-27).
  if (renglon.segundoDe || estado === null || estado === 'por_revisar' || estado === 'repetido') return null;
  const escrito = equipoEscritoEnObra(seccion, datos);
  if (escrito === '' || typeof datos?.vehiculoId === 'string') return null;
  // Uno de otra obra se reconoce por las cifras de su placa, pero aquí no se puede confirmar (061/RF-66).
  const deLaObra = vehiculos.filter((v) => v.obraId === null || v.obraId === obraId);
  if (seccion === 'viajes') return reconocerVolqueta(escrito, deLaObra, obraId);

  const marca = typeof datos?.marcaEscrita === 'string' ? datos.marcaEscrita : null;
  const { id, como } = reconocerMaquina(escrito, deLaObra, obraId, { marca });
  if (!id) return null;
  const loDiceElNombre = como === 'placa' || como === 'placa_incompleta' || como === 'nombre_whatsapp';
  const dudoso = datos?.conflicto === true || candidatosDe(datos).length > 0;
  return loDiceElNombre || !dudoso ? id : null;
}
