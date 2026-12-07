/**
 * Aprobadas y Pagadas de Tesorería (spec 058, RF-2 a RF-15f): lo aprobado de las tres clases en una
 * sola lista, con su estado en Tesorería.
 *
 * ── Por qué así ──
 *
 * Cada clase vive en su tabla (solicitudes de compra, de pago y requisiciones de OCC) y su propio
 * estado no dice lo que la Auxiliar necesita: si falta comprar o pagar. Aquí se juntan y a cada una
 * se le calcula el estado con `estadoEnTesoreria`, la misma regla pura que prueba
 * `verificar-reglas.ts`. Nada de eso se guarda (plan, «el estado se calcula»).
 *
 * Son pocas consultas por clase —filas, renglones, compras con lo pagado, pagos—, nunca una por
 * requisición: con 500 aprobadas tiene que responder en menos de 3 s (RNF). Los filtros se aplican
 * en la pantalla con la misma regla, como la bandeja de la 037, así que aquí va la lista entera.
 */
import { and, inArray, isNull, eq, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import {
  compraRenglones,
  compras,
  obras,
  pagos,
  requisicionesOcc,
  requisicionOccLineas,
  solicitudCompraRenglones,
  solicitudesCompra,
  solicitudesPago,
} from '@/db/servidor/esquema';
import type { RequisicionEnTesoreria, TesoreriaAprobadas } from '@/features/panel/contratos';
import { nombreDeEmpresa, type EmpresaId } from '@/shared/rules/empresas';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { numeroDeRequisicionOcc } from '@/shared/rules/requisicion-occ';
import { numeroQueSeVe } from '@/shared/rules/requisiciones';
import { estadoEnTesoreria, ordenDeAprobadas, ordenDePagadas, resumenDeAprobadas } from '@/shared/rules/tesoreria';

/** RF-2, RF-5: las de compra que ya se aprobaron, compradas o no, recibidas o no. */
const COMPRA_APROBADA = ['aprobada', 'comprada', 'recibida_en_parte', 'recibida'] as const;
/** RF-3, RF-5: las de pago aprobadas, con o sin pagos. */
const PAGO_APROBADO = ['aprobada', 'pagada_en_parte', 'pagada'] as const;
/** RF-4: las de OCC autorizadas, con o sin pagos. */
const OCC_AUTORIZADA = ['autorizada', 'pagada_en_parte', 'pagada'] as const;

const sumar = (valores: readonly number[]) => valores.reduce((total, v) => total + v, 0);
const masReciente = (fechas: readonly (string | null)[]) =>
  fechas.reduce<string | null>((max, f) => (f && (!max || f > max) ? f : max), null);

/** Lo pagado sin anular y el último día de pago, agrupado por la columna que se pida. */
function pagosAgrupados(columna: typeof pagos.compraId | typeof pagos.solicitudPagoId | typeof pagos.requisicionOccLineaId, ids: string[]) {
  if (ids.length === 0) return Promise.resolve(new Map<string, { pagado: number; ultimo: string | null }>());
  return baseServidor()
    .select({ id: columna, pagado: sql<string>`sum(${pagos.valor})`, ultimo: sql<string | null>`max(${pagos.fecha})` })
    .from(pagos)
    .where(and(inArray(columna, ids), isNull(pagos.anuladoEn)))
    .groupBy(columna)
    .then((filas) => new Map(filas.map((f) => [f.id as string, { pagado: Number(f.pagado), ultimo: f.ultimo }])));
}

const lugarDe = (f: { empresaId: EmpresaId | null; obraId: string | null; obraNombre: string | null }) =>
  f.empresaId
    ? { tipo: 'empresa' as const, id: f.empresaId, nombre: nombreDeEmpresa(f.empresaId) }
    : { tipo: 'obra' as const, id: f.obraId ?? '', nombre: f.obraNombre ?? '' };

/** Las de compra (RF-2, RF-5), con renglones, compras vigentes y lo pagado de cada una. */
async function deCompra(): Promise<RequisicionEnTesoreria[]> {
  const db = baseServidor();
  const filas = await db
    .select({
      id: solicitudesCompra.id,
      numero: solicitudesCompra.numero,
      numeroRequisicion: solicitudesCompra.numeroRequisicion,
      empresaId: solicitudesCompra.empresaId,
      obraId: solicitudesCompra.obraId,
      obraNombre: obras.nombre,
      paraCuando: solicitudesCompra.paraCuando,
      urgente: solicitudesCompra.urgente,
      paraQue: solicitudesCompra.paraQue,
      proveedorSugerido: solicitudesCompra.proveedorSugerido,
      valorEstimado: solicitudesCompra.valorEstimado,
    })
    .from(solicitudesCompra)
    .leftJoin(obras, eq(obras.id, solicitudesCompra.obraId))
    .where(inArray(solicitudesCompra.estado, [...COMPRA_APROBADA]));
  if (filas.length === 0) return [];
  const ids = filas.map((f) => f.id);
  const [renglones, vigentes, enlaces] = await Promise.all([
    db
      .select({
        id: solicitudCompraRenglones.id,
        solicitudId: solicitudCompraRenglones.solicitudId,
        orden: solicitudCompraRenglones.orden,
        descripcion: solicitudCompraRenglones.descripcion,
        cantidad: solicitudCompraRenglones.cantidad,
        cantidadAprobada: solicitudCompraRenglones.cantidadAprobada,
        proveedor: solicitudCompraRenglones.proveedor,
      })
      .from(solicitudCompraRenglones)
      .where(and(inArray(solicitudCompraRenglones.solicitudId, ids), isNull(solicitudCompraRenglones.reemplazadoEn))),
    db
      .select({ id: compras.id, solicitudId: compras.solicitudId, valor: compras.valor, proveedor: compras.proveedor })
      .from(compras)
      .where(and(inArray(compras.solicitudId, ids), isNull(compras.anuladaEn))),
    db
      .select({ renglonId: compraRenglones.renglonId })
      .from(compraRenglones)
      .innerJoin(compras, eq(compras.id, compraRenglones.compraId))
      .where(and(inArray(compras.solicitudId, ids), isNull(compras.anuladaEn))),
  ]);
  const comprados = new Set(enlaces.map((e) => e.renglonId));
  const pagadoPorCompra = await pagosAgrupados(pagos.compraId, vigentes.map((c) => c.id));

  return filas.map((f) => {
    const suyos = renglones.filter((r) => r.solicitudId === f.id).sort((a, b) => a.orden - b.orden);
    const susCompras = vigentes
      .filter((c) => c.solicitudId === f.id)
      .map((c) => ({ ...c, pagado: pagadoPorCompra.get(c.id)?.pagado ?? 0, ultimo: pagadoPorCompra.get(c.id)?.ultimo ?? null }));
    const estado = estadoEnTesoreria({
      clase: 'compra',
      // Una SC de antes puede no tener cantidad aprobada: se aprobó lo pedido.
      renglones: suyos.map((r) => ({ aprobada: Number(r.cantidadAprobada ?? r.cantidad), conCompraVigente: comprados.has(r.id) })),
      compras: susCompras,
    });
    const pagado = sumar(susCompras.map((c) => c.pagado));
    const conCantidad = suyos.filter((r) => Number(r.cantidadAprobada ?? r.cantidad) > 0);
    const primero = conCantidad[0]?.descripcion ?? f.paraQue;
    return {
      id: f.id,
      clase: 'compra' as const,
      codigo: numeroQueSeVe({ tipo: 'compra', numero: f.numero, numeroRequisicion: f.numeroRequisicion }),
      lugar: lugarDe(f),
      queSePide: conCantidad.length > 1 ? `${primero} y ${conCantidad.length - 1} más` : primero,
      textos: [
        f.paraQue,
        f.proveedorSugerido,
        ...suyos.map((r) => r.descripcion),
        ...suyos.map((r) => r.proveedor ?? ''),
        ...susCompras.map((c) => c.proveedor),
      ],
      paraCuando: f.paraCuando,
      urgente: f.urgente,
      // D8: lo aprobado; sin estimado, lo que se compró.
      valor: f.valorEstimado ?? sumar(susCompras.map((c) => c.valor)),
      porPagar: sumar(susCompras.map((c) => c.valor - c.pagado)),
      pagado,
      estado,
      ultimoPago: masReciente(susCompras.map((c) => c.ultimo)),
    };
  });
}

/** Las de pago (RF-3, RF-5): su valor aprobado y lo pagado. */
async function dePago(): Promise<RequisicionEnTesoreria[]> {
  const filas = await baseServidor()
    .select({
      id: solicitudesPago.id,
      numero: solicitudesPago.numero,
      numeroRequisicion: solicitudesPago.numeroRequisicion,
      empresaId: solicitudesPago.empresaId,
      obraId: solicitudesPago.obraId,
      obraNombre: obras.nombre,
      beneficiario: solicitudesPago.beneficiario,
      beneficiarioDocumento: solicitudesPago.beneficiarioDocumento,
      paraQue: solicitudesPago.paraQue,
      valor: solicitudesPago.valor,
      valorAprobado: solicitudesPago.valorAprobado,
      paraCuando: solicitudesPago.paraCuando,
      urgente: solicitudesPago.urgente,
    })
    .from(solicitudesPago)
    .leftJoin(obras, eq(obras.id, solicitudesPago.obraId))
    .where(inArray(solicitudesPago.estado, [...PAGO_APROBADO]));
  const pagados = await pagosAgrupados(pagos.solicitudPagoId, filas.map((f) => f.id));
  return filas.map((f) => {
    const aprobado = f.valorAprobado ?? f.valor;
    const pagado = pagados.get(f.id)?.pagado ?? 0;
    return {
      id: f.id,
      clase: 'pago' as const,
      codigo: numeroQueSeVe({ tipo: 'pago', numero: f.numero, numeroRequisicion: f.numeroRequisicion }),
      lugar: lugarDe(f),
      queSePide: f.beneficiario,
      textos: [f.beneficiario, f.beneficiarioDocumento, f.paraQue],
      paraCuando: f.paraCuando,
      urgente: f.urgente,
      valor: aprobado,
      porPagar: Math.max(aprobado - pagado, 0),
      pagado,
      estado: estadoEnTesoreria({ clase: 'pago', aprobado, pagado }),
      ultimoPago: pagados.get(f.id)?.ultimo ?? null,
    };
  });
}

/** Las de OCC (RF-4): sus líneas autorizadas y lo pagado de cada una. El viernes hace de «para cuándo». */
async function deOcc(): Promise<RequisicionEnTesoreria[]> {
  const db = baseServidor();
  const filas = await db
    .select({ id: requisicionesOcc.id, numeroRequisicion: requisicionesOcc.numeroRequisicion, viernes: requisicionesOcc.viernes })
    .from(requisicionesOcc)
    .where(inArray(requisicionesOcc.estado, [...OCC_AUTORIZADA]));
  if (filas.length === 0) return [];
  const lineas = await db
    .select({
      id: requisicionOccLineas.id,
      requisicionId: requisicionOccLineas.requisicionId,
      orden: requisicionOccLineas.orden,
      beneficiario: requisicionOccLineas.beneficiario,
      concepto: requisicionOccLineas.concepto,
      valor: requisicionOccLineas.valor,
      respuesta: requisicionOccLineas.respuesta,
    })
    .from(requisicionOccLineas)
    .where(
      and(
        inArray(requisicionOccLineas.requisicionId, filas.map((f) => f.id)),
        isNull(requisicionOccLineas.quitadaEn),
        isNull(requisicionOccLineas.reemplazadaEn),
      ),
    );
  const pagadas = await pagosAgrupados(pagos.requisicionOccLineaId, lineas.map((l) => l.id));
  return filas.map((f) => {
    const suyas = lineas
      .filter((l) => l.requisicionId === f.id)
      .sort((a, b) => a.orden - b.orden)
      .map((l) => ({
        ...l,
        respuesta: l.respuesta === 'autorizada' ? ('autorizada' as const) : l.respuesta === 'no_autorizada' ? ('no_autorizada' as const) : null,
        pagado: pagadas.get(l.id)?.pagado ?? 0,
        ultimo: pagadas.get(l.id)?.ultimo ?? null,
      }));
    const autorizadas = suyas.filter((l) => l.respuesta === 'autorizada');
    const beneficiarios = [...new Set(autorizadas.map((l) => l.beneficiario))];
    const valor = sumar(autorizadas.map((l) => l.valor));
    const pagado = sumar(autorizadas.map((l) => l.pagado));
    return {
      id: f.id,
      clase: 'occ' as const,
      codigo: numeroDeRequisicionOcc(f.numeroRequisicion),
      lugar: { tipo: 'empresa' as const, id: 'occ', nombre: nombreDeEmpresa('occ') },
      queSePide: beneficiarios.length > 1 ? `${beneficiarios[0]} y ${beneficiarios.length - 1} más` : (beneficiarios[0] ?? ''),
      textos: [...autorizadas.map((l) => l.beneficiario), ...autorizadas.map((l) => l.concepto)],
      paraCuando: f.viernes,
      // OCC no marca urgencia: va por su viernes (RF-15).
      urgente: false,
      valor,
      porPagar: Math.max(valor - pagado, 0),
      pagado,
      estado: estadoEnTesoreria({ clase: 'occ', lineas: suyas }),
      ultimoPago: masReciente(autorizadas.map((l) => l.ultimo)),
    };
  });
}

/**
 * Aprobadas (lo que no está Pagado) y Pagadas, en su orden, con el resumen de Aprobadas entero
 * (RF-13) y el día con que se marcó lo vencido. Quién entra lo decide la ruta (`tesoreria·listar`).
 */
export async function aprobadasYPagadas(): Promise<TesoreriaAprobadas> {
  const hoy = fechaDeJornada();
  const todas = (await Promise.all([deCompra(), dePago(), deOcc()])).flat();
  const aprobadas = todas.filter((f) => f.estado !== 'pagada');
  return {
    aprobadas: ordenDeAprobadas(aprobadas, hoy),
    pagadas: ordenDePagadas(todas.filter((f) => f.estado === 'pagada')),
    resumen: resumenDeAprobadas(aprobadas, hoy),
    hoy,
  };
}
