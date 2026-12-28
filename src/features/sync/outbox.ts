/**
 * Cola de salida.
 *
 * Todo lo que nace en el dispositivo y tiene que subir pasa por aquí. Se
 * escribe en la misma operación en que se cierra el registro: si la app muere
 * un segundo después, el trabajo ya está encolado.
 *
 * `seq` es autoincremental, así que el orden de la cola es el orden en que se
 * crearon los registros — que es también su orden de dependencia.
 *
 * `encolar` la llena; `leerCola` la lee; `marcarEnviada` y `marcarFallida` la
 * cierran. Quien decide **qué** sale y **cuándo** se reintenta es
 * `@/shared/rules/reintentos`, que vive aparte para poder probarse sin una base.
 */
import { and, eq, ne } from 'drizzle-orm';

import { db } from '@/db/local/client';
import { appKv, estadoSincronizacion, media, outbox } from '@/db/local/schema';
import { soloConWifi } from '@/features/media/red';
import {
  resumenDeCola,
  siguienteIntento,
  type FilaDeCola,
  type ResumenDeCola,
} from '@/shared/rules/reintentos';

/**
 * `asignacion` está aquí porque es la única cosa que el operador **decide** y
 * que la administración necesita saber: cuando llega a obra sin asignación,
 * escoge su máquina y eso tiene que llegar al panel para que alguien lo
 * confirme. Las demás entidades son capturas de trabajo.
 */
/**
 * Qué puede subir el celular.
 *
 * `bitacora` **ya no se encola**: la spec 004 retiró esa pantalla del teléfono y
 * el parte diario se lleva en el panel. Se conserva el tipo, y con él su ruta de
 * subida, por una razón concreta: un equipo que quedó con una bitácora cerrada y
 * sin señal la tiene todavía en la cola, y quitar el tipo la dejaría varada para
 * siempre. Cuando ese teléfono recupere red, la sube y la cola queda limpia.
 */
export type EntidadSincronizable = 'preoperacional' | 'bitacora' | 'media' | 'asignacion';

/**
 * La clave que hace idempotente el reenvío.
 *
 * Es estable entre reintentos a propósito: el servidor la usa para reconocer
 * que ya procesó esa operación y responder `duplicate` en vez de insertar dos
 * veces el mismo preoperacional.
 */
export function claveIdempotencia(
  entidad: EntidadSincronizable,
  entidadId: string,
  operacion: 'upsert' | 'delete' = 'upsert',
): string {
  return `${entidad}:${entidadId}:${operacion}`;
}

export async function encolar(
  entidad: EntidadSincronizable,
  entidadId: string,
  payload: unknown,
  opciones: {
    operacion?: 'upsert' | 'delete';
    /**
     * Reemplaza el contenido si la operación sigue en cola.
     *
     * Lo necesita la bitácora, que crece durante el día: cada hora hay una
     * versión nueva del mismo registro y lo que debe subir es la última. Sin
     * esto subiría la foto del momento en que se encoló la primera vez.
     *
     * No cambia el `seq`, así que la bitácora conserva su lugar en la fila
     * detrás del preoperacional que la abrió.
     */
    refrescar?: boolean;
  } = {},
): Promise<void> {
  const operacion = opciones.operacion ?? 'upsert';
  const clave = claveIdempotencia(entidad, entidadId, operacion);

  const fila = {
    entidad,
    entidadId,
    operacion,
    payload,
    claveIdempotencia: clave,
    estado: 'pendiente' as const,
  };

  if (!opciones.refrescar) {
    // El índice único sobre la clave hace que reencolar lo mismo no duplique.
    await db.insert(outbox).values(fila).onConflictDoNothing();
    return;
  }

  await db
    .insert(outbox)
    .values(fila)
    .onConflictDoUpdate({
      target: outbox.claveIdempotencia,
      set: { payload },
      // Si ya salió hacia el servidor, no se toca: esa versión es la que se
      // está enviando y reescribirla a mitad de vuelo corrompe el envío.
      setWhere: eq(outbox.estado, 'pendiente'),
    });
}

