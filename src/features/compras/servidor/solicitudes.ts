/**
 * Las solicitudes de compra del grupo (spec 036). **Solo servidor.**
 *
 * ── Dónde ──
 *
 * Una solicitud es de un lugar —una obra, OCC o Geolab—, y cada pedido trae el suyo
 * (`?empresa=` o `?obraId=`), como en Documentos y Recursos Humanos. Quién entra lo dicen
 * las reglas del menú: `alcanzaLaEmpresa` y `alcanzaLaObraDeLaRuta` (RF-2, RF-28). Pedir
 * otro lugar es un 403 que lo dice; Elemental y Proyectos no tienen solicitudes propias.
 *
 * ── Los valores ──
 *
 * El valor estimado y el de las compras salen solo para quien `veLosValores` (RF-31). Para
 * el almacenista el campo no se manda: ni en `null`.
 */
import { and, asc, desc, eq, gte, inArray, isNull, lte, sql, type SQL } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import {
  almacenMateriales,
  compraRenglones,
  compras,
  obras,
  pagos,
  recepcionesCompra,
  solicitudCompraEventos,
  solicitudCompraRenglones,
  requisicionObraImportaciones,
  solicitudesCompra,
  usuarios,
} from '@/db/servidor/esquema';
import type {
  BandejaDeCompras,
  GastoDeCompras,
  SolicitudDetallada,
  SolicitudEnElLugar,
  SolicitudesDelLugar,
} from '@/features/panel/contratos';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { errorDePeticion, noEncontrado } from '@/features/servidor/respuestas';
import {
  aprobacionDeLaSolicitud,
  camposCorregidos,
  fechaMasCercana,
  faltaDelMotivo,
  faltasDeLaSolicitud,
  marcasDeLaSolicitud,
  numeroDeSolicitud,
  faltasDeMaterialesPerdidos,
  ordenDeLaBandeja,
  ordenDelLugar,
  pasaLosFiltros,
  PASOS_DE_SOLICITUD,
  porQueNoPuedeDar,
  proveedorDelRenglonQueSeGuarda,
  puedeDar,
  resumenDeLaBandeja,
  veLosValores,
  yaLaDecidioOtro,
  valorEstimadoDeLosRenglones,
  type DatosDeLaSolicitud,
  type EstadoDeSolicitud,
  type FiltrosDeLaBandeja,
} from '@/shared/rules/compras';
import { ocupantesDeLaCadena, requisicionEnElDetalle } from '@/features/requisiciones/servidor/cadena';
import { imputarLaCompra, planificacionDeLosRenglones } from '@/features/requisiciones/servidor/planificacion';
import { cambiosSinValores, type ImputacionPedida } from '@/shared/rules/requisicion-planificacion';
import { alcanzaLaEmpresa, alcanzaLaObraDeLaRuta, esEmpresa, nombreDeEmpresa } from '@/shared/rules/empresas';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { alcanza } from '@/shared/rules/permisos';
import { estaPorCotizar, numeroQueSeVe, pasoInicial, proveedorQueSeVe } from '@/shared/rules/requisiciones';

/** El lugar de un pedido, ya comprobado. */
export type LugarDeLaSolicitud =
  | { tipo: 'empresa'; empresaId: 'occ' | 'geolab' }
  | { tipo: 'obra'; obraId: string; activa: boolean };

/**
 * El lugar que se pidió, si quien pide entra a él (RF-2, RF-28). Una empresa o una obra,
 * nunca las dos ni ninguna. Elemental no pide (D1) y Proyectos pide desde cada obra.
 * Las solicitudes de pago (spec 037) usan el mismo lugar con las mismas reglas: `de` dice
 * de cuáles se habla en los mensajes.
 */
export async function lugarDeLaSolicitud(
  sesion: PersonaEnSesion,
  pedido: { empresa: string | null; obraId: string | null },
  de: 'de compra' | 'de pago' = 'de compra',
): Promise<LugarDeLaSolicitud | Response> {
  const { empresa, obraId } = pedido;
  const sinPermiso = `No tiene acceso a las solicitudes ${de} de ese lugar.`;
  if (Boolean(empresa) === Boolean(obraId)) return errorDePeticion('Diga de qué empresa u obra son las solicitudes.');

  if (empresa) {
    if (empresa !== 'occ' && empresa !== 'geolab') {
      return esEmpresa(empresa)
        ? errorDePeticion(`Esa empresa no tiene solicitudes ${de} propias.`)
        : noEncontrado('esa empresa');
    }
    if (!alcanzaLaEmpresa(sesion.rol, empresa)) return errorDePeticion(sinPermiso, 403);
    return { tipo: 'empresa', empresaId: empresa };
  }

  const id = obraId as string;
  if (!alcanzaLaObraDeLaRuta(sesion, id)) return errorDePeticion(sinPermiso, 403);
  const [obra] = await baseServidor()
    .select({ id: obras.id, activa: obras.activa, eliminadoEn: obras.eliminadoEn })
    .from(obras)
    .where(eq(obras.id, id))
    .limit(1);
  if (!obra) return noEncontrado('esa obra');
  return { tipo: 'obra', obraId: id, activa: obra.activa && !obra.eliminadoEn };
}

