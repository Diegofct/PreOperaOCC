/**
 * Quién arranca una sincronización, y por qué solo puede haber una a la vez.
 *
 * Este módulo existe por un fallo concreto: el operador firmaba su
 * preoperacional con el teléfono conectado a la WiFi de la obra y el registro se
 * quedaba en la cola. No estaba roto ni la subida ni el servidor — es que
 * **nadie llamaba a la subida**. Los disparadores eran dos, abrir sesión y
 * recuperar la red, y ninguno ocurre en el momento en que se firma. El trabajo
 * esperaba al día siguiente.
 *
 * Hoy la arrancan cinco cosas: abrir sesión, volver a la app, cambiar de red,
 * cerrar una captura y **un temporizador**. El último llegó con la spec 062
 * (RF-20): si el servidor estaba caído cinco minutos justo al firmar, nada de lo
 * demás volvía a ocurrir y el registro se quedaba ahí con la señal puesta.
 *
 * El candado vive aquí porque son varios puntos de entrada: dos pasadas a la vez
 * sobre la misma cola romperían el orden del que depende `push.ts`. Lo que se
 * pida mientras corre una **se anota y se hace al terminar** (RF-24); antes se
 * perdía, y lo firmado durante un envío esperaba a la siguiente casualidad.
 *
 * ── El temporizador ──
 *
 * Hay **uno**, para la próxima hora debida, y no un intervalo fijo: con la cola
 * vacía no despierta a nadie. Cuánto espera lo decide `esperaHastaLaProxima`. Con
 * la app en el fondo no existe, y al volver se intenta de una vez.
 *
 * **Nada de esto se espera desde una pantalla** (RF-60). Todas las funciones
 * tragan sus propios errores: una sincronización que falla no es un error de cara
 * al operador, es simplemente algo que ya ocurrirá. Quien quiera pintar cómo
 * quedó la cola se apunta con `alTerminarIntento`. Que el equipo haya perdido el
 * acceso lo recuerda `estado-de-acceso`, y no detiene nada.
 */
import { esperaHastaLaProxima } from '@/shared/rules/reintentos';

import { sincronizar } from './pull';
import { subirPendientes } from './push';
import { hayRed } from './red';

/** `subida` manda la cola. `completa` además baja la instantánea. */
type Pasada = 'subida' | 'completa';

/** La que corre ahora, repeticiones incluidas. `null` si no hay ninguna. */
let enCurso: Promise<void> | null = null;
/** Lo que se pidió mientras corría. */
let porRepetir: Pasada | null = null;
/** Hay sesión abierta y la app está a la vista. */
let despierto = false;
let temporizador: ReturnType<typeof setTimeout> | null = null;
/** Pasadas seguidas en que el servidor no contestó, habiendo red. */
let sinRespuesta = 0;

const oyentes = new Set<() => void>();

/**
 * Avisa al terminar cada intento, haya salido como haya salido (RF-35). Devuelve
 * cómo dejar de escuchar.
 */
export function alTerminarIntento(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

function pedir(pasada: Pasada): Promise<void> {
  if (enCurso) {
    // Si alguien pidió la completa, una subida pedida después no la rebaja.
    if (porRepetir !== 'completa') porRepetir = pasada;
    return enCurso;
  }

  enCurso = correr(pasada);
  return enCurso;
}

async function correr(primera: Pasada): Promise<void> {
  cancelarTemporizador();

  let siguiente: Pasada | null = primera;
  let espera: number | null = null;
  while (siguiente) {
    porRepetir = null;
    espera = await unaPasada(siguiente);
    avisar();
    // En el fondo no se empieza otra: al volver a la app se intenta de nuevo.
    siguiente = despierto ? porRepetir : null;
  }
  porRepetir = null;
  // Aquí y no en un `finally` de fuera: entre los dos cabría una firma que se anotara
  // para repetir cuando ya no queda quien repita.
  enCurso = null;

  if (despierto && espera !== null) {
    temporizador = setTimeout(() => void pedir('subida'), espera);
  }
}

/**
 * Sube y, si toca, baja, en ese orden. Devuelve cuánto esperar para la próxima.
 *
 * **Sube antes de bajar**: lo que el operador capturó vale más que lo que le
 * puedan haber asignado. Si la ventana de señal es de diez segundos, que se vaya
 * en sacar su trabajo del teléfono.
 */
async function unaPasada(pasada: Pasada): Promise<number | null> {
  let sinAcceso = false;
  let contesto = false;
  let proximaEn: number | null = null;

  try {
    const subida = await subirPendientes();
    sinAcceso = subida.estado === 'reactivar' || subida.estado === 'inactiva';
    contesto = !subida.sinRespuesta;
    proximaEn = subida.proximaEn;

    // Sin acceso, la bajada recibiría la misma respuesta.
    if (pasada === 'completa' && !sinAcceso) await sincronizar();
  } catch (fallo) {
    console.warn('[sync] no se pudo sincronizar:', fallo);
  }

  const red = await hayRed();
  // Sin red no es que el servidor no conteste. Al recuperarla se empieza de cero:
  // con la cuenta vieja, una señal que vuelve un rato esperaría quince minutos.
  sinRespuesta = contesto || !red ? 0 : sinRespuesta + 1;
  return esperaHastaLaProxima({ hayRed: red, sinAcceso, sinRespuesta, proximaEn }, Date.now());
}

function avisar(): void {
  for (const oyente of [...oyentes]) {
    try {
      oyente();
    } catch (fallo) {
      // Una pantalla que falla al pintarse no puede dejar la cola sin seguir.
      console.warn('[sync] falló quien escuchaba:', fallo);
    }
  }
}

function cancelarTemporizador(): void {
  if (temporizador !== null) clearTimeout(temporizador);
  temporizador = null;
}

/** Sube lo pendiente y baja la instantánea. Termina cuando termina lo que se pidió. */
export function sincronizacionCompleta(): Promise<void> {
  return pedir('completa');
}

/**
 * Para llamar justo después de encolar una captura, sin esperarla.
 *
 * Devolver la promesa tentaría a alguien a ponerle un `await` delante, y con él
 * un `spinner` en la pantalla del operador esperando a la red — exactamente lo
 * que este proyecto no hace. Por eso devuelve `void`.
 */
export function drenarEnSegundoPlano(): void {
  void pedir('subida');
}

/** Se abrió la sesión o se volvió a la app: se intenta ya, y vuelve a haber temporizador. */
export function despertar(): void {
  despierto = true;
  void pedir('completa');
}

/**
 * La app se fue al fondo, o se cerró la sesión. No hay más intentos hasta
 * `despertar`. El que ya va en camino termina: cortarlo a la mitad sería dejar
 * sin salir justo lo que se estaba enviando.
 */
export function dormir(): void {
  despierto = false;
  cancelarTemporizador();
}