export interface EstadoDeLaCola extends ResumenDeCola {
  /** Cuándo llegó algo por última vez al servidor. `null` si nunca. */
  ultimoEnvioEn: number | null;
}

/**
 * Lo que el operador ve en el inicio (spec 062, RF-31 a RF-34).
 *
 * Lo rechazado va **aparte** de lo que espera. Iban sumados para que un acta
 * atascada no se escondiera detrás de un «todo guardado», pero sumados tampoco se
 * distinguía de una foto esperando WiFi, y a lo rechazado hay que hacerle algo.
 */
export async function estadoDeLaCola(): Promise<EstadoDeLaCola> {
  const [cola, ultimo] = await Promise.all([leerCola(), ultimoEnvioEn()]);
  return { ...resumenDeCola(cola), ultimoEnvioEn: ultimo };
}

/**
 * Devuelve a la cola lo que se dio por perdido. Solo a petición de una persona.
 *
 * Un fallo definitivo (400/413/422) para la fila de golpe, y con razón: sin esa
 * salida un registro imposible congelaría la cola para siempre. Pero
 * "definitivo" lo decide el servidor **de hoy**, y un servidor con un fallo
 * corregido mañana acepta lo que hoy rechaza — ya pasó: un esquema de ingesta
 * que no aceptaba la lectura del horómetro dejó un preoperacional firmado
 * varado sin manera de recuperarlo.
 *
 * No se llama sola desde el motor, que volvería a ser el bucle de reintentos que
 * este proyecto no quiere. La dispara el operador al deslizar para refrescar,
 * que es un gesto explícito y gratuito cuando no hay nada que reencolar.
 */
export async function reencolarFallidas(ahora = Date.now()): Promise<number> {
  const filas = await db.select({ seq: outbox.seq }).from(outbox).where(eq(outbox.estado, 'fallida'));
  if (filas.length === 0) return 0;

  await db
    .update(outbox)
    .set({ estado: 'pendiente', intentos: 0, proximoIntentoEn: ahora })
    .where(eq(outbox.estado, 'fallida'));

  return filas.length;
}

const CLAVE_RECUPERADA = 'cola.recuperada_062';

/**
 * Devuelve a la cola lo que la app anterior dejó de intentar. **Una sola vez.**
 *
 * Hasta la spec 062, `fallida` mezclaba dos cosas: lo que el servidor rechazó y
 * lo que se rindió tras ocho fallos de red. En la fila no quedó escrito cuál es
 * cuál, así que vuelve todo: lo rendido por fin sube, y lo rechazado se vuelve a
 * rechazar en el primer intento. Repetirlo en cada arranque sería reintentar
 * rechazos sin que nadie lo pida, que es lo que prohíbe RF-28.
 *
 * La marca se escribe después: si la app muere en medio se repite, que no daña nada.
 */
export async function recuperarLoRendido(): Promise<void> {
  const [hecha] = await db.select().from(appKv).where(eq(appKv.clave, CLAVE_RECUPERADA)).limit(1);
  if (hecha) return;

  await reencolarFallidas();
  await db
    .insert(appKv)
    .values({ clave: CLAVE_RECUPERADA, valor: String(Date.now()) })
    .onConflictDoNothing();
}

export interface FilaPorEnviar extends FilaDeCola {
  entidad: string;
}

/**
 * Todo lo que no ha subido, con lo justo para decidir qué toca.
 *
 * Sin límite y sin el contenido: con las primeras 50 filas, 50 fotos esperando
 * WiFi tapaban lo de atrás, y traer el contenido de todas para mandar una sería
 * cargar en memoria preoperacionales enteros. El contenido se pide con
 * `contenidoDeEnvio`, de a uno.
 */
