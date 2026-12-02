/**
 * Lo que hace el servidor con cada entrega del correo de la obra (spec 053, RF-1 a RF-3, RF-6 a
 * RF-10, RF-13, RF-43, RF-54).
 *
 * ── Qué decide y quién lo decide ──
 *
 * Qué es saliente (lo escribió el buzón) y qué es historial (llegó antes de conectarlo) lo
 * deciden `direccionDe` y `esHistorial`, en `shared/rules/correo.ts`. Este módulo solo escribe
 * lo decidido. Clasificar y redactar no pasa aquí sino en el pulso: la entrada no gasta IA y
 * responde rápido, que es lo que n8n necesita.
 *
 * ── Sin transacciones, y con reintentos ──
 *
 * Neon por HTTP no da transacciones interactivas, y n8n manda en cada vuelta los correos de
 * 2 días, casi todos ya recibidos. Así que cada paso es **una sola sentencia que se puede
 * repetir sin duplicar nada**, en orden de dependencia:
 *
 *  1. el buzón, `on conflict do nothing`: si no existía, nace **sin obra** y con
 *     `conectado_desde = ahora` (RF-8, RF-13);
 *  2. los hilos, `on conflict` sobre (`buzon_id`, `gmail_hilo_id`), que solo adelanta la fecha
 *     del último correo;
 *  3. los correos, `on conflict do nothing` sobre (`hilo_id`, `gmail_id`) (RF-6): lo que ya
 *     estaba no se toca, porque un correo no se edita (RF-60);
 *  4. sus adjuntos, `on conflict do nothing` sobre (`mensaje_id`, `gmail_adjunto_id`): los de
 *     hasta 25 MB en «pendiente» y sin copia, y los de más en «no se pudo», con «demasiado
 *     grande» (RF-2). Van también los de los correos repetidos: si un corte dejó un correo sin
 *     sus adjuntos, la vuelta siguiente los completa;
 *  5. los salientes: primero se reconocen los envíos de Kontrola que salieron sin confirmar
 *     (RF-53, ver `reconocerEnvios`), y después los borradores que se respondieron desde Gmail (RF-54): si un hilo de la entrega tiene un
 *     correo saliente posterior al que el borrador responde, y no es un envío de Kontrola, el
 *     borrador pasa a «Respondido fuera de Kontrola» y ya no se puede enviar (RF-55). Lo decide
 *     `respondidoFuera`; aquí solo se escribe, con un `update` que llega al mismo estado aunque
 *     se repita. Se bloquean los borradores **listos y los que todavía se redactan**: si solo
 *     fueran los listos, uno que la IA terminara un minuto después de la respuesta de Gmail
 *     quedaría listo para enviar otra vez lo mismo;
 *  6. la última entrega (RF-43), **al final**: una entrega cortada a la mitad no cuenta.
 *
 * La respuesta dice qué adjuntos subir (`subir`): los de la entrega que siguen sin copia. Así
 * un adjunto que n8n no alcanzó a subir se vuelve a pedir en la vuelta siguiente.
 *
 * Si el corte cae entre dos pasos, el reintento encuentra lo hecho y sigue.
 *
 * Un buzón sin obra recibe igual: sus correos se guardan y solo la gerencia los ve hasta que
 * lo asocie (RF-13). Que no se clasifiquen ni se redacten (RF-14) lo decide el pulso.
 *
 * Solo servidor.
 */
