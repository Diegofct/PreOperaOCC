/**
 * Los catálogos de una obra contra los que se lee una propuesta de WhatsApp (spec
 * 021; cambio del 2026-10-08, RF-105). **Solo servidor.**
 *
 * Vivía en `bandeja.ts`. Sale de ahí porque la spec 024 los necesita también para
 * guardar sin bandeja, y dos copias de esta lectura acabarían reconociendo distinto
 * el mismo mensaje.
 *
 * Además de los equipos, las personas, Control Cantera y el almacén, trae lo que
 * necesitan los dos caminos nuevos del conductor:
 *
 *  · los preoperacionales vigentes de las volquetas de la obra en los días que se
 *    piden —el del hecho y el del mensaje, porque el del hecho sale de la propuesta
 *    y puede faltar—, por día de Colombia;
 *  · el conductor del último viaje vigente de cada volqueta de la obra.
 */
import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import {
  canteraViajes,
  preoperacionales,
  tiposVehiculo,
  usuarios,
  vehiculos,
} from '@/db/servidor/esquema';
import { columnasParaNombrar } from '@/features/servidor/placas';
import { identificacionDelVehiculo } from '@/shared/rules/vehiculos';
import { materialesConStock } from '@/features/almacen-obra/servidor/materiales';
import { opcionesDeLaObra } from '@/features/cantera/servidor/viajes';
import { catalogoDeLaObra } from '@/features/presupuestos/servidor/catalogo';
import type { DetalleDePropuesta, OpcionesDeCantera } from '@/features/panel/contratos';
import { nombreDeCargo } from '@/shared/catalogos/cargos';
import { fechaDeJornada, medidorDeClase, type ClaseDeMedidor, type LecturaRegistrada } from '@/shared/rules/jornada';
import type {
  CatalogosDeLaObra,
  PreoperacionalDelDia,
  UltimoViajeDeVolqueta,
} from '@/shared/rules/whatsapp';

/**
 * Cuáles de esas máquinas **no** son de la obra, con su medidor (spec 060): las de otra
 * obra y las dadas de baja. La condición es la de `maquinariaDelParte`, que las rechaza.
 *
 * Se pregunta después de crear y no se saca del catálogo: al registrar una placa que ya
 * existe en otra obra, `crearVolqueta` devuelve la que había, y esa sola máquina tumbaba
 * el reporte entero (le pasó a Magdalena en siete días, del 30-nov al 9-dic).
 */
export async function equiposDeOtraObra(
  obraId: string,
  ids: readonly (string | null)[],
): Promise<Map<string, ClaseDeMedidor>> {
  const pedidos = [...new Set(ids.filter((id): id is string => !!id))];
  if (pedidos.length === 0) return new Map();
  const filas = await baseServidor()
    .select({ id: vehiculos.id, clase: tiposVehiculo.claseMedidor })
    .from(vehiculos)
    .innerJoin(tiposVehiculo, eq(tiposVehiculo.id, vehiculos.tipoVehiculoId))
    .where(and(inArray(vehiculos.id, pedidos), or(isNotNull(vehiculos.eliminadoEn), ne(vehiculos.obraId, obraId))));
  return new Map(filas.map((v) => [v.id, medidorDeClase(v.clase)]));
}

/** El día de Colombia de un instante, como texto `YYYY-MM-DD`, en SQL. */
const diaDelPreoperacional = sql<string>`to_char(${preoperacionales.iniciadoEn} at time zone 'America/Bogota', 'YYYY-MM-DD')`;

/** Quién hizo el preoperacional de cada volqueta de la obra en esos días (RF-105, RF-106). */
async function preoperacionalesDeLosDias(
  obraId: string,
  dias: readonly string[],
): Promise<PreoperacionalDelDia[]> {
  const validos = [...new Set(dias.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))];
  if (validos.length === 0) return [];
  return baseServidor()
    .select({
      vehiculoId: preoperacionales.vehiculoId,
      fecha: diaDelPreoperacional,
      usuarioId: preoperacionales.usuarioId,
    })
    .from(preoperacionales)
    .innerJoin(vehiculos, eq(vehiculos.id, preoperacionales.vehiculoId))
    .where(
      and(
        eq(vehiculos.obraId, obraId),
        isNull(preoperacionales.anuladoEn),
        inArray(diaDelPreoperacional, validos),
      ),
    );
}

/** El conductor del último viaje vigente de cada volqueta de la obra (RF-105). */
async function ultimosViajesDeLaObra(obraId: string): Promise<UltimoViajeDeVolqueta[]> {
  return baseServidor()
    .selectDistinctOn([canteraViajes.vehiculoId], {
      vehiculoId: canteraViajes.vehiculoId,
      conductorId: canteraViajes.conductorId,
    })
    .from(canteraViajes)
    .where(and(eq(canteraViajes.obraId, obraId), isNull(canteraViajes.anuladoEn)))
    .orderBy(
      canteraViajes.vehiculoId,
      desc(canteraViajes.fecha),
      desc(canteraViajes.hora),
      desc(canteraViajes.creadoEn),
    );
}

/**
 * Los catálogos de la obra contra los que se lee una propuesta, el medidor de cada
 * equipo, y las opciones que ofrece la pantalla. `dias` son los días del reporte que
 * pueden importar para el preoperacional.
 */
