/**
 * Decidir qué es un segundo reporte (spec 061, RF-8 a RF-25). **Solo servidor.**
 *
 * ── Ver antes de aplicar ──
 *
 * Una decisión cambia el día entero de una vez, y una corrección reemplaza lo que ya estaba. Por eso
 * quien decide ve primero, renglón por renglón, qué entraría, qué reemplazaría y qué quedaría por
 * revisar (RF-22). `prepararDecision` (`mezclar-segundo.ts`) hace esa cuenta, y es la misma que usa la
 * escritura.
 *
 * Cada renglón pasa por las validaciones del mensaje que llega (RF-23): una máquina cuya lectura
 * retrocede se anuncia por revisar, no como si fuera a entrar. La vista no crea a nadie ni escribe.
 *
 * ── Aparte de `segundo-reporte.ts` ──
 *
 * Ese lo usa el proceso de cada mensaje; este usa piezas de ese proceso. Juntos se importarían en
 * círculo.
 */
import { and, eq, isNull, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { bitacoraFotos, obras, whatsappGrupos, whatsappMensajes } from '@/db/servidor/esquema';
import type { RenglonDeLaVista, SegundoResuelto, VistaDeSegundo } from '@/features/panel/contratos';
import { filtroDeObraEstricto } from '@/features/servidor/alcance';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { errorDePeticion, noEncontrado } from '@/features/servidor/respuestas';
import { lecturaDelApartadoDeObra, type NombresDeLaObra } from '@/shared/rules/apartados-de-obra';
import { diaCorto, fechaDeJornada } from '@/shared/rules/jornada';
import { alcanza } from '@/shared/rules/permisos';
import {
  cuantosDeCada,
  motivoDelSegundo,
  reparoDelOtroDia,
  type AccionDeLaVista,
  type DecisionDePersona,
  type DecisionDeSegundo,
  type LoQueHay,
  type RenglonDecidido,
} from '@/shared/rules/segundo-reporte';
import type { ReporteDelDia } from '@/shared/rules/whatsapp';
import { todoPorRevisar } from '@/shared/rules/whatsapp-automatico';

import { anotarFalloDelProceso, procesarMensaje, type ResultadoGuardado } from './automatico';
import { catalogosDeLaObra } from './catalogos';
import { bitacoraDelDia, sinLoNoCreado } from './dias';
import { sincronizarFotosDelDia } from './fotos-del-dia';
import { leerDeLaIa, prepararDecision } from './mezclar-segundo';
import { obraDelMensaje } from './obra';
import { buscarElPrimero } from './segundo-reporte';

/** El mensaje, solo si su obra está al alcance de la sesión. */
async function leerSegundo(sesion: PersonaEnSesion, id: string) {
  const [fila] = await baseServidor()
    .select({
      id: whatsappMensajes.id,
      estado: whatsappMensajes.estado,
      version: whatsappMensajes.version,
      categoria: whatsappMensajes.categoria,
      enviadoEn: whatsappMensajes.enviadoEn,
      autorNombre: whatsappMensajes.autorNombre,
      propuestaIa: whatsappMensajes.propuestaIa,
      parteId: whatsappMensajes.parteId,
      segundoDe: whatsappMensajes.segundoDe,
      decisionesDeSegundo: whatsappMensajes.decisionesDeSegundo,
      fecha: whatsappMensajes.fechaHecho,
      obraId: obras.id,
      canteraActiva: obras.canteraActivo,
      almacenActivo: obras.almacenActivo,
    })
    .from(whatsappMensajes)
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .innerJoin(obras, sql`${obras.id} = ${obraDelMensaje}`)
    .where(and(eq(whatsappMensajes.id, id), filtroDeObraEstricto(sesion, obraDelMensaje)))
    .limit(1);
  return fila ?? null;
}

type Segundo = NonNullable<Awaited<ReturnType<typeof leerSegundo>>>;

/**
 * Un segundo reporte que esta persona puede decidir ahora, o la respuesta que dice por qué no. La puede
 * decidir quien identifica los renglones de esa obra (RF-8).
 */
export async function segundoPorDecidir(
  sesion: PersonaEnSesion,
  id: string,
): Promise<{ mensaje: Segundo; fecha: string } | Response> {
  const mensaje = await leerSegundo(sesion, id);
  if (!mensaje) return noEncontrado('ese reporte');
  if (!alcanza(sesion.rol, 'whatsapp', 'aprobar')) {
    return errorDePeticion('No tiene permiso para decidir sobre este reporte.', 403);
  }
  if (mensaje.estado === 'pendiente') {
    return errorDePeticion('Este mensaje se está volviendo a leer. Inténtelo de nuevo en unos 15 minutos.', 409);
  }
  if (!mensaje.segundoDe || !mensaje.fecha) {
    return errorDePeticion('Ya se decidió qué hacer con este reporte. Vuelva a abrir la bitácora.', 409);
  }
  if ((await bitacoraDelDia(mensaje.obraId, mensaje.fecha))?.cerradoEn) {
    return errorDePeticion(
      `La bitácora del ${diaCorto(mensaje.fecha)} está cerrada: para decidir sobre este reporte, anúlela primero.`,
      409,
    );
  }
  return { mensaje, fecha: mensaje.fecha };
}

/** Los datos de un renglón del reporte o de lo que hay en el día. */
function datosDe(de: ReporteDelDia | LoQueHay, seccion: RenglonDecidido['seccion'], cual: number | string | null) {
  if (seccion === 'notas') return { notas: de.notas };
  const filas = (de[seccion] ?? []) as readonly { id?: string }[];
  const fila = typeof cual === 'number' ? filas[cual] : filas.find((f) => f.id === cual);
  return fila ? (sinLoNoCreado(fila) as Record<string, unknown>) : null;
}

/**
 * Lo que pasaría con cada renglón de un segundo reporte si se toma esa decisión (RF-22). No escribe nada.
 *
 * 404 si su obra no está al alcance; 400 si falta el día o no vale; 409 si ya se decidió, si cerraron la
 * bitácora o si el primer reporte todavía no está en ella.
 */
export async function verDecision(
  sesion: PersonaEnSesion,
  id: string,
  pedido: { decision: DecisionDePersona; dia: string | null },
): Promise<VistaDeSegundo | Response> {
  const segundo = await segundoPorDecidir(sesion, id);
  if (segundo instanceof Response) return segundo;
  const { mensaje, fecha } = segundo;
  const { obraId } = mensaje;
  const { decision } = pedido;

  const reparo = decision === 'otro_dia' ? reparoDelOtroDia(pedido.dia, fecha, fechaDeJornada()) : null;
  if (reparo) return errorDePeticion(reparo, 400);
  const dia = decision === 'otro_dia' ? pedido.dia! : fecha;
  if (decision === 'corrige' || decision === 'complementa') {
    const espera = await primeroSinEntrar(mensaje.segundoDe!);
    if (espera) return espera;
  }

  const catalogos = await catalogosDeLaObra(obraId, [fechaDeJornada(mensaje.enviadoEn.getTime()), dia]);
  const nombres: NombresDeLaObra = {
    equipo: (x) => catalogos.opciones.equipos.find((e) => e.id === x)?.nombre,
    persona: (x) => catalogos.opciones.personas.find((p) => p.id === x)?.nombreCompleto,
  };
  const vista = (renglones: RenglonDeLaVista[]): VistaDeSegundo => ({ decision, dia, version: mensaje.version, renglones });
  const todos = (accion: AccionDeLaVista, motivo: string | null) =>
    vista(
      todoPorRevisar(leerDeLaIa(mensaje, dia, catalogos), '', '').map((r) => ({
        seccion: r.seccion,
        renglon: r.renglon ?? 0,
        ...lecturaDelApartadoDeObra(r.seccion, r.datos as Record<string, unknown> | null, nombres),
        accion,
        sobre: null,
        motivo,
      })),
    );

  if (decision === 'descarta') return todos('descarta', null);
  if (decision === 'otro_dia') {
    const parte = await bitacoraDelDia(obraId, dia);
    const es = await buscarElPrimero(mensaje, { obraId, fecha: dia, parteId: parte?.id ?? null }, catalogos.catalogos);
    if (es?.tipo === 'identico') return todos('omite', null);
    // Cerrado va al anexo, tenga o no otro reporte (RF-13).
    if (parte?.cerradoEn) return todos('anexo', null);
    if (es) return todos('por_revisar', motivoDelSegundo(dia));
  }

  const { reporte, hay, renglones } = await prepararDecision(mensaje, dia, decision, catalogos, false);
  const leer = (seccion: string, datos: Record<string, unknown> | null) => lecturaDelApartadoDeObra(seccion, datos, nombres);
  return vista(
    renglones.map((r) => ({
      seccion: r.seccion,
      renglon: r.renglon,
      ...leer(r.seccion, datosDe(reporte, r.seccion, r.renglon)),
      accion: r.accion,
      sobre: r.sobre === null ? null : leer(r.seccion, datosDe(hay, r.seccion, r.sobre)),
      motivo: r.motivo,
    })),
  );
}

/**
 * Aplica la decisión de una persona (RF-9 a RF-25). Los reparos son los de la vista previa,
 * más un 409 si el reporte cambió desde que la vio.
 *
 * La decisión, con quién y cuándo, y lo que pasa con sus renglones van en **una sola sentencia**, porque no
 * hay transacciones: a medias, el reporte quedaría decidido con sus renglones sueltos por revisar, y
 * alguien podría confirmarlos uno por uno.
 *
 *  · `descarta`: sus renglones quedan descartados con el motivo, y el mensaje sigue en el historial.
 *  · en las demás, el mensaje vuelve a `pendiente` y se procesa aquí mismo: con `otro_dia`, como si acabara
 *    de llegar con ese día; con `corrige` y `complementa`, mezclado con lo que su día tiene
 *    (`mezclarSegundo`). Si eso falla, la decisión ya está tomada y lo retoma el pulso.
 */
export async function aplicarDecision(
  sesion: PersonaEnSesion,
  id: string,
  pedido: { decision: DecisionDePersona; version: number; dia?: string | null; motivo?: string | null },
): Promise<SegundoResuelto | Response> {
  const vista = await verDecision(sesion, id, { decision: pedido.decision, dia: pedido.dia ?? null });
  if (vista instanceof Response) return vista;
  const cambio = () => errorDePeticion('Este reporte cambió mientras lo revisaba. Vuelva a abrir la bitácora.', 409);
  if (vista.version !== pedido.version) return cambio();
  const { decision, dia } = vista;
  const descarta = decision === 'descarta';

  const nueva: Omit<DecisionDeSegundo, 'primero'> = {
    decision,
    por: sesion.id,
    en: new Date().toISOString(),
    ...(descarta ? { motivo: pedido.motivo! } : decision === 'otro_dia' ? { dia } : {}),
  };
  const { rows } = await baseServidor().execute(sql`
    with decidido as (
      update whatsapp_mensajes m
      set segundo_de = null,
          decisiones_de_segundo = coalesce(m.decisiones_de_segundo, '[]'::jsonb)
            || jsonb_build_array(${JSON.stringify(nueva)}::jsonb || jsonb_build_object('primero', m.segundo_de)),
          ${descarta ? sql`` : sql`estado = 'pendiente', procesado_en = null, intentos = 0, error_proceso = null, propuesta = null, resultado = null,`}
          version = m.version + 1
      where m.id = ${id} and m.version = ${pedido.version} and m.estado = 'guardado' and m.segundo_de is not null
        and not exists (
          select 1 from partes_de_obra p
          where p.obra_id = m.obra_decidida_id and p.fecha = m.fecha_hecho and p.anulado_en is null and p.cerrado_en is not null
        )
      returning m.id, m.obra_decidida_id as obra_id, m.fecha_hecho::text as fecha
    ), renglones as (
      update whatsapp_excepciones
      set ${descarta
        ? sql`estado = 'descartada', resuelta_por = ${sesion.id}, motivo_descarte = ${pedido.motivo}`
        : sql`estado = 'guardada', resuelta_por = null`}, resuelta_en = now()
      where mensaje_id in (select id from decidido) and en_bitacora and estado = 'pendiente'
    )
    select obra_id, fecha from decidido`);
  const [antes] = rows as { obra_id: string; fecha: string }[];
  if (!antes) return cambio();

  let renglones: SegundoResuelto['renglones'] = cuantosDeCada(vista.renglones);
  let enProceso = false;
  if (!descarta) {
    try {
      const hecho = await procesarMensaje(id);
      // Lo que de verdad se hizo: el día pudo cambiar desde la vista previa.
      if (hecho.estado === 'guardado') renglones = (hecho.resultado as ResultadoGuardado).renglones ?? renglones;
      if (decision === 'otro_dia') await pasarLasFotos(id, antes.obra_id, { de: antes.fecha, a: dia }, sesion);
    } catch (fallo) {
      console.error(`No se pudo aplicar la decisión sobre el reporte ${id}`, fallo);
      await anotarFalloDelProceso(id, fallo);
      enProceso = true;
    }
  }
  return { decision, dia, renglones, enProceso };
}

/**
 * Las fotos del reporte se van con él: se quitan del día en que estaban, con su motivo, y entran al
 * nuevo. Las del día anterior siguen en su lista de quitadas, como cualquiera que quita una persona.
 */
async function pasarLasFotos(mensajeId: string, obraId: string, dias: { de: string; a: string }, sesion: PersonaEnSesion) {
  const parte = await bitacoraDelDia(obraId, dias.de);
  if (parte && !parte.cerradoEn) {
    await baseServidor()
      .update(bitacoraFotos)
      .set({
        quitadaEn: new Date(),
        quitadaPor: sesion.id,
        motivoQuitada: `Su reporte se pasó a la bitácora del ${diaCorto(dias.a)}.`,
      })
      .where(
        and(eq(bitacoraFotos.parteId, parte.id), eq(bitacoraFotos.mensajeId, mensajeId), isNull(bitacoraFotos.quitadaEn)),
      );
  }
  await sincronizarFotosDelDia(obraId, dias.a);
}

/**
 * El primer reporte que todavía espera a su bitácora no deja corregirlo ni complementarlo: el día se vería
 * vacío, todo el segundo entraría, y al llegar el primero reemplazaría la corrección.
 */
async function primeroSinEntrar(primeroId: string): Promise<Response | null> {
  const [primero] = await baseServidor()
    .select({ estado: whatsappMensajes.estado })
    .from(whatsappMensajes)
    .where(eq(whatsappMensajes.id, primeroId))
    .limit(1);
  if (primero?.estado !== 'en_espera' && primero?.estado !== 'pendiente') return null;
  return errorDePeticion(
    'El primer reporte de ese día todavía no está en la bitácora. Espere a que entre, o use «Guardar con lo que hay» en Reportes de WhatsApp.',
    409,
  );
}
