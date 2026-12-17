/**
 * «No se pudo guardar»: los renglones de un mensaje que el sistema no pudo guardar
 * solo (spec 024, RF-19, RF-60). **Solo servidor.**
 *
 * El id es fijo —mensaje, sección y renglón—, así que procesar otra vez el mensaje
 * no los duplica, y un renglón ya resuelto (guardado o descartado) no vuelve a
 * aparecer. Lo del mensaje entero (sin renglón: la fecha, la bitácora cerrada, el
 * abandono) es distinto: «guardarlo» es reintentar (RF-61), y si el reintento vuelve
 * a fallar tiene que reaparecer pendiente, con el motivo nuevo.
 *
 * Un renglón que sigue pendiente y vuelve a fallar al reprocesar el mensaje se queda
 * con el motivo nuevo (spec 026, RF-45): el viejo puede ya no ser cierto (la TFO 427
 * seguía diciendo «800 km» cuando el reporte ya traía horas).
 *
 * ── Lo que es de la bitácora (spec 060) ──
 *
 * Un renglón con clase es uno que se entendió y no coincide con lo registrado: se ve sin
 * confirmar en la bitácora de su día (060/RF-1) y no en «No se pudo guardar». Sin clase es un
 * error técnico, o algo sin bitácora a la que ir, que siguen en esa lista (060/RF-14). Manda la clase y
 * no quién llama, así que no se puede marcar uno sin decir por qué no está confirmado.
 *
 * La excepción es `enAnexo`: lo que se reconoció de un mensaje que llegó con el día cerrado. No
 * tiene clase porque no le falta nada, solo llegó tarde (060/RF-52).
 *
 * Al volver a procesar un mensaje, un renglón que ahora sí se reconoce se retira
 * (`retirarLosReconocidos`): ya está confirmado, y saldría dos veces. Queda `guardada` sin
 * persona, y por eso, a diferencia de uno que resolvió alguien, puede volver a aparecer. Y uno
 * que alguien identificó y aún está incompleto (`datos.identificadoPor`) no pierde lo que le
 * pusieron (060/RF-43).
 */
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { whatsappExcepciones } from '@/db/servidor/esquema';
import type { ClaseSinConfirmar } from '@/shared/rules/por-confirmar';
import type { RenglonApartado } from '@/shared/rules/whatsapp-automatico';

import type { Actor } from './actor';
import { idDeterminista } from './ids';

/** Por qué un mensaje entero está en el anexo (060/RF-52). */
export const MOTIVO_DEL_ANEXO = 'La bitácora de ese día ya estaba cerrada.';

/** El id fijo de un renglón apartado: mensaje, sección y renglón. */
function idDelApartado(mensajeId: string, a: Pick<RenglonApartado, 'seccion' | 'renglon'>): Promise<string> {
  return idDeterminista(mensajeId, `excepcion-${a.seccion}`, a.renglon ?? 'seccion');
}

/**
 * Lo que no tiene una bitácora a la que ir: sin la clase, que es lo que lo llevaría allá
 * (`apartar`). Es un reporte sin fecha, o un mantenimiento del grupo de una empresa, que ya pasó
 * por la bitácora de ella.
 */
export function aNoSePudoGuardar(apartados: readonly RenglonApartado[]): RenglonApartado[] {
  return apartados.map(({ clase: _clase, ...resto }) => resto);
}

/**
 * Los renglones apartados, con id fijo (RF-19, RF-60): los que traen clase, sin confirmar a la
 * bitácora de su día (060/RF-1); los demás, a «No se pudo guardar».
 */
export async function apartar(
  mensajeId: string,
  apartados: readonly (RenglonApartado & { enAnexo?: boolean })[],
): Promise<void> {
  if (apartados.length === 0) return;
  const filas = await Promise.all(
    apartados.map(async (a) => ({
      id: await idDelApartado(mensajeId, a),
      mensajeId,
      seccion: a.seccion,
      renglon: a.renglon,
      motivo: a.motivo,
      datos: (a.datos ?? null) as Record<string, unknown> | null,
      clase: a.clase ?? null,
      enBitacora: a.clase !== undefined || a.enAnexo === true,
    })),
  );
  await baseServidor()
    .insert(whatsappExcepciones)
    .values(filas)
    .onConflictDoUpdate({
      target: whatsappExcepciones.id,
      set: {
        motivo: sql`excluded.motivo`,
        datos: sql`excluded.datos`,
        clase: sql`excluded.clase`,
        enBitacora: sql`excluded.en_bitacora`,
        estado: 'pendiente',
        resueltaPor: null,
        resueltaEn: null,
      },
      where: sql`(${whatsappExcepciones.renglon} is null and ${whatsappExcepciones.estado} = 'guardada')
        or (${whatsappExcepciones.enBitacora} and ${whatsappExcepciones.estado} = 'guardada' and ${whatsappExcepciones.resueltaPor} is null)
        or (${whatsappExcepciones.estado} = 'pendiente' and ${whatsappExcepciones.datos}->>'identificadoPor' is null)`,
    });
}