function condicionDelLugar(lugar: LugarDeLaSolicitud) {
  return lugar.tipo === 'empresa'
    ? eq(solicitudesCompra.empresaId, lugar.empresaId)
    : eq(solicitudesCompra.obraId, lugar.obraId);
}

/**
 * Las solicitudes del lugar en el orden de RF-24, con sus renglones, los proveedores de sus
 * compras vigentes y las marcas de hoy (RF-25). Buscar lo hace la pantalla (RF-26): son las
 * de un lugar, y así responde mientras se escribe.
 */
export async function solicitudesDelLugar(
  sesion: PersonaEnSesion,
  lugar: LugarDeLaSolicitud,
): Promise<SolicitudesDelLugar> {
  return {
    solicitudes: ordenDelLugar(await listarSolicitudes(sesion, condicionDelLugar(lugar))),
    sePuedePedir: lugar.tipo === 'empresa' || lugar.activa,
  };
}

/**
 * Las solicitudes que cumplen la condición —las de un lugar, o todas para la bandeja—, cada
 * una con su lugar, quien la pidió, sus renglones, los proveedores de sus compras vigentes y
 * las marcas de hoy (RF-25). El valor estimado, solo para quien `veLosValores` (RF-31).
 */
async function listarSolicitudes(sesion: PersonaEnSesion, condicion?: SQL): Promise<SolicitudEnElLugar[]> {
  const db = baseServidor();
  const filas = await db
    .select({
      id: solicitudesCompra.id,
      numero: solicitudesCompra.numero,
      numeroRequisicion: solicitudesCompra.numeroRequisicion,
      empresaId: solicitudesCompra.empresaId,
      obraId: solicitudesCompra.obraId,
      obraNombre: obras.nombre,
      estado: solicitudesCompra.estado,
      urgente: solicitudesCompra.urgente,
      paraCuando: solicitudesCompra.paraCuando,
      paraQue: solicitudesCompra.paraQue,
      proveedorSugerido: solicitudesCompra.proveedorSugerido,
      valorEstimado: solicitudesCompra.valorEstimado,
      pedidaPorId: solicitudesCompra.pedidaPor,
      pedidaPorNombre: usuarios.nombreCompleto,
      pedidaEn: solicitudesCompra.pedidaEn,
      version: solicitudesCompra.version,
    })
    .from(solicitudesCompra)
    .innerJoin(usuarios, eq(usuarios.id, solicitudesCompra.pedidaPor))
    .leftJoin(obras, eq(obras.id, solicitudesCompra.obraId))
    .where(condicion);

  const ids = filas.map((f) => f.id);
  const [renglones, proveedores] = ids.length
    ? await Promise.all([
        db
          .select({
            solicitudId: solicitudCompraRenglones.solicitudId,
            descripcion: solicitudCompraRenglones.descripcion,
            cantidad: solicitudCompraRenglones.cantidad,
            unidad: solicitudCompraRenglones.unidad,
          })
          .from(solicitudCompraRenglones)
          .where(and(inArray(solicitudCompraRenglones.solicitudId, ids), isNull(solicitudCompraRenglones.reemplazadoEn)))
          .orderBy(asc(solicitudCompraRenglones.orden)),
        db
          .select({ solicitudId: compras.solicitudId, proveedor: compras.proveedor })
          .from(compras)
          .where(and(inArray(compras.solicitudId, ids), isNull(compras.anuladaEn))),
      ])
    : [[], []];

  const hoy = fechaDeJornada();
  const conValores = veLosValores(sesion.rol);
  return filas.map((f): SolicitudEnElLugar => {
    const solicitud: SolicitudEnElLugar = {
      id: f.id,
      numero: f.numero,
      // Spec 046: una RQ se ve con su número RQ (RF-5).
      codigo:
        f.numeroRequisicion === null
          ? numeroDeSolicitud(f.numero)
          : numeroQueSeVe({ tipo: 'compra', numero: f.numero, numeroRequisicion: f.numeroRequisicion }),
      lugar: f.empresaId
        ? { tipo: 'empresa', id: f.empresaId, nombre: nombreDeEmpresa(f.empresaId) }
        : { tipo: 'obra', id: f.obraId as string, nombre: f.obraNombre ?? '' },
      estado: f.estado,
      urgente: f.urgente,
      paraCuando: f.paraCuando,
      paraQue: f.paraQue,
      proveedorSugerido: f.proveedorSugerido,
      pedidaPor: { id: f.pedidaPorId, nombre: f.pedidaPorNombre },
      pedidaEn: f.pedidaEn.toISOString(),
      pedidaEl: fechaDeJornada(f.pedidaEn.getTime()),
      renglones: renglones
        .filter((r) => r.solicitudId === f.id)
        .map((r) => ({ descripcion: r.descripcion, cantidad: Number(r.cantidad), unidad: r.unidad })),
      proveedores: [...new Set(proveedores.filter((p) => p.solicitudId === f.id).map((p) => p.proveedor))],
      marcas: marcasDeLaSolicitud(f, hoy),
      version: f.version,
    };
    // RF-31: para el almacenista el campo no existe.
    if (conValores) solicitud.valorEstimado = f.valorEstimado;
    return solicitud;
  });
}

