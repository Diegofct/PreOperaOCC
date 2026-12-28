/**
 * Las llamadas del teléfono al servidor.
 *
 * Dos reglas gobiernan este archivo, y las dos vienen de que el operador trabaja
 * sin señal:
 *
 *  1. **Nada de aquí puede bloquear una pantalla.** Todo lo que llama a esto
 *     corre por detrás; si falla, falla en silencio y se reintenta luego. La
 *     interfaz no espera nunca a una respuesta del servidor — esa es la razón de
 *     ser de toda la arquitectura local-first.
 *
 *  2. **Un 401 se resuelve solo, una vez.** El access token dura una hora, así
 *     que caduca constantemente entre sincronizaciones. Refrescarlo y reintentar
 *     es lo normal, no un caso de error. Si el servidor **dice** que ya no
 *     reconoce el equipo, o que la cuenta está inactiva, se recuerda en
 *     `estado-de-acceso`; si solo tropezó, el acceso se queda como estaba y no se
 *     le pide nada al operador (spec 062, RF-5 y RF-6).
 */
import { fetch as fetchBinario } from 'expo/fetch';

import {
  guardarTokens,
  leerAccessToken,
  leerRefreshToken,
} from '@/features/auth/almacen';

import { esCuentaInactiva, motivoDeNoRenovar, type EstadoDeAcceso } from '@/shared/rules/acceso-del-celular';

import { guardarEstadoDeAcceso } from './estado-de-acceso';
import { urlDelServidor } from './servidor';

/** Un fallo que quien llama puede distinguir de "no había red". */
export class ErrorDelServidor extends Error {
  readonly estado: number;
  /** Por qué este equipo no tiene acceso, si ese fue el fallo. Lo demás no es del acceso. */
  readonly acceso: Exclude<EstadoDeAcceso, 'ok'> | null;

  constructor(mensaje: string, estado: number, acceso: ErrorDelServidor['acceso'] = null) {
    super(mensaje);
    this.name = 'ErrorDelServidor';
    this.estado = estado;
    this.acceso = acceso;
    // Sin esto, `instanceof` falla al rebajar la clase a ES5.
    Object.setPrototypeOf(this, ErrorDelServidor.prototype);
  }
}

/**
 * No se pudo hablar con el servidor. Es lo normal en obra, no un error que haya
 * que enseñar.
 *
 * Entra aquí también no haber podido **renovar** por un tropiezo suyo: el registro
 * que se iba a enviar no llegó a salir, así que no es un fallo de ese registro ni
 * puede contarse como tal, y mucho menos como un rechazo.
 */
export class SinConexion extends Error {
  constructor(mensaje = 'Sin conexión.') {
    super(mensaje);
    this.name = 'SinConexion';
    Object.setPrototypeOf(this, SinConexion.prototype);
  }
}

/**
 * Corta a los 20 segundos.
 *
 * En obra la red no suele estar caída del todo: está tan mal que una petición
 * puede quedarse colgada minutos. Un corte explícito devuelve el control y deja
 * reintentar cuando la señal mejore.
 */
const TIEMPO_LIMITE_MS = 20_000;

async function llamar(ruta: string, opciones: RequestInit, token: string | null): Promise<Response> {
  const control = new AbortController();
  const corte = setTimeout(() => control.abort(), TIEMPO_LIMITE_MS);

  try {
    return await fetch(`${urlDelServidor()}${ruta}`, {
      ...opciones,
      signal: control.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...opciones.headers,
      },
    });
  } catch {
    throw new SinConexion();
  } finally {
    clearTimeout(corte);
  }
}

/**
 * Lo mínimo que este archivo necesita de una respuesta.
 *
 * No es `Response` a secas porque las imágenes viajan por `expo/fetch`, que
 * devuelve su propio tipo. Las dos saben responder lo mismo, y describirlo así
 * evita duplicar la lectura del cuerpo solo por un desajuste de tipos.
 */
