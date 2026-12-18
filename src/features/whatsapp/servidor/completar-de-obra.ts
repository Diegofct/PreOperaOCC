/**
 * Completar un renglón que WhatsApp no pudo confirmar en una obra (spec 024, RF-61, RF-71; spec
 * 060, RF-37 a RF-47). **Solo servidor.**
 *
 * Pasa por las mismas faltas que el mensaje que llega, y si no le queda ninguna se escribe donde
 * habría ido: Control Cantera, el almacén, Mantenimientos o la bitácora de su día. Si le falta
 * algo no escribe nada y responde la falta con lo corregido; guardarla es de quien llama.
 *
 * Lo usan la persona que completa un renglón (`excepciones.ts`) y la corrección de los demás
 * cuando alguien enseña un nombre (`reevaluar-obras.ts`), para que los dos caminos no se separen.
 *
 * Repetirlo no duplica: los ids salen del mensaje, la sección y el renglón.
 *
 * `mirarRenglonDeObra` dice qué pasaría, sin escribir: es el conteo de la recuperación (RF-61).
 */
import { and, eq, isNull } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { obras, partesDeObra } from '@/db/servidor/esquema';
import { lecturasAnteriores } from '@/features/bitacoras/servidor/lecturas';
import { eleccionesAjenas, opcionesDeLaObra } from '@/features/cantera/servidor/viajes';
import { reporteCorregido } from '@/features/panel/contratos';
import { errorDePeticion } from '@/features/servidor/respuestas';
import {
  corregirDeObra,
  datosDelQueSigue,
  MOTIVO_SIN_MODULO,
  repetidoEnElParte,
  valeRepetidoAlCompletar,
  type SeccionQueSeCompleta,
} from '@/shared/rules/completar-de-obra';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { claseMasGrave, type ClaseSinConfirmar } from '@/shared/rules/por-confirmar';
import { mensajeDeFranja, validarFranjas } from '@/shared/rules/horas';
import { faltasDelReporte, type ReporteDelDia } from '@/shared/rules/whatsapp';
import { completarIniciales, type FaltaDeRenglon } from '@/shared/rules/whatsapp-automatico';

import type { Actor } from './actor';
import { escribirReporteDeAlmacen, faltasDelAlmacen } from './almacen';
import { guardarEnBitacora, guardarViajes } from './aprobacion';
import { catalogosDeLaObra, equiposDeOtraObra } from './catalogos';
import { claveDeRenglonCompletado, idDeterminista } from './ids';
import { guardarMantenimientos } from './mantenimientos';
import { viajesConEsosVales } from './vales';

/** Un renglón que sigue sin confirmar: todas sus faltas, y lo que se guarda de él (060/RF-43). */
export interface SigueSinConfirmar {
  clase: ClaseSinConfirmar;
  motivo: string;
  datos: Record<string, unknown>;
  faltas: FaltaDeRenglon[];
}

export interface RenglonDeObra {
  mensajeId: string;
  obraId: string;
  fecha: string;
  seccion: SeccionQueSeCompleta;
  renglon: number;
  /** El renglón como está guardado: de aquí sale lo que escribieron (060/RF-46). */
  guardado: Record<string, unknown> | null;
  correccion: Record<string, unknown>;
  /**
   * Está en la bitácora de su día. Solo ahí se mira si se repite: en «No se pudo guardar» no hay
   * con qué decir que no lo es, y el renglón quedaría sin salida.
   */
  enBitacora: boolean;
  /** Lo que alguien ya decidió sobre si es repetido (060/RF-19). */
  repetido: boolean | null;
  autorNombre: string | null;
  enviadoEn: Date;
  actor: Actor;
}

/** Un reporte con un solo renglón, pasado por el contrato de la corrección. `null` si no cumple. */
function reporteDeUnRenglon(seccion: SeccionQueSeCompleta, datos: Record<string, unknown>, fecha: string): ReporteDelDia | null {
  const leido = reporteCorregido.safeParse({
    fecha,
    clima: [],
    actividades: [],
    maquinaria: [],
    personal: [],
    ensayos: [],
    viajes: [],
    almacen: [],
    notas: '',
    ...(seccion === 'notas' ? { notas: datos.notas ?? '' } : { [seccion]: [datos] }),
  });
  return leido.success ? (leido.data as ReporteDelDia) : null;
}