/**
 * Compras de Elemental (RF-3, RF-12, RF-26): las solicitudes de todo el grupo que pasan los
 * filtros, en el orden de la bandeja, y el resumen de arriba, que cuenta **todo** el grupo:
 * lo que espera a la gerencia no desaparece por filtrar.
 */
export async function bandejaDelGrupo(sesion: PersonaEnSesion, filtros: FiltrosDeLaBandeja): Promise<BandejaDeCompras> {
  // Spec 046 (RF-38, RF-47): lo que espera aprobación se decide en la bandeja «Requisiciones»;
  // Compras lleva lo aprobado, para registrar la compra, y lo cerrado.
  const todas = (await listarSolicitudes(sesion)).filter((s) => s.estado !== 'enviada' && s.estado !== 'devuelta');
  return {
    solicitudes: ordenDeLaBandeja(todas.filter((s) => pasaLosFiltros(s, filtros))),
    resumen: resumenDeLaBandeja(todas),
    total: todas.length,
  };
}

/**
 * Lo comprado por lugar entre dos fechas de compra (RF-27), sin las compras anuladas. Los
 * lugares sin compras en el rango no salen.
 */
export async function gastoPorLugar(rango: { desde: string; hasta: string }): Promise<GastoDeCompras> {
  const filas = await baseServidor()
    .select({
      empresaId: solicitudesCompra.empresaId,
      obraId: solicitudesCompra.obraId,
      obraNombre: obras.nombre,
      total: sql<string>`sum(${compras.valor})`,
      compras: sql<number>`count(*)::int`,
    })
    .from(compras)
    .innerJoin(solicitudesCompra, eq(solicitudesCompra.id, compras.solicitudId))
    .leftJoin(obras, eq(obras.id, solicitudesCompra.obraId))
    .where(and(isNull(compras.anuladaEn), gte(compras.fecha, rango.desde), lte(compras.fecha, rango.hasta)))
    .groupBy(solicitudesCompra.empresaId, solicitudesCompra.obraId, obras.nombre);

  const lugares = filas
    .map((f) => ({
      lugar: f.empresaId
        ? { tipo: 'empresa' as const, id: f.empresaId, nombre: nombreDeEmpresa(f.empresaId) }
        : { tipo: 'obra' as const, id: f.obraId as string, nombre: f.obraNombre ?? '' },
      total: Number(f.total),
      compras: f.compras,
    }))
    .sort((a, b) => b.total - a.total);
  return { ...rango, lugares, total: lugares.reduce((suma, l) => suma + l.total, 0) };
}

/**
 * Los materiales del catálogo que se nombraron, si son del Almacén de esa obra y siguen
 * vivos (RF-7). Una solicitud de OCC o Geolab no lleva materiales: el catálogo es de obra.
 */
export async function faltasDeLosMateriales(lugar: LugarDeLaSolicitud, datos: DatosDeLaSolicitud): Promise<string[]> {
  const pedidos = [...new Set(datos.renglones.map((r) => r.materialId).filter((m): m is string => Boolean(m)))];
  if (!pedidos.length) return [];
  if (lugar.tipo === 'empresa') return ['Los materiales del catálogo son del Almacén de una obra.'];
  const vivos = await baseServidor()
    .select({ id: almacenMateriales.id })
    .from(almacenMateriales)
    .where(
      and(
        inArray(almacenMateriales.id, pedidos),
        eq(almacenMateriales.obraId, lugar.obraId),
        isNull(almacenMateriales.eliminadoEn),
      ),
    );
  // Spec 056, RF-65: cada renglón que perdió su material, por su número.
  return faltasDeMaterialesPerdidos(datos.renglones, new Set(vivos.map((v) => v.id)));
}

/**
 * Pedir una compra por la ruta de la 036 (RF-7 a RF-10). Desde la 046 (RF-86, cambio del
 * 2026-11-17) en las obras, en GeoLab y en OCC se pide con una requisición: esta ruta ya no crea
 * nada y lo dice. Las SC de antes se siguen leyendo, corrigiendo y decidiendo.
 */
export async function crearSolicitud(): Promise<Response> {
  return errorDePeticion('Ahora se pide con una requisición, en «Requisiciones».', 409);
}

/* ── Una solicitud (T8) ─────────────────────────────────────────────────── */

export const MENSAJE_DE_SOLICITUD_CAMBIADA = 'La solicitud cambió mientras tanto; vuelva a cargarla.';

type FilaDeSolicitud = typeof solicitudesCompra.$inferSelect;

/**
 * La solicitud, si quien pregunta la alcanza (RF-28, RF-29): Compras de Elemental ve las de
 * todo el grupo (gerencia y Auxiliar Administrativa, RF-3, RF-4; 040/RF-4); los demás,
 * las de su lugar, con las mismas reglas que la lista. `null` si no existe o no le toca: no
 * alcanzarla es «no existe».
 */
