/**
 * «No se pudo guardar»: listar, completar y descartar los renglones que el sistema
 * no pudo guardar solo (spec 024, RF-60 a RF-64). **Solo servidor.**
 *
 * ── Completar un renglón ──
 *
 * Quien atiende la lista corrige el renglón con los mismos selectores de la propuesta y
 * lo guarda, con su permiso y su nombre como autor (RF-61). Pasa por las mismas
 * validaciones que el registro a mano (RF-71):
 *
 *  · un viaje, a Control Cantera, con el id que habría tenido si se hubiera guardado
 *    solo (mensaje y renglón original): un reintento del mensaje no lo duplica;
 *  · un renglón de la bitácora (personal, máquina, actividad, ensayo, clima), a la
 *    bitácora de su día, con ids propios de la excepción para no chocar con los que el
 *    mensaje ya llevó;
 *  · un movimiento de almacén, al almacén, igual;
 *  · un mantenimiento (spec 030, RF-40), al registro de mantenimientos, con el id de
 *    máquina, clase y día: si el mismo ya estaba, no se repite.
 *
 * Lo que no es un renglón —la fecha, la bitácora cerrada, un mensaje abandonado, una
 * sección entera— no se completa: «guardar» es reintentar. El mensaje vuelve a
 * pendiente y el pulso lo procesa otra vez; si vuelve a fallar, reaparece aquí.
 *
 * ── Del grupo de una empresa (spec 038, RF-11, RF-26) ──
 *
 * Lo apartado de un mensaje del grupo de OCC se lista aparte (`?empresa=occ`) y se completa
 * con `completarRenglonDeEmpresa`, que lo lleva a la bitácora de la empresa. Lo atienden
 * quienes llevan esa bitácora: gerencia y el Encargado de OCC (`bitacora_empresa`), no el
 * permiso de aprobar de la bandeja de una obra.
 *
 * ── Sin confirmar en la bitácora (spec 060) ──
 *
 * Un renglón de la bitácora (`en_bitacora`) se guarda aunque le siga faltando algo: queda con
 * lo que le pusieron, su clase nueva y quién lo identificó (RF-43, RF-45), y no es un error.
 * Con el día cerrado no cambia (RF-51), ni mientras su mensaje espera al pulso: se va a volver
 * a leer entero y el renglón entraría dos veces.
 *
 * Si el nombre solo puede ser de ese equipo, se recuerda y se corrigen los demás renglones que lo
 * traen (`aprenderElNombre`, RF-39).
 *
 * Desde la spec 060, lo que no coincide con lo registrado se ve sin confirmar en la bitácora de
 * su día (`en_bitacora`) y aquí no se lista como pendiente: estaría dos veces. Lo ya resuelto sí
 * sigue en sus listas, que son el registro de quién lo guardó o lo descartó y por qué.
 */
