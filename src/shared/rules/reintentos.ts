/**
 * Cuándo se vuelve a intentar un envío que falló.
 *
 * Vive aparte del `outbox` por la misma razón que `escalera.ts` vive aparte de
 * `intentos.ts`: aquí no hay I/O, así que `scripts/verificar-reglas.ts` puede
 * ejercitarla en Node sin arrancar un teléfono ni una base. La política es lo
 * que hay que poder probar; guardar el resultado es trivial.
 *
 * Dos decisiones, y las dos vienen de cómo es la señal en una obra:
 *
 *  1. **La espera crece, hasta 15 minutos.** La red no está caída: está
 *     intermitente. Reintentar cada segundo no adelanta el envío y sí vacía la
 *     batería de un equipo que tiene que aguantar la jornada entera. El tope era
 *     de una hora; con ese, una señal que vuelve diez minutos podía irse sin que
 *     nadie la aprovechara (spec 062, RF-22).
 *
 *  2. **Lo pasajero no se rinde nunca** (spec 062, RF-23). Hasta esa spec, al
 *     octavo fallo la fila quedaba `fallida` y dejaba de intentarse sola. Un
 *     servidor caído una tarde bastaba para dejar actas firmadas varadas en el
 *     teléfono hasta que alguien deslizara el inicio. Lo único que sale de la
 *     cola es lo que el servidor **rechaza** (RF-28): eso no lo arregla esperar.
 *
 * Lo que **no** hace ninguna de las dos cosas es borrar nada. Un envío que no
 * sube se queda guardado en el teléfono; perder una jornada de campo por un
 * problema de red sería el peor fallo posible de este sistema.
 */

/** Lo más que se espera entre dos intentos (spec 062, RF-22). */
export const ESPERA_MAXIMA_MS = 15 * 60_000;

const ESPERA_BASE_MS = 5_000;

/**
 * Cuánto esperar tras `intentos` fallos seguidos.
 *
 * Duplica cada vez —5 s, 10 s, 20 s…— hasta el tope de 15 minutos, al que se
 * llega en el noveno fallo. Sin aleatoriedad a propósito: los equipos de una
 * obra no arrancan a la vez ni fallan a la vez, así que no hay estampida que
 * dispersar, y un número predecible es un número que se puede probar.
 */
export function esperaDeReintento(intentos: number): number {
  if (intentos <= 0) return 0;
  const espera = ESPERA_BASE_MS * 2 ** (intentos - 1);
  return Math.min(espera, ESPERA_MAXIMA_MS);
}

/**
 * ¿Este código de respuesta es un «no lo intentes más»?
 *
 * Vivía dentro de `push.ts` y sube aquí porque de esta distinción depende que un
 * teléfono pueda seguir subiendo: un fallo **pasajero** devuelve la fila a la
 * cola —la red se cayó, el servidor se reinició—, mientras que un **rechazo**
 * marca esa fila como fallida y deja pasar a las de atrás.
 *
 * 400 y 422 son los dos que el servidor usa para decir «esto no va a funcionar
 * nunca»: el envío no valida, o la operación ya no existe (spec 012, RF-5). 413
 * es el envío que supera el máximo (spec 062, RF-52): el mismo registro va a
 * pesar lo mismo en el siguiente intento. Un 404 **no** entra: casi siempre
 * significa que la ruta todavía no está publicada en ese servidor, y eso sí se
 * arregla esperando.
 */
export function fallaDefinitiva(estado: number): boolean {
  return estado === 400 || estado === 413 || estado === 422;
}

/**
 * Qué le pasa a una fila de la cola tras un fallo.
 *
 * `definitivo` es el rechazo: el vehículo ya no existe, el envío no valida. Es
 * lo único que saca la fila de la cola; la cantidad de fallos ya no lo hace.
 */
export interface ResultadoDeFallo {
  estado: 'pendiente' | 'fallida';
  intentos: number;
  proximoIntentoEn: number;
}