export async function solicitudAlAlcance(sesion: PersonaEnSesion, id: string): Promise<FilaDeSolicitud | null> {
  const [fila] = await baseServidor().select().from(solicitudesCompra).where(eq(solicitudesCompra.id, id)).limit(1);
  if (!fila) return null;
  if (alcanza(sesion.rol, 'compras', 'ver')) return fila;
  if (!alcanza(sesion.rol, 'solicitudes', 'ver')) return null;
  if (fila.empresaId) return alcanzaLaEmpresa(sesion.rol, fila.empresaId) ? fila : null;
  return fila.obraId && alcanzaLaObraDeLaRuta(sesion, fila.obraId) ? fila : null;
}

/**
 * Spec 058 (RF-21, RF-21a): ¿hay al menos una Auxiliar Administrativa activa en el grupo? Mientras la
 * haya, ella registra las compras; si no, la Administradora y la Gerencia, para que nada se quede parado.
 */
export async function hayAuxiliarActiva(): Promise<boolean> {
  const [auxiliar] = await baseServidor()
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(and(eq(usuarios.rol, 'auxiliar_administrativa'), eq(usuarios.activo, true), isNull(usuarios.eliminadoEn)))
    .limit(1);
  return Boolean(auxiliar);
}

async function tieneCompraVigente(solicitudId: string): Promise<boolean> {
  const [compra] = await baseServidor()
    .select({ id: compras.id })
    .from(compras)
    .where(and(eq(compras.solicitudId, solicitudId), isNull(compras.anuladaEn)))
    .limit(1);
  return Boolean(compra);
}

const nombreDe = (ids: Map<string, string>, id: string | null) => (id ? (ids.get(id) ?? '') : '');