interface RespuestaLeible {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

async function leerCuerpo<T>(respuesta: RespuestaLeible): Promise<T> {
  const cuerpo: unknown = await respuesta.json().catch(() => null);

  if (esCuentaInactiva(respuesta.status, cuerpo)) throw await sinAcceso('inactiva', respuesta.status);

  if (!respuesta.ok) {
    const detalle = cuerpo as { error?: string } | null;
    throw new ErrorDelServidor(
      detalle?.error ?? `El servidor respondió ${respuesta.status}.`,
      respuesta.status,
    );
  }
  return cuerpo as T;
}

const MENSAJES_SIN_ACCESO = {
  reactivar: 'Este equipo tiene que volver a activarse con un código.',
  inactiva: 'La cuenta está inactiva. Comuníquese con su supervisor.',
} as const;

/** Recuerda por qué no hay acceso y devuelve el error que lo cuenta. */
async function sinAcceso(
  acceso: Exclude<EstadoDeAcceso, 'ok'>,
  estado: number,
): Promise<ErrorDelServidor> {
  await guardarEstadoDeAcceso(acceso);
  return new ErrorDelServidor(MENSAJES_SIN_ACCESO[acceso], estado, acceso);
}

/** Una llamada que no necesita token: activar el equipo. */
export async function pedirSinToken<T>(ruta: string, datos: unknown): Promise<T> {
  return leerCuerpo<T>(await llamar(ruta, { method: 'POST', body: JSON.stringify(datos) }, null));
}

/**
 * Una llamada autenticada, con refresco automático si el token caducó.
 *
 * Vale para las dos formas de llamar, JSON y bytes: dos caminos de autenticación
 * distintos acabarían divergiendo.
 *
 * El reintento es **uno solo**. Si con el acceso recién renovado sigue dando 401,
 * algo cambió entre medias —dieron de baja el equipo— y lo dirá la próxima
 * renovación; del registro que se enviaba no dice nada.
 */
async function conAcceso<T>(llamada: (token: string) => Promise<RespuestaLeible>): Promise<T> {
  const token = await leerAccessToken();

  let respuesta = token ? await llamada(token) : null;
  if (!respuesta || respuesta.status === 401) {
    respuesta = await llamada(await refrescar());
    if (respuesta.status === 401) throw new SinConexion('El servidor no aceptó el acceso.');
  }

  const cuerpo = await leerCuerpo<T>(respuesta);
  await guardarEstadoDeAcceso('ok');
  return cuerpo;
}

/** Una llamada autenticada que manda o pide JSON. */
export async function pedirConToken<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  return conAcceso<T>((token) => llamar(ruta, opciones, token));
}

/**
 * Sube bytes crudos. Es el camino de las imágenes, y el único que no manda JSON.
 *
 * Va por `expo/fetch` y no por el `fetch` global a propósito: es el que Expo
 * documenta para subir archivos, y el que maneja un cuerpo binario sin pasarlo
 * por base64 —que en una foto de 250 KB serían 80 KB de más por cada intento,
 * sobre la peor red del proyecto—.
 */
export async function pedirBinarioConToken<T>(
  ruta: string,
  cuerpo: Uint8Array<ArrayBuffer>,
  cabeceras: Record<string, string>,
): Promise<T> {
  return conAcceso<T>((token) => llamarBinario(ruta, cuerpo, cabeceras, token));
}

/** Más holgado que el de texto: una foto por 2G no cabe en veinte segundos. */
const TIEMPO_LIMITE_BINARIO_MS = 60_000;

async function llamarBinario(
  ruta: string,
  cuerpo: Uint8Array<ArrayBuffer>,
  cabeceras: Record<string, string>,
  token: string,
): Promise<RespuestaLeible> {
  const control = new AbortController();
  const corte = setTimeout(() => control.abort(), TIEMPO_LIMITE_BINARIO_MS);

  try {
    return await fetchBinario(`${urlDelServidor()}${ruta}`, {
      method: 'POST',
      signal: control.signal,
      headers: { ...cabeceras, Authorization: `Bearer ${token}` },
      body: cuerpo,
    });
  } catch {
    throw new SinConexion();
  } finally {
    clearTimeout(corte);
  }
}

/**
 * Cambia el acceso vencido por uno nuevo.
 *
 * Mientras no se tenga el nuevo **guardado**, no se toca ni se usa nada: el
 * servidor sigue aceptando el anterior hasta que vea el nuevo en uso (RF-1), así
 * que cualquier tropiezo de aquí se arregla volviendo a preguntar.
 */
async function refrescar(): Promise<string> {
  const refreshToken = await leerRefreshToken();
  if (!refreshToken) throw await sinAcceso('reactivar', 401);

  const respuesta = await llamar(
    '/api/movil/refrescar',
    { method: 'POST', body: JSON.stringify({ refreshToken }) },
    null,
  );
  const cuerpo = (await respuesta.json().catch(() => null)) as {
    accessToken?: string;
    refreshToken?: string;
  } | null;

  if (!respuesta.ok) {
    const motivo = motivoDeNoRenovar(respuesta.status, cuerpo);
    if (motivo !== 'pasajero') throw await sinAcceso(motivo, respuesta.status);
    throw new SinConexion(`No se pudo renovar el acceso: el servidor respondió ${respuesta.status}.`);
  }

  // Un 200 al que se le cortó el cuerpo por el camino no trae nada que guardar.
  if (!cuerpo?.accessToken || !cuerpo.refreshToken) {
    throw new SinConexion('El acceso nuevo llegó incompleto.');
  }

  await guardarTokens(cuerpo.accessToken, cuerpo.refreshToken);
  return cuerpo.accessToken;
}
