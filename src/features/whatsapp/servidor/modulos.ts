/**
 * Lo que un reporte lleva a Control Cantera y al almacén: completarlo, crear lo que nombra y no existe, y
 * decir qué le falta (specs 023 y 024). **Solo servidor.**
 *
 * Vivía en `automatico.ts`. Sale de ahí porque un segundo reporte que alguien decide (spec 061) pasa por lo
 * mismo, y primero hay que poder decir qué pasaría: con `crear` en falso no se registra nada.
 */
import { materialesConStock } from '@/features/almacen-obra/servidor/materiales';
import { eleccionesAjenas, opcionesDeLaObra } from '@/features/cantera/servidor/viajes';
import { mismoVale, valeLimpio } from '@/shared/rules/cantera';
import { MOTIVO_SIN_MODULO } from '@/shared/rules/completar-de-obra';
import { fechaDeJornada } from '@/shared/rules/jornada';
import {
  candidatosDeVehiculo,
  candidatosEnCantera,
  claveDeMaterialNuevo,
  faltasDelReporte,
  reconocerMaterialDeAlmacen,
  type ReporteDelDia,
  type ViajeDelReporte,
} from '@/shared/rules/whatsapp';
import {
  completarViaje,
  decisionDePersona,
  placaRegistrable,
  valesRepetidos,
  viajeRepetido,
  viajesQueFaltan,
  type FaltaDeRenglon,
} from '@/shared/rules/whatsapp-automatico';

import type { Actor } from './actor';
import { escribirReporteDeAlmacen } from './almacen';
import type { catalogosDeLaObra } from './catalogos';
import { anotarCreado, crearMaterialDeCantera, crearPersona, crearSitioDeCantera, crearVolqueta } from './creacion';
import { placaSinCrear, SIN_CREAR } from './dias';
import { idDeterminista } from './ids';
import { viajesConEsosVales } from './vales';

/* ── Control Cantera ───────────────────────────────────────────────────── */

/**
 * Crea lo que el viaje nombra y no existe (RF-18, RF-28 a RF-31). Solo si **nada** se
 * le parece: con dos parecidos se elige en «No se pudo guardar» (021/RF-108). Devuelve
 * el viaje con lo creado, y cuántas cosas creó. Con `crear` en falso no crea nada y deja un id
 * provisional (`SIN_CREAR`): es para decir qué pasaría (061/RF-22).
 */
async function crearLoDelViaje(
  viaje: ViajeDelReporte,
  contexto: {
    obraId: string;
    mensajeId: string;
    catalogos: Awaited<ReturnType<typeof catalogosDeLaObra>>;
    crear: boolean;
  },
): Promise<{ viaje: ViajeDelReporte; creados: number }> {
  const { obraId, mensajeId, catalogos, crear } = contexto;
  const v = { ...viaje };
  let creados = 0;

  if (!v.vehiculoId && v.placaEscrita) {
    const placa = placaRegistrable(v.placaEscrita);
    if (placa && candidatosDeVehiculo(v.placaEscrita, catalogos.catalogos.vehiculos, obraId).length === 0) {
      v.vehiculoId = crear ? await crearVolqueta({ obraId, placa, mensajeId }) : placaSinCrear(placa, catalogos);
      creados++;
    }
  }
  if (!v.materialId && v.materialEscrito && candidatosEnCantera(v.materialEscrito, catalogos.catalogos.materiales).length === 0) {
    v.materialId = crear
      ? await crearMaterialDeCantera({ obraId, nombre: v.materialEscrito, mensajeId })
      : `${SIN_CREAR}${v.materialEscrito}`;
    creados++;
  }
  if (!v.origenId && v.origenEscrito && candidatosEnCantera(v.origenEscrito, catalogos.catalogos.sitios).length === 0) {
    v.origenId = crear
      ? await crearSitioDeCantera({ obraId, nombre: v.origenEscrito, tipo: 'cantera', mensajeId })
      : `${SIN_CREAR}${v.origenEscrito}`;
    creados++;
  }
  if (v.destino === null && v.destinoEscrito && candidatosEnCantera(v.destinoEscrito, catalogos.catalogos.sitios).length === 0) {
    v.destino = crear
      ? await crearSitioDeCantera({ obraId, nombre: v.destinoEscrito, tipo: 'otro', mensajeId })
      : `${SIN_CREAR}${v.destinoEscrito}`;
    creados++;
  }
  // El conductor que ningún camino propuso: el nombre escrito, reconocido, parecido o
  // nuevo (RF-18, RF-22 a RF-25). Ambiguo se queda vacío y se elige.
  if (!v.conductorId && v.conductorEscrito) {
    const decision = decisionDePersona(v.conductorEscrito, catalogos.personasDeLaObra, { seccion: 'viajes' });
    if (decision?.tipo === 'reconocida' || decision?.tipo === 'coincidencia') {
      v.conductorId = decision.usuarioId;
      v.conductorPor = 'escrito';
    } else if (decision?.tipo === 'crear') {
      v.conductorId = crear
        ? await crearPersona({ obraId, nombre: decision.nombre, cargo: decision.cargo, mensajeId })
        : `${SIN_CREAR}${decision.nombre}`;
      v.conductorPor = 'escrito';
      creados++;
    }
  }
  return { viaje: v, creados };
}

