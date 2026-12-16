/**
 * El guardado automático de un mensaje del grupo de una empresa (spec 038, RF-9 a RF-19).
 * **Solo servidor.**
 *
 * Es el gemelo de `procesarMensaje` para el grupo de OCC: mismo camino de entrada, misma
 * guardia, mismos «No se pudo guardar», pero el destino es la bitácora del día de la
 * empresa (`bitacoras_empresa`) y no la de una obra.
 *
 *  1. qué hace el mensaje: `destinoEnGrupoDeEmpresa` (RF-9g: las conversaciones no arman
 *     renglones);
 *  2. de qué día es: `diaDeEmpresa` (RF-9a, RF-9e, D12). Si dice una fecha posterior a la del
 *     envío, va al día del envío y nada se confirma (060/RF-63);
 *  3. qué equipo nombra cada renglón y qué se aparta: `leerMensajeDeEmpresa` (RF-12 a
 *     RF-12c). Lo apartado queda sin confirmar en la bitácora del día (060/RF-1);
 *  4. llevarlo al día: `llevarAlDia`, en una sola sentencia con la versión que se leyó.
 *     Si otro mensaje escribió el mismo día en medio, se lee otra vez y se reintenta
 *     (RF-15). Con el día cerrado, lo reconocido va al anexo de ese día, y de ahí no pasa:
 *     ni a Mantenimientos ni a los medidores (060/RF-52, RF-56). Si ese día se anula y se abre
 *     otra bitácora, lo del anexo se procesa otra vez y entra a la nueva (060/RF-66).
 *
 * ── Al llegar, sin esperar el día ──
 *
 * En una obra lo de la bitácora espera a que lleguen los reportes del día (024/RF-5),
 * porque el reporte diario trae el día entero. En OCC cada mensaje es un pedazo —una
 * lista, una foto, un informe— y la bitácora es un documento abierto que se va llenando:
 * se escribe al llegar. Si llegó todo lo esperado lo lleva `whatsapp_dias_empresa`
 * (T12), sin detener lo que llega.
 *
 * ── Fuera de la bitácora (T11) ──
 *
 *  · las lecturas de un equipo ligado, a sus medidores, con la misma función de la obra
 *    (RF-14, RF-12b), y solo si la bitácora no estaba cerrada, como en la obra;
 *  · los mantenimientos, al módulo Mantenimientos con la obra de cada equipo (RF-9h),
 *    vaya adonde vaya el resto, como en la obra (030/RF-36);
 *  · las fotos, a «Fotos del día» de la bitácora de la empresa (RF-8), por día.
 *
 * Repetir no duplica: los renglones llevan ids fijos por mensaje y renglón, el
 * mantenimiento sale de equipo, clase y día, y el mensaje se marca `guardado` con su
 * versión, así que un segundo intento no lo encuentra pendiente.
 */
