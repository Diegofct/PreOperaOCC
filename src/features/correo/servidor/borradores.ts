/**
 * Lo que una persona hace con un borrador antes de aprobarlo (spec 053, RF-21, RF-32, RF-37, RF-38,
 * RF-40, RF-60, RF-65). **Solo servidor.** Aprobar vive en `aprobar.ts`.
 *
 * ── Qué se puede, según el estado ──
 *
 * Lo decide `accionesDelBorrador` (regla pura), la misma que usa la pantalla para sus botones. Aquí
 * cada acción es **una sola sentencia** con su `where` sobre el estado: si dos personas tocan el
 * mismo borrador a la vez, la segunda no pisa a la primera y recibe 409.
 *
 * ── Nada se borra (RF-60) ──
 *
 *  - **Corregir** cambia `texto` y deja quién y cuándo; `texto_propuesto`, lo que escribió la IA,
 *    no cambia nunca.
 *  - **Descartar** deja el borrador «Descartado», con su motivo escrito (RF-40), quién y cuándo.
 *  - **Redactar otra vez** (RF-32) no reescribe el borrador: lo deja «reemplazado» con sus
 *    correcciones (RF-65) y abre uno nuevo en la cola, en la misma sentencia. El pulso lo redacta.
 *  - **Pedir borrador** para un correo «Sin respuesta necesaria» (RF-21) también solo lo pone en la
 *    cola: lo redacta el pulso siguiente, con el freno del correo (D8).
 *
 * ── Quién ──
 *
 * Las rutas exigen el permiso (`escribir` para corregir, redactar y pedir; `aprobar` para descartar)
 * y aquí se comprueba la obra del borrador con el alcance (RF-58): de otra obra, 404.
 */