/**
 * Qué viajes guardar, sin repetir los que otros mensajes ya guardaron ese día (RF-11
 * a RF-14). `renglones` son los que pasaron las faltas, en orden.
 *
 * Un renglón agregado («TFO420 – 4 viajes») llega como varios viajes iguales sin
 * vale: se guardan solo los que faltan contando los de esa volqueta ese día (RF-14).
 * Los demás se comparan uno a uno, y cada guardado que coincide se consume: dos
 * viajes de este mensaje no pueden ser el mismo guardado.
 */
export function viajesParaGuardar(
  viajes: readonly ViajeDelReporte[],
  renglones: readonly number[],
  guardados: { id: string; vale: string | null; vehiculoId: string; hora: string }[],
): { renglones: number[]; repetidos: number } {
  let disponibles = [...guardados];
  const clave = (v: ViajeDelReporte) => `${v.vehiculoId}|${v.hora}`;
  const agregados = new Map<string, number[]>();
  for (const r of renglones) {
    if (valeLimpio(viajes[r].vale) !== null) continue;
    agregados.set(clave(viajes[r]), [...(agregados.get(clave(viajes[r])) ?? []), r]);
  }

  const aGuardar: number[] = [];
  const vistos = new Set<string>();
  let repetidos = 0;
  for (const r of renglones) {
    const v = viajes[r];
    // El mismo vale dos veces en el mensaje: si traía otros datos ya se apartó (060/RF-18).
    if (aGuardar.some((otro) => mismoVale(viajes[otro].vale, v.vale))) {
      repetidos++;
      continue;
    }
    const grupo = valeLimpio(v.vale) === null ? agregados.get(clave(v)) : undefined;
    if (grupo && grupo.length > 1) {
      if (vistos.has(clave(v))) continue;
      vistos.add(clave(v));
      const ya = disponibles.filter((g) => g.vehiculoId === v.vehiculoId).length;
      const faltan = viajesQueFaltan(grupo.length, ya);
      aGuardar.push(...grupo.slice(0, faltan));
      repetidos += grupo.length - faltan;
      continue;
    }
    const repetido = viajeRepetido(v, disponibles.map((g) => ({ ...g, anulado: false })));
    if (repetido) {
      repetidos++;
      disponibles = disponibles.filter((g) => g.id !== repetido);
      continue;
    }
    aGuardar.push(r);
  }
  return { renglones: aGuardar.sort((a, b) => a - b), repetidos };
}

export interface ViajesDelMensaje {
  mensajeId: string;
  obraId: string;
  canteraActiva: boolean;
  reporte: ReporteDelDia;
  horaFoto: string | null;
  enviadoEn: Date;
  catalogos: Awaited<ReturnType<typeof catalogosDeLaObra>>;
}

/**
 * Los viajes del mensaje completos y con lo que haya que crear, y lo que les falta. La usan el guardado
 * y la vista previa de un segundo reporte, que no crea nada, para que digan lo mismo.
 */
