/**
 * Las conversaciones del asistente (spec 028, RF-38 a RF-49). **Solo servidor.**
 *
 * Son de una sola persona: todas las lecturas filtran por su dueño, y una ajena se
 * responde igual que una que no existe (RF-40). Nadie las borra (RF-48).
 *
 * Una conversación guarda lo que consultó en todas sus respuestas (obras y módulos). Si
 * la persona ya no alcanza algo de eso, la ve solo con su título y su fecha (RF-49) y no
 * la puede retomar.
 */
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import { asistenteConversaciones, asistenteMensajes, media } from '@/db/servidor/esquema';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { vigente } from '@/shared/rules/archivos-del-asistente';
import {
  aclaracionEnElHistorial,
  alcanceDelAsistente,
  conversacionVisible,
  tituloDeConversacion,
  type AclaracionDelAsistente,
  type AdjuntoGuardado,
  type AlcanceDelAsistente,
  type ArchivoDelAsistente,
  type FuenteDeRespuesta,
  type LoQueConsulto,
  type TokensUsados,
} from '@/shared/rules/asistente';
import { fuentesAlMostrar, mediaDeLaRuta } from '@/shared/rules/drive';

import type { MensajeDelHistorial } from './conversacion';

export interface ConversacionFila {
  id: string;
  titulo: string;
  archivada: boolean;
  /** ISO 8601: la última pregunta. */
  actualizadaEn: string;
  /** RF-49: `false` si ya no alcanza lo que consultó; entonces va sin contenido. */
  visible: boolean;
}

export interface MensajeFila {
  id: string;
  rol: 'persona' | 'asistente';
  texto: string;
  /** Spec 059 (RF-48b): `ruta` nula en la cita de una copia del Drive que ya se borró. */
  fuentes: (Omit<FuenteDeRespuesta, 'ruta'> & { ruta: string | null })[];
  adjuntos: AdjuntoGuardado[];
  /** Spec 040: los archivos que generó la respuesta. */
  archivos: ArchivoDelAsistente[];
  /** Spec 040, RF-27: la pregunta con opciones, si la respuesta fue una aclaración. */
  aclaracion: AclaracionDelAsistente | null;
  estado: 'respondido' | 'fallido';
  /** ISO 8601 (RF-42). */
  creadoEn: string;
}

type FilaDeConversacion = typeof asistenteConversaciones.$inferSelect;

function aFila(c: FilaDeConversacion, alcance: AlcanceDelAsistente): ConversacionFila {
  return {
    id: c.id,
    titulo: c.titulo,
    archivada: c.archivada,
    actualizadaEn: c.actualizadoEn.toISOString(),
    visible: conversacionVisible({ obras: c.obras, modulos: c.modulos, empresas: c.empresas }, alcance),
  };
}

/** La conversación si es de esta persona; si no, `null` (se responde 404, RF-40). */
export async function suConversacion(usuarioId: string, id: string): Promise<FilaDeConversacion | null> {
  const [c] = await baseServidor()
    .select()
    .from(asistenteConversaciones)
    .where(and(eq(asistenteConversaciones.id, id), eq(asistenteConversaciones.usuarioId, usuarioId)))
    .limit(1);
  return c ?? null;
}

/** RF-39, RF-46, RF-47: las suyas, de la más reciente a la más antigua. */
export async function listarConversaciones(usuarioId: string, alcance: AlcanceDelAsistente, archivadas: boolean): Promise<ConversacionFila[]> {
  const filas = await baseServidor()
    .select()
    .from(asistenteConversaciones)
    .where(and(eq(asistenteConversaciones.usuarioId, usuarioId), eq(asistenteConversaciones.archivada, archivadas)))
    .orderBy(desc(asistenteConversaciones.actualizadoEn));
  return filas.map((c) => aFila(c, alcance));
}

/**
 * RF-41, RF-42, RF-49: una conversación con sus mensajes tal como se dieron, o solo su
 * fila si ya no alcanza lo que consultó. `null` si no es suya.
 */