import { and, eq, inArray, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import { correoBorradores, correoBuzones, correoHilos, correoMensajes } from '@/db/servidor/esquema';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { errorDePeticion, noEncontrado } from '@/features/servidor/respuestas';
import { accionesDelBorrador, type EstadoDeBorrador } from '@/shared/rules/correo';

type Accion = keyof ReturnType<typeof accionesDelBorrador>;

/** Los estados desde los que se puede hacer una acción: los que `accionesDelBorrador` deja. */
function estadosQuePermiten(accion: Accion): EstadoDeBorrador[] {
  const todos: EstadoDeBorrador[] = ['redactando', 'listo', 'no_se_pudo', 'reemplazado', 'descartado', 'fuera_de_kontrola', 'aprobado'];
  return todos.filter((e) => accionesDelBorrador(e)[accion]);
}

const POR_QUE_NO: Record<Accion, string> = {
  corregir: 'Solo se corrige un borrador listo.',
  aprobar: 'Solo se aprueba un borrador listo.',
  descartar: 'Ese borrador ya no se puede descartar.',
  redactarOtraVez: 'Ese borrador no se puede redactar otra vez.',
};

/** El borrador con su obra; `null` si no existe o es de una obra que no alcanza quien pide (RF-58). */
async function borradorAlAlcance(sesion: PersonaEnSesion, id: string, alcanzaLaObra: (obraId: string) => boolean) {
  const [b] = await baseServidor()
    .select({ id: correoBorradores.id, estado: correoBorradores.estado, obraId: correoBuzones.obraId })
    .from(correoBorradores)
    .innerJoin(correoHilos, eq(correoHilos.id, correoBorradores.hiloId))
    .innerJoin(correoBuzones, eq(correoBuzones.id, correoHilos.buzonId))
    .where(eq(correoBorradores.id, id))
    .limit(1);
  if (!b || !b.obraId || !alcanzaLaObra(b.obraId)) return null;
  return b;
}

/** RF-37, RF-38: el texto corregido, con quién y cuándo. */
export async function corregirBorrador(
  sesion: PersonaEnSesion,
  id: string,
  texto: string,
  alcanzaLaObra: (obraId: string) => boolean,
): Promise<{ id: string; texto: string; corregidoEn: string } | Response> {
  const b = await borradorAlAlcance(sesion, id, alcanzaLaObra);
  if (!b) return noEncontrado('ese borrador');
  const [hecho] = await baseServidor()
    .update(correoBorradores)
    .set({ texto, corregidoPor: sesion.id, corregidoEn: sql`now()` })
    .where(and(eq(correoBorradores.id, id), inArray(correoBorradores.estado, estadosQuePermiten('corregir'))))
    .returning({ corregidoEn: correoBorradores.corregidoEn });
  if (!hecho) return errorDePeticion(POR_QUE_NO.corregir, 409);
  return { id, texto, corregidoEn: hecho.corregidoEn!.toISOString() };
}

/** RF-40: descartar, con su motivo escrito. */
export async function descartarBorrador(
  sesion: PersonaEnSesion,
  id: string,
  motivo: string,
  alcanzaLaObra: (obraId: string) => boolean,
): Promise<{ id: string; estado: 'descartado' } | Response> {
  const limpio = motivo.trim();
  if (!limpio) return errorDePeticion('Escriba por qué se descarta el borrador.', 422);
  const b = await borradorAlAlcance(sesion, id, alcanzaLaObra);
  if (!b) return noEncontrado('ese borrador');
  const hechos = await baseServidor()
    .update(correoBorradores)
    .set({ estado: 'descartado', motivoDescarte: limpio, descartadoPor: sesion.id, descartadoEn: sql`now()`, redactandoDesde: null })
    .where(and(eq(correoBorradores.id, id), inArray(correoBorradores.estado, estadosQuePermiten('descartar'))))
    .returning({ id: correoBorradores.id });
  if (hechos.length === 0) return errorDePeticion(POR_QUE_NO.descartar, 409);
  return { id, estado: 'descartado' };
}

/**
 * RF-32, RF-65: el borrador queda «reemplazado» y nace otro en la cola para el mismo correo, en una
 * sola sentencia: o pasan las dos cosas o ninguna.
 */
export async function redactarOtraVez(
  sesion: PersonaEnSesion,
  id: string,
  alcanzaLaObra: (obraId: string) => boolean,
): Promise<{ id: string; estado: 'redactando' } | Response> {
  const b = await borradorAlAlcance(sesion, id, alcanzaLaObra);
  if (!b) return noEncontrado('ese borrador');
  const permitidos = estadosQuePermiten('redactarOtraVez');
  const nuevo = await baseServidor().execute<{ id: string }>(sql`
    with viejo as (
      update correo_borradores set estado = 'reemplazado', redactando_desde = null
      where id = ${id} and estado in (${sql.join(permitidos.map((e) => sql`${e}`), sql`, `)})
      returning hilo_id, responde_a
    )
    insert into correo_borradores (id, hilo_id, responde_a, estado, pedido_por)
    select ${uuidv7()}, viejo.hilo_id, viejo.responde_a, 'redactando', ${sesion.id} from viejo
    returning id
  `);
  const fila = nuevo.rows[0];
  if (!fila) return errorDePeticion(POR_QUE_NO.redactarOtraVez, 409);
  return { id: fila.id, estado: 'redactando' };
}

/**
 * RF-21: pedir borrador para un correo que se apartó como «Sin respuesta necesaria». Solo si el
 * correo no tiene ya un borrador que esté vivo (en la cola, listo o aprobado): no se abren dos.
 */
export async function pedirBorrador(
  sesion: PersonaEnSesion,
  mensajeId: string,
  alcanzaLaObra: (obraId: string) => boolean,
): Promise<{ id: string; estado: 'redactando' } | Response> {
  const db = baseServidor();
  const [m] = await db
    .select({ id: correoMensajes.id, hiloId: correoMensajes.hiloId, clasificacion: correoMensajes.clasificacion, obraId: correoBuzones.obraId })
    .from(correoMensajes)
    .innerJoin(correoHilos, eq(correoHilos.id, correoMensajes.hiloId))
    .innerJoin(correoBuzones, eq(correoBuzones.id, correoHilos.buzonId))
    .where(eq(correoMensajes.id, mensajeId))
    .limit(1);
  if (!m || !m.obraId || !alcanzaLaObra(m.obraId)) return noEncontrado('ese correo');
  if (m.clasificacion !== 'sin_respuesta') return errorDePeticion('Solo se pide borrador para un correo «Sin respuesta necesaria».', 409);

  const creado = await db.execute<{ id: string }>(sql`
    insert into correo_borradores (id, hilo_id, responde_a, estado, pedido_por)
    select ${uuidv7()}, ${m.hiloId}, ${m.id}, 'redactando', ${sesion.id}
    where not exists (
      select 1 from correo_borradores b
      where b.responde_a = ${m.id} and b.estado in ('redactando', 'listo', 'aprobado')
    )
    returning id
  `);
  const fila = creado.rows[0];
  if (!fila) return errorDePeticion('Ese correo ya tiene un borrador.', 409);
  return { id: fila.id, estado: 'redactando' };
}