/** La solicitud con su historia, compras y recibos, y los pasos que puede dar quien mira (RF-23). */
export async function solicitudDe(sesion: PersonaEnSesion, fila: FilaDeSolicitud): Promise<SolicitudDetallada> {
  const db = baseServidor();
  const [renglones, filasDeCompras, enlaces, recepciones, eventos, [obra], auxiliarActiva] = await Promise.all([
    db
      .select()
      .from(solicitudCompraRenglones)
      .where(and(eq(solicitudCompraRenglones.solicitudId, fila.id), isNull(solicitudCompraRenglones.reemplazadoEn)))
      .orderBy(asc(solicitudCompraRenglones.orden)),
    db.select().from(compras).where(eq(compras.solicitudId, fila.id)).orderBy(asc(compras.registradaEn)),
    db
      .select({ compraId: compraRenglones.compraId, renglonId: compraRenglones.renglonId, valor: compraRenglones.valor })
      .from(compraRenglones)
      .innerJoin(compras, eq(compras.id, compraRenglones.compraId))
      .where(eq(compras.solicitudId, fila.id)),
    db
      .select()
      .from(recepcionesCompra)
      .where(eq(recepcionesCompra.solicitudId, fila.id))
      .orderBy(asc(recepcionesCompra.en)),
    db
      .select()
      .from(solicitudCompraEventos)
      .where(eq(solicitudCompraEventos.solicitudId, fila.id))
      .orderBy(asc(solicitudCompraEventos.en)),
    fila.obraId
      ? db.select({ nombre: obras.nombre }).from(obras).where(eq(obras.id, fila.obraId)).limit(1)
      : Promise.resolve([]),
    hayAuxiliarActiva(),
  ]);

  const conValores = veLosValores(sesion.rol);
  // Spec 037, RF-19: lo pagado de cada compra; spec 058 (RF-18a): cada pago, también los anulados,
  // con su compra. Solo para quien ve los valores.
  const filasDePagos =
    conValores && filasDeCompras.length
      ? await db.select().from(pagos).where(inArray(pagos.compraId, filasDeCompras.map((c) => c.id))).orderBy(asc(pagos.registradoEn))
      : [];
  const pagadoPorCompra = new Map<string, number>();
  for (const p of filasDePagos) {
    if (!p.anuladoEn) pagadoPorCompra.set(p.compraId as string, (pagadoPorCompra.get(p.compraId as string) ?? 0) + p.valor);
  }

  const quienes = [
    fila.pedidaPor,
    ...filasDeCompras.flatMap((c) => [c.registradaPor, c.anuladaPor]),
    ...filasDePagos.flatMap((p) => [p.registradoPor, p.anuladoPor]),
    ...recepciones.map((r) => r.por),
    ...eventos.map((e) => e.por),
  ].filter((id): id is string => Boolean(id));
  const nombres = new Map(
    (
      await db
        .select({ id: usuarios.id, nombre: usuarios.nombreCompleto })
        .from(usuarios)
        .where(inArray(usuarios.id, [...new Set(quienes)]))
    ).map((u) => [u.id, u.nombre]),
  );

  // Spec 048: en una RQ de obra, a qué parte de la planificación va cada renglón, con sus cifras.
  const planificacion =
    fila.obraId && fila.numeroRequisicion !== null
      ? await planificacionDeLosRenglones(
          fila.obraId,
          fila.id,
          renglones.map((r) => ({ renglonId: r.id, imputacion: r.imputacion })),
          conValores,
        )
      : null;
  const compraVigente = filasDeCompras.some((c) => !c.anuladaEn);
  // Spec 056, RF-74 a RF-76: la compra vigente que cubre cada renglón dice su proveedor y si sigue por cotizar.
  const vigentes = new Map(filasDeCompras.filter((c) => !c.anuladaEn).map((c) => [c.id, c]));
  const compraDelRenglon = (renglonId: string) => {
    const enlace = enlaces.find((e) => e.renglonId === renglonId && vigentes.has(e.compraId));
    return enlace ? { proveedor: (vigentes.get(enlace.compraId) as (typeof filasDeCompras)[number]).proveedor } : null;
  };
  const detalle: SolicitudDetallada = {
    id: fila.id,
    numero: fila.numero,
    codigo: numeroDeSolicitud(fila.numero),
    lugar: fila.empresaId
      ? { tipo: 'empresa', id: fila.empresaId, nombre: nombreDeEmpresa(fila.empresaId) }
      : { tipo: 'obra', id: fila.obraId as string, nombre: obra?.nombre ?? '' },
    estado: fila.estado,
    urgente: fila.urgente,
    paraCuando: fila.paraCuando,
    paraQue: fila.paraQue,
    proveedorSugerido: fila.proveedorSugerido,
    pedidaPor: { id: fila.pedidaPor, nombre: nombreDe(nombres, fila.pedidaPor) },
    pedidaEn: fila.pedidaEn.toISOString(),
    marcas: marcasDeLaSolicitud(fila),
    version: fila.version,
    renglones: renglones.map((r) => ({
      id: r.id,
      orden: r.orden,
      descripcion: r.descripcion,
      materialId: r.materialId,
      cantidad: Number(r.cantidad),
      cantidadAprobada: r.cantidadAprobada === null ? null : Number(r.cantidadAprobada),
      unidad: r.unidad,
      recibido: recepciones.filter((x) => x.renglonId === r.id).reduce((suma, x) => suma + Number(x.cantidad), 0),
      necesitaEl: r.necesitaEl,
      paraQue: r.paraQue,
      ...(conValores ? { valorEstimado: r.valorEstimado } : {}),
      ...(planificacion ? { planificacion: planificacion.get(r.id) } : {}),
      // Spec 056, RF-38, RF-74 a RF-76, RF-80: lo que se ve; `porCotizar` del renglón queda como historia.
      proveedor: proveedorQueSeVe(r, compraDelRenglon(r.id), fila.proveedorSugerido),
      porCotizar: estaPorCotizar(r, compraDelRenglon(r.id)),
      estuvoPorCotizar: r.porCotizar === true,
      conProveedorPropio: r.porCotizar !== null,
      nota: r.nota,
    })),
    compras: filasDeCompras.map((c) => {
      const compra: SolicitudDetallada['compras'][number] = {
        id: c.id,
        proveedor: c.proveedor,
        fecha: c.fecha,
        factura: c.factura,
        renglonIds: enlaces.filter((e) => e.compraId === c.id).map((e) => e.renglonId),
        registradaPor: nombreDe(nombres, c.registradaPor),
        registradaEn: c.registradaEn.toISOString(),
        anulada: c.anuladaEn
          ? { en: c.anuladaEn.toISOString(), por: nombreDe(nombres, c.anuladaPor), motivo: c.motivoAnulacion ?? '' }
          : null,
      };
      // RF-31: para el almacenista el campo no existe.
      if (conValores) {
        compra.valor = c.valor;
        compra.pagado = pagadoPorCompra.get(c.id) ?? 0;
        // Spec 048, RF-47: el valor de cada renglón, si la compra lo lleva.
        const valores = enlaces.filter((e) => e.compraId === c.id && e.valor !== null).map((e) => ({ renglonId: e.renglonId, valor: e.valor as number }));
        if (valores.length) compra.valores = valores;
      }
      return compra;
    }),
    recepciones: recepciones.map((r) => ({
      id: r.id,
      renglonId: r.renglonId,
      cantidad: Number(r.cantidad),
      fecha: r.fecha,
      nota: r.nota,
      documentoId: r.documentoId,
      por: nombreDe(nombres, r.por),
      en: r.en.toISOString(),
    })),
    historia: eventos.map((e) => ({
      paso: e.paso,
      motivo: e.motivo,
      // Al aprobar, lo que cambió lleva cantidades, que ven todos; los valores y los avisos de
      // exceso de la 048, solo quien ve valores (RF-9).
      cambios: conValores ? e.cambios : cambiosSinValores(e.cambios),
      por: nombreDe(nombres, e.por),
      en: e.en.toISOString(),
    })),
    pasos: PASOS_DE_SOLICITUD.filter((paso) =>
      puedeDar(paso, sesion, {
        estado: fila.estado,
        pedidaPor: fila.pedidaPor,
        tieneCompraVigente: compraVigente,
        // Spec 046: una RQ no se decide con estos pasos, sino en su cadena.
        requisicion: fila.numeroRequisicion !== null,
        // Spec 058 (RF-21, RF-21a): quién registra la compra depende de si hay Auxiliar activa.
        hayAuxiliarActiva: auxiliarActiva,
      }),
    ),
  };
  if (conValores) {
    detalle.valorEstimado = fila.valorEstimado;
    // Spec 058 (RF-18a): cada pago con su compra, como en el detalle de una solicitud de pago.
    detalle.pagos = filasDePagos.map((p) => ({
      id: p.id,
      compraId: p.compraId as string,
      fecha: p.fecha,
      valor: p.valor,
      medio: p.medio,
      referencia: p.referencia,
      documentoId: p.documentoId,
      registradoPor: nombreDe(nombres, p.registradoPor),
      registradoEn: p.registradoEn.toISOString(),
      anulado: p.anuladoEn ? { en: p.anuladoEn.toISOString(), por: nombreDe(nombres, p.anuladoPor), motivo: p.motivoAnulacion ?? '' } : null,
    }));
  }
  // Spec 056, RF-41, RF-77, RF-83: la planilla de la que salió; al Almacenista, sin el archivo.
  if (fila.importacionId) {
    const [importacion] = await db
      .select({ nombreArchivo: requisicionObraImportaciones.nombreArchivo, mediaId: requisicionObraImportaciones.mediaId })
      .from(requisicionObraImportaciones)
      .where(eq(requisicionObraImportaciones.id, fila.importacionId))
      .limit(1);
    if (importacion) {
      detalle.importada = { nombreArchivo: importacion.nombreArchivo, mediaId: sesion.rol === 'almacenista' ? null : importacion.mediaId };
    }
  }
  // Spec 046 (RF-46, RF-82): el número RQ, el estado que se lee y la cadena.
  const requisicion = await requisicionEnElDetalle(sesion, { ...fila, tipo: 'compra' }, eventos);
  if (requisicion) {
    detalle.requisicion = requisicion;
    detalle.codigo = requisicion.codigo;
  }
  return detalle;
}

