/**
 * Los vales de cantera que ya están en la obra (spec 060, RF-18). **Solo servidor.** Aparte, porque
 * los buscan el mensaje que llega (`automatico.ts`) y la persona que completa un viaje
 * (`completar-de-obra.ts`).
 */
import { and, eq, isNull, ne, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { canteraViajes, vehiculos } from '@/db/servidor/esquema';
import { conNombreDelVehiculo, columnasParaNombrar } from '@/features/servidor/placas';
import { DESTINO_OBRA, valeLimpio } from '@/shared/rules/cantera';
import type { ViajeDelReporte } from '@/shared/rules/whatsapp';
import type { ViajeConVale } from '@/shared/rules/whatsapp-automatico';

/**
 * Los viajes vigentes de la obra con alguno de esos vales, de cualquier día (060/RF-18), sin
 * los de `menos`: al volver a leer un mensaje, sus propios viajes no son una repetición; al
 * completar un renglón sí lo son, menos el que ese mismo renglón ya guardó.
 */
export async function viajesConEsosVales(
  obraId: string,
  viajes: readonly Pick<ViajeDelReporte, 'vale'>[],
  menos: { mensajeId: string } | { viajeId: string },
): Promise<ViajeConVale[]> {
  const vales = [...new Set(viajes.flatMap((v) => valeLimpio(v.vale)?.toLowerCase() ?? []))];
  if (vales.length === 0) return [];
  const filas = await baseServidor()
    .select({
      vale: canteraViajes.vale,
      fecha: canteraViajes.fecha,
      hora: canteraViajes.hora,
      vehiculoId: canteraViajes.vehiculoId,
      materialId: canteraViajes.materialId,
      origenId: canteraViajes.origenId,
      destinoId: canteraViajes.destinoId,
      pr: canteraViajes.pr,
      metros: canteraViajes.metros,
      nombrable: columnasParaNombrar,
    })
    .from(canteraViajes)
    .innerJoin(vehiculos, eq(vehiculos.id, canteraViajes.vehiculoId))
    .where(
      and(
        eq(canteraViajes.obraId, obraId),
        isNull(canteraViajes.anuladoEn),
        sql`lower(${canteraViajes.vale}) in ${vales}`,
        'mensajeId' in menos
          ? sql`${canteraViajes.mensajeWhatsappId} is distinct from ${menos.mensajeId}`
          : ne(canteraViajes.id, menos.viajeId),
      ),
    )
    .orderBy(canteraViajes.fecha, canteraViajes.hora);
  return conNombreDelVehiculo(filas, 'volqueta').map(({ destinoId, ...f }) => ({ ...f, destino: destinoId ?? DESTINO_OBRA }));
}