export function siguienteIntento(
  intentosPrevios: number,
  ahora: number,
  opciones: { definitivo?: boolean } = {},
): ResultadoDeFallo {
  const intentos = intentosPrevios + 1;

  if (opciones.definitivo) {
    // Sin próxima hora: una fecha futura sugeriría que va a volver sola. No va.
    return { estado: 'fallida', intentos, proximoIntentoEn: 0 };
  }

  return { estado: 'pendiente', intentos, proximoIntentoEn: ahora + esperaDeReintento(intentos) };
}

/* ------------------------------------------------------------------------ */
/* Qué se envía                                                              */
/* ------------------------------------------------------------------------ */

/**
 * Desde aquí un registro que sigue fallando deja pasar a los demás (spec 062,
 * RF-62). No es rendirse: se sigue intentando cada 15 minutos (RF-64). Hasta ese
 * número el orden es estricto, porque lo normal es que falle todo por igual —el
 * servidor reiniciándose— y adelantar a los de atrás no gana nada.
 */
export const FALLOS_PARA_CEDER_EL_PASO = 8;

/** Lo que hace falta saber de una fila de la cola para decidir si le toca. */
export interface FilaDeCola {
  seq: number;
  /** El id del registro o de la imagen. */
  entidadId: string;
  /** El registro al que pertenece una imagen. `null` si no depende de ninguno. */
  duenoId: string | null;
  /** `fallida` es lo que el servidor rechazó. Se pasa también: sus fotos esperan con ella. */
  estado: 'pendiente' | 'fallida';
  intentos: number;
  proximoIntentoEn: number;
  /** Las fotos de hallazgo. La firma no: sube con cualquier red. */
  soloConWifi: boolean;
}

export interface EnviosElegidos {
  /** Los `seq` que tocan ahora, en el orden en que salen. */
  envios: number[];
  /**
   * La próxima hora en que le toca a algo que hoy está esperando, o `null`. No
   * cuenta lo que espera WiFi ni lo que espera a su registro: eso no lo
   * despierta un reloj, y contarlo haría que la app se despertara para nada.
   */
  proximaEn: number | null;
}

/**
 * ¿Ya le toca a esta fila?
 *
 * Nadie programa una espera de más de 15 minutos, así que una hora más lejana
 * solo puede salir de un reloj que cambió. Se da por cumplida: si no, atrasar un
 * día la hora del celular dejaría la cola parada un día.
 */
function leToca(fila: FilaDeCola, ahora: number): boolean {
  return fila.proximoIntentoEn <= ahora || fila.proximoIntentoEn - ahora > ESPERA_MAXIMA_MS;
}

/**
 * Qué se envía ahora, y en qué orden (spec 062, RF-26 a RF-30, RF-62 a RF-65).
 *
 * Recibe **todo** lo que no ha subido, no las primeras 50 filas: con ese corte,
 * 50 fotos esperando WiFi tapaban los preoperacionales que venían detrás.
 *
 * Las imágenes de un registro que va en esta misma lista van también, detrás de
 * él: salen si él sale. Por eso, **cuando un envío falla o lo rechazan, hay que
 * volver a preguntar** en vez de seguir con la lista vieja. Es lo que retiene las
 * fotos de un registro que no subió y lo que corta detrás del que tiene que esperar.
 */
