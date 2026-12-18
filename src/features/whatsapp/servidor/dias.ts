/**
 * La bitácora de cada día, armada desde WhatsApp (spec 024, RF-5, RF-43 a RF-57).
 * **Solo servidor.**
 *
 * ── En espera hasta que llega todo ──
 *
 * Lo que va a la bitácora (reporte diario, personal, control de calidad, notas) no
 * se guarda al llegar: queda `en_espera` en su obra y su día (RF-5). Cada mensaje que
 * llega avisa al día (`actualizarDia`), y cuando ya están todos los reportes que la
 * obra espera, la bitácora se arma sola (RF-43) y queda **abierta** (RF-45). Lo que
 * llega después a un día armado entra en ese momento (RF-50). A un día cerrado no
 * entra: va a «No se pudo guardar» con el camino de anular y abrir otra (RF-51).
 *
 * ── Llevar un mensaje ──
 *
 * Es lo mismo que aprobarlo desde la bandeja, con el usuario de sistema: crear lo que
 * falte (personas de la sección de personal y operadores, volquetas con placa —RF-22,
 * RF-30—), dejar sin confirmar en la bitácora los renglones incompletos (060/RF-1), y escribir el
 * resto con `guardarEnBitacora`, que junta los reportes del mismo día con las reglas de la 021
 * (RF-44) y no duplica lo que ya llevó (RF-54). Las fotos van a la sección «Fotografía
 * del día» por `sincronizarFotosDelDia` (spec 027): ya no se copia la primera del reporte
 * diario como foto principal (cambio del 2026-10-14, RF-40). Los viajes del reporte ya se
 * guardaron al llegar
 * (RF-52): aquí no se tocan.
 *
 * ── Esperar los archivos ──
 *
 * La integración manda el mensaje y después sus bytes. Un reporte que se guarda en ese
 * hueco queda sin foto del día (el 9-oct). Por eso un mensaje cuya imagen o documento
 * —o la de lo que ya lo complementa— no ha llegado se queda en espera hasta 30 minutos
 * (026/RF-46, RF-47); lo retoma la llegada del archivo (`archivoRecibido`) o el pulso.
 */
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import {
  obras,
  partesDeObra,
  whatsappDias,
  whatsappGrupos,
  whatsappMensajes,
  whatsappReportesEsperados,
} from '@/db/servidor/esquema';
import { lecturasAnteriores } from '@/features/bitacoras/servidor/lecturas';
import { reporteCorregido } from '@/features/panel/contratos';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { motivoDelSegundo } from '@/shared/rules/segundo-reporte';
import {
  candidatosDeVehiculo,
  equiposTomados,
  reconocerMaquina,
  faltasDelReporte,
  type ReporteDelDia,
} from '@/shared/rules/whatsapp';
import {
  completarIniciales,
  conCandidatosDeMaquina,
  decisionDePersona,
  diaCompleto,
  diaPorVenir,
  esperaArchivo,
  loReconocidoDeObra,
  placaDeLaMaquina,
  placaRegistrable,
  renglonesGuardados,
  separarRenglones,
  soloLasSecciones,
  todoPorRevisar,
  type RenglonApartado,
  type ReporteEsperado,
} from '@/shared/rules/whatsapp-automatico';

import { ACTOR_SISTEMA, type Actor } from './actor';
import { abrirBitacora, guardarEnBitacora, marcarMensaje } from './aprobacion';
import { aNoSePudoGuardar, apartar, MOTIVO_DEL_ANEXO, retirarLosReconocidos } from './apartados';
import { catalogosDeLaObra, equiposDeOtraObra } from './catalogos';
import { crearMaquina, crearPersona, crearVolqueta } from './creacion';
import { diaDeLaFoto, sincronizarFotosDeEmpresa, sincronizarFotosDelDia } from './fotos-del-dia';
import { guardarMantenimientos, type MantenimientosGuardados } from './mantenimientos';
import { empresaDelMensaje, obraDelMensaje } from './obra';
import { buscarElPrimero, marcarLoQueEs } from './segundo-reporte';

/** Cómo se armó la bitácora: con todo, por la hora límite, o con «Guardar con lo que hay». */
export type MotivoDelArmado = 'completo' | 'vencido' | 'a_mano';

/** Lo que dice la bitácora vigente de un día, o `null` si no hay. */
export async function bitacoraDelDia(obraId: string, fecha: string) {
  const [parte] = await baseServidor()
    .select({ id: partesDeObra.id, cerradoEn: partesDeObra.cerradoEn })
    .from(partesDeObra)
    .where(and(eq(partesDeObra.obraId, obraId), eq(partesDeObra.fecha, fecha), isNull(partesDeObra.anuladoEn)))
    .limit(1);
  return parte ?? null;
}

