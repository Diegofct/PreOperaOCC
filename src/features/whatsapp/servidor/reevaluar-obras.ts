/**
 * Corregir en las obras lo que ya se sabe qué equipo es (spec 060, RF-39, RF-44). **Solo servidor.**
 *
 * Es lo que `reevaluarDeEmpresa` hace en la Bitácora de OCC, con los mismos cuidados: parte de las
 * bitácoras abiertas (RF-51), no toca lo que está «por revisar» ni lo marcado repetido, y deja
 * quieto lo de un mensaje que espera al pulso. Una máquina que ya tiene su fila ese día no se
 * reemplaza sola: queda «posible repetido» y lo decide una persona (RF-16).
 *
 * Cada renglón se reconoce solo entre los equipos de **su** obra, como al llegar el mensaje.
 */
import { equipoQueAhoraSeReconoceEnObra, seCompletaEnObra } from '@/shared/rules/completar-de-obra';
import type { VehiculoConocido } from '@/shared/rules/whatsapp';

import type { Actor } from './actor';
import { dejarSinConfirmar, resolverApartado } from './apartados';
import { completarRenglonDeObra, type RenglonDeObra } from './completar-de-obra';
import { enProceso } from './obra';
import { sinConfirmarDeLasAbiertas } from './por-confirmar';

/** Lo que está sin confirmar en las bitácoras abiertas y ahora sí se reconoce. No escribe nada. */
export async function porCorregirEnObras(equipos: readonly VehiculoConocido[]) {
  const porCorregir = (await sinConfirmarDeLasAbiertas()).flatMap(({ obraId, fecha, renglones }) =>
    renglones.flatMap((renglon) => {
      const vehiculoId = equipoQueAhoraSeReconoceEnObra(renglon, equipos, obraId);
      return vehiculoId && seCompletaEnObra(renglon.seccion) && renglon.renglon !== null
        ? [{ obraId, fecha, renglon, seccion: renglon.seccion, numero: renglon.renglon, vehiculoId }]
        : [];
    }),
  );
  const esperan = await enProceso(porCorregir.map((r) => r.renglon.mensajeId));
  return porCorregir.filter((r) => !esperan.has(r.renglon.mensajeId));
}

type PorCorregir = Awaited<ReturnType<typeof porCorregirEnObras>>[number];

/** El renglón con el equipo que ahora se reconoce, como lo piden `mirarRenglonDeObra` y `completarRenglonDeObra`. */
export function conSuEquipo({ obraId, fecha, renglon, seccion, numero, vehiculoId }: PorCorregir, actor: Actor): RenglonDeObra {
  return {
    mensajeId: renglon.mensajeId,
    obraId,
    fecha,
    seccion,
    renglon: numero,
    guardado: renglon.datos,
    correccion: { vehiculoId, ...(renglon.datos?.conflicto === true ? { conflicto: false } : {}) },
    enBitacora: true,
    // Lo que hubieran decidido fue sin saber qué equipo era: si repite a otro, se pregunta.
    repetido: null,
    autorNombre: renglon.reportadoPor,
    enviadoEn: new Date(renglon.enviadoEn),
    actor,
  };
}

/**
 * Devuelve cuántos renglones quedaron confirmados. Los de una obra van uno tras otro. `entra` deja por
 * fuera los de algunos mensajes (061/RF-57).
 */
export async function reevaluarDeObras(
  actor: Actor,
  equipos: readonly VehiculoConocido[],
  entra: (mensajeId: string) => boolean = () => true,
): Promise<number> {
  const porCorregir = (await porCorregirEnObras(equipos)).filter((r) => entra(r.renglon.mensajeId));

  const deLaObra = async (suyos: typeof porCorregir): Promise<number> => {
    let confirmados = 0;
    for (const uno of suyos) {
      const { renglon } = uno;
      try {
        const hecho = await completarRenglonDeObra(conSuEquipo(uno, actor));
        if ('falta' in hecho) await dejarSinConfirmar(actor, renglon.id, hecho.falta);
        else if ('guardado' in hecho && (await resolverApartado(actor, renglon.id, 'guardada'))) confirmados++;
      } catch (fallo) {
        console.error(`No se pudo corregir el renglón ${renglon.id}`, fallo);
      }
    }
    return confirmados;
  };

  const obras = [...new Set(porCorregir.map((r) => r.obraId))];
  const hechos = await Promise.all(obras.map((obraId) => deLaObra(porCorregir.filter((r) => r.obraId === obraId))));
  return hechos.reduce((a, b) => a + b, 0);
}