/** Lo que todavía le falta al renglón, sin mirar las filas de la bitácora (eso, al escribirla). */
async function faltasDelRenglon(d: RenglonDeObra, reporte: ReporteDelDia): Promise<FaltaDeRenglon[]> {
  const { seccion, obraId, fecha } = d;
  const hoy = fechaDeJornada();
  const suyas = (faltas: readonly FaltaDeRenglon[]) => faltas.filter((f) => f.seccion === seccion || f.seccion === 'fecha');
  const sinCatalogo = () => suyas(faltasDelReporte(reporte, { hoy, claseDeMedidor: () => 'horometro' }));

  switch (seccion) {
    case 'notas':
      return reporte.notas.trim() === ''
        ? [{ seccion, renglon: 0, clase: 'por_completar', mensaje: 'Escriba la nota.' }]
        : [];
    case 'viajes':
    case 'almacen': {
      const [obra] = await baseServidor()
        .select({ viajes: obras.canteraActivo, almacen: obras.almacenActivo })
        .from(obras)
        .where(eq(obras.id, obraId))
        .limit(1);
      if (!obra?.[seccion]) {
        return [{ seccion, renglon: 0, clase: 'por_completar', mensaje: MOTIVO_SIN_MODULO[seccion]! }];
      }
      return seccion === 'viajes' ? faltasDelViaje(d, reporte, sinCatalogo()) : suyas(await faltasDelAlmacen(reporte, obraId));
    }
    case 'mantenimientos':
      return suyas(
        faltasDelReporte(reporte, {
          hoy,
          claseDeMedidor: () => 'horometro',
          deOtraObra: await equiposDeOtraObra(obraId, (reporte.mantenimientos ?? []).map((m) => m.vehiculoId)),
        }),
      );
    default: {
      const catalogos = await catalogosDeLaObra(obraId, [fecha]);
      return suyas(
        faltasDelReporte(reporte, {
          hoy,
          claseDeMedidor: (vehiculoId) => catalogos.claseDe.get(vehiculoId) ?? 'horometro',
          lecturaDe: catalogos.lecturaDe,
          deOtraObra: await equiposDeOtraObra(
            obraId,
            reporte.maquinaria.map((m) => m.vehiculoId),
          ),
          actividades: catalogos.catalogos.actividades,
        }),
      );
    }
  }
}

async function faltasDelViaje(d: RenglonDeObra, reporte: ReporteDelDia, delViaje: FaltaDeRenglon[]): Promise<FaltaDeRenglon[]> {
  const faltas = [...delViaje];
  const [v] = reporte.viajes;
  if (v.materialId && v.vehiculoId && v.conductorId && v.origenId && v.destino) {
    const ajenas = eleccionesAjenas(await opcionesDeLaObra(d.obraId), {
      materialId: v.materialId,
      vehiculoId: v.vehiculoId,
      conductorId: v.conductorId,
      origenId: v.origenId,
      destino: v.destino,
    });
    for (const a of ajenas) faltas.push({ seccion: 'viajes', renglon: 0, clase: 'sin_identificar', mensaje: a.mensaje });
  }
  if (d.enBitacora) {
    const viajeId = await idDeterminista(d.mensajeId, 'viajes', d.renglon);
    const conElVale = await viajesConEsosVales(d.obraId, reporte.viajes, { viajeId });
    const repetido = valeRepetidoAlCompletar(reporte, conElVale, { datos: d.guardado, repetido: d.repetido });
    if (repetido) faltas.push(repetido);
  }
  return faltas;
}

/** El renglón corregido, listo para escribirse, o lo que todavía le falta. */
async function leerRenglon(
  d: RenglonDeObra,
): Promise<{ corregido: Record<string, unknown>; completo: ReporteDelDia } | { falta: SigueSinConfirmar } | { respuesta: Response }> {
  const { obraId, fecha, seccion } = d;
  const corregido = corregirDeObra(seccion, d.guardado, d.correccion);
  const reporte = reporteDeUnRenglon(seccion, corregido, fecha);
  if (!reporte) {
    return { respuesta: errorDePeticion('El renglón no tiene la forma esperada. Vuelva a abrir la bitácora.', 400) };
  }
  // Una máquina completada solo con la final empieza donde terminó el día anterior (029/RF-7), como
  // al guardarse sola. No se guarda en el renglón: si sigue sin confirmar, esa inicial puede cambiar.
  const completo =
    seccion === 'maquinaria' ? completarIniciales(reporte, await lecturasAnteriores(obraId, fecha)) : reporte;
  const faltas = await faltasDelRenglon(d, completo);
  return faltas.length > 0 ? siguePor(d, corregido, faltas) : { corregido, completo };
}

