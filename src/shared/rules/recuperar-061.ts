/**
 * Recuperar lo que llegó antes de la spec 061 (RF-51 a RF-58). Puras: las usa
 * `scripts/recuperar-061.ts` para contar antes y para hacerlo, con las mismas reglas.
 */
import { correctivoYaRegistrado } from './mantenimiento';
import { esReporteDiario, mismoReporte } from './segundo-reporte';
import type { ReporteDelDia } from './whatsapp';

interface CorrectivoDelDia {
  vehiculoId: string;
  clase: string;
  fecha: string;
  descripcion: string;
}

interface Registrado {
  vehiculoId: string;
  clase: string;
  fecha: string;
  nota: string;
}

/**
 * El correctivo que ese equipo ya tenía ese día, y por el que este se perdió (RF-52). `null` si este ya está
 * registrado, o si ese día no tiene ninguno: entonces faltó por una razón distinta —el equipo, la
 * fecha—, y no se registra a ciegas. `registrados` trae también los anulados.
 */
export function elQueLoTapo<R extends Registrado>(m: CorrectivoDelDia, registrados: readonly R[]): R | null {
  if (m.clase !== 'correctivo' || correctivoYaRegistrado(m, registrados)) return null;
  return registrados.find((r) => r.clase === 'correctivo' && r.vehiculoId === m.vehiculoId && r.fecha === m.fecha) ?? null;
}

/**
 * El «ya quedó reparada» que también lo habría cerrado. Ese mensaje cierra todo lo pendiente de la máquina
 * hasta su día (030/RF-41): sin esto, un daño viejo aparecería pendiente en una máquina ya reparada.
 *
 * Solo cuenta lo que cerró el sistema (`sistema` es su usuario): una persona cierra un correctivo, no todos.
 */
export function cierreQueLoAlcanzaba<R extends Registrado & { resueltoEn: string | null; resueltoPor: string | null }>(
  m: Pick<CorrectivoDelDia, 'vehiculoId' | 'fecha'>,
  registrados: readonly R[],
  sistema: string,
): R | null {
  const cierres = registrados.filter(
    (r) => r.vehiculoId === m.vehiculoId && r.resueltoPor === sistema && r.resueltoEn !== null && r.resueltoEn >= m.fecha,
  );
  return cierres.sort((a, b) => a.resueltoEn!.localeCompare(b.resueltoEn!))[0] ?? null;
}

/** Un reporte que ya entró a la bitácora de su día. */
export interface ReporteQueEntro {
  id: string;
  categoria: string | null;
  /** Como se leyó de la IA: con esto se sabe si dos dicen lo mismo. */
  leido: ReporteDelDia;
  /** Como se guardó, con el equipo y la persona de cada renglón. */
  guardado: Pick<ReporteDelDia, 'maquinaria' | 'personal' | 'clima'>;
}

/** Lo que un reporte le cambió a los anteriores de su día. */
export interface Reemplazo {
  /** El último de los anteriores al que le cambió algo. */
  primero: string;
  segundo: string;
  maquinas: number;
  personas: number;
  clima: boolean;
}

/**
 * Los reportes diarios que ya reemplazaron a otro del mismo día (RF-54). `delDia` son los de una misma
 * bitácora, en el orden en que llegaron.
 *
 * Antes de la 061 un reporte cambiaba las máquinas y las personas que repetía, y el clima entero. Uno que
 * solo sumó no reemplazó nada, y uno reenviado igual tampoco: no salen.
 */
export function reemplazosDelDia(delDia: readonly ReporteQueEntro[]): Reemplazo[] {
  const diarios = delDia.filter((r) => esReporteDiario(r.categoria, r.leido));
  return diarios.flatMap((segundo, i) => {
    const antes = diarios.slice(0, i);
    if (antes.some((a) => mismoReporte(a.leido, segundo.leido))) return [];
    const de = (r: ReporteQueEntro) => ({
      maquinas: new Set(r.guardado.maquinaria.flatMap((m) => m.vehiculoId ?? [])),
      personas: new Set(r.guardado.personal.flatMap((p) => p.usuarioId ?? [])),
    });
    const suyo = de(segundo);
    const tocados = antes.map((a) => {
      const { maquinas, personas } = de(a);
      return {
        id: a.id,
        maquinas: [...suyo.maquinas].filter((id) => maquinas.has(id)),
        personas: [...suyo.personas].filter((id) => personas.has(id)),
        clima: a.guardado.clima.length > 0 && segundo.guardado.clima.length > 0,
      };
    });
    const primero = tocados.findLast((t) => t.maquinas.length > 0 || t.personas.length > 0 || t.clima);
    if (!primero) return [];
    return [
      {
        primero: primero.id,
        segundo: segundo.id,
        maquinas: new Set(tocados.flatMap((t) => t.maquinas)).size,
        personas: new Set(tocados.flatMap((t) => t.personas)).size,
        clima: tocados.some((t) => t.clima),
      },
    ];
  });
}
