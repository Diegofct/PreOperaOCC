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
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { bitacorasEmpresa, whatsappExcepciones, whatsappGrupos, whatsappMensajes } from '@/db/servidor/esquema';
import type { SeccionesDeLaBitacoraOcc } from '@/shared/rules/bitacora-occ';
import type { EmpresaId } from '@/shared/rules/empresas';
import {
  repartirDelDia,
  type EstadoSinConfirmar,
  type RenglonApartadoDelDia,
  type RenglonDelDiaSinConfirmar,
  type SinConfirmarDelDia,
} from '@/shared/rules/por-confirmar';

import { diaDelMensaje, empresaDelMensaje } from './obra';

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
  if (dias.length === 0) return new Map();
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
        sql`${empresaDelMensaje} = ${empresaId}`,
        inArray(
          sql`(${diaDelMensaje})::text`,
          dias.map((d) => d.fecha),
        ),
      ),
    )
    .orderBy(asc(whatsappMensajes.enviadoEn), asc(whatsappExcepciones.seccion), asc(whatsappExcepciones.renglon));

  const porFecha = new Map<string, RenglonApartadoDelDia[]>();
  for (const { fecha, autorNombre, autorId, enviadoEn, recibidoEn, ...fila } of filas) {
    const renglon = {
      ...fila,
      reportadoPor: autorNombre?.trim() || autorId,
      enviadoEn: enviadoEn.toISOString(),
      recibidoEn: recibidoEn.toISOString(),
    };
    porFecha.set(fecha, [...(porFecha.get(fecha) ?? []), renglon]);
  }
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

/** Cómo se ve un renglón en la bitácora vigente de su día, o `null` si ahí no está sin confirmar. */
export async function estadoEnElDia(empresaId: EmpresaId, fecha: string, id: string): Promise<EstadoSinConfirmar | null> {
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
export async function traerElAnexo(dia?: { empresaId: EmpresaId; fecha: string }): Promise<number> {
  const delDia = dia
    ? sql`and ${bitacorasEmpresa.empresaId} = ${dia.empresaId} and ${bitacorasEmpresa.fecha} = ${dia.fecha}`
    : sql``;
  const traidos = await baseServidor().execute(sql`
    with tarde as (
      select ${whatsappExcepciones.id} as excepcion_id, ${whatsappMensajes.id} as mensaje_id
      from ${whatsappExcepciones}
      join ${whatsappMensajes} on ${whatsappMensajes.id} = ${whatsappExcepciones.mensajeId}
      join ${whatsappGrupos} on ${whatsappGrupos.id} = ${whatsappMensajes.grupoId}
      join ${bitacorasEmpresa} on ${bitacorasEmpresa.empresaId}::text = ${empresaDelMensaje}
        and ${bitacorasEmpresa.fecha} = ${diaDelMensaje}
      where ${whatsappExcepciones.enBitacora}
        and ${whatsappExcepciones.renglon} is null
        and ${whatsappExcepciones.estado} = 'pendiente'
        and ${whatsappMensajes.estado} = 'guardado'
        and ${bitacorasEmpresa.anuladoEn} is null
        and ${bitacorasEmpresa.cerradoEn} is null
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
