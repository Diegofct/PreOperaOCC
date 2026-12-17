/**
 * Llevar a la bitácora de cada obra lo que se apartó antes de la spec 060 (RF-58 a RF-62). Puras: las
 * usa `scripts/recuperar-por-confirmar.ts --etapa=obras`, para contar antes y para hacerlo.
 *
 * ── Renglones y mensajes enteros ──
 *
 * Un renglón se vuelve a mirar solo, con lo registrado hoy. Un mensaje que se rechazó **entero** no
 * tiene renglones que llevar: hay que volver a leerlo. Son de dos clases:
 *
 *  · `bitacora`: la bitácora lo rechazó, por ejemplo porque una de sus máquinas era de otra obra. Al
 *    leerlo, su clima, sus máquinas y su personal reemplazan los del día, y es un mensaje de hace
 *    semanas. Por eso solo se lee si el día no tiene nada de eso: no puede pisar lo que llegó después.
 *  · `fecha`: hablaba de un día posterior al de su envío. Va al día en que se envió, por revisar (RF-63).
 */
import { seCompletaEnObra } from './completar-de-obra';
import { GRUPO_QUE_NO_SE_RECUPERA, type MotivoDeDejar } from './recuperar-occ';

/** Lo que hace falta de la bitácora vigente de un día. */
export interface DiaParaRecuperar {
  cerrado: boolean;
  /** Sin clima, máquinas ni personal. */
  vacio: boolean;
}

export interface PendienteDeObra {
  grupo: string;
  obraId: string | null;
  seccion: string;
  renglon: number | null;
  /** El mensaje espera al pulso: se va a leer entero con las reglas de ahora. */
  enProceso: boolean;
  /** La bitácora vigente de `diaDeObraPara`, o `null` si no hay. */
  dia: DiaParaRecuperar | null;
}

/** ¿Se rechazó el mensaje entero, y al volver a leerlo hay adónde llevarlo? */
export function seVuelveALeer(p: Pick<PendienteDeObra, 'seccion' | 'renglon'>): boolean {
  return p.renglon === null && (p.seccion === 'bitacora' || p.seccion === 'fecha');
}

/** El día al que va: el del reporte, o el del envío si el reporte habla de uno posterior (RF-63). */
export function diaDeObraPara(reporte: string, envio: string): string {
  return reporte > envio ? envio : reporte;
}

/** Por qué se queda en «No se pudo guardar», o `null` si se lleva a la bitácora (RF-58 a RF-60). */
export function porQueSeDejaEnObra(p: PendienteDeObra): MotivoDeDejar | null {
  if (p.grupo === GRUPO_QUE_NO_SE_RECUPERA) return 'berrio';
  if (!p.obraId) return 'otra_etapa';
  const entero = seVuelveALeer(p);
  if (!entero && (p.renglon === null || !seCompletaEnObra(p.seccion))) return 'error_tecnico';
  if (p.enProceso) return 'en_proceso';
  if (!p.dia) return 'sin_bitacora';
  if (p.dia.cerrado) return 'dia_cerrado';
  return entero && p.seccion === 'bitacora' && !p.dia.vacio ? 'dia_con_datos' : null;
}

/**
 * ¿Sigue el renglón apartado en su lugar del reporte guardado? Al leer otra vez un mensaje entero se
 * retira lo que esa lectura ya no trae: si el reporte guardado no tuviera el renglón, se perdería.
 */
export function sigueEnElReporte(
  reporte: object,
  r: { seccion: string; renglon: number | null; datos: Record<string, unknown> | null },
): boolean {
  const lista = (reporte as Record<string, unknown>)[r.seccion];
  const suyo = r.renglon === null || !Array.isArray(lista) ? undefined : (lista[r.renglon] as Record<string, unknown> | undefined);
  return !!suyo && suyo.escrito === r.datos?.escrito;
}

/**
 * Lo que ya tiene su fila o su vale, para que el conteo diga lo mismo que va a pasar: de dos renglones
 * de la misma máquina en un día, el primero se confirma y el segundo queda como posible repetido.
 */
export function llaveUnica(seccion: string, obraId: string, fecha: string, datos: Record<string, unknown>): string | null {
  const de = (valor: unknown) => (typeof valor === 'string' && valor.trim() !== '' ? valor.trim() : null);
  const id =
    seccion === 'maquinaria'
      ? de(datos.vehiculoId)
      : seccion === 'personal'
        ? de(datos.usuarioId)
        : seccion === 'viajes'
          ? (de(datos.vale)?.toLowerCase() ?? null)
          : null;
  if (!id) return null;
  // El vale es único en toda la obra, no en el día (023/RF-45).
  return [seccion, obraId, seccion === 'viajes' ? '' : fecha, id].join('|');
}