/** Los datos de la solicitud como se pidieron, para comparar al corregir. */
async function datosGuardados(fila: FilaDeSolicitud): Promise<DatosDeLaSolicitud> {
  const renglones = await baseServidor()
    .select()
    .from(solicitudCompraRenglones)
    .where(and(eq(solicitudCompraRenglones.solicitudId, fila.id), isNull(solicitudCompraRenglones.reemplazadoEn)))
    .orderBy(asc(solicitudCompraRenglones.orden));
  return {
    renglones: renglones.map((r) => ({
      descripcion: r.descripcion,
      cantidad: Number(r.cantidad),
      unidad: r.unidad,
      materialId: r.materialId,
      necesitaEl: r.necesitaEl,
      paraQue: r.paraQue,
      proveedor: r.proveedor ?? '',
      porCotizar: r.porCotizar ?? false,
      nota: r.nota ?? '',
    })),
    paraCuando: fila.paraCuando,
    urgente: fila.urgente,
    paraQue: fila.paraQue,
    proveedorSugerido: fila.proveedorSugerido,
    valorEstimado: fila.valorEstimado,
  };
}

/**
 * Sube la versión si nadie la cambió antes (no funcional: dos pasos a la vez no se pisan).
 * Es la primera escritura de cada paso: quien la gana es dueño de esa versión, y lo demás
 * se escribe después sin que otro paso pueda colarse.
 */
export async function tomarLaVersion(
  id: string,
  version: number,
  cambios: Partial<typeof solicitudesCompra.$inferInsert>,
): Promise<boolean> {
  const [tomada] = await baseServidor()
    .update(solicitudesCompra)
    .set({ ...cambios, version: version + 1, actualizadaEn: new Date() })
    .where(and(eq(solicitudesCompra.id, id), eq(solicitudesCompra.version, version)))
    .returning({ id: solicitudesCompra.id });
  return Boolean(tomada);
}

/**
 * Corrige una solicitud enviada o devuelta (RF-11): solo quien la pidió. Una devuelta vuelve
 * a enviada. Los renglones se reemplazan —todavía no hay compras que los nombren— y la
 * historia guarda qué campos cambiaron y los renglones de antes.
 *
 * Spec 046: una requisición se corrige solo devuelta (RF-36), sus renglones llevan fecha y para
 * qué (RF-10, RF-11) y, al reenviarse, vuelve a la cadena desde su primer paso, con los saltos
 * anotados (RF-31, RF-23, RF-24).
 */