export async function abrirConversacion(
  usuarioId: string,
  id: string,
  alcance: AlcanceDelAsistente,
): Promise<{ conversacion: ConversacionFila; mensajes: MensajeFila[] } | null> {
  const c = await suConversacion(usuarioId, id);
  if (!c) return null;
  const conversacion = aFila(c, alcance);
  if (!conversacion.visible) return { conversacion, mensajes: [] };
  const mensajes = await baseServidor()
    .select()
    .from(asistenteMensajes)
    .where(eq(asistenteMensajes.conversacionId, id))
    .orderBy(asc(asistenteMensajes.creadoEn), asc(asistenteMensajes.id));
  // Spec 059 (RF-48b): las citas de una copia del Drive que ya no existe salen sin enlace. Se
  // calcula al mostrar, con una sola consulta a `media`, y no se reescribe lo guardado.
  const copiaDelDrive = (f: { modulo: string; ruta: string | null }) => (f.modulo === 'drive' ? mediaDeLaRuta(f.ruta) : null);
  const citadas = [...new Set(mensajes.flatMap((m) => m.fuentes.map(copiaDelDrive)).filter((id): id is string => id !== null))];
  const existentes = new Set(
    citadas.length ? (await baseServidor().select({ id: media.id }).from(media).where(inArray(media.id, citadas))).map((f) => f.id) : [],
  );
  return {
    conversacion,
    mensajes: mensajes.map((m) => ({
      id: m.id,
      rol: m.rol,
      texto: m.texto,
      fuentes: fuentesAlMostrar<MensajeFila['fuentes'][number]>(m.fuentes, copiaDelDrive, existentes),
      adjuntos: m.adjuntos,
      archivos: m.archivos,
      aclaracion: m.aclaracion ?? null,
      estado: m.estado,
      creadoEn: m.creadoEn.toISOString(),
    })),
  };
}

/** RF-45: archivar o sacar del archivo. `false` si no es suya. */
export async function archivarConversacion(usuarioId: string, id: string, archivada: boolean): Promise<boolean> {
  const hechas = await baseServidor()
    .update(asistenteConversaciones)
    .set({ archivada })
    .where(and(eq(asistenteConversaciones.id, id), eq(asistenteConversaciones.usuarioId, usuarioId)))
    .returning({ id: asistenteConversaciones.id });
  return hechas.length > 0;
}

/** RF-44: una conversación nueva, con el título de su primera pregunta. */
export async function crearConversacion(usuarioId: string, pregunta: string, conAdjuntos: boolean): Promise<string> {
  const id = uuidv7();
  await baseServidor().insert(asistenteConversaciones).values({ id, usuarioId, titulo: tituloDeConversacion(pregunta, conAdjuntos) });
  return id;
}

/**
 * Lo que se le manda a la IA de lo ya hablado (RF-14): las preguntas que tuvieron
 * respuesta y sus respuestas. Una pregunta que falló no va: se reintenta (RF-62).
 */
export async function historialDe(conversacionId: string): Promise<MensajeDelHistorial[]> {
  const mensajes = await baseServidor()
    .select({
      rol: asistenteMensajes.rol,
      texto: asistenteMensajes.texto,
      estado: asistenteMensajes.estado,
      aclaracion: asistenteMensajes.aclaracion,
    })
    .from(asistenteMensajes)
    .where(eq(asistenteMensajes.conversacionId, conversacionId))
    .orderBy(asc(asistenteMensajes.creadoEn), asc(asistenteMensajes.id));
  const historial: MensajeDelHistorial[] = [];
  for (let i = 0; i < mensajes.length; i++) {
    const m = mensajes[i];
    const siguiente = mensajes[i + 1];
    if (m.rol === 'persona' && siguiente?.rol === 'asistente' && siguiente.estado === 'respondido') {
      // Spec 040, RF-27: con sus opciones, para que la IA entienda la que se tocó.
      historial.push(
        { rol: 'persona', texto: m.texto },
        { rol: 'asistente', texto: aclaracionEnElHistorial(siguiente.texto, siguiente.aclaracion ?? null) },
      );
      i++;
    }
  }
  return historial;
}