/**
 * Retira de la bitácora lo que este mensaje tenía sin confirmar y en esta lectura ya no: se
 * reconoció y quedó en su sección, o dejó de ser del anexo (060/RF-66). `siguen` es lo que
 * `apartar` acaba de escribir. Se llama **después** de escribir el día: si algo falla en
 * medio, el renglón se ve dos veces hasta el reintento, pero nunca ninguna.
 */
export async function retirarLosReconocidos(
  mensajeId: string,
  siguen: readonly Pick<RenglonApartado, 'seccion' | 'renglon'>[],
  /** Solo lo de estas secciones: en una obra, cada una se lee en un momento distinto. */
  secciones?: readonly string[],
): Promise<void> {
  const ids = await Promise.all(siguen.map((a) => idDelApartado(mensajeId, a)));
  await baseServidor()
    .update(whatsappExcepciones)
    .set({ estado: 'guardada', resueltaPor: null, resueltaEn: new Date() })
    .where(
      and(
        eq(whatsappExcepciones.mensajeId, mensajeId),
        eq(whatsappExcepciones.enBitacora, true),
        eq(whatsappExcepciones.estado, 'pendiente'),
        secciones ? inArray(whatsappExcepciones.seccion, [...secciones]) : undefined,
        ids.length > 0 ? notInArray(whatsappExcepciones.id, ids) : undefined,
      ),
    );
}

/** La marca la resuelve, condicionada a que siga pendiente: si otro se adelantó, 409. */
export async function resolverApartado(
  actor: Actor,
  id: string,
  estado: 'guardada' | 'descartada',
  motivoDescarte: string | null = null,
): Promise<boolean> {
  const [hecha] = await baseServidor()
    .update(whatsappExcepciones)
    .set({ estado, resueltaPor: actor.id, resueltaEn: new Date(), motivoDescarte })
    .where(and(eq(whatsappExcepciones.id, id), eq(whatsappExcepciones.estado, 'pendiente')))
    .returning({ id: whatsappExcepciones.id });
  return !!hecha;
}

/**
 * Si un posible repetido lo es o no (060/RF-19, RF-21). Sigue pendiente: el repetido se queda a la
 * vista en la bitácora, fuera de los totales (RF-22). Condicionado como `resolverApartado`.
 */
export async function marcarRepetido(id: string, repetido: boolean): Promise<boolean> {
  const [hecha] = await baseServidor()
    .update(whatsappExcepciones)
    .set({ repetido })
    .where(and(eq(whatsappExcepciones.id, id), eq(whatsappExcepciones.estado, 'pendiente')))
    .returning({ id: whatsappExcepciones.id });
  return !!hecha;
}

/**
 * El renglón identificado al que todavía le falta algo (060/RF-43): se queda en la bitácora con
 * lo que le pusieron y quién lo hizo (RF-45). Condicionado a que siga pendiente, como `resolverApartado`.
 */
export async function dejarSinConfirmar(actor: Actor, id: string, falta: { clase: ClaseSinConfirmar; motivo: string; datos: Record<string, unknown> }): Promise<boolean> {
  const [hecha] = await baseServidor()
    .update(whatsappExcepciones)
    .set({
      clase: falta.clase,
      motivo: falta.motivo,
      // Si ahora parece repetir a otro equipo, lo que se decidió antes era de otro.
      ...(falta.clase === 'posible_repetido' ? { repetido: null } : {}),
      datos: { ...falta.datos, identificadoPor: actor.id, identificadoEn: new Date().toISOString() },
    })
    .where(and(eq(whatsappExcepciones.id, id), eq(whatsappExcepciones.estado, 'pendiente')))
    .returning({ id: whatsappExcepciones.id });
  return !!hecha;
}