export async function corregirSolicitud(
  sesion: PersonaEnSesion,
  id: string,
  pedido: DatosDeLaSolicitud & { version: number; renglones: { imputacion?: ImputacionPedida | null }[] },
): Promise<{ version: number } | Response> {
  const fila = await solicitudAlAlcance(sesion, id);
  if (!fila) return noEncontrado('esa solicitud');
  const requisicion = fila.numeroRequisicion !== null;
  const rechazo = porQueNoPuedeDar('corregir', sesion, { ...fila, tieneCompraVigente: false, requisicion });
  if (rechazo) return errorDePeticion(rechazo.mensaje, rechazo.estado);
  if (fila.version !== pedido.version) return errorDePeticion(MENSAJE_DE_SOLICITUD_CAMBIADA, 409);

  const lugar: LugarDeLaSolicitud = fila.empresaId
    ? { tipo: 'empresa', empresaId: fila.empresaId as 'occ' | 'geolab' }
    : { tipo: 'obra', obraId: fila.obraId as string, activa: true };
  // Spec 048: una RQ de obra se vuelve a imputar renglón por renglón (RF-10, RF-55), con valores
  // salvo si la corrige el Almacenista (RF-13); la cabecera es la suma de los renglones (RF-18).
  const deObra = requisicion && fila.obraId !== null;
  const delAlmacenista = sesion.rol === 'almacenista';
  const conValores = deObra && !delAlmacenista;
  // En una RQ la fecha de la cabecera es la más cercana de los renglones (046, RF-10).
  const datos = requisicion
    ? {
        ...pedido,
        paraCuando: fechaMasCercana(pedido.renglones) ?? '',
        valorEstimado: conValores ? valorEstimadoDeLosRenglones(pedido.renglones) : pedido.valorEstimado,
      }
    : pedido;
  const faltas = [
    ...faltasDeLaSolicitud(datos, undefined, { requisicion, deObra, delAlmacenista, proveedorPorRenglon: deObra }),
    ...(await faltasDeLosMateriales(lugar, datos)),
  ];
  const imputados = deObra ? await imputarLaCompra(fila.obraId as string, pedido.renglones, delAlmacenista) : null;
  if (imputados) faltas.push(...imputados.faltas);
  if (faltas.length) return Response.json({ error: faltas[0], faltas }, { status: 422 });

  // Spec 046, RF-31: una RQ reenviada vuelve a empezar la cadena según quién la pidió.
  const inicio = requisicion
    ? pasoInicial(
        sesion.rol,
        fila.obraId ? 'obra' : 'geolab',
        await ocupantesDeLaCadena(fila.obraId ? { obraId: fila.obraId } : { empresa: 'geolab' }),
      )
    : null;

  const antes = await datosGuardados(fila);
  const campos = camposCorregidos(antes, datos);
  const tomada = await tomarLaVersion(id, pedido.version, {
    estado: 'enviada',
    paso: inicio?.paso ?? null,
    paraCuando: datos.paraCuando,
    urgente: pedido.urgente,
    paraQue: pedido.paraQue.trim(),
    // Spec 056, RF-79: en una de obra el proveedor va por renglón, no en la cabecera.
    proveedorSugerido: deObra ? '' : pedido.proveedorSugerido.trim(),
    valorEstimado: datos.valorEstimado,
  });
  if (!tomada) return errorDePeticion(MENSAJE_DE_SOLICITUD_CAMBIADA, 409);

  const db = baseServidor();
  // Spec 046, RF-94: los renglones de antes no se borran (constitución, principio 4): se marcan con
  // la corrección que los reemplazó. El orden del lote importa: el evento existe antes de que los
  // renglones lo apunten, y los viejos dejan de ser vigentes antes de insertar los nuevos, que
  // reutilizan sus números de orden (el índice único es parcial sobre los vigentes).
  const eventoDeCorregir = uuidv7();
  await db.batch([
    db.insert(solicitudCompraEventos).values([
      {
        id: eventoDeCorregir,
        solicitudId: id,
        paso: 'corregir',
        cambios: [{ campos, renglonesAntes: campos.includes('lo que se pide') ? antes.renglones : undefined, ...(inicio ? { paso: inicio.paso } : {}) }],
        por: sesion.id,
      },
      ...(inicio?.saltos ?? []).map((s) => ({
        id: uuidv7(),
        solicitudId: id,
        paso: 'saltar_paso',
        motivo: s.motivo,
        cambios: [{ paso: s.paso }],
        por: sesion.id,
      })),
    ]),
    db
      .update(solicitudCompraRenglones)
      .set({ reemplazadoEn: new Date(), reemplazadoPorEvento: eventoDeCorregir })
      .where(and(eq(solicitudCompraRenglones.solicitudId, id), isNull(solicitudCompraRenglones.reemplazadoEn))),
    db.insert(solicitudCompraRenglones).values(
      pedido.renglones.map((r, i) => ({
        id: uuidv7(),
        solicitudId: id,
        orden: i + 1,
        descripcion: r.descripcion.trim(),
        materialId: r.materialId,
        cantidad: String(r.cantidad),
        unidad: r.unidad.trim(),
        necesitaEl: requisicion ? r.necesitaEl : null,
        paraQue: requisicion ? (r.paraQue?.trim() ?? null) : null,
        valorEstimado: imputados?.renglones[i].valorEstimado ?? null,
        imputacion: imputados?.renglones[i].imputacion ?? null,
        // Spec 056, RF-78, RF-81: el proveedor o «por cotizar» y la nota, como al crear.
        ...proveedorDelRenglonQueSeGuarda(r, deObra),
      })),
    ),
  ]);
  return { version: pedido.version + 1 };
}

