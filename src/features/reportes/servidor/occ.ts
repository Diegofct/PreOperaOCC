/**
 * El resumen de un periodo de la Bitácora de OCC (spec 060, RF-29 a RF-33, RF-35, RF-55).
 * **Solo servidor.**
 *
 * `leerResumenDeOcc` lee los días vigentes —los anulados no salen— y la cuenta la hace
 * `resumenDeOcc`. La usan la ruta del panel y el asistente, cada uno después de comprobar que esa
 * persona alcanza la bitácora (RF-36); `resumenDeEmpresa` es la de la ruta, con esa comprobación.
 */
import { and, between, eq, inArray, isNull } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { bitacorasEmpresa, vehiculos } from '@/db/servidor/esquema';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { columnasParaNombrar, nombrarVehiculo } from '@/features/servidor/placas';
import { errorDePeticion, noEncontrado } from '@/features/servidor/respuestas';
import { empresaAlAlcance } from '@/features/whatsapp/servidor/dias-empresa';
import { sinConfirmarDeEmpresa } from '@/features/whatsapp/servidor/por-confirmar';
import { faltaDelPeriodo } from '@/shared/rules/asistente';
import { equipoDelApartado, type RenglonReconocido } from '@/shared/rules/bitacora-occ';
import { esFechaReal } from '@/shared/rules/jornada';
import { resumenDeOcc, type DiaParaResumir, type ResumenDeOcc } from '@/shared/rules/resumen-occ';
import { EMPRESAS_CON_BITACORA_PROPIA } from '@/shared/rules/whatsapp';

/** El resumen de un periodo. Quien llama ya comprobó el alcance y el tamaño del periodo. */
export async function leerResumenDeOcc(periodo: { desde: string; hasta: string }): Promise<ResumenDeOcc> {
  const db = baseServidor();
  const filas = await db
    .select({
      fecha: bitacorasEmpresa.fecha,
      cerradoEn: bitacorasEmpresa.cerradoEn,
      estadoEquipos: bitacorasEmpresa.estadoEquipos,
      trabajos: bitacorasEmpresa.trabajos,
      listas: bitacorasEmpresa.listas,
      sinConfirmar: bitacorasEmpresa.sinConfirmar,
    })
    .from(bitacorasEmpresa)
    .where(
      and(
        eq(bitacorasEmpresa.empresaId, 'occ'),
        between(bitacorasEmpresa.fecha, periodo.desde, periodo.hasta),
        isNull(bitacorasEmpresa.anuladoEn),
      ),
    );
  const apartados = await sinConfirmarDeEmpresa('occ', filas);
  const dias = filas.map(
    (f): DiaParaResumir => ({
      fecha: f.fecha,
      cerrada: !!f.cerradoEn,
      estadoEquipos: f.estadoEquipos,
      trabajos: f.trabajos,
      ...apartados.get(f.fecha)!,
    }),
  );

  const ligados = new Set<string>();
  for (const d of dias) {
    for (const e of [...d.estadoEquipos, ...d.trabajos]) if (e.vehiculoId) ligados.add(e.vehiculoId);
    for (const { datos } of [...d.sinConfirmar, ...d.anexo]) {
      const delMensaje = Array.isArray(datos?.renglones) ? (datos.renglones as RenglonReconocido[]).map((r) => r.vehiculoId) : [];
      for (const id of [equipoDelApartado(datos), ...delMensaje]) if (id) ligados.add(id);
    }
  }
  const nombrables =
    ligados.size > 0
      ? await db.select({ id: vehiculos.id, ...columnasParaNombrar }).from(vehiculos).where(inArray(vehiculos.id, [...ligados]))
      : [];
  return resumenDeOcc(periodo, dias, Object.fromEntries(nombrables.map(({ id, ...v }) => [id, nombrarVehiculo(v)])));
}

/** El resumen que pide el panel, o la respuesta que corresponde. */
export async function resumenDeEmpresa(
  sesion: PersonaEnSesion,
  pedida: string,
  { desde, hasta }: { desde: string | null; hasta: string | null },
): Promise<ResumenDeOcc | Response> {
  const empresaId = empresaAlAlcance(sesion, pedida, 'listar');
  if (empresaId instanceof Response) return empresaId;
  // Geolab no arma bitácora propia (038/RF-28): no hay qué resumir.
  if (!EMPRESAS_CON_BITACORA_PROPIA.includes(empresaId)) return noEncontrado('el resumen de esa empresa');
  if (!desde || !hasta || !esFechaReal(desde) || !esFechaReal(hasta)) {
    return errorDePeticion('Diga desde y hasta qué día, como AAAA-MM-DD.', 400);
  }
  const falta = faltaDelPeriodo(desde, hasta);
  return falta ? errorDePeticion(falta, 400) : leerResumenDeOcc({ desde, hasta });
}