/** Los mensajes de una obra y un día que esperan a la bitácora, en orden de llegada. */
async function mensajesEnEspera(obraId: string, fecha: string) {
  return baseServidor()
    .select({
      id: whatsappMensajes.id,
      version: whatsappMensajes.version,
      categoria: whatsappMensajes.categoria,
      autorNombre: whatsappMensajes.autorNombre,
      enviadoEn: whatsappMensajes.enviadoEn,
      propuesta: whatsappMensajes.propuesta,
      resultado: whatsappMensajes.resultado,
      estado: whatsappMensajes.estado,
      propuestaIa: whatsappMensajes.propuestaIa,
      parteId: whatsappMensajes.parteId,
      segundoDe: whatsappMensajes.segundoDe,
      decisionesDeSegundo: whatsappMensajes.decisionesDeSegundo,
    })
    .from(whatsappMensajes)
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .where(
      and(
        eq(whatsappMensajes.estado, 'en_espera'),
        eq(whatsappMensajes.fechaHecho, fecha),
        sql`${obraDelMensaje} = ${obraId}`,
      ),
    )
    .orderBy(asc(whatsappMensajes.enviadoEn));
}

/** Lo que `llevarABitacora` lee de un mensaje; los viajes y los mantenimientos ya se guardaron. */
export const SECCIONES_DE_LA_BITACORA = ['clima', 'actividades', 'maquinaria', 'personal', 'ensayos', 'notas'] as const;

type MensajeEnEspera = Awaited<ReturnType<typeof mensajesEnEspera>>[number];

/**
 * ¿El mensaje, o algo que ya lo complementa, espera todavía su archivo? (026/RF-46,
 * RF-47). Una imagen o un documento sin su fila en `media`, de hace menos de 30 minutos.
 */
async function faltaUnArchivo(mensajeId: string, ahoraMs: number): Promise<boolean> {
  const filas = await baseServidor()
    .select({
      tipo: whatsappMensajes.tipo,
      recibidoEn: whatsappMensajes.recibidoEn,
      // Calificada a mano: en una consulta de una sola tabla, Drizzle escribe `"id"` sin
      // tabla, y dentro de la subconsulta eso sería el id de `media`.
      archivos: sql<number>`(select count(*)::int from media x
        where x.dueno_tipo = 'whatsapp' and x.dueno_id = whatsapp_mensajes.id)`,
    })
    .from(whatsappMensajes)
    .where(or(eq(whatsappMensajes.id, mensajeId), eq(whatsappMensajes.complementaA, mensajeId)));
  return filas.some((f) =>
    esperaArchivo(
      { tipo: f.tipo, tieneArchivo: Number(f.archivos) > 0, recibidoEnMs: f.recibidoEn.getTime() },
      ahoraMs,
    ),
  );
}

/** El mensaje, guardado: con la bitácora a la que fue y lo que quedó (RF-58). */
async function marcarLlevado(
  mensaje: MensajeEnEspera,
  datos: { obraId: string; reporte: ReporteDelDia; parteId: string | null; apartados: number; sinConfirmar?: number;
    /** Llegó con el día cerrado (060/RF-52). */
    enAnexo?: boolean;
    /** Dice lo mismo que otro reporte de ese día (061/RF-61). */
    identico?: boolean;
    mantenimientos?: MantenimientosGuardados;
  },
): Promise<void> {
  await marcarMensaje({
    mensajeId: mensaje.id,
    reporte: datos.reporte,
    parteId: datos.parteId,
    obraId: datos.obraId,
    actor: ACTOR_SISTEMA,
    estado: 'guardado',
    desde: { estado: 'en_espera', version: mensaje.version },
  });
  const antes = (mensaje.resultado ?? {}) as Record<string, unknown>;
  await baseServidor()
    .update(whatsappMensajes)
    .set({
      procesadoEn: new Date(),
      resultado: {
        ...antes,
        modulo: 'bitacora',
        parteId: datos.parteId,
        apartados: Number(antes.apartados ?? 0) + datos.apartados,
        sinConfirmar: Number(antes.sinConfirmar ?? 0) + (datos.sinConfirmar ?? 0),
        ...(datos.enAnexo ? { anexo: true } : {}),
        ...(datos.identico ? { identico: true } : {}),
        ...(datos.mantenimientos ? { mantenimientos: datos.mantenimientos } : {}),
      },
    })
    .where(eq(whatsappMensajes.id, mensaje.id));
}

/**
 * El id de lo que se crearía al llevar el mensaje a una bitácora abierta, mientras está cerrada:
 * deja revisar el renglón como si existiera. No se guarda (`sinLoNoCreado`).
 */