/** RF-38: la pregunta, con sus adjuntos ya guardados. */
export async function guardarPregunta(conversacionId: string, texto: string, adjuntos: readonly AdjuntoGuardado[]): Promise<string> {
  const id = uuidv7();
  await baseServidor()
    .insert(asistenteMensajes)
    .values({ id, conversacionId, rol: 'persona', texto, adjuntos: [...adjuntos] });
  return id;
}

export type RespuestaParaGuardar =
  | {
      ok: true;
      texto: string;
      fuentes: FuenteDeRespuesta[];
      consulto: LoQueConsulto;
      archivos?: ArchivoDelAsistente[];
      aclaracion?: AclaracionDelAsistente | null;
      modelo: string;
      tokens: TokensUsados;
    }
  | { ok: false; error: string; tokens: TokensUsados };

/**
 * RF-38, RF-42, RF-61: la respuesta tal como se dio, o la falla con su motivo. Suma a la
 * conversación lo que consultó (RF-49) y la sube en la lista (RF-39).
 */
export async function guardarRespuesta(conversacionId: string, r: RespuestaParaGuardar): Promise<string> {
  const id = uuidv7();
  const tokensEntrada = r.tokens.entrada + (r.tokens.cacheLeida ?? 0) + (r.tokens.cacheEscrita ?? 0);
  await baseServidor()
    .insert(asistenteMensajes)
    .values({
      id,
      conversacionId,
      rol: 'asistente',
      texto: r.ok ? r.texto : r.error,
      fuentes: r.ok ? r.fuentes : [],
      // Spec 040, RF-19, RF-24.
      archivos: r.ok ? (r.archivos ?? []) : [],
      // Spec 040, RF-27.
      aclaracion: r.ok ? (r.aclaracion ?? null) : null,
      estado: r.ok ? 'respondido' : 'fallido',
      modelo: r.ok ? r.modelo : null,
      tokensEntrada,
      tokensSalida: r.tokens.salida,
    });
  const obras = r.ok ? r.consulto.obras : [];
  const modulos = r.ok ? r.consulto.modulos : [];
  const empresas = r.ok ? (r.consulto.empresas ?? []) : [];
  // La unión, sin repetir, en una sola sentencia: dos respuestas seguidas no se pisan.
  await baseServidor()
    .update(asistenteConversaciones)
    .set({
      obras: sql`(select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from jsonb_array_elements_text(${asistenteConversaciones.obras} || ${JSON.stringify(obras)}::jsonb) x)`,
      modulos: sql`(select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from jsonb_array_elements_text(${asistenteConversaciones.modulos} || ${JSON.stringify(modulos)}::jsonb) x)`,
      // Spec 040: las empresas, igual que las obras.
      empresas: sql`(select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from jsonb_array_elements_text(${asistenteConversaciones.empresas} || ${JSON.stringify(empresas)}::jsonb) x)`,
    })
    .where(eq(asistenteConversaciones.id, conversacionId));
  return id;
}

/**
 * Un archivo generado por el asistente, si quien lo pide todavía lo puede descargar (spec 040,
 * RF-24, D7 y caso límite): es su conversación, la sigue alcanzando (RF-49) y no han pasado los
 * 30 días. `null` en cualquier otro caso: la ruta responde que ya no está disponible.
 */
export async function archivoGeneradoAlAlcance(
  sesion: PersonaEnSesion,
  mediaId: string,
  conversacionId: string,
): Promise<{ nombre: string } | null> {
  const c = await suConversacion(sesion.id, conversacionId);
  if (!c || !conversacionVisible({ obras: c.obras, modulos: c.modulos, empresas: c.empresas }, alcanceDelAsistente(sesion))) return null;
  const [mensaje] = await baseServidor()
    .select({ archivos: asistenteMensajes.archivos })
    .from(asistenteMensajes)
    .where(
      and(
        eq(asistenteMensajes.conversacionId, conversacionId),
        sql`${asistenteMensajes.archivos} @> ${JSON.stringify([{ mediaId }])}::jsonb`,
      ),
    )
    .limit(1);
  const archivo = mensaje?.archivos.find((a) => a.mediaId === mediaId);
  if (!archivo || !vigente(archivo.creadoEn)) return null;
  return { nombre: archivo.nombre };
}
