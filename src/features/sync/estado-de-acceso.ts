/**
 * El estado del acceso de este celular, recordado.
 *
 * Vive en `app_kv` y no en memoria porque el aviso tiene que seguir ahí al volver
 * a abrir la app (spec 062, RF-11): un operador que la cierra sin haber pedido el
 * código tiene que volver a verlo sin esperar a que haya señal. No es una
 * credencial, así que no va al almacén seguro.
 *
 * Quien lo escribe es `cliente-http`, que es por donde pasa toda respuesta del
 * servidor. **No bloquea nada**: con el acceso perdido se sigue firmando (RF-10).
 */
import { eq } from 'drizzle-orm';

import { db } from '@/db/local/client';
import { appKv } from '@/db/local/schema';
import type { EstadoDeAcceso } from '@/shared/rules/acceso-del-celular';

const CLAVE = 'sync.estadoDeAcceso';

export async function leerEstadoDeAcceso(): Promise<EstadoDeAcceso> {
  const [fila] = await db.select().from(appKv).where(eq(appKv.clave, CLAVE)).limit(1);
  // Sin nada escrito, o con algo que no se entiende, no se alarma a nadie: si de
  // verdad hay un problema, la próxima respuesta del servidor lo vuelve a decir.
  return fila?.valor === 'reactivar' || fila?.valor === 'inactiva' ? fila.valor : 'ok';
}

/** Solo escribe si cambió: se llama en cada respuesta del servidor. */
export async function guardarEstadoDeAcceso(estado: EstadoDeAcceso): Promise<void> {
  if ((await leerEstadoDeAcceso()) === estado) return;
  await db
    .insert(appKv)
    .values({ clave: CLAVE, valor: estado })
    .onConflictDoUpdate({ target: appKv.clave, set: { valor: estado } });
}