export const SIN_CREAR = 'sin-crear:';

/**
 * Lo que daría `crearVolqueta` con esa placa: el equipo que ya la tiene, aunque sea de otra obra, o uno por
 * crear. Sin mirarlo se diría que entra, y al guardarlo quedaría por revisar.
 */
export function placaSinCrear(placa: string, catalogos: Awaited<ReturnType<typeof catalogosDeLaObra>>): string {
  return catalogos.catalogos.vehiculos.find((v) => placaRegistrable(v.placa) === placa)?.id ?? `${SIN_CREAR}${placa}`;
}

/**
 * El reporte con las personas, volquetas y máquinas que se reconocen o se crean (RF-22 a RF-26,
 * RF-30). Con `crear` en falso no registra a nadie: es para un mensaje que va al anexo, que no
 * cambia nada fuera de él (060/RF-56).
 */
export async function conLoQueFalta(
  reporte: ReporteDelDia,
  datos: {
    obraId: string;
    mensajeId: string;
    catalogos: Awaited<ReturnType<typeof catalogosDeLaObra>>;
    crear: boolean;
  },
): Promise<ReporteDelDia> {
  const { obraId, mensajeId, catalogos, crear } = datos;
  const personal = [];
  for (const p of reporte.personal) {
    if (p.usuarioId || !p.escrito) {
      personal.push(p);
      continue;
    }
    const decision = decisionDePersona(p.escrito, catalogos.personasDeLaObra, { seccion: 'personal', hoja: p.hoja });
    if (decision?.tipo === 'reconocida' || decision?.tipo === 'coincidencia') {
      personal.push({ ...p, usuarioId: decision.usuarioId });
    } else if (decision?.tipo === 'crear') {
      personal.push({
        ...p,
        usuarioId: crear
          ? await crearPersona({ obraId, nombre: decision.nombre, cargo: decision.cargo, mensajeId })
          : `${SIN_CREAR}${decision.nombre}`,
      });
    } else {
      personal.push(p);
    }
  }
  const maquinaria = [];
  // Lo que otros renglones ya tomaron no cuenta como candidato al crear (026/RF-50).
  const tomados = equiposTomados(reporte.maquinaria, catalogos.catalogos);
  for (const m of reporte.maquinaria) {
    let { vehiculoId, operadorId } = m;
    if (!vehiculoId && m.escrito && !m.conflicto) {
      // Pudo registrarse entre que se leyó el mensaje y hoy: lo del anexo entra días después (060/RF-66).
      const registrada = reconocerMaquina(m.escrito, catalogos.catalogos.vehiculos, obraId);
      if (registrada.como !== 'tipo_marca') vehiculoId = registrada.id;
    }
    // Sin ninguna lectura no se registra: nombrarla no basta para crear un equipo (061/RF-43).
    const traeLectura = m.medidorInicial !== null || m.medidorFinal !== null;
    if (!vehiculoId && m.escrito && !m.conflicto && traeLectura) {
      const placa = placaDeLaMaquina(m.escrito);
      if (placa && candidatosDeVehiculo(m.escrito, catalogos.catalogos.vehiculos, obraId).length === 0) {
        vehiculoId = crear
          ? await crearVolqueta({ obraId, placa, mensajeId, tipoId: m.tipoId, marca: m.marcaEscrita })
          : placaSinCrear(placa, catalogos);
      } else if (!placa && m.tipoId) {
        // Sin placa, con tipo y sin ningún candidato: la máquina se registra (026/RF-8, RF-13).
        const reconocida = reconocerMaquina(
          m.escrito,
          catalogos.catalogos.vehiculos,
          obraId,
          { marca: m.marcaEscrita },
          tomados,
        );
        if (reconocida.candidatos.length === 0) {
          vehiculoId = crear
            ? await crearMaquina({
                obraId,
                tipoId: m.tipoId,
                marca: m.marcaEscrita ?? null,
                escrito: m.escrito,
                mensajeId,
              })
            : `${SIN_CREAR}${m.escrito}`;
        }
      }
    }
    if (!operadorId && m.operadorEscrito) {
      const decision = decisionDePersona(m.operadorEscrito, catalogos.personasDeLaObra, { seccion: 'maquinaria' });
      if (decision?.tipo === 'reconocida' || decision?.tipo === 'coincidencia') operadorId = decision.usuarioId;
      else if (decision?.tipo === 'crear') {
        operadorId = crear
          ? await crearPersona({ obraId, nombre: decision.nombre, cargo: decision.cargo, mensajeId })
          : `${SIN_CREAR}${decision.nombre}`;
      }
    }
    maquinaria.push({ ...m, vehiculoId, operadorId });
  }
  return { ...reporte, personal, maquinaria };
}