export async function leerCola(): Promise<FilaPorEnviar[]> {
  const filas = await db
    .select({
      seq: outbox.seq,
      entidad: outbox.entidad,
      entidadId: outbox.entidadId,
      estado: outbox.estado,
      intentos: outbox.intentos,
      proximoIntentoEn: outbox.proximoIntentoEn,
      duenoId: media.duenoId,
      proposito: media.proposito,
    })
    .from(outbox)
    .leftJoin(media, and(eq(outbox.entidad, 'media'), eq(media.id, outbox.entidadId)))
    .where(ne(outbox.estado, 'lista'))
    .orderBy(outbox.seq);

  return filas.map(({ proposito, estado, ...fila }) => ({
    ...fila,
    estado: estado === 'fallida' ? 'fallida' : 'pendiente',
    soloConWifi: proposito !== null && soloConWifi(proposito),
  }));
}

/** Lo que se manda de una fila. `null` si ya no está por enviar. */
export async function contenidoDeEnvio(
  seq: number,
): Promise<{ claveIdempotencia: string; payload: unknown } | null> {
  const [fila] = await db
    .select({ claveIdempotencia: outbox.claveIdempotencia, payload: outbox.payload })
    .from(outbox)
    .where(and(eq(outbox.seq, seq), ne(outbox.estado, 'lista')))
    .limit(1);
  return fila ?? null;
}

/* ------------------------------------------------------------------------ */
/* El otro extremo: qué pasó con el envío                                    */
/* ------------------------------------------------------------------------ */

/**
 * El envío llegó. La fila queda `lista` y se deja de tocar.
 *
 * **No se borra.** Una cola vacía y una cola que se vació sola son
 * indistinguibles después, y esta fila es el único rastro de que ese registro
 * salió del teléfono y cuándo.
 */
export async function marcarEnviada(seq: number): Promise<void> {
  await db
    .update(outbox)
    .set({ estado: 'lista', ultimoError: null })
    .where(eq(outbox.seq, seq));

  const ultimoPushEn = Date.now();
  await db
    .insert(estadoSincronizacion)
    .values({ entidad: ENTIDAD_COLA, ultimoPushEn })
    .onConflictDoUpdate({ target: estadoSincronizacion.entidad, set: { ultimoPushEn } });
}

/** Su fila en `estado_sincronizacion`, aparte de la del cursor de la bajada. */
const ENTIDAD_COLA = 'cola';

/**
 * Cuándo llegó algo por última vez al servidor (spec 062, RF-34). `null` en un
 * equipo que todavía no ha enviado nada: el inicio no inventa una hora.
 */
export async function ultimoEnvioEn(): Promise<number | null> {
  const [fila] = await db
    .select({ en: estadoSincronizacion.ultimoPushEn })
    .from(estadoSincronizacion)
    .where(eq(estadoSincronizacion.entidad, ENTIDAD_COLA))
    .limit(1);
  return fila?.en ?? null;
}

/**
 * El envío falló. La política de cuándo reintentar está en
 * `@/shared/rules/reintentos`, que es pura y está probada; aquí solo se guarda.
 *
 * `definitivo` es para lo que reintentar no arregla —el vehículo ya no existe,
 * el envío no valida—: la fila sale de la cola. Lo demás vuelve a intentarse
 * siempre, por muchos fallos que lleve (spec 062, RF-23).
 */
export async function marcarFallida(
  seq: number,
  error: string,
  opciones: { definitivo?: boolean; ahora?: number } = {},
): Promise<void> {
  const [fila] = await db.select().from(outbox).where(eq(outbox.seq, seq)).limit(1);
  if (!fila) return;

  const resultado = siguienteIntento(fila.intentos, opciones.ahora ?? Date.now(), {
    definitivo: opciones.definitivo,
  });

  await db
    .update(outbox)
    .set({
      estado: resultado.estado,
      intentos: resultado.intentos,
      proximoIntentoEn: resultado.proximoIntentoEn,
      // Se recorta: el mensaje es para que el operador sepa que algo pasa, no
      // para depurar desde el teléfono.
      ultimoError: error.slice(0, 300),
    })
    .where(eq(outbox.seq, seq));
}
