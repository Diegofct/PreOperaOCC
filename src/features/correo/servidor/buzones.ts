/**
 * El buzón de cada obra y su lista fija, para el panel (spec 053, RF-3, RF-11 a RF-13, RF-19,
 * RF-58, D10). **Solo servidor.**
 *
 * ── El buzón ──
 *
 * Nace solo, sin obra, con la primera entrega de n8n (`recepcion.ts`), como una carpeta del Drive.
 * La gerencia lo asocia a una obra (`activar`, RF-12); **un buzón, una obra**, y el índice único
 * parcial lo hace cumplir aunque dos asociaciones lleguen a la vez. Quitarle la obra no se ofrece:
 * su bandeja dejaría de verse donde ya se veía.
 *
 * ── La lista fija ──
 *
 * Va por obra y no por buzón. La ven todos los que ven la bandeja de la obra y la cambian la
 * gerencia, el director de proyectos y el director de obra (`puedeCambiarLaListaFija`, D10). Lo
 * escrito se guarda como dirección o `@dominio` (`patronDeListaFija`). Quitar un remitente es una
 * baja lógica (principio 4): queda quién y cuándo, y el índice único parcial deja volver a ponerlo.
 *
 * ── Los adjuntos en el panel ──
 *
 * La copia de un adjunto sale solo por `/api/panel/media/:id`, como todo archivo (constitución 6),
 * y solo a quien ve el correo de esa obra (RF-58): además de la obra hace falta el permiso `correo`,
 * que la guardia genérica no mira. Un buzón sin obra lo ve solo la gerencia.
 */
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import { correoAdjuntos, correoBuzones, correoHilos, correoListaFija, correoMensajes, obras, usuarios } from '@/db/servidor/esquema';
import type { BuzonSinObraFila, RemitenteDeListaFijaFila } from '@/features/panel/contratos';
import { alcanzaLaImagen } from '@/features/servidor/alcance';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { errorDePeticion, indiceUnicoViolado, noEncontrado } from '@/features/servidor/respuestas';
import { patronDeListaFija } from '@/shared/rules/correo';
import { alcanza } from '@/shared/rules/permisos';

/** RF-11, RF-13: los buzones que llegaron y todavía no tienen obra, para conectarlos. */
export async function buzonesSinObra(): Promise<BuzonSinObraFila[]> {
  const filas = await baseServidor()
    .select({
      id: correoBuzones.id,
      ultimaEntregaEn: correoBuzones.ultimaEntregaEn,
      // Con el nombre de la tabla escrito: Drizzle no se lo pone a la columna, y dentro de la
      // subconsulta un `"id"` suelto sería el del mensaje o el del hilo.
      correos: sql<number>`(select count(*)::int from correo_mensajes m join correo_hilos h on h.id = m.hilo_id where h.buzon_id = correo_buzones.id)`,
    })
    .from(correoBuzones)
    .where(isNull(correoBuzones.obraId))
    .orderBy(desc(correoBuzones.ultimaEntregaEn));
  return filas.map((f) => ({ id: f.id, ultimaEntregaEn: f.ultimaEntregaEn?.toISOString() ?? null, correos: f.correos }));
}

/** RF-11, RF-12: asocia el buzón a la obra. 409 si la obra ya tiene otro. */
export async function asociarBuzon(sesion: PersonaEnSesion, buzonId: string, obraId: string): Promise<{ id: string; obraId: string } | Response> {
  const db = baseServidor();
  const [obra] = await db.select({ id: obras.id }).from(obras).where(and(eq(obras.id, obraId), isNull(obras.eliminadoEn))).limit(1);
  if (!obra) return noEncontrado('esa obra');
  try {
    const cambiados = await db
      .update(correoBuzones)
      .set({ obraId, asociadoPor: sesion.id, asociadoEn: sql`now()` })
      .where(eq(correoBuzones.id, buzonId.toLowerCase()))
      .returning({ id: correoBuzones.id });
    if (cambiados.length === 0) return noEncontrado('ese buzón');
    return { id: cambiados[0].id, obraId };
  } catch (fallo) {
    if (indiceUnicoViolado(fallo) === 'ux_correo_buzon_obra') return errorDePeticion('Esa obra ya tiene otro buzón de correo conectado.', 409);
    throw fallo;
  }
}