export async function revisarLosViajes(
  datos: ViajesDelMensaje & { crear: boolean },
): Promise<{ reporte: ReporteDelDia; creados: number; faltas: FaltaDeRenglon[] }> {
  const { mensajeId, obraId, catalogos, crear } = datos;

  // Completar y crear, viaje por viaje.
  let creados = 0;
  const viajes: ViajeDelReporte[] = [];
  for (const original of datos.reporte.viajes) {
    const completo = completarViaje(original, { horaFoto: datos.horaFoto, enviadoEn: datos.enviadoEn.getTime() });
    const conLoCreado = datos.canteraActiva
      ? await crearLoDelViaje(completo, { obraId, mensajeId, catalogos, crear })
      : { viaje: completo, creados: 0 };
    creados += conLoCreado.creados;
    viajes.push(conLoCreado.viaje);
  }
  const reporte: ReporteDelDia = { ...datos.reporte, viajes };

  // Las faltas, contra las opciones de la obra de ahora, que ya incluyen lo creado.
  const delReporte = faltasDelReporte(reporte, {
    hoy: fechaDeJornada(),
    claseDeMedidor: () => 'horometro',
  }).filter((f) => f.seccion === 'fecha' || f.seccion === 'viajes');
  let faltas: FaltaDeRenglon[] = delReporte;
  if (!datos.canteraActiva) {
    // Sin Control Cantera en la obra se ven en la bitácora y no se registran (060/RF-64). Lo
    // que les faltaría para el módulo no se pide —no hay ni de dónde elegirlo—; una cifra
    // imposible sí se dice.
    faltas = [
      ...viajes.map((_, renglon) => ({
        seccion: 'viajes',
        renglon,
        clase: 'por_completar' as const,
        mensaje: MOTIVO_SIN_MODULO.viajes!,
      })),
      ...delReporte.filter((f) => f.seccion === 'fecha' || f.clase === 'por_revisar'),
    ];
  } else {
    const opciones = await opcionesDeLaObra(obraId);
    viajes.forEach((v, renglon) => {
      if (!v.materialId || !v.vehiculoId || !v.conductorId || !v.origenId || !v.destino) return;
      for (const a of eleccionesAjenas(opciones, {
        materialId: v.materialId,
        vehiculoId: v.vehiculoId,
        conductorId: v.conductorId,
        origenId: v.origenId,
        destino: v.destino,
      })) {
        // Lo que se crearía al guardarlo todavía no está en las opciones.
        const elegido = v[a.campo as keyof ViajeDelReporte];
        if (typeof elegido === 'string' && elegido.startsWith(SIN_CREAR)) continue;
        faltas.push({ seccion: 'viajes', renglon, clase: 'sin_identificar', mensaje: a.mensaje });
      }
    });
    const conFaltas = new Set(faltas.flatMap((f) => (f.seccion === 'viajes' && f.renglon !== null ? [f.renglon] : [])));
    faltas.push(...valesRepetidos(reporte, await viajesConEsosVales(obraId, viajes, { mensajeId }), conFaltas));
  }
  return { reporte, creados, faltas };
}

/* ── Almacén ───────────────────────────────────────────────────────────── */

/**
 * Un material que no se reconoce se registra nuevo con su unidad (RF-27). Si al volver a leer el mensaje
 * ya está registrado, es ese: «nuevo» diría que su nombre está repetido.
 */
export async function conMaterialesDeAlmacen(reporte: ReporteDelDia, obraId: string): Promise<ReporteDelDia> {
  if (reporte.almacen.length === 0) return reporte;
  const materiales = await materialesConStock(obraId);
  return {
    ...reporte,
    almacen: reporte.almacen.map((m) => {
      const nombre = m.materialNuevo?.nombre.trim() || m.escrito.trim();
      if (m.materialId || !nombre) return m;
      const materialId = reconocerMaterialDeAlmacen(nombre, materiales);
      if (materialId) return { ...m, materialId, materialNuevo: null };
      return m.materialNuevo ? m : { ...m, materialNuevo: { nombre, unidad: m.unidad } };
    }),
  };
}

/**
 * Esos renglones del reporte, ya revisados, al inventario, y los materiales nuevos con su marca de origen
 * (RF-32). Devuelve cuántos materiales creó. Lanza si el stock o un material cambiaron entre leer y
 * escribir: quien llama lo reintenta después.
 */
export async function escribirEnElAlmacen(datos: {
  mensajeId: string;
  obraId: string;
  actor: Actor;
  reporte: ReporteDelDia;
  renglones: readonly number[];
}): Promise<number> {
  const { mensajeId, obraId, actor, reporte, renglones } = datos;
  if (renglones.length === 0) return 0;
  const almacen = renglones.map((i) => reporte.almacen[i]);
  const { resultado } = await escribirReporteDeAlmacen({
    mensajeId,
    obraId,
    aprobadoPor: actor.id,
    reporte: { ...reporte, almacen },
    renglones,
  });
  if (resultado !== null) throw new Error(`No se pudo escribir el reporte de almacén (${resultado}).`);

  // El id es el del lote.
  const nuevos = new Set(
    almacen.filter((m) => !m.materialId && m.materialNuevo).map((m) => claveDeMaterialNuevo(m.materialNuevo!.nombre)),
  );
  for (const clave of nuevos) {
    await anotarCreado({
      tipo: 'material_almacen',
      registroId: await idDeterminista(mensajeId, 'material', clave),
      obraId,
      mensajeId,
    });
  }
  return nuevos.size;
}
