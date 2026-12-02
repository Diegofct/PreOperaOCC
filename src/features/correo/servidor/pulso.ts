/**
 * El pulso del correo de la obra (spec 053): n8n lo llama cada 5 minutos, a los 2 minutos de la
 * entrada, y el servidor avanza el trabajo pendiente durante unos 4 minutos, como el del Drive.
 *
 * ── Los pasos ──
 *
 *  1. **Leer los adjuntos** (RF-2, RF-64, RF-66). Word, Excel y texto, siempre, porque no
 *     cuestan; los PDF y las imágenes, con la IA, **solo con el freno del correo encendido**
 *     (D8): apagado, esperan en «pendiente» y se leen cuando se encienda. No depende del freno
 *     del Drive. Se leen con lo mismo que el Drive (`leer-bytes.ts`), y el texto queda en el
 *     adjunto para el redactor.
 *  2. **Clasificar** (RF-14, RF-16 a RF-18, RF-63). Los correos que llegan —no los salientes ni
 *     el historial— de un buzón **con obra**: uno sin obra espera a que la gerencia lo asocie.
 *     La lista fija y el filtro sin IA siempre; la IA, solo con el freno del correo encendido
 *     (`clasificar.ts`). Va después de leer los adjuntos, para que la IA vea sus nombres.
 *     Un correo se toma con `clasificando_desde`, y uno tomado hace más de 10 minutos se retoma.
 *  3. **Redactar** (RF-21 a RF-32, RF-65), en dos partes: (a) abrir en la cola un borrador por
 *     cada correo a responder que no tiene, reemplazando el anterior del hilo; (b) redactar lo
 *     que está en la cola, que también trae los pedidos a mano y los reintentos. La (a) no gasta
 *     y corre siempre; la (b), solo con el freno del correo encendido. Ver cada una abajo.
 *
 * ── Tomar un adjunto, y las fallas ──
 *
 * Como en el Drive: se marca `leyendo` con un `update … where` sobre el estado que se vio, para
 * que dos pulsos no lean el mismo; una lectura de más de 10 minutos se da por cortada y se
 * retoma, y cuenta como un intento. Una falla pasajera vuelve a «pendiente» hasta el tercer
 * intento y una definitiva queda «No se pudo leer» de una vez; lo decide `despuesDeUnaFalla`.
 * Los tokens se suman: lo de un intento anterior también se pagó.
 *
 * Solo servidor.
 */