import { and, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import { correoAdjuntos, correoBorradores, correoBuzones, correoEnvios, correoHilos, correoMensajes } from '@/db/servidor/esquema';
import type { EntregaDelCorreo, RespuestaDeLaEntregaDelCorreo } from '@/features/panel/contratos';
import { direccionDe, esHistorial, esLaRespuestaEnviada, pasaDelTopeDeAdjunto, respondidoFuera } from '@/shared/rules/correo';
import { MOTIVO_DEMASIADO_GRANDE } from '@/shared/rules/drive';

export async function recibirEntrega(entrega: EntregaDelCorreo): Promise<RespuestaDeLaEntregaDelCorreo> {
  const db = baseServidor();
  const buzon = direccionDe(entrega.buzon);

  // 1. El buzón. `conectado_desde` es el de la primera entrega y no se mueve más (RF-8).
  await db.insert(correoBuzones).values({ id: buzon }).onConflictDoNothing({ target: correoBuzones.id });
  const [{ conectadoDesde }] = await db
    .select({ conectadoDesde: correoBuzones.conectadoDesde })
    .from(correoBuzones)
    .where(eq(correoBuzones.id, buzon));

  if (entrega.mensajes.length > 0) {
    // 2. Los hilos, uno por hilo de Gmail: el asunto del correo más viejo de la entrega (el que
    // abrió la conversación, sin «RE:») y la fecha del más reciente. Se compara como instante:
    // n8n puede mandar fechas con distinto huso, y el texto no se ordena bien.
    const hilos = new Map<string, { asunto: string; primero: number; ultimo: number }>();
    for (const m of entrega.mensajes) {
      const fecha = new Date(m.fecha).getTime();
      const hilo = hilos.get(m.hiloId) ?? { asunto: m.asunto, primero: fecha, ultimo: fecha };
      if (fecha < hilo.primero || !hilo.asunto) {
        hilo.asunto = m.asunto || hilo.asunto;
        hilo.primero = Math.min(fecha, hilo.primero);
      }
      hilo.ultimo = Math.max(fecha, hilo.ultimo);
      hilos.set(m.hiloId, hilo);
    }
    const idDelHilo = new Map(
      (
        await db
          .insert(correoHilos)
          .values(
            [...hilos].map(([gmailHiloId, h]) => ({
              id: uuidv7(),
              buzonId: buzon,
              gmailHiloId,
              asunto: h.asunto,
              ultimoMensajeEn: new Date(h.ultimo),
            })),
          )
          .onConflictDoUpdate({
            target: [correoHilos.buzonId, correoHilos.gmailHiloId],
            set: {
              ultimoMensajeEn: sql`greatest(${correoHilos.ultimoMensajeEn}, excluded.ultimo_mensaje_en)`,
              // El asunto se llena si el hilo nació sin él; si ya lo tenía, no cambia.
              asunto: sql`case when ${correoHilos.asunto} = '' then excluded.asunto else ${correoHilos.asunto} end`,
            },
          })
          .returning({ id: correoHilos.id, gmailHiloId: correoHilos.gmailHiloId })
      ).map((h) => [h.gmailHiloId, h.id]),
    );

    // 3. Los correos (RF-1, RF-6, RF-9, RF-10).
    const nuevos = await db
      .insert(correoMensajes)
      .values(
        entrega.mensajes.map((m) => ({
          id: uuidv7(),
          hiloId: idDelHilo.get(m.hiloId)!,
          gmailId: m.gmailId,
          de: m.de,
          para: m.para,
          copia: m.copia,
          asunto: m.asunto,
          fecha: new Date(m.fecha),
          texto: m.texto,
          encabezados: m.encabezados,
          etiquetas: m.etiquetas,
          saliente: direccionDe(m.de) === buzon,
          historial: esHistorial(m.fecha, conectadoDesde),
        })),
      )
      .onConflictDoNothing({ target: [correoMensajes.hiloId, correoMensajes.gmailId] })
      .returning({ id: correoMensajes.id });

    // 4. Los adjuntos (RF-2, RF-3), de los correos nuevos y de los repetidos.
    const idDelMensaje = new Map(
      (
        await db
          .select({ id: correoMensajes.id, hiloId: correoMensajes.hiloId, gmailId: correoMensajes.gmailId })
          .from(correoMensajes)
          .where(
            and(
              inArray(correoMensajes.hiloId, [...idDelHilo.values()]),
              inArray(
                correoMensajes.gmailId,
                entrega.mensajes.map((m) => m.gmailId),
              ),
            ),
          )
      ).map((m) => [`${m.hiloId} ${m.gmailId}`, m.id]),
    );
    const adjuntos = entrega.mensajes.flatMap((m) => {
      const mensajeId = idDelMensaje.get(`${idDelHilo.get(m.hiloId)} ${m.gmailId}`);
      return mensajeId ? m.adjuntos.map((a) => ({ mensajeId, ...a, grande: pasaDelTopeDeAdjunto(a.tamano) })) : [];
    });
    if (adjuntos.length > 0) {
      await db
        .insert(correoAdjuntos)
        .values(
          adjuntos.map((a) => ({
            id: uuidv7(),
            mensajeId: a.mensajeId,
            gmailAdjuntoId: a.id,
            nombre: a.nombre,
            mime: a.mime,
            bytes: a.tamano,
            ...(a.grande ? { estado: 'no_se_pudo' as const, motivo: MOTIVO_DEMASIADO_GRANDE } : {}),
          })),
        )
        .onConflictDoNothing({ target: [correoAdjuntos.mensajeId, correoAdjuntos.gmailAdjuntoId] });
    }
    const subir = adjuntos.length
      ? await db
          .select({ mensaje: correoMensajes.gmailId, adjunto: correoAdjuntos.gmailAdjuntoId })
          .from(correoAdjuntos)
          .innerJoin(correoMensajes, eq(correoMensajes.id, correoAdjuntos.mensajeId))
          .where(
            and(
              inArray(correoAdjuntos.mensajeId, [...new Set(adjuntos.map((a) => a.mensajeId))]),
              isNull(correoAdjuntos.mediaId),
              eq(correoAdjuntos.estado, 'pendiente'),
            ),
          )
      : [];

    // 5. Los salientes: primero se reconocen los envíos de Kontrola que salieron sin confirmar
    // (RF-53), y después se bloquea lo que se respondió desde Gmail (RF-54). En ese orden: un envío
    // reconocido cuenta como de Kontrola y no bloquea nada.
    const salientes = entrega.mensajes.filter((m) => direccionDe(m.de) === buzon);
    const hilosConSalientes = [...new Set(salientes.map((m) => idDelHilo.get(m.hiloId)!))];
    if (salientes.length > 0) await reconocerEnvios(hilosConSalientes, salientes);
    const bloqueados = salientes.length > 0 ? await bloquearRespondidosFuera(hilosConSalientes) : 0;

    await marcarEntrega(buzon);
    return {
      nuevos: nuevos.length,
      repetidos: entrega.mensajes.length - nuevos.length,
      subir,
      demasiadoGrandes: adjuntos.filter((a) => a.grande).length,
      bloqueados,
    };
  }

  await marcarEntrega(buzon);
  return { nuevos: 0, repetidos: 0, subir: [], demasiadoGrandes: 0, bloqueados: 0 };
}

/**
 * 5a. RF-53: un envío de Kontrola que n8n mandó y no alcanzó a confirmar (quedó «Enviando» o «No se
 * envió») se reconoce en el saliente que trae Gmail: del mismo hilo, posterior a la aprobación, y que
 * empieza con el mismo texto (`esLaRespuestaEnviada`). Pasa a «Enviado» con el id de Gmail de ese
 * saliente. Con `estado <> 'enviado'`: repetir la entrega no lo toca otra vez.
 */
async function reconocerEnvios(hilos: string[], salientes: readonly { gmailId: string; fecha: string; texto: string; hiloId: string }[]) {
  const db = baseServidor();
  const pendientes = await db
    .select({ id: correoEnvios.id, texto: correoEnvios.texto, aprobadoEn: correoEnvios.aprobadoEn, hiloId: correoBorradores.hiloId })
    .from(correoEnvios)
    .innerJoin(correoBorradores, eq(correoBorradores.id, correoEnvios.borradorId))
    .where(and(inArray(correoBorradores.hiloId, hilos), inArray(correoEnvios.estado, ['enviando', 'no_se_envio'])));
  if (pendientes.length === 0) return;
  const hiloDe = new Map(
    (await db.select({ id: correoHilos.id, gmailHiloId: correoHilos.gmailHiloId }).from(correoHilos).where(inArray(correoHilos.id, hilos))).map(
      (h) => [h.gmailHiloId, h.id],
    ),
  );
  for (const envio of pendientes) {
    const salio = salientes.find(
      (s) => hiloDe.get(s.hiloId) === envio.hiloId && new Date(s.fecha) >= envio.aprobadoEn && esLaRespuestaEnviada(s.texto, envio.texto),
    );
    if (!salio) continue;
    await db
      .update(correoEnvios)
      .set({ estado: 'enviado', gmailId: salio.gmailId, enviadoEn: new Date(salio.fecha), motivo: null, enviandoDesde: null })
      .where(and(eq(correoEnvios.id, envio.id), ne(correoEnvios.estado, 'enviado')));
  }
}

/** Los borradores que todavía esperan: listos para aprobar, o en redacción. */
const ESPERAN = ['listo', 'redactando'] as const;

/**
 * 5. RF-54: pasa a «Respondido fuera de Kontrola» cada borrador que espera en estos hilos y cuyo
 * hilo ya tiene una respuesta salida desde Gmail. Devuelve cuántos bloqueó.
 */
async function bloquearRespondidosFuera(hilos: string[]): Promise<number> {
  const db = baseServidor();
  const [borradores, salientes, envios] = await Promise.all([
    db
      .select({ id: correoBorradores.id, hiloId: correoBorradores.hiloId, respondeA: correoMensajes.fecha })
      .from(correoBorradores)
      .innerJoin(correoMensajes, eq(correoMensajes.id, correoBorradores.respondeA))
      .where(and(inArray(correoBorradores.hiloId, hilos), inArray(correoBorradores.estado, [...ESPERAN]))),
    db
      .select({ hiloId: correoMensajes.hiloId, gmailId: correoMensajes.gmailId, fecha: correoMensajes.fecha })
      .from(correoMensajes)
      .where(and(inArray(correoMensajes.hiloId, hilos), eq(correoMensajes.saliente, true))),
    db
      .select({ gmailId: correoEnvios.gmailId })
      .from(correoEnvios)
      .innerJoin(correoBorradores, eq(correoBorradores.id, correoEnvios.borradorId))
      .where(and(inArray(correoBorradores.hiloId, hilos), isNotNull(correoEnvios.gmailId))),
  ]);
  const deKontrola = envios.map((e) => e.gmailId!);
  const bloquear = borradores
    .filter((b) =>
      respondidoFuera({
        respondeA: b.respondeA,
        salientes: salientes.filter((s) => s.hiloId === b.hiloId),
        enviosDeKontrola: deKontrola,
      }),
    )
    .map((b) => b.id);
  if (bloquear.length === 0) return 0;
  const hechos = await db
    .update(correoBorradores)
    .set({ estado: 'fuera_de_kontrola', redactandoDesde: null })
    .where(and(inArray(correoBorradores.id, bloquear), inArray(correoBorradores.estado, [...ESPERAN])))
    .returning({ id: correoBorradores.id });
  return hechos.length;
}

/** 6. La entrega, al final (RF-43). */
async function marcarEntrega(buzon: string) {
  await baseServidor().update(correoBuzones).set({ ultimaEntregaEn: sql`now()` }).where(eq(correoBuzones.id, buzon));
}