/** Un renglón sin los ids de lo que no se creó: queda lo que escribieron. */
export function sinLoNoCreado<T>(renglon: T): T {
  if (typeof renglon !== 'object' || renglon === null) return renglon;
  return Object.fromEntries(
    Object.entries(renglon).map(([k, v]) => [k, typeof v === 'string' && v.startsWith(SIN_CREAR) ? null : v]),
  ) as T;
}

interface ParaLeer {
  mensajeId: string;
  obraId: string;
  fecha: string;
  reporte: ReporteDelDia;
  secciones: readonly string[];
}

/**
 * Lo que un mensaje llevaría a la bitácora de su día y lo que quedaría sin confirmar, sin registrar a
 * nadie ni escribir nada. Para el anexo, y para contar antes de recuperar (060/RF-61). `porCrear` son
 * las personas y las máquinas que se registrarían al llevarlo de verdad.
 */
export async function leerSinCrear(
  datos: ParaLeer,
): Promise<{ guardable: ReporteDelDia | null; apartados: RenglonApartado[]; porCrear: string[] }> {
  const { mensajeId, obraId, fecha, secciones } = datos;
  const catalogos = await catalogosDeLaObra(obraId, [fecha]);
  const leido = await conLoQueFalta(soloLasSecciones({ ...datos.reporte, fecha }, secciones), {
    obraId,
    mensajeId,
    catalogos,
    crear: false,
  });
  const ids = [...leido.personal.map((p) => p.usuarioId), ...leido.maquinaria.flatMap((m) => [m.vehiculoId, m.operadorId])];
  const porCrear = [...new Set(ids.flatMap((id) => (id?.startsWith(SIN_CREAR) ? [id.slice(SIN_CREAR.length)] : [])))];
  const reporte = completarIniciales(leido, await lecturasAnteriores(obraId, fecha));
  const { guardable, excepciones } = separarRenglones(reporte, await faltasDeLaBitacora(reporte, obraId, catalogos, secciones));
  const apartados = conCandidatosDeMaquina(
    excepciones.map((e) => ({ ...e, datos: sinLoNoCreado(e.datos) })),
    catalogos.catalogos.vehiculos,
    obraId,
  );
  return { guardable, apartados, porCrear };
}

/**
 * Lo de un mensaje que llegó con la bitácora de su día cerrada, a su anexo (060/RF-52): lo que no
 * se reconoció, cada uno en su renglón; lo demás, en una sola fila con el mensaje entero, que
 * vuelve a leerse si se abre otra (`traerElAnexo`, RF-66). No registra nada (RF-56).
 *
 * `secciones` son las que no tienen otro camino: los viajes y el almacén completos entran a su
 * módulo aunque el día esté cerrado (RF-57, RF-69).
 */
export async function dejarEnElAnexo(
  datos: ParaLeer & {
    /** Las que aquí no se revisan: solo se ven con el mensaje entero, y su módulo las revisa al entrar. */
    sinRevisar?: readonly string[];
  },
): Promise<{ sinConfirmar: number; enAnexo: boolean }> {
  const { mensajeId, sinRevisar = [] } = datos;
  const secciones = [...datos.secciones, ...sinRevisar];
  const { guardable, apartados } = await leerSinCrear(datos);
  const tarde = guardable
    ? [...loReconocidoDeObra(guardable), ...loReconocidoDeObra(soloLasSecciones(datos.reporte, sinRevisar))].map((r) => ({
        ...r,
        datos: sinLoNoCreado(r.datos),
      }))
    : [];
  const todos = [
    ...apartados,
    ...(tarde.length > 0
      ? [{ seccion: 'bitacora', renglon: null, motivo: MOTIVO_DEL_ANEXO, datos: { renglones: tarde }, enAnexo: true }]
      : []),
  ];
  await apartar(mensajeId, todos);
  await retirarLosReconocidos(mensajeId, todos, [...secciones, 'bitacora']);
  return { sinConfirmar: apartados.length, enAnexo: todos.length > 0 };
}

/** Lo que les falta a esas secciones de un reporte, con los catálogos de la obra. */
export async function faltasDeLaBitacora(
  reporte: ReporteDelDia,
  obraId: string,
  catalogos: Awaited<ReturnType<typeof catalogosDeLaObra>>,
  secciones: readonly string[],
) {
  const equipos = [...reporte.maquinaria, ...(reporte.mantenimientos ?? [])]
    .map((m) => m.vehiculoId)
    .filter((id) => !id?.startsWith(SIN_CREAR));
  return faltasDelReporte(reporte, {
    hoy: fechaDeJornada(),
    claseDeMedidor: (vehiculoId) => catalogos.claseDe.get(vehiculoId) ?? 'horometro',
    lecturaDe: catalogos.lecturaDe,
    deOtraObra: await equiposDeOtraObra(obraId, equipos),
    actividades: catalogos.catalogos.actividades,
  }).filter((f) => f.seccion === 'fecha' || secciones.includes(f.seccion));
}

