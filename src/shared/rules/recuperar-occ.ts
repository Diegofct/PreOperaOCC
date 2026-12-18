/**
 * Llevar a la Bitácora de OCC lo que se apartó antes de la spec 060 (RF-58 a RF-62). Puras: las usa
 * `scripts/recuperar-por-confirmar.ts`, para contar antes y para hacerlo, con las mismas reglas.
 *
 * Lo apartado entonces se guardó sin su clase y sin el equipo que se había reconocido. Aquí se
 * vuelve a leer cada renglón con los equipos de hoy, como si lo acabaran de corregir.
 */
import {
  corregirApartado,
  equipoQueAhoraSeReconoce,
  faltaPorRepetido,
  llevarRenglonAlDia,
  mantenimientosDelMensaje,
  seIdentifica,
  type LecturaDelMensaje,
  type Origen,
  type RenglonDeEmpresaApartado,
  type SeccionesDeLaBitacoraOcc,
} from './bitacora-occ';
import { llaveDeMantenimiento } from './mantenimiento';
import { candidatosDe, type ClaseSinConfirmar } from './por-confirmar';
import type { VehiculoConocido } from './whatsapp';

/** El grupo de una obra cuyos pendientes se quedan como están, por decisión de la gerencia (RF-60). */
export const GRUPO_QUE_NO_SE_RECUPERA = 'Berrio_Consorcio Magdalena Medio';

/** Por qué un pendiente se queda en «No se pudo guardar», en OCC o en una obra (`recuperar-obras.ts`). */
export type MotivoDeDejar =
  | 'berrio'
  | 'otra_etapa'
  | 'error_tecnico'
  | 'en_proceso'
  | 'dia_cerrado'
  | 'sin_bitacora'
  | 'dia_con_datos'
  | 'no_coincide';

export const NOMBRE_DEL_MOTIVO_DE_DEJAR: Record<MotivoDeDejar, string> = {
  berrio: 'grupo Berrio, no se toca',
  otra_etapa: 'son de la otra etapa',
  error_tecnico: 'no son un renglón (error técnico)',
  en_proceso: 'su mensaje se está procesando',
  dia_cerrado: 'su día está cerrado',
  sin_bitacora: 'su día no tiene bitácora',
  dia_con_datos: 'reporte entero cuyo día ya tiene datos de otro: se reintenta a mano',
  no_coincide: 'reporte entero que ya no trae alguno de sus renglones apartados: se reintenta a mano',
};

/** Por qué se queda, o `null` si se lleva a la bitácora de su día (RF-58 a RF-60). */
export function porQueSeDeja(pendiente: {
  grupo: string;
  empresaId: string | null;
  seccion: string;
  renglon: number | null;
  /** El mensaje espera al pulso: se va a leer entero con las reglas de ahora. */
  enProceso: boolean;
  /** La bitácora vigente de su día, o `null` si no hay. */
  dia: { cerrado: boolean } | null;
}): MotivoDeDejar | null {
  if (pendiente.grupo === GRUPO_QUE_NO_SE_RECUPERA) return 'berrio';
  if (pendiente.empresaId !== 'occ') return 'otra_etapa';
  if (!seIdentifica(pendiente.seccion) || pendiente.renglon === null) return 'error_tecnico';
  if (pendiente.enProceso) return 'en_proceso';
  if (!pendiente.dia) return 'sin_bitacora';
  return pendiente.dia.cerrado ? 'dia_cerrado' : null;
}

/** Un renglón con lo que le faltaba para ser de la bitácora. */
export interface RenglonRecuperado {
  clase: ClaseSinConfirmar;
  motivo: string;
  datos: Record<string, unknown> | null;
  /** Con los equipos de hoy ya no le falta nada: se confirma después de llevarlo. */
  confirmable: { vehiculoId: string; lectura: LecturaDelMensaje } | null;
}

/**
 * Cómo entra un renglón viejo a la bitácora.
 *
 * El que ya se reconoce entra igual sin identificar, y lo confirma la misma función que confirma los
 * de ahora (`reevaluarDeEmpresa`), con sus cuidados. Si la recuperación se corta en medio, queda a la
 * vista y sin confirmar, nunca confirmado a medias.
 */
export function recuperarRenglon(
  viejo: { seccion: RenglonDeEmpresaApartado['seccion']; motivo: string; datos: Record<string, unknown> | null },
  equipos: readonly VehiculoConocido[],
  origen: Origen,
  fecha: string,
): RenglonRecuperado {
  const { seccion, motivo, datos } = viejo;
  const vehiculoId = equipoQueAhoraSeReconoce({ seccion, estado: 'sin_identificar', datos }, equipos);
  const leido = corregirApartado(seccion, datos, vehiculoId ? { vehiculoId } : {}, equipos, origen, fecha);

  if ('lectura' in leido) {
    return { clase: 'sin_identificar', motivo, datos, confirmable: vehiculoId ? { vehiculoId, lectura: leido.lectura } : null };
  }
  const { clase, motivo: ahora, datos: nuevos } = leido.falta;
  // Se sabía entre cuáles estaba porque la IA leyó la marca en otra parte del mensaje, y eso no se
  // guardó: el motivo de entonces dice más que el de ahora.
  const decianMas = !vehiculoId && candidatosDe(datos).length > 0 && candidatosDe(nuevos).length === 0;
  const candidatos = candidatosDe(nuevos).length > 0 ? candidatosDe(nuevos) : candidatosDe(datos);
  return {
    clase,
    motivo: decianMas ? motivo : ahora,
    datos: { ...datos, candidatos, ...(vehiculoId ? { vehiculoId } : {}) },
    confirmable: null,
  };
}

interface MantenimientoDelEnsayo {
  vehiculoId: string;
  clase: string;
  descripcion: string;
}

/**
 * Qué pasaría al confirmar esos renglones en su día, en orden (RF-61): cuántos quedan confirmados,
 * cuántos como posible repetido, y qué mantenimientos salen. Uno puede repetir a otro de los mismos,
 * así que el día se va llenando igual que al hacerlo.
 */
export function ensayarElDia(
  dia: SeccionesDeLaBitacoraOcc,
  renglones: readonly { datos: Record<string, unknown> | null; lectura: LecturaDelMensaje; origen: Origen }[],
): { confirmados: number; repetidos: number; mantenimientos: MantenimientoDelEnsayo[]; dia: SeccionesDeLaBitacoraOcc } {
  let bitacora = dia;
  let repetidos = 0;
  const mantenimientos = new Map<string, MantenimientoDelEnsayo>();
  for (const { datos, lectura, origen } of renglones) {
    if (faltaPorRepetido(bitacora, lectura, { datos, repetido: null, origen })) {
      repetidos++;
      continue;
    }
    bitacora = llevarRenglonAlDia(bitacora, lectura, { origen, ahora: '' });
    for (const { vehiculoId, clase, descripcion } of mantenimientosDelMensaje(lectura)) {
      // El mismo cambio de aceite contado dos veces es uno; dos daños distintos, dos (061/RF-45, RF-48).
      if (vehiculoId && clase) {
        mantenimientos.set(`${vehiculoId}|${llaveDeMantenimiento({ clase, descripcion })}`, { vehiculoId, clase, descripcion });
      }
    }
  }
  return { confirmados: renglones.length - repetidos, repetidos, mantenimientos: [...mantenimientos.values()], dia: bitacora };
}