import { and, asc, eq, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import { correoAdjuntos, correoBorradores, correoBuzones, correoHilos, correoListaFija, correoMensajes, media, obras } from '@/db/servidor/esquema';
import { leerBytes, SIN_GASTO } from '@/features/drive/servidor/leer-bytes';
import type { Tokens } from '@/features/drive/servidor/leer-con-ia';
import { leer } from '@/features/media/servidor/almacen';

import { clasificarConIa } from './clasificar';
import { redactarBorrador, type TokensDelBorrador } from './redactar';
import { clienteDeIa } from '@/features/servidor/ia';
import { clasificacionSinIa, despuesDeFallarLaRedaccion, motivoSinIaDelCorreo, type PatronDeListaFija } from '@/shared/rules/correo';
import { fechaDeJornada } from '@/shared/rules/jornada';
import {
  claseDeArchivoDelDrive,
  CORTADA_DESPUES_DE_MS,
  despuesDeUnaFalla,
  lecturaCortada,
  MOTIVO_SIN_TEXTO,
  quedaTiempoEnElPulso,
  seLeeSinIa,
} from '@/shared/rules/drive';

/** Adjuntos que mira cada pulso. Lo que de verdad lo limita es el tope de tiempo. */
const ADJUNTOS_POR_PULSO = 50;

export interface ResultadoDelPulsoDelCorreo {
  adjuntos: {
    leidos: number;
    fallidos: number;
    /** Los que fallaron de forma pasajera y volvieron a la cola. */
    reintentos: number;
    /** Los PDF y las imágenes que esperan porque la IA del correo está apagada (RF-66). */
    esperanIa: number;
  };
  clasificacion: {
    /** A responder: por la lista fija, o porque la IA dijo que sí. */
    responder: number;
    /** De esos, los de la lista fija, sin IA (RF-18). */
    porListaFija: number;
    /** «Sin respuesta necesaria», por el filtro sin IA o por la IA (RF-17). */
    sinRespuesta: number;
    /** Los que decidió la IA. */
    conIa: number;
    /** Los que esperan porque la IA del correo está apagada (RF-63). */
    esperanIa: number;
    /** Los que la IA no pudo clasificar por una causa pasajera: van en el siguiente pulso. */
    reintentos: number;
  };
  redaccion: {
    redactados: number;
    fallidos: number;
    /** Los que fallaron de forma pasajera y volvieron a la cola (RF-31). */
    reintentos: number;
    /** Los borradores anteriores que un correo nuevo del hilo dejó «reemplazados» (RF-30, RF-65). */
    reemplazados: number;
    /** Los correos a responder que esperan porque la IA del correo está apagada (RF-63). */
    esperanIa: number;
  };
  /** Por qué no se usó la IA, si el freno está puesto o falta la llave. */
  sinIa?: string;
}

/** Lo gastado, sumado a lo que ya tenía el adjunto. */
function sumarGasto(gasto: Tokens) {
  return {
    tokensEntrada: sql`${correoAdjuntos.tokensEntrada} + ${gasto.tokensEntrada}`,
    tokensSalida: sql`${correoAdjuntos.tokensSalida} + ${gasto.tokensSalida}`,
  };
}

async function anotarFalla(id: string, intentos: number, motivo: string, pasajera: boolean, gasto: Tokens) {
  const siguiente = despuesDeUnaFalla(intentos, pasajera);
  await baseServidor()
    .update(correoAdjuntos)
    .set({ estado: siguiente.estado, intentos: siguiente.intentos, motivo, leyendoDesde: null, ...sumarGasto(gasto) })
    .where(eq(correoAdjuntos.id, id));
  return siguiente.estado === 'pendiente' ? ('reintento' as const) : ('fallido' as const);
}

/** Paso 1: los adjuntos con copia que esperan lectura, y los que se cortaron. */
async function leerAdjuntos(inicio: number, sinIa: string | null, cuenta: ResultadoDelPulsoDelCorreo) {
  const db = baseServidor();
  const hace10Minutos = sql`now() - make_interval(secs => ${CORTADA_DESPUES_DE_MS / 1000})`;
  const cortado = and(
    eq(correoAdjuntos.estado, 'leyendo'),
    or(isNull(correoAdjuntos.leyendoDesde), lt(correoAdjuntos.leyendoDesde, hace10Minutos)),
  );
  const candidatos = await db
    .select({
      id: correoAdjuntos.id,
      estado: correoAdjuntos.estado,
      intentos: correoAdjuntos.intentos,
      leyendoDesde: correoAdjuntos.leyendoDesde,
      nombre: correoAdjuntos.nombre,
      mime: correoAdjuntos.mime,
      clave: media.claveR2,
      mimeDeLaCopia: media.mime,
    })
    .from(correoAdjuntos)
    .innerJoin(media, eq(media.id, correoAdjuntos.mediaId))
    .where(and(isNotNull(media.claveR2), or(eq(correoAdjuntos.estado, 'pendiente'), cortado)))
    .orderBy(asc(correoAdjuntos.creadoEn))
    .limit(ADJUNTOS_POR_PULSO);

  for (const adjunto of candidatos) {
    if (!quedaTiempoEnElPulso(inicio, Date.now())) break;
    const clase = claseDeArchivoDelDrive(adjunto.mime, adjunto.nombre);
    // RF-66, D8: sin la IA del correo, los PDF y las imágenes esperan.
    if (sinIa && !seLeeSinIa(clase)) {
      cuenta.adjuntos.esperanIa++;
      continue;
    }

    let intentos = adjunto.intentos;
    if (adjunto.estado === 'leyendo') {
      if (!lecturaCortada(adjunto.leyendoDesde, Date.now())) continue;
      const siguiente = despuesDeUnaFalla(intentos, true);
      if (siguiente.estado === 'no_se_pudo') {
        const cerrados = await db
          .update(correoAdjuntos)
          .set({ estado: 'no_se_pudo', intentos: siguiente.intentos, motivo: 'la lectura se cortó varias veces', leyendoDesde: null })
          .where(and(eq(correoAdjuntos.id, adjunto.id), eq(correoAdjuntos.estado, 'leyendo')))
          .returning({ id: correoAdjuntos.id });
        if (cerrados.length > 0) cuenta.adjuntos.fallidos++;
        continue;
      }
      intentos = siguiente.intentos;
    }

    const tomado = await db
      .update(correoAdjuntos)
      .set({ estado: 'leyendo', leyendoDesde: sql`now()`, intentos })
      .where(and(eq(correoAdjuntos.id, adjunto.id), adjunto.estado === 'pendiente' ? eq(correoAdjuntos.estado, 'pendiente') : cortado))
      .returning({ id: correoAdjuntos.id });
    if (tomado.length === 0) continue; // Otro pulso lo tomó.

    try {
      const archivo = adjunto.clave ? await leer(adjunto.clave) : null;
      if (!archivo) throw new Error('la copia no está en el almacén');
      const lectura = await leerBytes(clase, archivo.contenido, adjunto.mimeDeLaCopia, adjunto.nombre);
      const gasto = { tokensEntrada: lectura.tokensEntrada, tokensSalida: lectura.tokensSalida };
      if ('motivo' in lectura) {
        const r = await anotarFalla(adjunto.id, intentos, lectura.motivo, lectura.pasajera ?? false, gasto);
        cuenta.adjuntos[r === 'reintento' ? 'reintentos' : 'fallidos']++;
        continue;
      }
      const texto = lectura.paginas
        .map((p) => p.texto.trim())
        .filter(Boolean)
        .join('\n\n');
      if (!texto) {
        await anotarFalla(adjunto.id, intentos, MOTIVO_SIN_TEXTO, false, gasto);
        cuenta.adjuntos.fallidos++;
        continue;
      }
      await db
        .update(correoAdjuntos)
        .set({ estado: 'leido', motivo: null, texto, leyendoDesde: null, ...sumarGasto(gasto) })
        .where(eq(correoAdjuntos.id, adjunto.id));
      cuenta.adjuntos.leidos++;
    } catch (fallo) {
      // Lo que no es del archivo (la red, el almacén) es pasajero.
      console.error('[correo] No se pudo leer el adjunto', adjunto.id, fallo);
      const motivo = `falla del servidor (${fallo instanceof Error ? fallo.message : 'desconocida'})`;
      const r = await anotarFalla(adjunto.id, intentos, motivo, true, SIN_GASTO);
      cuenta.adjuntos[r === 'reintento' ? 'reintentos' : 'fallidos']++;
    }
  }
}

/** Correos que mira cada pulso para clasificar. */
const CORREOS_POR_PULSO = 100;

/** Paso 2: clasificar lo que llegó a un buzón con obra (RF-14, RF-16 a RF-18, RF-63). */
async function clasificar(inicio: number, sinIa: string | null, cuenta: ResultadoDelPulsoDelCorreo) {
  const db = baseServidor();
  const hace10Minutos = sql`now() - make_interval(secs => ${CORTADA_DESPUES_DE_MS / 1000})`;
  const libre = or(isNull(correoMensajes.clasificandoDesde), lt(correoMensajes.clasificandoDesde, hace10Minutos));
  const candidatos = await db
    .select({
      id: correoMensajes.id,
      de: correoMensajes.de,
      asunto: correoMensajes.asunto,
      texto: correoMensajes.texto,
      encabezados: correoMensajes.encabezados,
      etiquetas: correoMensajes.etiquetas,
      buzon: correoBuzones.id,
      obraId: correoBuzones.obraId,
    })
    .from(correoMensajes)
    .innerJoin(correoHilos, eq(correoHilos.id, correoMensajes.hiloId))
    .innerJoin(correoBuzones, eq(correoBuzones.id, correoHilos.buzonId))
    .where(
      and(
        eq(correoMensajes.clasificacion, 'pendiente'),
        eq(correoMensajes.saliente, false),
        eq(correoMensajes.historial, false),
        isNotNull(correoBuzones.obraId),
        libre,
      ),
    )
    .orderBy(asc(correoMensajes.fecha))
    .limit(CORREOS_POR_PULSO);
  if (candidatos.length === 0) return;

  // La lista fija de cada obra, una sola vez por pulso.
  const obras = [...new Set(candidatos.map((c) => c.obraId!))];
  const listas = new Map<string, PatronDeListaFija[]>(obras.map((o) => [o, []]));
  for (const fila of await db
    .select({ obraId: correoListaFija.obraId, patron: correoListaFija.patron, eliminadoEn: correoListaFija.eliminadoEn })
    .from(correoListaFija)
    .where(and(inArray(correoListaFija.obraId, obras), isNull(correoListaFija.eliminadoEn)))) {
    listas.get(fila.obraId)!.push(fila);
  }

  for (const correo of candidatos) {
    if (!quedaTiempoEnElPulso(inicio, Date.now())) break;
    const sinIaLaDecision = clasificacionSinIa(correo, correo.buzon, listas.get(correo.obraId!) ?? []);
    if (sinIaLaDecision.tipo === 'a_la_ia' && sinIa) {
      cuenta.clasificacion.esperanIa++;
      continue;
    }

    const tomado = await db
      .update(correoMensajes)
      .set({ clasificandoDesde: sql`now()` })
      .where(and(eq(correoMensajes.id, correo.id), eq(correoMensajes.clasificacion, 'pendiente'), libre))
      .returning({ id: correoMensajes.id });
    if (tomado.length === 0) continue; // Otro pulso lo tomó.

    let decision: { responder: boolean; motivo: string; porListaFija: boolean; tokensEntrada: number; tokensSalida: number };
    if (sinIaLaDecision.tipo === 'a_la_ia') {
      const adjuntos = await db
        .select({ nombre: correoAdjuntos.nombre })
        .from(correoAdjuntos)
        .where(eq(correoAdjuntos.mensajeId, correo.id));
      const ia = await clasificarConIa({ ...correo, adjuntos: adjuntos.map((a) => a.nombre) });
      if ('pasajera' in ia) {
        console.error('[correo] No se pudo clasificar el correo', correo.id, ia.motivo);
        await db.update(correoMensajes).set({ clasificandoDesde: null }).where(eq(correoMensajes.id, correo.id));
        cuenta.clasificacion.reintentos++;
        continue;
      }
      decision = { responder: ia.necesitaRespuesta, motivo: ia.motivo, porListaFija: false, tokensEntrada: ia.tokensEntrada, tokensSalida: ia.tokensSalida };
      cuenta.clasificacion.conIa++;
    } else {
      decision = {
        responder: sinIaLaDecision.tipo === 'responder',
        motivo: sinIaLaDecision.motivo,
        porListaFija: sinIaLaDecision.tipo === 'responder',
        ...SIN_GASTO,
      };
    }

    await db
      .update(correoMensajes)
      .set({
        clasificacion: decision.responder ? 'responder' : 'sin_respuesta',
        motivoClasificacion: decision.motivo,
        porListaFija: decision.porListaFija,
        clasificandoDesde: null,
        tokensEntrada: sql`${correoMensajes.tokensEntrada} + ${decision.tokensEntrada}`,
        tokensSalida: sql`${correoMensajes.tokensSalida} + ${decision.tokensSalida}`,
      })
      .where(and(eq(correoMensajes.id, correo.id), eq(correoMensajes.clasificacion, 'pendiente')));
    if (decision.responder) cuenta.clasificacion.responder++;
    else cuenta.clasificacion.sinRespuesta++;
    if (decision.porListaFija) cuenta.clasificacion.porListaFija++;
  }
}

/** Correos que mira cada pulso para redactar: cada borrador cuesta consultas y tarda. */
const BORRADORES_POR_PULSO = 20;

/** Lo que se guarda del gasto: la entrada con lo de la caché (es un tope, no el precio exacto). */
function gastoDelBorrador(t: TokensDelBorrador) {
  return {
    tokensEntrada: sql`${correoBorradores.tokensEntrada} + ${t.entrada + t.cacheLeida + t.cacheEscrita}`,
    tokensSalida: sql`${correoBorradores.tokensSalida} + ${t.salida}`,
  };
}

/**
 * Paso 3a: abre un borrador, en la cola, por cada correo a responder que todavía no tiene. Solo
 * el último correo recibido de cada hilo: un hilo largo se responde en su último correo. Si el
 * hilo ya tenía un borrador `listo` o `no_se_pudo` de un correo anterior, ese pasa a
 * `reemplazado` **antes** de abrir el nuevo (RF-30, RF-65): se conserva con sus correcciones, y la
 * bandeja muestra el vigente. No toca uno aprobado, descartado o respondido fuera de Kontrola:
 * esos ya tienen su suerte. Esto no gasta IA, así que corre también con el freno puesto.
 */
async function abrirBorradores(cuenta: ResultadoDelPulsoDelCorreo) {
  const db = baseServidor();
  const filas = await db.execute<{ id: string; hilo_id: string }>(sql`
    select m.id, m.hilo_id
    from correo_mensajes m
    join correo_hilos h on h.id = m.hilo_id
    join correo_buzones bz on bz.id = h.buzon_id
    where bz.obra_id is not null and m.clasificacion = 'responder' and not m.saliente and not m.historial
      and not exists (select 1 from correo_borradores b where b.responde_a = m.id)
      and not exists (
        select 1 from correo_mensajes m2
        where m2.hilo_id = m.hilo_id and not m2.saliente and not m2.historial and m2.fecha > m.fecha
      )
    order by m.fecha
    limit ${BORRADORES_POR_PULSO * 5}
  `);
  for (const correo of filas.rows) {
    const reemplazados = await db
      .update(correoBorradores)
      .set({ estado: 'reemplazado', redactandoDesde: null })
      .where(and(eq(correoBorradores.hiloId, correo.hilo_id), inArray(correoBorradores.estado, ['listo', 'no_se_pudo'])))
      .returning({ id: correoBorradores.id });
    cuenta.redaccion.reemplazados += reemplazados.length;
    // En la cola (`redactando` sin `redactando_desde`), solo si el correo sigue sin borrador.
    await db.execute(sql`
      insert into correo_borradores (id, hilo_id, responde_a, estado)
      select ${uuidv7()}, ${correo.hilo_id}, ${correo.id}, 'redactando'
      where not exists (select 1 from correo_borradores b where b.responde_a = ${correo.id})
    `);
  }
}

/**
 * Paso 3b: redacta lo que está en la cola (RF-21 a RF-32): los borradores `redactando` que nadie
 * tiene tomado —los que abrió el paso 3a, los pedidos a mano (RF-21, RF-32) y los que volvieron
 * a la cola tras una falla pasajera (RF-31)— y los tomados hace más de 10 minutos, que se dan
 * por cortados y cuentan como un intento. Solo con el freno del correo encendido.
 *
 * Cada uno se toma con un `update … where` sobre lo que se vio, para que dos pulsos no redacten
 * el mismo. Pasa a `listo` **solo si sigue `redactando`**: si mientras tanto alguien respondió
 * desde Gmail, la entrada ya lo dejó «Respondido fuera de Kontrola» (T10) y eso no se pisa; el
 * texto y el gasto se guardan igual. Una falla vuelve a la cola o queda «No se pudo redactar»
 * según `despuesDeFallarLaRedaccion`. La lista se lee una vez al empezar: lo que vuelve a la cola
 * en este pulso espera al siguiente, y una falla pasajera no gasta los tres intentos de golpe.
 */
async function redactarLaCola(inicio: number, sinIa: string | null, cuenta: ResultadoDelPulsoDelCorreo) {
  const db = baseServidor();
  const hace10Minutos = sql`now() - make_interval(secs => ${CORTADA_DESPUES_DE_MS / 1000})`;
  const libre = or(isNull(correoBorradores.redactandoDesde), lt(correoBorradores.redactandoDesde, hace10Minutos));
  const cola = await db
    .select({
      id: correoBorradores.id,
      hiloId: correoBorradores.hiloId,
      intentos: correoBorradores.intentos,
      redactandoDesde: correoBorradores.redactandoDesde,
      buzon: correoBuzones.id,
      obraId: obras.id,
      codigo: obras.codigo,
      nombre: obras.nombre,
    })
    .from(correoBorradores)
    .innerJoin(correoHilos, eq(correoHilos.id, correoBorradores.hiloId))
    .innerJoin(correoBuzones, eq(correoBuzones.id, correoHilos.buzonId))
    .innerJoin(obras, eq(obras.id, correoBuzones.obraId))
    .where(and(eq(correoBorradores.estado, 'redactando'), libre))
    .orderBy(asc(correoBorradores.creadoEn))
    .limit(BORRADORES_POR_PULSO);
  if (sinIa) {
    cuenta.redaccion.esperanIa += cola.length;
    return;
  }

  for (const borrador of cola) {
    if (!quedaTiempoEnElPulso(inicio, Date.now())) break;

    // Uno cortado cuenta como un intento pasajero: si ya era el último, se cierra sin redactar.
    let intentos = borrador.intentos;
    if (borrador.redactandoDesde !== null) {
      const siguiente = despuesDeFallarLaRedaccion(intentos, true);
      if (siguiente.estado === 'no_se_pudo') {
        const cerrados = await db
          .update(correoBorradores)
          .set({ estado: 'no_se_pudo', intentos: siguiente.intentos, motivo: 'la redacción se cortó varias veces', redactandoDesde: null })
          .where(and(eq(correoBorradores.id, borrador.id), eq(correoBorradores.estado, 'redactando'), libre))
          .returning({ id: correoBorradores.id });
        if (cerrados.length > 0) cuenta.redaccion.fallidos++;
        continue;
      }
      intentos = siguiente.intentos;
    }

    const tomado = await db
      .update(correoBorradores)
      .set({ redactandoDesde: sql`now()`, intentos })
      .where(and(eq(correoBorradores.id, borrador.id), eq(correoBorradores.estado, 'redactando'), libre))
      .returning({ id: correoBorradores.id });
    if (tomado.length === 0) continue; // Otro pulso lo tomó.

    const [hilo, adjuntos] = await Promise.all([
      db
        .select({
          de: correoMensajes.de,
          para: correoMensajes.para,
          copia: correoMensajes.copia,
          fecha: correoMensajes.fecha,
          asunto: correoMensajes.asunto,
          texto: correoMensajes.texto,
          saliente: correoMensajes.saliente,
        })
        .from(correoMensajes)
        .where(eq(correoMensajes.hiloId, borrador.hiloId))
        .orderBy(asc(correoMensajes.fecha)),
      db
        .select({ nombre: correoAdjuntos.nombre, mediaId: correoAdjuntos.mediaId, texto: correoAdjuntos.texto })
        .from(correoAdjuntos)
        .innerJoin(correoMensajes, eq(correoMensajes.id, correoAdjuntos.mensajeId))
        .where(eq(correoMensajes.hiloId, borrador.hiloId))
        .orderBy(asc(correoMensajes.fecha)),
    ]);

    let r: Awaited<ReturnType<typeof redactarBorrador>>;
    try {
      r = await redactarBorrador({
        obra: { id: borrador.obraId, codigo: borrador.codigo, nombre: borrador.nombre },
        buzon: borrador.buzon,
        hilo,
        adjuntos,
        hoy: fechaDeJornada(),
      });
    } catch (fallo) {
      // Lo que no es de la IA (la base, una consulta que revienta) es pasajero.
      r = {
        ok: false,
        error: `falla del servidor (${fallo instanceof Error ? fallo.message : 'desconocida'})`,
        pasajera: true,
        tokens: { entrada: 0, salida: 0, cacheLeida: 0, cacheEscrita: 0 },
      };
    }

    if (!r.ok) {
      console.error('[correo] No se pudo redactar el borrador', borrador.id, r.error);
      const siguiente = despuesDeFallarLaRedaccion(intentos, r.pasajera);
      await db
        .update(correoBorradores)
        .set({ estado: siguiente.estado, intentos: siguiente.intentos, motivo: r.error, redactandoDesde: null, ...gastoDelBorrador(r.tokens) })
        .where(and(eq(correoBorradores.id, borrador.id), eq(correoBorradores.estado, 'redactando')));
      cuenta.redaccion[siguiente.estado === 'redactando' ? 'reintentos' : 'fallidos']++;
      continue;
    }

    const contenido = {
      textoPropuesto: r.entrega.texto,
      texto: r.entrega.texto,
      fuentes: r.fuentes,
      faltantes: r.entrega.faltantes,
      advertencias: r.entrega.advertencias,
      motivo: null,
      redactandoDesde: null,
      ...gastoDelBorrador(r.tokens),
    };
    const listos = await db
      .update(correoBorradores)
      .set({ estado: 'listo', ...contenido })
      .where(and(eq(correoBorradores.id, borrador.id), eq(correoBorradores.estado, 'redactando')))
      .returning({ id: correoBorradores.id });
    // Si ya no estaba `redactando` (se respondió desde Gmail), se guarda lo escrito y lo gastado,
    // sin tocar su estado.
    if (listos.length === 0) await db.update(correoBorradores).set(contenido).where(eq(correoBorradores.id, borrador.id));
    else cuenta.redaccion.redactados++;
  }
}

/** El pulso: leer los adjuntos, clasificar y redactar, durante unos 4 minutos. */
export async function pulsoDelCorreo(): Promise<ResultadoDelPulsoDelCorreo> {
  const inicio = Date.now();
  const sinIa = motivoSinIaDelCorreo({ CORREO_REDACCION_ACTIVA: process.env.CORREO_REDACCION_ACTIVA }, clienteDeIa() !== null);
  const cuenta: ResultadoDelPulsoDelCorreo = {
    adjuntos: { leidos: 0, fallidos: 0, reintentos: 0, esperanIa: 0 },
    clasificacion: { responder: 0, porListaFija: 0, sinRespuesta: 0, conIa: 0, esperanIa: 0, reintentos: 0 },
    redaccion: { redactados: 0, fallidos: 0, reintentos: 0, reemplazados: 0, esperanIa: 0 },
  };
  await leerAdjuntos(inicio, sinIa, cuenta);
  await clasificar(inicio, sinIa, cuenta);
  await abrirBorradores(cuenta);
  await redactarLaCola(inicio, sinIa, cuenta);
  return { ...cuenta, ...(sinIa ? { sinIa } : {}) };
}