/**
 * Lleva un mensaje en espera a la bitácora de su día (RF-44, RF-50, RF-53, RF-54).
 * Devuelve el id de la bitácora, o `null` si el mensaje entero fue a «No se pudo
 * guardar» o sigue en espera (un choque, o un archivo que no ha llegado).
 */
async function llevarABitacora(mensaje: MensajeEnEspera, obraId: string, fecha: string): Promise<string | null> {
  const parte = await bitacoraDelDia(obraId, fecha);
  const catalogos = await catalogosDeLaObra(obraId, [fecha]);
  // Dos reportes que llegan en el mismo instante no se ven uno al otro al guardarse: aquí se vuelve a
  // mirar, antes de escribir el día (061/RF-1).
  const es = await buscarElPrimero(mensaje, { obraId, fecha, parteId: parte?.id ?? null }, catalogos.catalogos);
  if (es) {
    await dejarComoSegundo(mensaje, es, obraId, fecha);
    return null;
  }
  // Cerrada: al anexo, sin registrar nada (060/RF-52, RF-56). Se mira antes de crear a nadie.
  if (parte?.cerradoEn) return llevarAlAnexo(mensaje, obraId, fecha);
  // Su archivo todavía no llega: sigue en espera (026/RF-46).
  if (await faltaUnArchivo(mensaje.id, Date.now())) return null;

  const enEspera = reporteCorregido.parse(mensaje.propuesta) as ReporteDelDia;
  // Los viajes se guardaron al llegar (RF-52).
  let reporte: ReporteDelDia = { ...enEspera, viajes: [] };

  reporte = await conLoQueFalta(reporte, { obraId, mensajeId: mensaje.id, catalogos, crear: true });
  // La máquina que trae solo la lectura final empieza donde terminó el día anterior
  // (spec 029, RF-7). Si así no cuadra, las faltas la apartan como a una escrita (RF-8).
  reporte = completarIniciales(reporte, await lecturasAnteriores(obraId, fecha));

  // Lo que sigue incompleto, a «No se pudo guardar»; el resto, a la bitácora (RF-19, RF-20).
  // Los viajes y los mantenimientos ya se guardaron y apartaron al procesar el mensaje.
  const faltas = await faltasDeLaBitacora(reporte, obraId, catalogos, SECCIONES_DE_LA_BITACORA);
  const { guardable, excepciones } = separarRenglones(reporte, faltas);
  // Sin confirmar, a esta misma bitácora (060/RF-1); sin fecha no hay bitácora a la que ir.
  const alDia = guardable ? conCandidatosDeMaquina(excepciones, catalogos.catalogos.vehiculos, obraId) : [];
  await apartar(mensaje.id, guardable ? alDia : aNoSePudoGuardar(excepciones));
  if (!guardable) {
    await marcarLlevado(mensaje, { obraId, reporte, parteId: null, apartados: excepciones.length });
    return null;
  }

  // Sin foto principal: las fotos del mensaje entran a la sección con las demás, al final
  // del armado o al llegar su archivo (spec 027, cambio del 2026-10-14, RF-40).
  const enBitacora = await guardarEnBitacora({
    mensajeId: mensaje.id,
    reporte: guardable,
    obraId,
    actor: ACTOR_SISTEMA,
    autorNombre: mensaje.autorNombre,
    enviadoEn: mensaje.enviadoEn,
    fotos: new Map(),
    viajesPendientes: false,
    renglonesOriginales: renglonesGuardados(reporte, excepciones),
  });

  if (enBitacora instanceof Response) {
    const { error, choque } = (await enBitacora.json()) as { error?: string; choque?: boolean };
    // Otro guardó la misma bitácora a la vez (el pulso y la entrega, el 8-oct): no es
    // un problema del reporte. Se queda en espera y lo retoma el próximo pulso; lo que
    // ya se escribió no se duplica porque los ids son deterministas (spec 025, T12).
    if (choque) return null;
    // La cerraron entre medias.
    if ((await bitacoraDelDia(obraId, fecha))?.cerradoEn) return llevarAlAnexo(mensaje, obraId, fecha);
    // Una validación de la bitácora: el mensaje entero se aparta.
    await apartar(mensaje.id, [
      { seccion: 'bitacora', renglon: null, motivo: error ?? 'No se pudo llevar a la bitácora.', datos: null },
    ]);
    await marcarLlevado(mensaje, { obraId, reporte, parteId: null, apartados: 1, sinConfirmar: alDia.length });
    return null;
  }
  // Si al llegar estaba cerrada y la volvieron a abrir, sus mantenimientos no se han registrado.
  const enMantenimiento =
    (reporte.mantenimientos?.length ?? 0) > 0 && !yaRegistroMantenimientos(mensaje)
      ? await guardarMantenimientos({ mensajeId: mensaje.id, obraId, reporte })
      : null;
  // Lo que una lectura anterior dejó sin confirmar y en esta ya entró.
  await retirarLosReconocidos(mensaje.id, alDia, SECCIONES_DE_LA_BITACORA);
  // El reporte entero y no solo lo que entró: si se vuelve a leer el mensaje, los renglones
  // tienen que conservar su número y los que faltaban tienen que seguir ahí.
  await marcarLlevado(mensaje, {
    obraId,
    reporte,
    parteId: enBitacora.parteId,
    apartados: 0,
    sinConfirmar: alDia.length + (enMantenimiento?.sinConfirmar ?? 0),
    ...(enMantenimiento ? { mantenimientos: enMantenimiento } : {}),
  });
  return enBitacora.parteId;
}