const ESTADO_TRAS_EL_PASO = {
  cancelar: 'cancelada',
  aprobar: 'aprobada',
  rechazar: 'rechazada',
  devolver: 'devuelta',
} as const;

/**
 * Cancela, aprueba, rechaza o devuelve una solicitud (RF-11, RF-13 a RF-15). Quién y desde
 * qué estado lo dice `porQueNoPuedeDar`; el motivo, `faltaDelMotivo`; al aprobar, las
 * cantidades las revisa `aprobacionDeLaSolicitud` y la historia guarda qué se bajó.
 */
/**
 * El 409 de un paso que llegó tarde (spec 040, RF-9): si otra persona ya decidió la solicitud,
 * quién fue; si no, el mensaje de siempre. Solo se consulta cuando ya hay conflicto.
 */
async function conflictoDeSolicitud(id: string, paso: string, yo: string, mensaje: string): Promise<Response> {
  const [ultimo] = await baseServidor()
    .select({ paso: solicitudCompraEventos.paso, porId: solicitudCompraEventos.por, nombre: usuarios.nombreCompleto })
    .from(solicitudCompraEventos)
    .innerJoin(usuarios, eq(usuarios.id, solicitudCompraEventos.por))
    .where(eq(solicitudCompraEventos.solicitudId, id))
    .orderBy(desc(solicitudCompraEventos.en))
    .limit(1);
  return errorDePeticion(yaLaDecidioOtro(paso, ultimo ?? null, yo) ?? mensaje, 409);
}

export async function darPaso(
  sesion: PersonaEnSesion,
  id: string,
  pedido: { paso: keyof typeof ESTADO_TRAS_EL_PASO; version: number; motivo: string; cantidades: { renglonId: string; cantidad: number }[] },
): Promise<{ estado: EstadoDeSolicitud; version: number } | Response> {
  const fila = await solicitudAlAlcance(sesion, id);
  if (!fila) return noEncontrado('esa solicitud');
  const rechazo = porQueNoPuedeDar(pedido.paso, sesion, {
    ...fila,
    tieneCompraVigente: await tieneCompraVigente(id),
    // Spec 046: una RQ no se decide por aquí, sino en su paso de la cadena.
    requisicion: fila.numeroRequisicion !== null,
  });
  if (rechazo?.estado === 409) return conflictoDeSolicitud(id, pedido.paso, sesion.id, rechazo.mensaje);
  if (rechazo) return errorDePeticion(rechazo.mensaje, rechazo.estado);
  if (fila.version !== pedido.version) return conflictoDeSolicitud(id, pedido.paso, sesion.id, MENSAJE_DE_SOLICITUD_CAMBIADA);
  const faltaMotivo = faltaDelMotivo(pedido.paso, pedido.motivo);
  if (faltaMotivo) return errorDePeticion(faltaMotivo, 422);

  const db = baseServidor();
  let aprobacion: ReturnType<typeof aprobacionDeLaSolicitud> | null = null;
  if (pedido.paso === 'aprobar') {
    const renglones = await db
      .select()
      .from(solicitudCompraRenglones)
      .where(and(eq(solicitudCompraRenglones.solicitudId, id), isNull(solicitudCompraRenglones.reemplazadoEn)));
    aprobacion = aprobacionDeLaSolicitud(
      renglones.map((r) => ({ id: r.id, orden: r.orden, descripcion: r.descripcion, cantidad: Number(r.cantidad) })),
      pedido.cantidades,
    );
    if (aprobacion.faltas.length) {
      return Response.json({ error: aprobacion.faltas[0], faltas: aprobacion.faltas }, { status: 422 });
    }
  }

  const estado = ESTADO_TRAS_EL_PASO[pedido.paso];
  // Spec 046: fuera de «enviada» no hay paso en la cadena (cancelar una RQ que esperaba).
  if (!(await tomarLaVersion(id, pedido.version, { estado, paso: null }))) {
    return conflictoDeSolicitud(id, pedido.paso, sesion.id, MENSAJE_DE_SOLICITUD_CAMBIADA);
  }

  const evento = db.insert(solicitudCompraEventos).values({
    id: uuidv7(),
    solicitudId: id,
    paso: pedido.paso,
    motivo: pedido.motivo.trim() || null,
    cambios: aprobacion?.cambios ?? [],
    por: sesion.id,
  });
  if (aprobacion) {
    const aprobadas = Object.entries(aprobacion.aprobadas).map(([renglonId, cantidad]) =>
      db
        .update(solicitudCompraRenglones)
        .set({ cantidadAprobada: String(cantidad) })
        .where(eq(solicitudCompraRenglones.id, renglonId)),
    );
    await db.batch([evento, ...aprobadas]);
  } else {
    await evento;
  }
  return { estado, version: pedido.version + 1 };
}
