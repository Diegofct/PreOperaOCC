/**
 * Los celulares activados de una persona, y darlos de baja de a uno (spec 062, D8).
 *
 * Existe por el teléfono perdido. Hasta aquí la única forma de cortarlo era dar de
 * baja a la persona entera, y desde que el acceso anterior sirve hasta que se use el
 * nuevo (D1) una copia robada dura más: esto es lo que lo compensa.
 *
 * Pide lo mismo que emitir el código de activación —`personas · activar` y alcanzar
 * la obra de la persona (RF-70)—, menos lo que solo importa para dar acceso: que
 * esté activa, que sea operador o que lleve máquina. A quien cambió de cargo con un
 * celular encendido hay que poder cortárselo igual.
 */
import { and, desc, eq, isNull } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { dispositivos, usuarios } from '@/db/servidor/esquema';
import type { CelularFila } from '@/features/panel/contratos';
import { alcanzaLaObra } from '@/features/servidor/alcance';
import { requerirPermiso, type PersonaEnSesion } from '@/features/servidor/guardia';
import { noEncontrado } from '@/features/servidor/respuestas';

/** La guardia de las dos rutas: quién pide, o el rechazo. Fuera de alcance es 404, no 403. */
export async function requerirAccesoACelulares(
  peticion: Request,
  usuarioId: string,
): Promise<PersonaEnSesion | Response> {
  const sesion = await requerirPermiso(peticion, 'personas', 'activar');
  if (sesion instanceof Response) return sesion;

  const [persona] = await baseServidor()
    .select({ obraId: usuarios.obraId })
    .from(usuarios)
    .where(and(eq(usuarios.id, usuarioId), isNull(usuarios.eliminadoEn)))
    .limit(1);

  if (!persona || !alcanzaLaObra(sesion, persona.obraId)) return noEncontrado('esa persona');
  return sesion;
}

/** Los que siguen con acceso, el más reciente primero. Nunca salen el hash ni el identificador. */
export async function celularesActivos(usuarioId: string): Promise<CelularFila[]> {
  const filas = await baseServidor()
    .select({
      id: dispositivos.id,
      etiqueta: dispositivos.etiqueta,
      activadoEn: dispositivos.altaEn,
      ultimaVezEn: dispositivos.ultimaVistaEn,
    })
    .from(dispositivos)
    .where(and(eq(dispositivos.usuarioId, usuarioId), isNull(dispositivos.revocadoEn)))
    .orderBy(desc(dispositivos.altaEn));

  return filas.map((fila) => ({
    ...fila,
    activadoEn: fila.activadoEn.toISOString(),
    ultimaVezEn: fila.ultimaVezEn?.toISOString() ?? null,
  }));
}

/**
 * Da de baja uno. La guardia del móvil lo rechaza desde su petición siguiente (RF-68).
 *
 * Una sola sentencia, condicionada a que siga activo: si dos personas lo dan de baja
 * a la vez, queda escrito el primer autor y la segunda se entera.
 */
export async function darDeBajaCelular(
  usuarioId: string,
  celularId: string,
  autorId: string,
): Promise<'hecho' | 'ya_estaba' | 'no_existe'> {
  const esEse = and(eq(dispositivos.id, celularId), eq(dispositivos.usuarioId, usuarioId));
  const db = baseServidor();

  const cortados = await db
    .update(dispositivos)
    .set({ revocadoEn: new Date(), revocadoPor: autorId })
    .where(and(esEse, isNull(dispositivos.revocadoEn)))
    .returning({ id: dispositivos.id });
  if (cortados.length > 0) return 'hecho';

  const [existe] = await db.select({ id: dispositivos.id }).from(dispositivos).where(esEse).limit(1);
  return existe ? 'ya_estaba' : 'no_existe';
}
