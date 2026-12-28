/**
 * La subida: vacía la cola de salida hacia el servidor.
 *
 * Hermano de `pull.ts` y con las mismas dos reglas: **nunca bloquea una
 * pantalla** y **si no hay señal, no pasa nada**. El operador captura y sigue
 * trabajando; esto ocurre por detrás o no ocurre.
 *
 * Tres decisiones que gobiernan el archivo:
 *
 *  1. **El orden es el de `seq`, y lo decide `elegirEnvios`.** El `seq` es el
 *     orden en que se crearon los registros, que es también su orden de
 *     dependencia: mandar la foto de un preoperacional que no llegó es un
 *     rechazo garantizado. Si algo no pudo salir, lo de atrás espera — salvo
 *     cuando ya lleva ocho fallos, que deja pasar a lo que no depende de él
 *     (spec 062, RF-62). Antes de esa spec, un solo registro que el servidor no
 *     lograba guardar tenía a todos los demás detrás.
 *
 *  2. **Un rechazo no detiene la tanda.** Los errores que reintentar no arregla
 *     —el vehículo ya no existe, el envío no valida— marcan esa fila como
 *     `fallida` y **el drenaje continúa**. Sin esta salida, un solo registro
 *     imposible congelaría la cola del teléfono para siempre.
 *
 *  3. **Nada se borra jamás.** Lo que sube se marca, no se elimina: ni la fila de
 *     la cola, ni el preoperacional, ni la bitácora. Perder una jornada de campo
 *     por un problema de red sería el peor fallo posible de este sistema, y esa
 *     regla ya está escrita en `intentos.ts` para el PIN.
 *
 * Las fotos de hallazgo esperan a una WiFi para no gastar el plan de datos del
 * operador (`@/features/media/red`). Saltarlas no rompe el orden porque son lo
 * único de lo que **nada depende**.
 */
import { eq, inArray } from 'drizzle-orm';

import { db } from '@/db/local/client';
import { bitacoras, media, preoperacionales, type EstadoSync } from '@/db/local/schema';
import { hayWifi } from '@/features/media/red';
import { subirImagen, type ResultadoImagen } from '@/features/media/subir';
import { elegirEnvios, fallaDefinitiva } from '@/shared/rules/reintentos';

import { ErrorDelServidor, pedirConToken, SinConexion } from './cliente-http';
import {
  contenidoDeEnvio,
  leerCola,
  marcarEnviada,
  marcarFallida,
  recuperarLoRendido,
  type FilaPorEnviar,
} from './outbox';

export interface ResultadoPush {
  estado: 'vacia' | 'subio' | 'sin_conexion' | 'reactivar' | 'inactiva';
  enviadas: number;
  fallidas: number;
  /** Cuándo le toca a lo que quedó esperando su turno, o `null` si nada espera un reloj. */
  proximaEn: number | null;
  /** Se cortó porque el servidor no contestó. No dice de quién fue la culpa. */
  sinRespuesta: boolean;
}

/**
 * Dónde va cada entidad que viaja como JSON.
 *
 * `media` no está aquí: su ruta lleva el id dentro (`/api/movil/media/:id`) y su
 * cuerpo son bytes, no texto. La arma `@/features/media/subir`.
 */
const RUTAS: Record<string, string | undefined> = {
  preoperacional: '/api/movil/preoperacionales',
  bitacora: '/api/movil/bitacoras',
  asignacion: '/api/movil/asignaciones',
};

/** Una entidad que no sabemos mandar se deja quieta: marcarla le haría perder su sitio. */
const seSabeMandar = (fila: FilaPorEnviar) => fila.entidad === 'media' || !!RUTAS[fila.entidad];

export async function subirPendientes(): Promise<ResultadoPush> {
  await recuperarLoRendido();

  let enviadas = 0;
  let fallidas = 0;
  let wifi = await hayWifi();

  /**
   * Cada fila se intenta a lo sumo una vez por pasada. Es lo que garantiza que
   * esto termina pase lo que pase con el reloj del teléfono: la siguiente
   * oportunidad la da quien programa los intentos, no este bucle.
   */
  const intentadas = new Set<number>();

  // Cada vuelta vuelve a leer la cola y a decidir. Dentro de una vuelta se sigue
  // la lista mientras todo salga bien; al primer tropiezo la lista ya no vale
  // —las fotos de lo que falló tienen que esperar— y se pregunta otra vez.
  for (;;) {
    const cola = (await leerCola()).filter(seSabeMandar);
    const { envios, proximaEn } = elegirEnvios(cola, Date.now(), { hayWifi: wifi });

    if (envios.length === 0 || intentadas.has(envios[0])) {
      const estado = enviadas > 0 ? 'subio' : cola.length === 0 ? 'vacia' : 'sin_conexion';
      // Si algo volvió a deberse durante la pasada, su hora es ya.
      const siguiente = envios.length > 0 ? Date.now() : proximaEn;
      return { estado, enviadas, fallidas, proximaEn: siguiente, sinRespuesta: false };
    }

    const porSeq = new Map(cola.map((fila) => [fila.seq, fila]));

    for (const seq of envios) {
      const fila = porSeq.get(seq);
      if (!fila || intentadas.has(seq)) break;
      intentadas.add(seq);

      try {
        const resultado = await enviar(fila);

        if (resultado === 'espera_wifi') {
          // Se perdió la WiFi a mitad de camino. No es un fallo de la foto: se
          // decide otra vez sabiendo que no hay, y lo demás sigue subiendo.
          wifi = false;
          break;
        }

        if (resultado === 'sin_archivo') {
          // El archivo ya no está en el teléfono, y reintentar no lo va a traer.
          await rechazar(fila, 'El archivo ya no está en el teléfono.');
          fallidas += 1;
          break;
        }

        // Primero la captura y después la cola: si la app muere en medio, la fila
        // sigue pendiente, se reenvía y el servidor responde «duplicado».
        await marcarCapturaSincronizada(fila.entidad, fila.entidadId);
        await marcarEnviada(seq);
        enviadas += 1;
      } catch (fallo) {
        if (fallo instanceof SinConexion) {
          // No es un fallo del registro: es que no hay red, o que no se pudo renovar. No cuenta como intento
          // —en una obra sin cobertura alargaría la espera sin motivo— y la tanda se corta.
          const estado = enviadas > 0 ? 'subio' : 'sin_conexion';
          return { estado, enviadas, fallidas, proximaEn, sinRespuesta: true };
        }

        if (fallo instanceof ErrorDelServidor && fallo.acceso) {
          return { estado: fallo.acceso, enviadas, fallidas, proximaEn, sinRespuesta: false };
        }

        const mensaje = fallo instanceof Error ? fallo.message : 'Error desconocido';
        if (fallo instanceof ErrorDelServidor && fallaDefinitiva(fallo.estado)) {
          await rechazar(fila, mensaje);
        } else {
          await marcarFallida(seq, mensaje);
        }
        fallidas += 1;
        break;
      }
    }
  }
}