/** ¿Los mantenimientos de este mensaje ya se registraron, o apartaron, al procesarlo? */
function yaRegistroMantenimientos(mensaje: MensajeEnEspera): boolean {
  return !!(mensaje.resultado as { mantenimientos?: unknown } | null)?.mantenimientos;
}

/**
 * Un mensaje que ya esperaba a la bitácora y resultó ser el segundo reporte del día: queda por revisar,
 * como el que se detecta al llegar. Sus viajes y sus mantenimientos ya se registraron al llegar, y no se
 * apartan otra vez: saldrían confirmados y por revisar a la vez. Se anulan en su módulo si sobran.
 */
async function dejarComoSegundo(
  mensaje: MensajeEnEspera,
  es: NonNullable<Awaited<ReturnType<typeof buscarElPrimero>>>,
  obraId: string,
  fecha: string,
): Promise<void> {
  if (!(await marcarLoQueEs(mensaje, es, fecha))) return;
  const reporte = reporteCorregido.parse(mensaje.propuesta) as ReporteDelDia;
  const secciones = [
    ...SECCIONES_DE_LA_BITACORA,
    'almacen',
    ...(yaRegistroMantenimientos(mensaje) ? [] : ['mantenimientos']),
  ];
  const identico = es.tipo === 'identico';
  const resumen = String((mensaje.propuestaIa as { resumen?: string | null }).resumen ?? '');
  const porRevisar = identico
    ? []
    : todoPorRevisar(soloLasSecciones(reporte, secciones), motivoDelSegundo(fecha), resumen);
  await apartar(mensaje.id, porRevisar);
  await retirarLosReconocidos(mensaje.id, porRevisar, identico ? undefined : secciones);
  if (!identico) await abrirBitacora(obraId, fecha, ACTOR_SISTEMA);
  const enAnexo = !identico && !!(await bitacoraDelDia(obraId, fecha))?.cerradoEn;
  await marcarLlevado(mensaje, {
    obraId, reporte, parteId: null, apartados: 0, sinConfirmar: porRevisar.length, enAnexo, identico,
  });
}

/** El mensaje entero al anexo de su día, y guardado. Devuelve `null`: no fue a la bitácora. */
async function llevarAlAnexo(mensaje: MensajeEnEspera, obraId: string, fecha: string): Promise<null> {
  const reporte = reporteCorregido.parse(mensaje.propuesta) as ReporteDelDia;
  const { sinConfirmar, enAnexo } = await dejarEnElAnexo({
    mensajeId: mensaje.id,
    obraId,
    fecha,
    reporte,
    secciones: yaRegistroMantenimientos(mensaje)
      ? SECCIONES_DE_LA_BITACORA
      : [...SECCIONES_DE_LA_BITACORA, 'mantenimientos'],
  });
  // El reporte como llegó: con él se vuelve a leer si se abre otra bitácora (060/RF-66).
  await marcarLlevado(mensaje, { obraId, reporte, parteId: null, apartados: 0, sinConfirmar, enAnexo });
  // Un día que ya tuvo su bitácora no espera más reportes: lo que llegue a la nueva entra ya.
  await baseServidor()
    .update(whatsappDias)
    .set({ estado: 'armada', armadaEn: new Date() })
    .where(and(eq(whatsappDias.obraId, obraId), eq(whatsappDias.fecha, fecha), eq(whatsappDias.estado, 'en_espera')));
  return null;
}

