/**
 * El segundo reporte diario de una obra para un día que ya tiene el suyo (spec 061). **Solo
 * servidor.**
 *
 * Un residente que escribe mal la fecha manda el reporte de hoy con la de ayer. Hasta la 061 ese
 * segundo reemplazaba las máquinas, las personas y el clima del primero, y nadie se enteraba.
 * Ahora queda entero por revisar, con `segundo_de` en su mensaje, hasta que alguien diga qué es.
 *
 * Las reglas están en `@/shared/rules/segundo-reporte`; aquí, lo que toca la base.
 */
import { and, asc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { whatsappGrupos, whatsappMensajes } from '@/db/servidor/esquema';
import { fechaDeJornada } from '@/shared/rules/jornada';
import type { SinConfirmarDelDia } from '@/shared/rules/por-confirmar';
import {
  CATEGORIAS_DE_REPORTE,
  esReporteDiario,
  puedeSerElPrimero,
  queReporteEs,
  segundosDelDia,
  type DecisionDeSegundo,
  type SegundoDelDia,
} from '@/shared/rules/segundo-reporte';
import {
  destinoDeCategoria,
  resolverPropuesta,
  type CatalogosDeLaObra,
  type PropuestaLeible,
  type ReporteDelDia,
} from '@/shared/rules/whatsapp';

import { ACTOR_SISTEMA } from './actor';
import { obraDelMensaje } from './obra';

/** Lo que hace falta de un mensaje para saber si es el segundo reporte de su día. */
export interface MensajePorComparar {
  id: string;
  /** `pendiente` al llegar; `en_espera` cuando va a entrar a su bitácora. */
  estado: string;
  version: number;
  categoria: string | null;
  enviadoEn: Date;
  propuestaIa: unknown;
  parteId: string | null;
  segundoDe: string | null;
  decisionesDeSegundo: DecisionDeSegundo[] | null;
}

/**
 * ¿Es el segundo reporte de ese día, o uno igual a otro? (RF-1, RF-60, RF-61). `parteId` es la bitácora
 * vigente de ese día, si la hay.
 *
 * Los reportes se comparan **leídos otra vez de la IA** y con los mismos catálogos: el que ya se guardó
 * trae lecturas, horas y personas que puso el sistema, y nunca sería igual al que llega.
 */
export async function buscarElPrimero(
  mensaje: MensajePorComparar,
  dia: { obraId: string; fecha: string; parteId: string | null },
  catalogos: CatalogosDeLaObra,
): Promise<ReturnType<typeof queReporteEs>> {
  // Ya está en esa bitácora y solo se vuelve a leer: no es un reporte más del día.
  if (dia.parteId !== null && mensaje.parteId === dia.parteId) return null;
  const leer = (m: Pick<MensajePorComparar, 'categoria' | 'enviadoEn' | 'propuestaIa'>): ReporteDelDia =>
    resolverPropuesta(m.propuestaIa as PropuestaLeible, catalogos, {
      diaDelMensaje: fechaDeJornada(m.enviadoEn.getTime()),
      destino: destinoDeCategoria(m.categoria),
    }).reporte;
  const reporte = leer(mensaje);
  if (!esReporteDiario(mensaje.categoria, reporte)) return null;

  const mensajes = await baseServidor()
    .select({
      id: whatsappMensajes.id,
      categoria: whatsappMensajes.categoria,
      enviadoEn: whatsappMensajes.enviadoEn,
      estado: whatsappMensajes.estado,
      parteId: whatsappMensajes.parteId,
      segundoDe: whatsappMensajes.segundoDe,
      decisionesDeSegundo: whatsappMensajes.decisionesDeSegundo,
      propuestaIa: whatsappMensajes.propuestaIa,
      enAnexo: sql<boolean>`coalesce(${whatsappMensajes.resultado} ->> 'anexo', '') = 'true'`,
      fechaGuardada: sql<string | null>`${whatsappMensajes.propuesta} ->> 'fecha'`,
    })
    .from(whatsappMensajes)
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .where(
      and(
        ne(whatsappMensajes.id, mensaje.id),
        eq(whatsappMensajes.fechaHecho, dia.fecha),
        inArray(whatsappMensajes.categoria, [...CATEGORIAS_DE_REPORTE]),
        inArray(whatsappMensajes.estado, ['pendiente', 'en_espera', 'guardado', 'aprobado']),
        sql`${obraDelMensaje} = ${dia.obraId}`,
      ),
    )
    .orderBy(asc(whatsappMensajes.enviadoEn), asc(whatsappMensajes.id));
  const nuevo = { id: mensaje.id, enviadoEn: mensaje.enviadoEn.toISOString(), espera: mensaje.estado === 'en_espera' };
  const otros = mensajes.flatMap((m) => {
    const cuenta = puedeSerElPrimero({ ...m, enviadoEn: m.enviadoEn.toISOString() }, nuevo, dia);
    // Lo de una bitácora anulada, o lo que nunca entró, no es de este día.
    const esperaDecision = m.segundoDe !== null || m.decisionesDeSegundo?.at(-1)?.decision === 'descarta';
    return cuenta || esperaDecision ? [{ id: m.id, categoria: m.categoria, cuenta, reporte: leer(m) }] : [];
  });
  return queReporteEs({ categoria: mensaje.categoria, reporte }, otros);
}

/**
 * Deja escrito en el mensaje lo que es en su día, **antes** de apartar sus renglones: así ninguno se ve
 * suelto, sin el freno de los segundos, si el proceso se corta a la mitad. Con `null` quita lo que haya
 * dejado un intento anterior. Devuelve `false` si otro se adelantó.
 */
export async function marcarLoQueEs(
  mensaje: MensajePorComparar,
  es: ReturnType<typeof queReporteEs>,
  fecha: string,
): Promise<boolean> {
  // El `identico` lo pone el sistema en cada lectura: no se acumula.
  const historia = (mensaje.decisionesDeSegundo ?? []).filter((d) => d.decision !== 'identico');
  if (es?.tipo === 'identico') {
    historia.push({ decision: 'identico', primero: es.de, por: ACTOR_SISTEMA.id, en: new Date().toISOString() });
  }
  const [marcado] = await baseServidor()
    .update(whatsappMensajes)
    .set({
      segundoDe: es?.tipo === 'segundo' ? es.de : null,
      decisionesDeSegundo: historia.length > 0 ? historia : null,
      // Sin tipo, no cumple ningún reporte esperado del día.
      ...(es ? { fechaHecho: fecha, tipoReporte: null } : {}),
    })
    .where(
      and(
        eq(whatsappMensajes.id, mensaje.id),
        sql`${whatsappMensajes.estado} = ${mensaje.estado}`,
        eq(whatsappMensajes.version, mensaje.version),
      ),
    )
    .returning({ id: whatsappMensajes.id });
  return !!marcado;
}

/**
 * Los segundos reportes de una bitácora ya leída con `sinConfirmarDeObra` (RF-5 a RF-7). Solo
 * consulta si trae alguno, y solo salen los que siguen esperando: el alcance ya lo miró quien leyó
 * la bitácora.
 */
export async function segundosDeLaBitacora(dia: SinConfirmarDelDia): Promise<SegundoDelDia[]> {
  const ids = [...new Set([...dia.sinConfirmar, ...dia.anexo].flatMap((r) => (r.segundoDe ? [r.mensajeId] : [])))];
  if (ids.length === 0) return [];
  const mensajes = await baseServidor()
    .select({
      id: whatsappMensajes.id,
      version: whatsappMensajes.version,
      fechaEscrita: sql<string | null>`nullif(trim(${whatsappMensajes.propuestaIa}->>'fecha_evento'), '')`,
    })
    .from(whatsappMensajes)
    .where(and(inArray(whatsappMensajes.id, ids), isNotNull(whatsappMensajes.segundoDe)));
  return segundosDelDia(dia, new Map(mensajes.map(({ id, ...m }) => [id, m])));
}