function siguePor(d: RenglonDeObra, corregido: Record<string, unknown>, faltas: FaltaDeRenglon[]): { falta: SigueSinConfirmar } {
  return {
    falta: {
      faltas,
      clase: claseMasGrave(faltas.flatMap((f) => (f.clase ? [f.clase] : []))) ?? 'por_completar',
      motivo: faltas.map((f) => f.mensaje).join(' '),
      datos: datosDelQueSigue(d.seccion, d.guardado, corregido),
    },
  };
}

/** La fila que escribiría este renglón en la bitácora. */
const idDeLaFila = (d: RenglonDeObra) => idDeterminista(claveDeRenglonCompletado(d.mensajeId, d.seccion, d.renglon), d.seccion, 0);

/**
 * Qué pasaría al completar el renglón, sin escribir nada: `corregido` si se confirmaría. Mira también
 * lo que al escribir se mira con la bitácora delante: la fila de esa máquina y los tramos del clima.
 */
export async function mirarRenglonDeObra(
  d: RenglonDeObra,
): Promise<{ corregido: Record<string, unknown> } | { falta: SigueSinConfirmar } | { respuesta: Response }> {
  const leido = await leerRenglon(d);
  if (!('completo' in leido)) return leido;
  const { corregido, completo } = leido;
  const [parte] = await baseServidor()
    .select({ maquinaria: partesDeObra.maquinaria, personal: partesDeObra.personal, clima: partesDeObra.clima })
    .from(partesDeObra)
    .where(and(eq(partesDeObra.obraId, d.obraId), eq(partesDeObra.fecha, d.fecha), isNull(partesDeObra.anuladoEn)))
    .limit(1);
  if (!parte) return { corregido };
  const repetida = repetidoEnElParte(parte, d.seccion, corregido, { datos: d.guardado, repetido: d.repetido }, await idDeLaFila(d));
  if (repetida) return siguePor(d, corregido, [repetida]);
  const franjas = completo.clima.map((f) => ({ condicion: f.condicion!, desde: f.desde!, hasta: f.hasta! }));
  const cruce = franjas.length > 0 ? validarFranjas([...parte.clima, ...franjas]) : null;
  if (cruce) {
    const mensaje = `Con los tramos que ya tiene el día: ${mensajeDeFranja(cruce)}`;
    return siguePor(d, corregido, [{ seccion: 'clima', renglon: 0, clase: 'por_revisar', mensaje }]);
  }
  return { corregido };
}

/**
 * Identifica o completa un renglón de obra. `guardado` dice adónde fue; `falta`, por qué sigue sin
 * confirmar; `respuesta`, que no se pudo intentar (la bitácora se cerró, el stock cambió).
 */
export async function completarRenglonDeObra(
  d: RenglonDeObra,
): Promise<{ guardado: string } | { falta: SigueSinConfirmar } | { respuesta: Response }> {
  const { mensajeId, obraId, seccion, renglon, actor } = d;
  const leido = await leerRenglon(d);
  if (!('completo' in leido)) return leido;
  const { corregido, completo } = leido;

  const claveDeIds = claveDeRenglonCompletado(mensajeId, seccion, renglon);
  switch (seccion) {
    case 'viajes':
      // El id del renglón original: el mismo que habría tenido guardado solo.
      await guardarViajes(mensajeId, completo, obraId, actor, [renglon]);
      return { guardado: 'cantera' };
    case 'almacen': {
      const escrito = await escribirReporteDeAlmacen({ mensajeId, obraId, aprobadoPor: actor.id, reporte: completo, claveDeIds });
      return escrito.resultado === null
        ? { guardado: 'almacen' }
        : { respuesta: errorDePeticion('El stock o un material cambiaron mientras se guardaba. Vuelva a intentarlo.', 409) };
    }
    case 'mantenimientos':
      await guardarMantenimientos({ mensajeId, obraId, reporte: completo, actor });
      return { guardado: 'mantenimiento' };
    default: {
      const idPropio = await idDeLaFila(d);
      let repetida: FaltaDeRenglon | null = null;
      const enBitacora = await guardarEnBitacora({
        mensajeId,
        reporte: completo,
        obraId,
        actor,
        autorNombre: d.autorNombre,
        enviadoEn: d.enviadoEn,
        fotos: new Map(),
        viajesPendientes: false,
        claveDeIds,
        revisar: (parte) => {
          repetida = d.enBitacora
            ? repetidoEnElParte(parte, seccion, corregido, { datos: d.guardado, repetido: d.repetido }, idPropio)
            : null;
          return repetida ? errorDePeticion(repetida.mensaje, 409) : null;
        },
      });
      if (repetida) return siguePor(d, corregido, [repetida]);
      return enBitacora instanceof Response ? { respuesta: enBitacora } : { guardado: 'bitacora' };
    }
  }
}
