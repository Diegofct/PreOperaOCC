/**
 * Lo que está en la bitácora **sin confirmar** (spec 060): leerlo con su día. **Solo
 * servidor.**
 *
 * Esos renglones viven en `whatsapp_excepciones` con `en_bitacora`, y no dentro de las
 * secciones de la bitácora: las secciones solo llevan lo confirmado. Aquí se juntan con su
 * día; cómo se reparten entre el día y el anexo lo decide `repartirDelDia`.
 *
 * Quien llama ya comprobó el alcance: recibe las bitácoras que esa persona puede ver y no
 * busca otras, así que nadie ve un renglón de un día que no alcanza (RF-36).
 *
 * También trae a la bitácora nueva lo del anexo de una anulada (`traerElAnexo`).
 */
import { and, asc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { bitacorasEmpresa, partesDeObra, whatsappExcepciones, whatsappGrupos, whatsappMensajes } from '@/db/servidor/esquema';
import type { SeccionesDeLaBitacoraOcc } from '@/shared/rules/bitacora-occ';
import type { EmpresaId } from '@/shared/rules/empresas';
import {
  repartirDelDia,
  type EstadoSinConfirmar,
  type RenglonApartadoDelDia,
  type RenglonDelDiaSinConfirmar,
  type SinConfirmarDelDia,
} from '@/shared/rules/por-confirmar';

import { diaDelMensaje, empresaDelMensaje, obraDelMensaje } from './obra';

/** Lo que hace falta de la bitácora vigente de un día de una empresa. */
export interface DiaDeEmpresaParaRepartir extends Pick<SeccionesDeLaBitacoraOcc, 'estadoEquipos' | 'listas'> {
  fecha: string;
  cerradoEn: Date | null;
  sinConfirmar: RenglonDelDiaSinConfirmar[] | null;
}

/**
 * Lo sin confirmar y el anexo de unos días de una empresa, por fecha. Todos los días
 * pedidos vienen en la respuesta, aunque no tengan nada.
 */
export async function sinConfirmarDeEmpresa(
  empresaId: EmpresaId,
  dias: readonly DiaDeEmpresaParaRepartir[],
): Promise<Map<string, SinConfirmarDelDia>> {
  const porFecha = await apartadosPorFecha(
    sql`${empresaDelMensaje} = ${empresaId}`,
    dias.map((d) => d.fecha),
  );
  return new Map(
    dias.map((dia) => [
      dia.fecha,
      repartirDelDia(porFecha.get(dia.fecha) ?? [], {
        // Cerrada antes de la 060 no tiene copia: nada sin confirmar, y lo nuevo es del anexo.
        copia: dia.cerradoEn ? (dia.sinConfirmar ?? []) : null,
        confirmados: dia.estadoEquipos.map((r) => ({ id: r.id, seccion: 'estado_equipos', vehiculoId: r.vehiculoId })),
        reemplazados: dia.listas.map((l) => l.mensajeId),
      }),
    ]),
  );
}

/** Lo que hace falta de una bitácora de obra. */
export interface ParteParaRepartir extends Pick<typeof partesDeObra.$inferSelect, 'obraId' | 'fecha' | 'cerradoEn' | 'sinConfirmar' | 'maquinaria'> {
  anuladoEn?: Date | null;
}

/**
 * Lo sin confirmar y el anexo de una bitácora de obra. La anulada es un documento terminado:
 * solo lo que quedó en su copia, porque lo demás ya es de la que se abrió después (RF-66).
 */
export async function sinConfirmarDeObra(parte: ParteParaRepartir): Promise<SinConfirmarDelDia> {
  if (parte.anuladoEn) return { sinConfirmar: parte.sinConfirmar ?? [], anexo: [] };
  const porFecha = await apartadosPorFecha(sql`${obraDelMensaje} = ${parte.obraId}`, [parte.fecha]);
  return repartirElParte(porFecha.get(parte.fecha) ?? [], parte);
}

/**
 * Lo mismo para varias bitácoras vigentes de una obra, con una sola consulta: es lo que leen los
 * reportes de un periodo (RF-28 a RF-35).
 */
export async function sinConfirmarDeLosPartes(
  obraId: string,
  partes: readonly Omit<ParteParaRepartir, 'obraId'>[],
): Promise<({ fecha: string } & SinConfirmarDelDia)[]> {
  const porFecha = await apartadosPorFecha(sql`${obraDelMensaje} = ${obraId}`, partes.map((p) => p.fecha));
  return partes.map((parte) => ({ fecha: parte.fecha, ...repartirElParte(porFecha.get(parte.fecha) ?? [], parte) }));
}

/** Lo sin confirmar de las bitácoras **abiertas** de todas las obras, por obra y día (RF-39). */
export async function sinConfirmarDeLasAbiertas(): Promise<{ obraId: string; fecha: string; renglones: RenglonDelDiaSinConfirmar[] }[]> {
  const abiertas = await baseServidor()
    .select({
      obraId: partesDeObra.obraId,
      fecha: partesDeObra.fecha,
      cerradoEn: partesDeObra.cerradoEn,
      sinConfirmar: partesDeObra.sinConfirmar,
      maquinaria: partesDeObra.maquinaria,
    })
    .from(partesDeObra)
    .where(and(isNull(partesDeObra.anuladoEn), isNull(partesDeObra.cerradoEn)));
  const obras = [...new Set(abiertas.map((p) => p.obraId))];
  const dias = await Promise.all(
    obras.map(async (obraId) => {
      const partes = await sinConfirmarDeLosPartes(obraId, abiertas.filter((p) => p.obraId === obraId));
      return partes.map(({ fecha, sinConfirmar }) => ({ obraId, fecha, renglones: sinConfirmar }));
    }),
  );
  return dias.flat().filter((d) => d.renglones.length > 0);
}

function repartirElParte(apartados: readonly RenglonApartadoDelDia[], parte: Omit<ParteParaRepartir, 'obraId'>): SinConfirmarDelDia {
  return repartirDelDia(apartados, {
    copia: parte.cerradoEn ? (parte.sinConfirmar ?? []) : null,
    confirmados: parte.maquinaria.map((m) => ({ id: m.id ?? m.vehiculoId, seccion: 'maquinaria', vehiculoId: m.vehiculoId })),
    reemplazados: [],
  });
}

/** Los renglones apartados que están en la bitácora de un dueño, por el día de su mensaje. */
async function apartadosPorFecha(delDueno: SQL, fechas: readonly string[]): Promise<Map<string, RenglonApartadoDelDia[]>> {
  if (fechas.length === 0) return new Map();
  const filas = await baseServidor()
    .select({
      id: whatsappExcepciones.id,
      mensajeId: whatsappExcepciones.mensajeId,
      seccion: whatsappExcepciones.seccion,
      renglon: whatsappExcepciones.renglon,
      clase: whatsappExcepciones.clase,
      repetido: whatsappExcepciones.repetido,
      motivo: whatsappExcepciones.motivo,
      datos: whatsappExcepciones.datos,
      texto: whatsappMensajes.texto,
      autorNombre: whatsappMensajes.autorNombre,
      autorId: whatsappMensajes.autorId,
      enviadoEn: whatsappMensajes.enviadoEn,
      recibidoEn: whatsappMensajes.recibidoEn,
      // Spec 061: su reporte espera una decisión.
      segundoDe: whatsappMensajes.segundoDe,
      // Como texto: es lo que se compara con la fecha de la bitácora.
      fecha: sql<string>`(${diaDelMensaje})::text`,
    })
    .from(whatsappExcepciones)
    .innerJoin(whatsappMensajes, eq(whatsappMensajes.id, whatsappExcepciones.mensajeId))
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .where(
      and(
        eq(whatsappExcepciones.enBitacora, true),
        eq(whatsappExcepciones.estado, 'pendiente'),
        delDueno,
        inArray(sql`(${diaDelMensaje})::text`, [...fechas]),
      ),
    )
    .orderBy(asc(whatsappMensajes.enviadoEn), asc(whatsappExcepciones.seccion), asc(whatsappExcepciones.renglon));

  const porFecha = new Map<string, RenglonApartadoDelDia[]>();
  for (const { fecha, autorNombre, autorId, enviadoEn, recibidoEn, segundoDe, ...fila } of filas) {
    const renglon = {
      ...fila,
      reportadoPor: autorNombre?.trim() || autorId,
      enviadoEn: enviadoEn.toISOString(),
      recibidoEn: recibidoEn.toISOString(),
      ...(segundoDe ? { segundoDe } : {}),
    };
    porFecha.set(fecha, [...(porFecha.get(fecha) ?? []), renglon]);
  }
  return porFecha;
}

/** De quién es una bitácora: de una empresa o de una obra. */
export type DuenoDeLaBitacora = { empresaId: EmpresaId } | { obraId: string };

/** La bitácora vigente de una obra ese día, con lo que hace falta para repartir. */
async function parteVigente(obraId: string, fecha: string): Promise<ParteParaRepartir | null> {
  const [parte] = await baseServidor()
    .select({
      obraId: partesDeObra.obraId,
      fecha: partesDeObra.fecha,
      cerradoEn: partesDeObra.cerradoEn,
      sinConfirmar: partesDeObra.sinConfirmar,
      maquinaria: partesDeObra.maquinaria,
    })
    .from(partesDeObra)
    .where(and(eq(partesDeObra.obraId, obraId), eq(partesDeObra.fecha, fecha), isNull(partesDeObra.anuladoEn)))
    .limit(1);
  return parte ?? null;
}

/** ¿La bitácora de esa obra ese día está cerrada? (060/RF-51) */
export async function parteCerrado(obraId: string, fecha: string): Promise<boolean> {
  return !!(await parteVigente(obraId, fecha))?.cerradoEn;
}

/** Cómo se ve un renglón en la bitácora vigente de su día, o `null` si ahí no está sin confirmar. */
export async function estadoEnElDia(dueno: DuenoDeLaBitacora, fecha: string, id: string): Promise<EstadoSinConfirmar | null> {
  if ('obraId' in dueno) {
    const parte = await parteVigente(dueno.obraId, fecha);
    return (parte && (await sinConfirmarDeObra(parte)).sinConfirmar.find((r) => r.id === id)?.estado) ?? null;
  }
  const { empresaId } = dueno;
  const dias = await baseServidor()
    .select({
      fecha: bitacorasEmpresa.fecha,
      cerradoEn: bitacorasEmpresa.cerradoEn,
      sinConfirmar: bitacorasEmpresa.sinConfirmar,
      estadoEquipos: bitacorasEmpresa.estadoEquipos,
      listas: bitacorasEmpresa.listas,
    })
    .from(bitacorasEmpresa)
    .where(and(eq(bitacorasEmpresa.empresaId, empresaId), eq(bitacorasEmpresa.fecha, fecha), isNull(bitacorasEmpresa.anuladoEn)))
    .limit(1);
  const delDia = (await sinConfirmarDeEmpresa(empresaId, dias)).get(fecha);
  return delDia?.sinConfirmar.find((r) => r.id === id)?.estado ?? null;
}

/**
 * Lo que llegó tarde a un día que se anuló, a la bitácora que se abrió después (RF-66, D10).
 *
 * Cada mensaje que el anexo tiene entero vuelve a `pendiente` y el pulso lo procesa como si
 * acabara de llegar: ahí es donde entra a su sección, a Mantenimientos y a los medidores. Los
 * renglones sueltos no hacen falta aquí: se buscan por día, así que ya salen en la nueva.
 *
 * Se llama al abrir una bitácora, con su día, y en cada pulso sin él, por si la primera falló.
 * No depende de quién la abrió: busca lo que esté en el anexo de un día que hoy está abierto.
 * El mensaje y su fila cambian en una sola sentencia, porque no hay transacciones: a medias, o
 * el trabajo entraría y seguiría en el anexo, o saldría del anexo sin entrar.
 */
export async function traerElAnexo(
  dia?: { empresaId: EmpresaId; fecha: string } | { obraId: string; fecha: string },
): Promise<number> {
  const deEmpresa = !dia
    ? traerDe(BITACORA_DE_EMPRESA)
    : 'empresaId' in dia
      ? traerDe(BITACORA_DE_EMPRESA, { dueno: dia.empresaId, fecha: dia.fecha })
      : 0;
  const deObra = !dia
    ? traerDe(BITACORA_DE_OBRA)
    : 'obraId' in dia
      ? traerDe(BITACORA_DE_OBRA, { dueno: dia.obraId, fecha: dia.fecha })
      : 0;
  const [empresa, obra] = await Promise.all([deEmpresa, deObra]);
  return empresa + obra;
}

/** De quién es la bitácora, y la sección con que el mensaje entero queda en su anexo. */
const BITACORA_DE_EMPRESA = {
  tabla: bitacorasEmpresa,
  dueno: sql`${bitacorasEmpresa.empresaId}::text`,
  delMensaje: empresaDelMensaje,
  seccion: 'bitacora_empresa',
};
const BITACORA_DE_OBRA = {
  tabla: partesDeObra,
  dueno: sql`${partesDeObra.obraId}`,
  delMensaje: obraDelMensaje,
  seccion: 'bitacora',
};

async function traerDe(
  bitacora: typeof BITACORA_DE_EMPRESA | typeof BITACORA_DE_OBRA,
  dia?: { dueno: string; fecha: string },
): Promise<number> {
  const { tabla } = bitacora;
  const delDia = dia ? sql`and ${bitacora.dueno} = ${dia.dueno} and ${tabla.fecha} = ${dia.fecha}` : sql``;
  const traidos = await baseServidor().execute(sql`
    with tarde as (
      select ${whatsappExcepciones.id} as excepcion_id, ${whatsappMensajes.id} as mensaje_id
      from ${whatsappExcepciones}
      join ${whatsappMensajes} on ${whatsappMensajes.id} = ${whatsappExcepciones.mensajeId}
      join ${whatsappGrupos} on ${whatsappGrupos.id} = ${whatsappMensajes.grupoId}
      join ${tabla} on ${bitacora.dueno} = ${bitacora.delMensaje}
        and ${tabla.fecha} = ${diaDelMensaje}
      where ${whatsappExcepciones.enBitacora}
        and ${whatsappExcepciones.seccion} = ${bitacora.seccion}
        and ${whatsappExcepciones.renglon} is null
        and ${whatsappExcepciones.estado} = 'pendiente'
        and ${whatsappMensajes.estado} = 'guardado'
        and ${tabla.anuladoEn} is null
        and ${tabla.cerradoEn} is null
        ${delDia}
    ), resueltas as (
      update whatsapp_excepciones set estado = 'guardada', resuelta_por = null, resuelta_en = now()
      where id in (select excepcion_id from tarde)
    )
    update whatsapp_mensajes
    set estado = 'pendiente', procesado_en = null, intentos = 0, error_proceso = null, version = version + 1
    where id in (select mensaje_id from tarde) and estado = 'guardado'
    returning id`);
  return traidos.rows.length;
}