/** Manda una fila. Los fallos de red y del servidor se propagan. */
async function enviar(fila: FilaPorEnviar): Promise<ResultadoImagen> {
  const contenido = await contenidoDeEnvio(fila.seq);
  if (!contenido) return 'subida';

  const ruta = RUTAS[fila.entidad];
  if (!ruta) return subirImagen(fila.entidadId, contenido.claveIdempotencia);

  await pedirConToken(ruta, {
    method: 'POST',
    body: JSON.stringify({
      claveIdempotencia: contenido.claveIdempotencia,
      ...(contenido.payload as Record<string, unknown>),
    }),
  });
  return 'subida';
}

/** El servidor no lo va a aceptar: sale de la cola y queda anotado en su registro. */
async function rechazar(fila: FilaPorEnviar, motivo: string): Promise<void> {
  await marcarFallida(fila.seq, motivo, { definitivo: true });
  await marcarCapturaRechazada(fila.entidad, fila.entidadId, motivo);
}

/**
 * Marca la captura como subida en su propia tabla.
 *
 * `estadoSync` es lo que mira la interfaz del operador para saber qué le falta
 * por subir. La fila **no se borra**: el teléfono es la copia de respaldo hasta
 * que alguien decida lo contrario, y esa decisión no se toma aquí.
 */
async function marcarCapturaSincronizada(entidad: string, id: string): Promise<void> {
  const estado: EstadoSync = 'sincronizado';

  if (entidad === 'preoperacional') {
    await db
      .update(preoperacionales)
      .set({ estadoSync: estado, ultimoError: null, actualizadoEn: Date.now() })
      .where(eq(preoperacionales.id, id));
  } else if (entidad === 'media') {
    // **El archivo local no se borra.** Ya está a salvo arriba, pero el teléfono
    // sigue siendo la copia de respaldo: purgarlo es una decisión de política de
    // almacenamiento, no del motor de subida. Por eso `purgarDespuesDe` sigue
    // sin usarse, y está bien que así sea.
    await db.update(media).set({ estadoSubida: 'subida' }).where(eq(media.id, id));
  } else if (entidad === 'bitacora') {
    await db
      .update(bitacoras)
      .set({ estadoSync: estado, ultimoError: null, actualizadoEn: Date.now() })
      .where(eq(bitacoras.id, id));
  }
}

/** El servidor lo rechazó de forma definitiva. Se anota, no se borra. */
async function marcarCapturaRechazada(
  entidad: string,
  id: string,
  motivo: string,
): Promise<void> {
  const estado: EstadoSync = 'rechazado';
  const cambios = { estadoSync: estado, ultimoError: motivo.slice(0, 300), actualizadoEn: Date.now() };

  if (entidad === 'preoperacional') {
    await db.update(preoperacionales).set(cambios).where(eq(preoperacionales.id, id));
  } else if (entidad === 'media') {
    await db.update(media).set({ estadoSubida: 'fallida' }).where(eq(media.id, id));
  } else if (entidad === 'bitacora') {
    await db.update(bitacoras).set(cambios).where(eq(bitacoras.id, id));
  }
}

/**
 * Cuántas capturas quedan sin subir, para la píldora del inicio.
 *
 * Cuenta las filas de trabajo y no las de la cola: al operador le importa
 * cuántos preoperacionales suyos siguen en el teléfono, no cuántas operaciones
 * pendientes hay en una estructura interna.
 */
export async function capturasSinSubir(): Promise<number> {
  const pendientes: EstadoSync[] = ['borrador', 'pendiente', 'rechazado'];
  const [preops, bits] = await Promise.all([
    db.select({ id: preoperacionales.id }).from(preoperacionales).where(inArray(preoperacionales.estadoSync, pendientes)),
    db.select({ id: bitacoras.id }).from(bitacoras).where(inArray(bitacoras.estadoSync, pendientes)),
  ]);
  return preops.length + bits.length;
}