/** RF-19: la lista fija vigente de la obra. */
export async function listaFijaDeLaObra(obraId: string): Promise<RemitenteDeListaFijaFila[]> {
  const filas = await baseServidor()
    .select({ id: correoListaFija.id, patron: correoListaFija.patron, agregadoPor: usuarios.nombreCompleto, agregadoEn: correoListaFija.creadoEn })
    .from(correoListaFija)
    .innerJoin(usuarios, eq(usuarios.id, correoListaFija.agregadoPor))
    .where(and(eq(correoListaFija.obraId, obraId), isNull(correoListaFija.eliminadoEn)))
    .orderBy(correoListaFija.patron);
  return filas.map((f) => ({ ...f, agregadoEn: f.agregadoEn.toISOString() }));
}

/** RF-19: agrega un remitente o un dominio. 422 si no es ninguno; 409 si ya está. */
export async function agregarALaListaFija(sesion: PersonaEnSesion, obraId: string, texto: string): Promise<RemitenteDeListaFijaFila | Response> {
  const patron = patronDeListaFija(texto);
  if (!patron) return errorDePeticion('Escriba una dirección de correo (oficios@entidad.gov.co) o un dominio (@entidad.gov.co).', 422);
  try {
    const [fila] = await baseServidor()
      .insert(correoListaFija)
      .values({ id: uuidv7(), obraId, patron, agregadoPor: sesion.id })
      .returning({ id: correoListaFija.id, agregadoEn: correoListaFija.creadoEn });
    return { id: fila.id, patron, agregadoPor: sesion.nombreCompleto, agregadoEn: fila.agregadoEn.toISOString() };
  } catch (fallo) {
    if (indiceUnicoViolado(fallo) === 'ux_correo_lista_fija') return errorDePeticion(`${patron} ya está en la lista fija de la obra.`, 409);
    throw fallo;
  }
}

/** RF-19, principio 4: quita un remitente de la lista, con baja lógica. 404 si es de otra obra. */
export async function quitarDeLaListaFija(
  sesion: PersonaEnSesion,
  id: string,
  alcanzaLaObra: (obraId: string) => boolean,
): Promise<{ id: string } | Response> {
  const db = baseServidor();
  const [fila] = await db
    .select({ obraId: correoListaFija.obraId, eliminadoEn: correoListaFija.eliminadoEn })
    .from(correoListaFija)
    .where(eq(correoListaFija.id, id))
    .limit(1);
  if (!fila || !alcanzaLaObra(fila.obraId)) return noEncontrado('ese remitente');
  const quitados = await db
    .update(correoListaFija)
    .set({ eliminadoEn: sql`now()`, eliminadoPor: sesion.id })
    .where(and(eq(correoListaFija.id, id), isNull(correoListaFija.eliminadoEn)))
    .returning({ id: correoListaFija.id });
  if (quitados.length === 0) return errorDePeticion('Ese remitente ya no estaba en la lista.', 409);
  return { id };
}

/**
 * RF-3, RF-58: el adjunto del que cuelga una copia, si quien la pide ve el correo de su obra; si
 * no, `null`. Un buzón sin obra solo lo ve la gerencia, que es quien lo asocia.
 */
export async function adjuntoDelCorreoAlAlcance(sesion: PersonaEnSesion, adjuntoId: string): Promise<{ nombre: string } | null> {
  if (!alcanza(sesion.rol, 'correo', 'ver')) return null;
  const [fila] = await baseServidor()
    .select({ nombre: correoAdjuntos.nombre, obraId: correoBuzones.obraId })
    .from(correoAdjuntos)
    .innerJoin(correoMensajes, eq(correoMensajes.id, correoAdjuntos.mensajeId))
    .innerJoin(correoHilos, eq(correoHilos.id, correoMensajes.hiloId))
    .innerJoin(correoBuzones, eq(correoBuzones.id, correoHilos.buzonId))
    .where(eq(correoAdjuntos.id, adjuntoId))
    .limit(1);
  if (!fila) return null;
  if (!fila.obraId) return sesion.rol === 'admin' ? { nombre: fila.nombre } : null;
  return alcanzaLaImagen(sesion, { existe: true, obraId: fila.obraId }, 'correo') ? { nombre: fila.nombre } : null;
}