/** Los reportes que la obra espera, vigentes (RF-37). */
async function esperadosDeLaObra(obraId: string): Promise<ReporteEsperado[]> {
  return baseServidor()
    .select({
      tipoReporte: whatsappReportesEsperados.tipoReporte,
      autorId: whatsappReportesEsperados.autorId,
      autorNombre: whatsappReportesEsperados.autorNombre,
    })
    .from(whatsappReportesEsperados)
    .where(and(eq(whatsappReportesEsperados.obraId, obraId), isNull(whatsappReportesEsperados.eliminadoEn)));
}

/** Los mensajes de la obra y el día que cuentan como reporte recibido (RF-39, RF-55). */
async function recibidosDelDia(obraId: string, fecha: string) {
  return baseServidor()
    .select({ tipoReporte: whatsappMensajes.tipoReporte, autorId: whatsappMensajes.autorId })
    .from(whatsappMensajes)
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .where(
      and(
        eq(whatsappMensajes.fechaHecho, fecha),
        inArray(whatsappMensajes.estado, ['en_espera', 'guardado']),
        sql`${obraDelMensaje} = ${obraId}`,
      ),
    );
}

/**
 * Arma la bitácora de un día con los mensajes que esperan (RF-43 a RF-48). La deja
 * abierta. `incompleta` si faltó algún reporte esperado, con cuáles (RF-47).
 */
export async function armarBitacora(
  obraId: string,
  fecha: string,
  motivo: MotivoDelArmado,
  actor: Actor = ACTOR_SISTEMA,
): Promise<{ parteId: string | null; llevados: number }> {
  // Un día que no ha llegado no se arma (spec 029, RF-33).
  if (diaPorVenir(fecha, fechaDeJornada())) {
    return { parteId: null, llevados: await apartarLoQueEsperaPorVenir(obraId, fecha) };
  }
  const db = baseServidor();
  await db.insert(whatsappDias).values({ obraId, fecha }).onConflictDoNothing();

  let parteId: string | null = (await bitacoraDelDia(obraId, fecha))?.id ?? null;
  const mensajes = await mensajesEnEspera(obraId, fecha);
  for (const mensaje of mensajes) {
    parteId = (await llevarABitacora(mensaje, obraId, fecha)) ?? parteId;
  }

  const [obra] = await db.select({ horario: obras.horario }).from(obras).where(eq(obras.id, obraId)).limit(1);
  const { faltan } = diaCompleto({
    esperados: await esperadosDeLaObra(obraId),
    recibidos: await recibidosDelDia(obraId, fecha),
    horario: obra.horario,
    fecha,
  });
  const incompleta = motivo !== 'completo' && faltan.length > 0;
  await db
    .update(whatsappDias)
    .set({
      estado: incompleta ? 'incompleta' : 'armada',
      faltaron: incompleta ? faltan.map((f) => ({ tipoReporte: f.tipoReporte, autorNombre: f.autorNombre })) : null,
      parteId,
      armadaEn: new Date(),
      armadaPor: motivo === 'a_mano' ? actor.id : null,
    })
    .where(and(eq(whatsappDias.obraId, obraId), eq(whatsappDias.fecha, fecha)));
  // Las fotos del día, ya con la bitácora armada (spec 027, RF-1).
  if (parteId) await sincronizarFotosDelDia(obraId, fecha);
  return { parteId, llevados: mensajes.length };
}

/**
 * Lo que pasa con el día de una obra cuando le llega un mensaje (RF-43, RF-50, RF-51):
 *
 *  · bitácora cerrada → lo que espera va a su anexo (060/RF-52);
 *  · día ya armado y bitácora abierta → lo que espera entra ya;
 *  · si no, se arma si ya están todos los reportes esperados.
 *
 * Sin mensajes en espera no se abre ninguna bitácora (RF-49): un día con solo vales
 * de cantera los tiene en Control Cantera, que la bitácora muestra al abrirla.
 */
export async function actualizarDia(obraId: string, fecha: string): Promise<void> {
  // Un día que no ha llegado no se crea ni se arma (spec 029, RF-33): lo que habla de
  // él va a «No se pudo guardar» por la fecha (RF-34).
  if (diaPorVenir(fecha, fechaDeJornada())) {
    await apartarLoQueEsperaPorVenir(obraId, fecha);
    return;
  }
  await llevarLoQueEspera(obraId, fecha);
  // Las fotos del día, también las de mensajes que no esperaban a la bitácora (spec 027,
  // RF-1), y el aviso de las que llegaron con ella cerrada (RF-21).
  await sincronizarFotosDelDia(obraId, fecha);
}