import { and, eq, isNull, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import { bitacorasEmpresa, vehiculos, whatsappMensajes } from '@/db/servidor/esquema';
import { propuestaDeIa } from '@/features/panel/contratos';
import {
  corregirApartado,
  diaDeEmpresa,
  faltaPorRepetido,
  horaDeColombia,
  lecturaVacia,
  loReconocido,
  leerMensajeDeEmpresa,
  llevarAlDia,
  llevarRenglonAlDia,
  mantenimientosDelMensaje,
  type ClaseDeMensajeDeEmpresa,
  type CorreccionDelApartado,
  type Origen,
  type PropuestaDeEmpresa,
  type RenglonDeEmpresaApartado,
  type SeccionesDeLaBitacoraOcc,
} from '@/shared/rules/bitacora-occ';
import type { EmpresaId } from '@/shared/rules/empresas';
import { fechaDeJornada } from '@/shared/rules/jornada';
import {
  destinoEnGrupoDeEmpresa,
  EMPRESAS_CON_BITACORA_PROPIA,
  type EmpresaConGrupo,
  type VehiculoConocido,
} from '@/shared/rules/whatsapp';
import { tipoDeReporteDeEmpresa } from '@/shared/rules/whatsapp-automatico';

import { apartar, retirarLosReconocidos } from './apartados';
import { actualizarMedidores } from './aprobacion';
import { actualizarDiaDeEmpresa } from './dias-empresa';
import { sincronizarFotosDeEmpresa } from './fotos-del-dia';
import { guardarMantenimientos, type MantenimientosGuardados } from './mantenimientos';
import { traerElAnexo } from './por-confirmar';

/** Cuántas veces se vuelve a leer el día si otro mensaje escribió en medio. */
const REINTENTOS_DEL_DIA = 5;

/** Por qué lo reconocido de un mensaje está en el anexo (060/RF-52). */
const MOTIVO_DEL_ANEXO = 'La bitácora de ese día ya estaba cerrada.';

/** El mensaje como lo lee `procesarMensaje`, con lo que hace falta aquí. */
export interface MensajeDeEmpresa {
  id: string;
  version: number;
  categoria: string | null;
  enviadoEn: Date;
  /** Cuándo llegó a Kontrola: dice cuál de dos listas es la nueva. */
  recibidoEn: Date;
  propuestaIa: Record<string, unknown>;
  autorId: string;
  autorNombre: string | null;
  empresaId: EmpresaId;
}

/** Lo que queda escrito en el mensaje para el historial (como 024/RF-58). */
export interface ResultadoEnEmpresa {
  modulo: 'bitacora_empresa';
  /** La bitácora del día donde quedó; vacío si no traía nada para ella. */
  guardados: string[];
  repetidos: number;
  /** Los que están en «No se pudo guardar». */
  apartados: number;
  /** Los que quedaron sin confirmar en la bitácora del día (060/RF-1). */
  sinConfirmar: number;
  /** Llegó con el día cerrado: lo suyo está en el anexo de esa bitácora (060/RF-52). */
  anexo?: true;
  creados: number;
  fecha: string;
  fechaDudosa: boolean;
  /** Las lecturas que llegaron a los medidores (RF-14). */
  medidores?: number;
  /** Lo que fue a Mantenimientos (RF-9h). */
  mantenimientos?: MantenimientosGuardados;
}

export type ResultadoDelProcesoDeEmpresa =
  | { estado: 'no_pendiente' }
  | { estado: 'sin_destino' }
  | { estado: 'guardado'; resultado: ResultadoEnEmpresa };

/** De qué clase es el mensaje, para saber de qué día es (RF-9a, RF-9e). */
function claseDelMensaje(categoria: string | null): ClaseDeMensajeDeEmpresa {
  if (categoria === 'lista_equipos') return 'lista_equipos';
  if (categoria === 'informe_mantenimiento') return 'informe_mantenimiento';
  return 'otro';
}

/** Todos los equipos vigentes: OCC lleva la maquinaria de todas las obras (RF-12). */
export async function equiposConocidos(): Promise<VehiculoConocido[]> {
  const filas = await baseServidor()
    .select({
      id: vehiculos.id,
      codigoInterno: vehiculos.codigoInterno,
      placa: vehiculos.placa,
      codigoAnterior: vehiculos.codigoAnterior,
      obraId: vehiculos.obraId,
      tipoId: vehiculos.tipoVehiculoId,
      marca: vehiculos.marca,
      modelo: vehiculos.modelo,
      nombresWhatsapp: vehiculos.nombresWhatsapp,
      odometroKm: vehiculos.odometroKm,
      horometroH: vehiculos.horometroH,
      medidorActualizadoEn: vehiculos.medidorActualizadoEn,
      medidorDia: vehiculos.medidorDia,
    })
    .from(vehiculos)
    .where(isNull(vehiculos.eliminadoEn));
  return filas.map(({ odometroKm, horometroH, medidorActualizadoEn, medidorDia, ...equipo }) => {
    // El día del reporte del que es la lectura, como en las obras (026/RF-42).
    const fecha = medidorDia ?? (medidorActualizadoEn ? fechaDeJornada(medidorActualizadoEn.getTime()) : null);
    return { ...equipo, medidores: { odometro: { valor: odometroKm, fecha }, horometro: { valor: horometroH, fecha } } };
  });
}

/**
 * Lleva lo leído a la bitácora del día de la empresa: la abre si no existe, y escribe con
 * la versión que leyó. `cerrada` si el día ya está cerrado (RF-19).
 */
async function escribirEnElDia(datos: {
  empresaId: EmpresaId;
  fecha: string;
  /** Lo que se le hace al día: llevar un mensaje, o un renglón completado (T14). `null`: nada. */
  cambiar: (antes: SeccionesDeLaBitacoraOcc) => SeccionesDeLaBitacoraOcc | null;
}): Promise<{ bitacoraId: string } | { cerrada: true } | { sinCambio: true }> {
  const db = baseServidor();
  // Abrirla, si no hay una vigente ese día (índice único parcial, como el del parte).
  const abierta = await db.execute(sql`
    insert into bitacoras_empresa (id, empresa_id, fecha)
    values (${uuidv7()}, ${datos.empresaId}, ${datos.fecha})
    on conflict (empresa_id, fecha) where anulado_en is null do nothing
    returning id`);

  for (let intento = 0; intento < REINTENTOS_DEL_DIA; intento++) {
    const [dia] = await db
      .select({
        id: bitacorasEmpresa.id,
        version: bitacorasEmpresa.version,
        cerradoEn: bitacorasEmpresa.cerradoEn,
        estadoEquipos: bitacorasEmpresa.estadoEquipos,
        trabajos: bitacorasEmpresa.trabajos,
        actividades: bitacorasEmpresa.actividades,
        pendientes: bitacorasEmpresa.pendientes,
        lista: bitacorasEmpresa.lista,
        listas: bitacorasEmpresa.listas,
        fechaDudosa: bitacorasEmpresa.fechaDudosa,
      })
      .from(bitacorasEmpresa)
      .where(
        and(
          eq(bitacorasEmpresa.empresaId, datos.empresaId),
          eq(bitacorasEmpresa.fecha, datos.fecha),
          isNull(bitacorasEmpresa.anuladoEn),
        ),
      )
      .limit(1);
    if (!dia) throw new Error(`No se pudo abrir la bitácora de ${datos.empresaId} del ${datos.fecha}.`);
    if (dia.cerradoEn) return { cerrada: true };

    const antes: SeccionesDeLaBitacoraOcc = {
      estadoEquipos: dia.estadoEquipos,
      trabajos: dia.trabajos,
      actividades: dia.actividades,
      pendientes: dia.pendientes,
      lista: dia.lista,
      listas: dia.listas,
      fechaDudosa: dia.fechaDudosa,
    };
    const despues = datos.cambiar(antes);
    if (!despues) return { sinCambio: true };

    const [escrita] = await db
      .update(bitacorasEmpresa)
      .set({
        estadoEquipos: despues.estadoEquipos,
        trabajos: despues.trabajos,
        actividades: despues.actividades,
        pendientes: despues.pendientes,
        lista: despues.lista,
        listas: despues.listas,
        fechaDudosa: despues.fechaDudosa,
        version: sql`${bitacorasEmpresa.version} + 1`,
      })
      .where(
        and(
          eq(bitacorasEmpresa.id, dia.id),
          eq(bitacorasEmpresa.version, dia.version),
          isNull(bitacorasEmpresa.cerradoEn),
          isNull(bitacorasEmpresa.anuladoEn),
        ),
      )
      .returning({ id: bitacorasEmpresa.id });
    if (escrita) {
      // Si ese día se había anulado, lo que tenía en el anexo entra a esta (060/RF-66).
      if (abierta.rows.length > 0) await traerElAnexo({ empresaId: datos.empresaId, fecha: datos.fecha });
      return { bitacoraId: escrita.id };
    }
  }
  throw new Error(`La bitácora de ${datos.empresaId} del ${datos.fecha} cambió muchas veces seguidas: se reintenta después.`);
}

/** ¿La bitácora vigente de ese día está cerrada? Sin bitácora, no. */
export async function diaCerrado(empresaId: EmpresaId, fecha: string): Promise<boolean> {
  const [dia] = await baseServidor()
    .select({ cerradoEn: bitacorasEmpresa.cerradoEn })
    .from(bitacorasEmpresa)
    .where(and(eq(bitacorasEmpresa.empresaId, empresaId), eq(bitacorasEmpresa.fecha, fecha), isNull(bitacorasEmpresa.anuladoEn)))
    .limit(1);
  return !!dia?.cerradoEn;
}

/** Procesa un mensaje del grupo de una empresa (spec 038, RF-9 a RF-19). */
export async function procesarMensajeDeEmpresa(mensaje: MensajeDeEmpresa): Promise<ResultadoDelProcesoDeEmpresa> {
  const db = baseServidor();
  // RF-28: el grupo de una empresa sin bitácora propia (Geolab) se guarda y se ve en
  // Reportes de WhatsApp, sin armar nada; como un mensaje sin destino.
  const conBitacora = EMPRESAS_CON_BITACORA_PROPIA.includes(mensaje.empresaId as EmpresaConGrupo);
  if (!conBitacora || destinoEnGrupoDeEmpresa(mensaje.categoria) === 'ninguno') {
    // RF-9g: queda en Reportes de WhatsApp, procesado, para que el pulso no lo retome.
    await db.update(whatsappMensajes).set({ procesadoEn: new Date() }).where(eq(whatsappMensajes.id, mensaje.id));
    return { estado: 'sin_destino' };
  }

  const leida = propuestaDeIa.safeParse(mensaje.propuestaIa);
  const propuesta = leida.success ? leida.data : null;
  const occ: PropuestaDeEmpresa = propuesta?.occ ?? {};
  const clase = claseDelMensaje(mensaje.categoria);
  const fechaQueDice =
    (clase === 'lista_equipos' ? occ.lista?.fecha : clase === 'informe_mantenimiento' ? occ.informe?.fecha : null) ??
    propuesta?.fecha_evento ??
    null;
  const dia = diaDeEmpresa({ clase, fechaQueDice, enviadoEn: mensaje.enviadoEn.getTime() });

  const origen: Origen = {
    mensajeId: mensaje.id,
    reportadoPor: mensaje.autorNombre?.trim() || mensaje.autorId,
    hora: horaDeColombia(mensaje.enviadoEn.getTime()),
  };
  const lectura = leerMensajeDeEmpresa(occ, await equiposConocidos(), origen, null, dia.porRevisar ?? null, dia.fecha);
  await apartar(mensaje.id, lectura.apartados);

  // El día primero: si está cerrado, nada de este mensaje pasa de su anexo (060/RF-56).
  const guardados: string[] = [];
  let cerrada = false;
  // También con todo sin confirmar: es la bitácora donde esos renglones se ven (060/RF-67).
  if (!lecturaVacia(lectura)) {
    const escrito = await escribirEnElDia({
      empresaId: mensaje.empresaId,
      fecha: dia.fecha,
      cambiar: (antes) =>
        llevarAlDia(antes, lectura, {
          origen,
          dudosa: dia.dudosa,
          ahora: new Date().toISOString(),
          recibidoEn: mensaje.recibidoEn.toISOString(),
        }),
    });
    if ('cerrada' in escrito) cerrada = true;
    else if ('bitacoraId' in escrito) guardados.push(escrito.bitacoraId);
  } else if (lectura.lecturas.length > 0) {
    // Solo trae lecturas: no abre el día (038/RF-14), pero si está cerrado van al anexo.
    cerrada = await diaCerrado(mensaje.empresaId, dia.fecha);
  }

  // Lo reconocido queda en el anexo, en una sola fila; lo demás ya tiene la suya (060/RF-52).
  const tarde = cerrada ? loReconocido(lectura) : [];
  if (tarde.length > 0) {
    await apartar(mensaje.id, [
      { seccion: 'bitacora_empresa', renglon: null, motivo: MOTIVO_DEL_ANEXO, datos: { renglones: tarde }, enAnexo: true },
    ]);
  }
  // Si el mensaje ya se había procesado, lo que entonces no se reconoció y ahora sí (060/RF-66).
  await retirarLosReconocidos(mensaje.id, [
    ...lectura.apartados,
    ...(tarde.length > 0 ? [{ seccion: 'bitacora_empresa', renglon: null }] : []),
  ]);

  // RF-9h: también a Mantenimientos (como 030/RF-36).
  const paraMantenimiento = cerrada ? [] : mantenimientosDelMensaje(lectura);
  const enMantenimiento =
    paraMantenimiento.length > 0
      ? await guardarMantenimientos({
          mensajeId: mensaje.id,
          obraId: null,
          reporte: {
            fecha: dia.fecha,
            clima: [],
            actividades: [],
            maquinaria: [],
            personal: [],
            ensayos: [],
            viajes: [],
            notas: '',
            almacen: [],
            mantenimientos: paraMantenimiento,
          },
        })
      : null;

  // RF-14, RF-12b: solo las de un equipo ligado (ya filtradas al leer), hacia adelante.
  if (!cerrada && lectura.lecturas.length > 0) {
    await actualizarMedidores(
      lectura.lecturas.map((l) => ({ vehiculoId: l.vehiculoId, claseMedidor: l.clase, medidorFinal: l.valor })),
      dia.fecha,
    );
  }

  const resultado: ResultadoEnEmpresa = {
    modulo: 'bitacora_empresa',
    guardados,
    repetidos: 0,
    apartados: enMantenimiento?.apartados ?? 0,
    sinConfirmar: lectura.apartados.length,
    ...(cerrada ? { anexo: true as const } : {}),
    creados: 0,
    fecha: dia.fecha,
    fechaDudosa: dia.dudosa,
    ...(!cerrada && lectura.lecturas.length > 0 ? { medidores: lectura.lecturas.length } : {}),
    ...(enMantenimiento ? { mantenimientos: enMantenimiento } : {}),
  };
  const [marcado] = await db
    .update(whatsappMensajes)
    .set({
      estado: 'guardado',
      empresaDecididaId: mensaje.empresaId,
      fechaHecho: dia.fecha,
      tipoReporte: tipoDeReporteDeEmpresa(mensaje.categoria),
      procesadoEn: new Date(),
      resultado: resultado as unknown as Record<string, unknown>,
      errorProceso: null,
      version: sql`${whatsappMensajes.version} + 1`,
    })
    .where(
      and(
        eq(whatsappMensajes.id, mensaje.id),
        eq(whatsappMensajes.estado, 'pendiente'),
        eq(whatsappMensajes.version, mensaje.version),
      ),
    )
    .returning({ id: whatsappMensajes.id });
  if (!marcado) return { estado: 'no_pendiente' };
  // RF-8: sus fotos —y las de los mensajes que lo complementan— a las Fotos del día.
  await sincronizarFotosDeEmpresa(mensaje.empresaId, dia.fecha);
  // RF-16, RF-17: si con este el día ya tiene lo que se esperaba.
  await actualizarDiaDeEmpresa(mensaje.empresaId, dia.fecha);
  return { estado: 'guardado', resultado };
}

/* ── Identificar o completar un renglón (038/RF-11, 060/RF-37 a RF-47) ─── */

/** Cómo quedó un renglón que todavía no se puede confirmar (060/RF-43). */
export type FaltaDelApartado = Pick<RenglonDeEmpresaApartado, 'clase' | 'motivo' | 'datos'>;

/**
 * Identifica o completa un renglón apartado de un mensaje de empresa, con las mismas reglas que
 * si hubiera llegado bien (`corregirApartado`). Si pasa, se escribe donde habría ido: la
 * bitácora, el medidor, Mantenimientos. Si no, no escribe nada y responde la falta, con lo
 * corregido en `datos`: guardarla es de quien llama.
 *
 * Con el día cerrado no escribe en ninguna parte, tampoco en el medidor (060/RF-51).
 *
 * Los ids salen del mensaje, la sección y el renglón apartado: completarlo otra vez no lo
 * duplica, y no choca con lo que el mensaje ya llevó.
 */
export async function completarRenglonDeEmpresa(datos: {
  mensajeId: string;
  empresaId: EmpresaId;
  fecha: string;
  seccion: RenglonDeEmpresaApartado['seccion'];
  renglon: number;
  /** El renglón como está guardado: de aquí sale lo que escribieron (060/RF-46). */
  guardado: Record<string, unknown> | null;
  correccion: CorreccionDelApartado;
  /** Lo que alguien ya decidió sobre si es repetido (060/RF-19). */
  repetido: boolean | null;
  reportadoPor: string;
  enviadoEn: Date;
  actor: { id: string };
  /** Los equipos, si quien llama ya los leyó: al corregir muchos renglones seguidos. */
  equipos?: readonly VehiculoConocido[];
}): Promise<{ guardado: string } | { falta: FaltaDelApartado } | { noExiste: true } | { cerrada: true }> {
  const equipos = datos.equipos ?? (await equiposConocidos());
  const elegido = datos.correccion.vehiculoId;
  if (elegido && !equipos.some((e) => e.id === elegido)) return { noExiste: true };

  const origen: Origen = {
    mensajeId: `${datos.mensajeId}#excepcion-${datos.seccion}-${datos.renglon}`,
    reportadoPor: datos.reportadoPor,
    hora: horaDeColombia(datos.enviadoEn.getTime()),
  };
  const corregido = corregirApartado(datos.seccion, datos.guardado, datos.correccion, equipos, origen, datos.fecha);
  if (await diaCerrado(datos.empresaId, datos.fecha)) return { cerrada: true };
  if ('falta' in corregido) return corregido;
  const { lectura } = corregido;

  if (datos.seccion === 'lecturas') {
    await actualizarMedidores(
      lectura.lecturas.map((l) => ({ vehiculoId: l.vehiculoId, claseMedidor: l.clase, medidorFinal: l.valor })),
      datos.fecha,
    );
    return { guardado: 'medidores' };
  }

  // Se mira con el día que se va a escribir: otra persona pudo confirmar el mismo equipo antes.
  let falta: FaltaDelApartado | null = null;
  const escrito = await escribirEnElDia({
    empresaId: datos.empresaId,
    fecha: datos.fecha,
    cambiar: (antes) => {
      falta = faltaPorRepetido(antes, lectura, { datos: datos.guardado, repetido: datos.repetido, origen });
      return falta ? null : llevarRenglonAlDia(antes, lectura, { origen, ahora: new Date().toISOString() });
    },
  });
  if ('cerrada' in escrito) return { cerrada: true };
  if (falta) return { falta };

  // RF-9h: lo que va también a Mantenimientos, con quien lo completó como autor.
  const paraMantenimiento = mantenimientosDelMensaje(lectura);
  if (paraMantenimiento.length > 0) {
    await guardarMantenimientos({
      mensajeId: datos.mensajeId,
      obraId: null,
      actor: datos.actor,
      reporte: {
        fecha: datos.fecha,
        clima: [],
        actividades: [],
        maquinaria: [],
        personal: [],
        ensayos: [],
        viajes: [],
        notas: '',
        almacen: [],
        mantenimientos: paraMantenimiento,
      },
    });
  }
  await actualizarDiaDeEmpresa(datos.empresaId, datos.fecha);
  return { guardado: 'bitacora_empresa' };
}