import { and, asc, eq, or, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { obras, whatsappExcepciones, whatsappGrupos, whatsappMensajes } from '@/db/servidor/esquema';
import { alcanzaLaEmpresa, nombreDeEmpresa, type EmpresaId } from '@/shared/rules/empresas';
import { alcanza } from '@/shared/rules/permisos';
import { lecturasAnteriores } from '@/features/bitacoras/servidor/lecturas';
import { eleccionesAjenas, opcionesDeLaObra } from '@/features/cantera/servidor/viajes';
import { reporteCorregido, type ExcepcionFila } from '@/features/panel/contratos';
import { filtroDeObraEstricto, veTodasLasObras } from '@/features/servidor/alcance';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { errorDePeticion, noEncontrado } from '@/features/servidor/respuestas';
import { seIdentifica } from '@/shared/rules/bitacora-occ';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { candidatosDe, sePuedeDecidirRepetido, type ClaseSinConfirmar, type EstadoSinConfirmar } from '@/shared/rules/por-confirmar';
import {
  EMPRESAS_CON_GRUPO,
  faltasDelReporte,
  type EmpresaConGrupo,
  type ReporteDelDia,
} from '@/shared/rules/whatsapp';
import { completarIniciales, type EstadoDeExcepcion } from '@/shared/rules/whatsapp-automatico';

import { dejarSinConfirmar, marcarRepetido, resolverApartado } from './apartados';
import { escribirReporteDeAlmacen, faltasDelAlmacen } from './almacen';
import { guardarEnBitacora, guardarViajes } from './aprobacion';
import { catalogosDeLaObra } from './catalogos';
import { guardarMantenimientos } from './mantenimientos';
import { completarRenglonDeEmpresa, diaCerrado } from './empresa';
import { diaDelMensaje, empresaDelMensaje, INTENTOS_MAXIMOS, obraDelMensaje } from './obra';
import { estadoEnElDia } from './por-confirmar';
import { recordarNombre, reevaluarDeEmpresa } from './reevaluar';

/** Las secciones de la bitácora que un renglón completado puede llevar. */
const SECCIONES_DE_BITACORA = ['clima', 'actividades', 'maquinaria', 'personal', 'ensayos'] as const;

const COLUMNAS = {
  id: whatsappExcepciones.id,
  mensajeId: whatsappExcepciones.mensajeId,
  obraId: sql<string | null>`${obraDelMensaje}`,
  obraNombre: obras.nombre,
  empresaId: sql<EmpresaId | null>`${empresaDelMensaje}`,
  autorNombre: whatsappMensajes.autorNombre,
  enviadoEn: whatsappMensajes.enviadoEn,
  categoria: whatsappMensajes.categoria,
  resumen: sql<string | null>`${whatsappMensajes.propuestaIa}->>'resumen'`,
  fecha: whatsappMensajes.fechaHecho,
  seccion: whatsappExcepciones.seccion,
  renglon: whatsappExcepciones.renglon,
  motivo: whatsappExcepciones.motivo,
  datos: whatsappExcepciones.datos,
  estado: whatsappExcepciones.estado,
  enBitacora: whatsappExcepciones.enBitacora,
  repetido: whatsappExcepciones.repetido,
  /** El día en cuya bitácora está. */
  dia: sql<string>`(${diaDelMensaje})::text`,
  mensajeEnProceso: sql<boolean>`(${whatsappMensajes.estado} = 'pendiente' and ${whatsappMensajes.intentos} < ${INTENTOS_MAXIMOS})`,
  autorDelMensaje: whatsappMensajes.autorNombre,
  enviadoEnDelMensaje: whatsappMensajes.enviadoEn,
};

function consulta() {
  return baseServidor()
    .select(COLUMNAS)
    .from(whatsappExcepciones)
    .innerJoin(whatsappMensajes, eq(whatsappMensajes.id, whatsappExcepciones.mensajeId))
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .leftJoin(obras, sql`${obras.id} = ${obraDelMensaje}`);
}

/** Las empresas con grupo a las que entra la sesión (spec 038, RF-26, RF-29). */
function empresasDeLaSesion(sesion: PersonaEnSesion): EmpresaConGrupo[] {
  return EMPRESAS_CON_GRUPO.filter((e) => alcanzaLaEmpresa(sesion.rol, e));
}

/** Lo del grupo de una de esas empresas, como condición. */
function deSusEmpresas(sesion: PersonaEnSesion) {
  const suyas = empresasDeLaSesion(sesion);
  return suyas.length > 0 ? sql`${empresaDelMensaje} in ${suyas}` : sql`false`;
}

function aFila(f: Awaited<ReturnType<typeof consulta>>[number]): ExcepcionFila {
  return {
    id: f.id,
    mensajeId: f.mensajeId,
    obraId: f.obraId,
    obraNombre: f.obraNombre ?? (f.empresaId ? nombreDeEmpresa(f.empresaId) : '—'),
    empresaId: f.empresaId,
    autorNombre: f.autorNombre,
    enviadoEn: f.enviadoEn.toISOString(),
    categoria: f.categoria,
    resumen: f.resumen,
    fecha: f.fecha,
    seccion: f.seccion,
    renglon: f.renglon,
    motivo: f.motivo,
    datos: f.datos,
    estado: f.estado,
  };
}

/**
 * La lista de un rango de días del reporte, de lo más antiguo a lo más nuevo (024/RF-60,
 * RF-64; 025/RF-46, RF-48). Sin tope: el rango acota (025/RF-53). Con los pendientes,
 * también cuántos quedan antes de «Desde», para que no se olviden por estar fuera.
 */
export async function listarExcepciones(
  sesion: PersonaEnSesion,
  filtro: {
    obraId: string | null;
    estado: EstadoDeExcepcion;
    desde: string;
    hasta: string;
    /** Spec 038 (RF-26): solo lo del grupo de esta empresa. */
    empresa?: EmpresaConGrupo | null;
  },
): Promise<{ excepciones: ExcepcionFila[]; anterioresPendientes: number }> {
  const alcance = and(
    filtro.empresa
      ? alcanzaLaEmpresa(sesion.rol, filtro.empresa)
        ? sql`${empresaDelMensaje} = ${filtro.empresa}`
        : sql`false`
      : filtroDeObraEstricto(sesion, obraDelMensaje),
    !filtro.empresa && veTodasLasObras(sesion) && filtro.obraId ? sql`${obraDelMensaje} = ${filtro.obraId}` : undefined,
    eq(whatsappExcepciones.estado, filtro.estado),
    filtro.estado === 'pendiente' ? eq(whatsappExcepciones.enBitacora, false) : undefined,
  );
  const filas = await consulta()
    .where(and(alcance, sql`${diaDelMensaje} between ${filtro.desde} and ${filtro.hasta}`))
    // Por día del reporte y hora, como el historial (026/RF-27).
    .orderBy(
      asc(diaDelMensaje),
      asc(whatsappMensajes.enviadoEn),
      asc(whatsappExcepciones.seccion),
      asc(whatsappExcepciones.renglon),
    );
  const [anteriores] =
    filtro.estado === 'pendiente'
      ? await baseServidor()
          .select({ n: sql<number>`count(*)::int` })
          .from(whatsappExcepciones)
          .innerJoin(whatsappMensajes, eq(whatsappMensajes.id, whatsappExcepciones.mensajeId))
          .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
          .where(and(alcance, sql`${diaDelMensaje} < ${filtro.desde}`))
      : [{ n: 0 }];
  return { excepciones: filas.map(aFila), anterioresPendientes: anteriores?.n ?? 0 };
}

type Excepcion = Awaited<ReturnType<typeof consulta>>[number];

/** Una excepción al alcance de la sesión, o `null`. */
async function leerExcepcion(sesion: PersonaEnSesion, id: string) {
  const [fila] = await consulta()
    .where(
      and(eq(whatsappExcepciones.id, id), or(filtroDeObraEstricto(sesion, obraDelMensaje), deSusEmpresas(sesion))),
    )
    .limit(1);
  return fila ?? null;
}

/**
 * ¿Puede atender esta excepción? Lo de una obra, quien aprueba en su bandeja (024); lo del
 * grupo de una empresa, quien lleva su bitácora (spec 038, RF-11, RF-18).
 */
function puedeAtender(sesion: PersonaEnSesion, excepcion: { obraId: string | null; empresaId: EmpresaId | null }) {
  return excepcion.obraId
    ? alcanza(sesion.rol, 'whatsapp', 'aprobar')
    : !!excepcion.empresaId && alcanza(sesion.rol, 'bitacora_empresa', 'escribir');
}

const sinPermiso = () => errorDePeticion('No tiene permiso para atender este renglón.', 403);

const yaResuelta = () => errorDePeticion('Este renglón ya se resolvió. Vuelva a abrir la lista.', 409);

const diaYaCerrado = (fecha: string) =>
  errorDePeticion(`La bitácora del ${fecha} está cerrada: para cambiar esto, anúlela primero.`, 409);

/**
 * Por qué un renglón de la bitácora no se puede tocar ahora, o `null`: su día está cerrado
 * (060/RF-51), o su mensaje espera al pulso y se va a volver a leer entero.
 */
async function bloqueado(excepcion: Excepcion): Promise<Response | null> {
  if (!excepcion.enBitacora || !excepcion.empresaId) return null;
  if (await diaCerrado(excepcion.empresaId, excepcion.dia)) return diaYaCerrado(excepcion.dia);
  if (!excepcion.mensajeEnProceso) return null;
  return errorDePeticion('Este mensaje se está volviendo a leer. Inténtelo de nuevo en unos 15 minutos.', 409);
}

function respuestaDeFaltas(faltas: { seccion: string; renglon: number | null; mensaje: string }[]) {
  return Response.json({ error: 'Al renglón le falta información. Complételo antes de guardar.', faltas }, { status: 400 });
}

/** Un reporte con un solo renglón en una sección, pasado por el contrato de la corrección. */
function reporteDeUnRenglon(seccion: string, datos: unknown, fecha: string | null): ReporteDelDia {
  return reporteCorregido.parse({
    fecha,
    clima: [],
    actividades: [],
    maquinaria: [],
    personal: [],
    ensayos: [],
    viajes: [],
    notas: '',
    almacen: [],
    [seccion]: [datos],
  }) as ReporteDelDia;
}

/** Qué pasó con el renglón que alguien guardó. */
export interface RenglonGuardado {
  /** Adónde fue; `sin_confirmar` si sigue en la bitácora porque le falta algo (060/RF-43). */
  guardado: string;
  clase?: ClaseSinConfirmar;
  motivo?: string;
  /** El nombre que se guardó en el equipo, si solo podía ser de él (060/RF-39). */
  recordado?: string | null;
  /** Cuántos renglones más quedaron confirmados por eso. */
  tambien?: number;
}

/**
 * Recuerda el nombre que se acaba de identificar y corrige los demás renglones que lo traen
 * (060/RF-39 a RF-41). Solo si esa persona puede escribir Vehículos, porque el nombre queda en la
 * ficha del equipo (RF-65). El renglón ya está guardado: si esto falla, se anota y no se
 * responde un error; los demás se corrigen la próxima vez que se identifique algo.
 */
async function aprenderElNombre(
  sesion: PersonaEnSesion,
  empresaId: EmpresaId,
  datos: Record<string, unknown> | null,
  vehiculoId: unknown,
): Promise<Pick<RenglonGuardado, 'recordado' | 'tambien'>> {
  if (typeof vehiculoId !== 'string' || !alcanza(sesion.rol, 'vehiculos', 'escribir')) return {};
  // Si ya lo habían tocado, los candidatos son los de antes de eso.
  const antes = (datos?.original ?? datos) as Record<string, unknown> | null;
  const escrito = typeof datos?.escrito === 'string' ? datos.escrito : '';
  try {
    const recordado = await recordarNombre({ escrito, vehiculoId, candidatos: candidatosDe(antes) });
    return { recordado, tambien: recordado ? await reevaluarDeEmpresa(empresaId, sesion) : 0 };
  } catch (fallo) {
    console.error(`No se pudo recordar «${escrito}»`, fallo);
    return {};
  }
}

/**
 * Guarda un renglón completado, o reintenta el mensaje si lo apartado es el mensaje
 * entero (RF-61, RF-62, RF-71).
 */
export async function guardarExcepcion(
  sesion: PersonaEnSesion,
  id: string,
  pedido: { datos?: unknown; fecha?: string },
): Promise<RenglonGuardado | Response> {
  const excepcion = await leerExcepcion(sesion, id);
  if (!excepcion) return noEncontrado('ese renglón');
  if (!puedeAtender(sesion, excepcion)) return sinPermiso();
  if (excepcion.estado !== 'pendiente') return yaResuelta();

  // El día de un renglón de la bitácora es el de su bitácora: no se mueve al identificarlo.
  const fecha = excepcion.enBitacora ? excepcion.dia : (pedido.fecha ?? excepcion.fecha);
  const { seccion, renglon, mensajeId } = excepcion;
  const bloqueo = await bloqueado(excepcion);
  if (bloqueo) return bloqueo;
  if (excepcion.repetido) {
    return errorDePeticion('Este renglón está marcado como repetido. Para guardarlo, indique primero que no lo es.', 409);
  }

  // Lo del mensaje entero: reintentarlo (RF-61). Vuelve a pendiente y lo toma el pulso.
  if (renglon === null) {
    if (!(await resolverApartado(sesion, id, 'guardada'))) return yaResuelta();
    await baseServidor()
      .update(whatsappMensajes)
      .set({
        estado: 'pendiente',
        procesadoEn: null,
        intentos: 0,
        errorProceso: null,
        // Con la fecha que dio quien atiende, si el problema era la fecha.
        ...(pedido.fecha ? { fechaHecho: pedido.fecha } : {}),
      })
      .where(eq(whatsappMensajes.id, mensajeId));
    return { guardado: 'reintento' };
  }
  if (!fecha) return errorDePeticion('Diga el día del reporte.', 400);
  if (pedido.datos === undefined) return errorDePeticion('Complete el renglón antes de guardarlo.', 400);

  // Spec 038 (RF-11): un renglón del grupo de una empresa va a su bitácora.
  if (!excepcion.obraId) {
    if (!excepcion.empresaId || !seIdentifica(seccion)) {
      return errorDePeticion('Este renglón no se puede completar aquí.', 400);
    }
    if (typeof pedido.datos !== 'object' || pedido.datos === null || Array.isArray(pedido.datos)) {
      return errorDePeticion('El renglón no tiene la forma esperada. Vuelva a abrir la lista.', 400);
    }
    const correccion = pedido.datos as Record<string, unknown>;
    const aprender = () => aprenderElNombre(sesion, excepcion.empresaId!, excepcion.datos, correccion.vehiculoId);
    const hecho = await completarRenglonDeEmpresa({
      mensajeId,
      empresaId: excepcion.empresaId,
      fecha,
      seccion,
      renglon,
      guardado: excepcion.datos,
      correccion,
      repetido: excepcion.repetido,
      reportadoPor: excepcion.autorDelMensaje ?? 'WhatsApp',
      enviadoEn: excepcion.enviadoEnDelMensaje,
      actor: sesion,
    });
    if ('noExiste' in hecho) {
      return respuestaDeFaltas([{ seccion, renglon, mensaje: 'Ese equipo no existe o fue dado de baja.' }]);
    }
    if ('cerrada' in hecho) return diaYaCerrado(fecha);
    if ('falta' in hecho) {
      const { clase, motivo } = hecho.falta;
      if (!excepcion.enBitacora) return respuestaDeFaltas([{ seccion, renglon, mensaje: motivo }]);
      if (!(await dejarSinConfirmar(sesion, id, hecho.falta))) return yaResuelta();
      return { guardado: 'sin_confirmar', clase, motivo, ...(await aprender()) };
    }
    if (!(await resolverApartado(sesion, id, 'guardada'))) return yaResuelta();
    return { ...hecho, ...(await aprender()) };
  }
  const obraId = excepcion.obraId;

  let reporte: ReporteDelDia;
  try {
    reporte = reporteDeUnRenglon(seccion, pedido.datos, fecha);
  } catch {
    return errorDePeticion('El renglón no tiene la forma esperada. Vuelva a abrir la lista.', 400);
  }
  const claveDeIds = `${mensajeId}#excepcion-${seccion}-${renglon}`;

  if (seccion === 'viajes') {
    const faltas = faltasDelReporte(reporte, { hoy: fechaDeJornada(), claseDeMedidor: () => 'horometro' }).filter(
      (f) => f.seccion === 'viajes' || f.seccion === 'fecha',
    );
    if (faltas.length > 0) return respuestaDeFaltas(faltas);
    const [v] = reporte.viajes;
    const ajenas = eleccionesAjenas(await opcionesDeLaObra(obraId), {
      materialId: v.materialId!,
      vehiculoId: v.vehiculoId!,
      conductorId: v.conductorId!,
      origenId: v.origenId!,
      destino: v.destino!,
    });
    if (ajenas.length > 0) return respuestaDeFaltas(ajenas.map((a) => ({ seccion: 'viajes', renglon: 0, mensaje: a.mensaje })));
    // El id del renglón original: el mismo que habría tenido guardado solo. Escribir
    // primero y marcar después: repetir la escritura no duplica.
    await guardarViajes(mensajeId, reporte, obraId, sesion, [renglon]);
    if (!(await resolverApartado(sesion, id, 'guardada'))) return yaResuelta();
    return { guardado: 'cantera' };
  }

  if (seccion === 'almacen') {
    const faltas = await faltasDelAlmacen(reporte, obraId);
    if (faltas.length > 0) return respuestaDeFaltas(faltas);
    const escrito = await escribirReporteDeAlmacen({ mensajeId, obraId, aprobadoPor: sesion.id, reporte, claveDeIds });
    if (escrito.resultado !== null) {
      return errorDePeticion('El stock o un material cambiaron mientras se guardaba. Vuelva a intentarlo.', 409);
    }
    if (!(await resolverApartado(sesion, id, 'guardada'))) return yaResuelta();
    return { guardado: 'almacen' };
  }

  if (seccion === 'mantenimientos') {
    const faltas = faltasDelReporte(reporte, { hoy: fechaDeJornada(), claseDeMedidor: () => 'horometro' }).filter(
      (f) => f.seccion === 'mantenimientos' || f.seccion === 'fecha',
    );
    if (faltas.length > 0) return respuestaDeFaltas(faltas);
    // Escribir primero y marcar después: el id de máquina, clase y día no duplica.
    await guardarMantenimientos({ mensajeId, obraId, reporte, actor: sesion });
    if (!(await resolverApartado(sesion, id, 'guardada'))) return yaResuelta();
    return { guardado: 'mantenimiento' };
  }

  if ((SECCIONES_DE_BITACORA as readonly string[]).includes(seccion)) {
    const catalogos = await catalogosDeLaObra(obraId, [fecha]);
    // Una máquina completada solo con la final empieza donde terminó el día anterior
    // (spec 029, RF-7), como al guardarse sola.
    if (seccion === 'maquinaria') reporte = completarIniciales(reporte, await lecturasAnteriores(obraId, fecha));
    const faltas = faltasDelReporte(reporte, {
      hoy: fechaDeJornada(),
      claseDeMedidor: (vehiculoId) => catalogos.claseDe.get(vehiculoId) ?? 'horometro',
      lecturaDe: catalogos.lecturaDe,
      actividades: catalogos.catalogos.actividades,
    }).filter((f) => f.seccion === seccion || f.seccion === 'fecha');
    if (faltas.length > 0) return respuestaDeFaltas(faltas);
    const enBitacora = await guardarEnBitacora({
      mensajeId,
      reporte,
      obraId,
      actor: sesion,
      autorNombre: excepcion.autorDelMensaje,
      enviadoEn: excepcion.enviadoEnDelMensaje,
      fotos: new Map(),
      viajesPendientes: false,
      claveDeIds,
    });
    if (enBitacora instanceof Response) return enBitacora;
    if (!(await resolverApartado(sesion, id, 'guardada'))) return yaResuelta();
    return { guardado: 'bitacora' };
  }

  return errorDePeticion('Este renglón no se puede completar aquí.', 400);
}

/**
 * Dice si un posible repetido lo es o no (060/RF-19 a RF-22), y responde cómo quedó. Solo de un
 * renglón que hoy se ve en la bitácora de su día: si puede estar repetido depende de los demás.
 */
export async function decidirRepetido(
  sesion: PersonaEnSesion,
  id: string,
  repetido: boolean,
): Promise<{ estado: EstadoSinConfirmar } | Response> {
  const excepcion = await leerExcepcion(sesion, id);
  if (!excepcion) return noEncontrado('ese renglón');
  if (!puedeAtender(sesion, excepcion)) return sinPermiso();
  if (excepcion.estado !== 'pendiente') return yaResuelta();
  const bloqueo = await bloqueado(excepcion);
  if (bloqueo) return bloqueo;

  const { empresaId, dia } = excepcion;
  const comoEsta = async () => (empresaId && excepcion.enBitacora ? estadoEnElDia(empresaId, dia, id) : null);
  if (!sePuedeDecidirRepetido(await comoEsta(), excepcion.repetido)) {
    return errorDePeticion('Este renglón no está marcado como posible repetido. Vuelva a abrir la bitácora.', 409);
  }
  if (!(await marcarRepetido(id, repetido))) return yaResuelta();
  const estado = await comoEsta();
  return estado ? { estado } : yaResuelta();
}

/** Descarta un renglón con motivo (RF-63): queda en la lista de descartados, no se borra. */
export async function descartarExcepcion(
  sesion: PersonaEnSesion,
  id: string,
  motivo: string,
): Promise<{ descartado: true } | Response> {
  const excepcion = await leerExcepcion(sesion, id);
  if (!excepcion) return noEncontrado('ese renglón');
  if (!puedeAtender(sesion, excepcion)) return sinPermiso();
  if (excepcion.estado !== 'pendiente') return yaResuelta();
  const bloqueo = await bloqueado(excepcion);
  if (bloqueo) return bloqueo;
  if (!(await resolverApartado(sesion, id, 'descartada', motivo))) return yaResuelta();
  return { descartado: true };
}