/**
 * Aparta, sin crear nada, los mensajes que esperan un día que todavía no llega
 * (spec 029, RF-33, RF-34). No pasan por `llevarABitacora` a propósito: esa crea las
 * personas y las máquinas que faltan antes de mirar la fecha, y un plan para el
 * sábado no debe registrar a nadie. Devuelve cuántos apartó.
 */
async function apartarLoQueEsperaPorVenir(obraId: string, fecha: string): Promise<number> {
  const mensajes = await mensajesEnEspera(obraId, fecha);
  for (const mensaje of mensajes) {
    await apartar(mensaje.id, [
      { seccion: 'fecha', renglon: null, motivo: 'El día del reporte no puede ser posterior a hoy.', datos: null },
    ]);
    await marcarLlevado(mensaje, {
      obraId,
      reporte: reporteCorregido.parse(mensaje.propuesta) as ReporteDelDia,
      parteId: null,
      apartados: 1,
    });
  }
  return mensajes.length;
}

async function llevarLoQueEspera(obraId: string, fecha: string): Promise<void> {
  const db = baseServidor();
  await db.insert(whatsappDias).values({ obraId, fecha }).onConflictDoNothing();
  const mensajes = await mensajesEnEspera(obraId, fecha);
  if (mensajes.length === 0) return;

  const parte = await bitacoraDelDia(obraId, fecha);
  if (parte?.cerradoEn) {
    for (const mensaje of mensajes) await llevarABitacora(mensaje, obraId, fecha);
    return;
  }

  const [dia] = await db
    .select({ estado: whatsappDias.estado })
    .from(whatsappDias)
    .where(and(eq(whatsappDias.obraId, obraId), eq(whatsappDias.fecha, fecha)))
    .limit(1);
  if (dia && dia.estado !== 'en_espera' && parte) {
    for (const mensaje of mensajes) await llevarABitacora(mensaje, obraId, fecha);
    return;
  }

  const [obra] = await db.select({ horario: obras.horario }).from(obras).where(eq(obras.id, obraId)).limit(1);
  const { completo } = diaCompleto({
    esperados: await esperadosDeLaObra(obraId),
    recibidos: await recibidosDelDia(obraId, fecha),
    horario: obra.horario,
    fecha,
  });
  if (completo) await armarBitacora(obraId, fecha, 'completo');
}

/**
 * Llegó el archivo de un mensaje (`PUT …/archivo`). Dos cosas, ninguna obligatoria:
 *
 *  · si el mensaje, o el que complementa, esperaba ese archivo para ir a la
 *    bitácora, se retoma su día ya (026/RF-46);
 *  · la foto entra a la sección «Fotografía del día» de su día (spec 027, RF-1, RF-10).
 *
 * Ya no se pone como foto principal la del reporte diario que llega tarde (026/RF-48):
 * desde el cambio del 2026-10-14 no hay foto principal (027/RF-40).
 */
export async function archivoRecibido(mensajeId: string): Promise<void> {
  const db = baseServidor();
  const filas = await db
    .select({
      id: whatsappMensajes.id,
      estado: whatsappMensajes.estado,
      categoria: whatsappMensajes.categoria,
      fechaHecho: whatsappMensajes.fechaHecho,
      parteId: whatsappMensajes.parteId,
      obraId: obraDelMensaje,
      // Spec 038 (RF-8): la foto del grupo de una empresa va a la bitácora de esa empresa.
      empresaId: empresaDelMensaje,
      diaDeLaFoto,
    })
    .from(whatsappMensajes)
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .where(
      or(
        eq(whatsappMensajes.id, mensajeId),
        sql`${whatsappMensajes.id} = (select c.complementa_a from whatsapp_mensajes c where c.id = ${mensajeId})`,
      ),
    );

  for (const m of filas) {
    if (m.estado === 'en_espera' && m.obraId && m.fechaHecho) await actualizarDia(m.obraId, m.fechaHecho);
  }

  // La foto que llegó, a la sección de su día (spec 027, RF-1, RF-10).
  const dias = new Set(filas.filter((m) => m.obraId && m.diaDeLaFoto).map((m) => `${m.obraId}|${m.diaDeLaFoto}`));
  for (const dia of dias) {
    const [obraId, fecha] = dia.split('|');
    await sincronizarFotosDelDia(obraId, fecha);
  }
  const diasDeEmpresa = new Set(
    filas.filter((m) => m.empresaId && m.diaDeLaFoto).map((m) => `${m.empresaId}|${m.diaDeLaFoto}`),
  );
  for (const dia of diasDeEmpresa) {
    const [empresaId, fecha] = dia.split('|');
    await sincronizarFotosDeEmpresa(empresaId, fecha);
  }
}