export function elegirEnvios(
  cola: readonly FilaDeCola[],
  ahora: number,
  red: { hayWifi: boolean },
): EnviosElegidos {
  const filas = [...cola].sort((a, b) => a.seq - b.seq);
  const sinSubir = new Set(filas.filter((f) => f.duenoId === null).map((f) => f.entidadId));

  const envios: number[] = [];
  const enEstaLista = new Set<string>();
  let proximaEn: number | null = null;

  for (const fila of filas) {
    if (fila.estado === 'fallida') continue;

    const esperaASuRegistro =
      fila.duenoId !== null && sinSubir.has(fila.duenoId) && !enEstaLista.has(fila.duenoId);
    if (esperaASuRegistro) continue;

    // Antes que la hora: una foto que falló y además espera WiFi no detiene a nadie.
    if (fila.soloConWifi && !red.hayWifi) continue;

    if (leToca(fila, ahora)) {
      envios.push(fila.seq);
      enEstaLista.add(fila.entidadId);
      continue;
    }

    proximaEn = proximaEn === null ? fila.proximoIntentoEn : Math.min(proximaEn, fila.proximoIntentoEn);
    if (fila.intentos < FALLOS_PARA_CEDER_EL_PASO) break;
  }

  return { envios, proximaEn };
}

/* ------------------------------------------------------------------------ */
/* Cuándo se vuelve a despertar la cola                                      */
/* ------------------------------------------------------------------------ */

/** Lo que dejó una pasada, para decidir la siguiente. */
export interface FinDePasada {
  /** Hay red en el teléfono. No dice que el servidor conteste. */
  hayRed: boolean;
  /** El servidor ya no deja entrar a este equipo: reintentar no lo arregla. */
  sinAcceso: boolean;
  /** Cuántas pasadas seguidas lleva el servidor sin contestar, contando esta. */
  sinRespuesta: number;
  /** La próxima hora debida, tal como la da `elegirEnvios`. */
  proximaEn: number | null;
}

/** Un respiro mínimo, para que una hora ya cumplida no encadene pasadas sin pausa. */
const RESPIRO_MS = 1_000;

/**
 * En cuánto hay que volver a intentar, o `null` si ningún reloj tiene que hacerlo
 * (spec 062, RF-20 a RF-22).
 *
 * `null` no es rendirse. Sin red despierta el cambio de red; sin acceso, la
 * reactivación; y con la cola vacía, la próxima firma. Un temporizador en esos
 * casos solo gastaría batería en una obra que puede pasar el día sin cobertura.
 */
export function esperaHastaLaProxima(fin: FinDePasada, ahora: number): number | null {
  if (fin.sinAcceso || !fin.hayRed) return null;
  if (fin.sinRespuesta > 0) return esperaDeReintento(fin.sinRespuesta);
  if (fin.proximaEn === null) return null;
  return Math.min(Math.max(fin.proximaEn - ahora, RESPIRO_MS), ESPERA_MAXIMA_MS);
}

/* ------------------------------------------------------------------------ */
/* Lo que se le cuenta al operador                                           */
/* ------------------------------------------------------------------------ */

export interface ResumenDeCola {
  /** Registros a los que todavía les falta subir algo. */
  esperan: number;
  /** Registros que el servidor no aceptó, enteros o alguna de sus imágenes. */
  rechazados: number;
}

/**
 * Cuántos **registros** esperan y cuántos fueron rechazados (spec 062, RF-31 y RF-32).
 *
 * Por registro y no por fila de la cola: un preoperacional con su firma y tres
 * fotos son cinco filas, y leer «5 registros» habiendo hecho uno hace dudar de
 * todo lo demás. Cada uno cuenta una sola vez, y el rechazo manda: las fotos de un
 * registro rechazado no van en camino, y decir que esperan sería prometer que
 * suben solas.
 */
export function resumenDeCola(cola: readonly FilaDeCola[]): ResumenDeCola {
  const rechazadoPorRegistro = new Map<string, boolean>();
  for (const fila of cola) {
    const registro = fila.duenoId ?? fila.entidadId;
    const yaRechazado = rechazadoPorRegistro.get(registro) ?? false;
    rechazadoPorRegistro.set(registro, yaRechazado || fila.estado === 'fallida');
  }

  const rechazados = [...rechazadoPorRegistro.values()].filter(Boolean).length;
  return { esperan: rechazadoPorRegistro.size - rechazados, rechazados };
}