export async function catalogosDeLaObra(
  obraId: string,
  dias: readonly string[],
): Promise<{
  catalogos: CatalogosDeLaObra;
  claseDe: Map<string, ClaseDeMedidor>;
  /** La última lectura registrada de un medidor del equipo (spec 026, RF-18, RF-19). */
  lecturaDe: (vehiculoId: string, clase: ClaseDeMedidor) => LecturaRegistrada;
  cargoDe: Map<string, string | null>;
  /** Las personas registradas en esta obra, para las posibles coincidencias (023/RF-65). */
  personasDeLaObra: { id: string; nombreCompleto: string; cargo: string | null }[];
  opciones: DetalleDePropuesta['opciones'];
}> {
  const db = baseServidor();
  const [equipos, deOtrasObras, personas, cantera, almacen, preoperacionalesDelDia, ultimosViajes, actividades] = await Promise.all([
    db
      .select({
        id: vehiculos.id,
        codigoInterno: vehiculos.codigoInterno,
        placa: vehiculos.placa,
        // Spec 032, RF-19: los reportes que aún dicen el código viejo.
        codigoAnterior: vehiculos.codigoAnterior,
        obraId: vehiculos.obraId,
        clase: tiposVehiculo.claseMedidor,
        // Spec 026: para reconocer por tipo y marca, y comparar con la última lectura.
        tipoId: vehiculos.tipoVehiculoId,
        marca: vehiculos.marca,
        modelo: vehiculos.modelo,
        // Spec 060, RF-40: el nombre que alguien ya identificó.
        nombresWhatsapp: vehiculos.nombresWhatsapp,
        odometroKm: vehiculos.odometroKm,
        horometroH: vehiculos.horometroH,
        medidorActualizadoEn: vehiculos.medidorActualizadoEn,
        medidorDia: vehiculos.medidorDia,
        // Spec 032, RF-13: el tipo, para nombrar en las listas a la que no tiene placa.
        tipoNombre: columnasParaNombrar.tipo,
      })
      .from(vehiculos)
      .innerJoin(tiposVehiculo, eq(tiposVehiculo.id, vehiculos.tipoVehiculoId))
      .where(
        and(
          isNull(vehiculos.eliminadoEn),
          or(eq(vehiculos.obraId, obraId), isNull(vehiculos.obraId)),
        ),
      ),
    // Solo para decir que la placa incompleta es de una máquina de otra obra (061/RF-66). Van
    // aparte para que no salgan en las listas de donde se elige.
    db
      .select({
        id: vehiculos.id,
        codigoInterno: vehiculos.codigoInterno,
        placa: vehiculos.placa,
        obraId: vehiculos.obraId,
        tipoId: vehiculos.tipoVehiculoId,
        marca: vehiculos.marca,
      })
      .from(vehiculos)
      .where(and(isNull(vehiculos.eliminadoEn), ne(vehiculos.obraId, obraId), isNotNull(vehiculos.placa))),
    db
      .select({
        id: usuarios.id,
        nombreCompleto: usuarios.nombreCompleto,
        cargo: usuarios.cargo,
        obraId: usuarios.obraId,
      })
      .from(usuarios)
      .where(isNull(usuarios.eliminadoEn)),
    opcionesDeLaObra(obraId),
    materialesConStock(obraId),
    preoperacionalesDeLosDias(obraId, dias),
    ultimosViajesDeLaObra(obraId),
    catalogoDeLaObra(obraId),
  ]);

  return {
    catalogos: {
      obraId,
      vehiculos: [...equipos, ...deOtrasObras],
      personas,
      sitios: cantera.sitios,
      materiales: cantera.materiales,
      materialesAlmacen: almacen,
      preoperacionales: preoperacionalesDelDia,
      ultimosViajes,
      // Spec 031: con presupuesto vigente, cada ítem en su capítulo.
      actividades,
    },
    claseDe: new Map(equipos.map((e) => [e.id, medidorDeClase(e.clase)])),
    lecturaDe: (vehiculoId, clase) => {
      const e = equipos.find((x) => x.id === vehiculoId);
      return {
        valor: (clase === 'odometro' ? e?.odometroKm : e?.horometroH) ?? null,
        // El día del reporte de la lectura (026/RF-42); lo de antes del cambio no lo
        // tiene y se toma el día en que se actualizó.
        fecha:
          e?.medidorDia ?? (e?.medidorActualizadoEn ? fechaDeJornada(e.medidorActualizadoEn.getTime()) : null),
      };
    },
    cargoDe: new Map(personas.map((p) => [p.id, p.cargo])),
    personasDeLaObra: personas
      .filter((p) => p.obraId === obraId)
      .map(({ id, nombreCompleto, cargo }) => ({
        id,
        nombreCompleto,
        cargo: cargo ? nombreDeCargo(cargo) : null,
      })),
    opciones: {
      almacen,
      equipos: equipos
        .map((e) => ({
          id: e.id,
          nombre: identificacionDelVehiculo({ placa: e.placa, tipo: e.tipoNombre, marca: e.marca, modelo: e.modelo }),
          placa: e.placa,
        }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
      personas: personas
        .map(({ id, nombreCompleto, cargo }) => ({
          id,
          nombreCompleto,
          cargo: cargo ? nombreDeCargo(cargo) : null,
        }))
        .sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto, 'es')),
      cantera: cantera satisfies OpcionesDeCantera,
      actividades,
    },
  };
}
