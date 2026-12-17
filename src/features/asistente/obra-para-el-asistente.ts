/**
 * Lo sin confirmar de una obra, como lo lee el asistente (spec 060, RF-28 a RF-33, RF-35, RF-55).
 * **Puro.** Es lo que `occ-para-el-asistente.ts` es para la Bitácora de OCC.
 *
 * Las cifras son las de `sinConfirmar` de cada reporte, las mismas de Reportes, con los mismos
 * nombres y escritas igual que en su Excel: los minutos del personal, en horas.
 *
 * Los nombres `totales`, `confirmadoYReportado`, `fueraDeLosTotales` y `renglonesSinConfirmar` los
 * conoce `archivos-del-asistente.ts`: son las tablas que un archivo lleva siempre (RF-34).
 */
import {
  enElReportado,
  fueraDeLosTotales,
  MEDIDAS_DE_ACTIVIDADES,
  MEDIDAS_DE_CALIDAD,
  MEDIDAS_DE_CANTERA,
  MEDIDAS_DE_CLIMA,
  MEDIDAS_DE_MAQUINAS,
  MEDIDAS_DE_PERSONAL,
  type MedidaDelReporte,
} from '@/features/reportes/exportar-sin-confirmar';
import { marcasDelRenglon } from '@/features/reportes/exportar-occ';
import type { ReporteDe } from '@/features/reportes/servidor/reportes';
import { NOMBRE_DE_SECCION_DE_OBRA } from '@/shared/rules/apartados-de-obra';
import type { CuentaDeObra, RenglonSinConfirmar, SinConfirmarDelReporte } from '@/shared/rules/reportes-sin-confirmar';

export type PestanaDeObra = 'maquinas' | 'mantenimiento' | 'personal' | 'actividades' | 'cantera' | 'calidad' | 'clima';

const cuenta = <M extends string>(m: MedidaDelReporte<M>, c: CuentaDeObra) => ({
  confirmados: m.valor(c.confirmado),
  sinConfirmar: m.valor(c.sinConfirmar),
  despuesDelCierre: m.valor(c.delAnexo),
  reportados: m.valor(c.reportado),
});

/** Un renglón sin confirmar, con el estado y la sección como se llaman en el panel. */
export const renglonParaElAsistente = (r: RenglonSinConfirmar) => ({
  fecha: r.fecha,
  estado: marcasDelRenglon(r).join(' · '),
  queEs: NOMBRE_DE_SECCION_DE_OBRA[r.seccion] ?? r.seccion,
  equipoOPersona: r.titulo,
  queDice: r.detalle,
  motivo: r.motivo,
  reportadoPor: r.reportadoPor,
});

/**
 * Los dos totales de un reporte, los de cada máquina, persona o ítem que tiene algo sin confirmar, lo
 * que quedó fuera y los renglones. `medidas` son las de los totales y `deFila`, las de cada fila.
 */
export function separacionDeObra<T extends string, F extends string>(
  datos: SinConfirmarDelReporte<T, F>,
  medidas: readonly MedidaDelReporte<T>[],
  deFila: readonly MedidaDelReporte<F>[],
) {
  return {
    totales: medidas.map((m) => ({ queSeCuenta: m.titulo, ...cuenta(m, datos.totales[m.clave]) })),
    confirmadoYReportado: datos.filas.flatMap((f) =>
      deFila
        // Una máquina con horómetro no lleva un renglón de kilómetros en cero.
        .filter((m) => f.totales[m.clave].reportado > 0 || deFila.length === 1)
        .map((m) => ({
          nombre: f.nombre,
          identificado: f.sinIdentificar ? 'No' : 'Sí',
          queSeCuenta: f.unidad ? `${m.titulo} (${f.unidad})` : m.titulo,
          ...cuenta(m, f.totales[m.clave]),
        })),
    ),
    fueraDeLosTotales: fueraDeLosTotales(datos.fuera),
    renglonesSinConfirmar: datos.lista.map((r) => ({ ...renglonParaElAsistente(r), entraEnElReportado: enElReportado(r.fuera) })),
  };
}

/** Lo que el reporte de una pestaña trae sin confirmar, o `null` en la que no lo separa. */
export function separacionDelReporte(pestana: PestanaDeObra, reporte: unknown) {
  switch (pestana) {
    case 'maquinas':
      return separacionDeObra((reporte as ReporteDe<'maquinas'>).sinConfirmar, MEDIDAS_DE_MAQUINAS, MEDIDAS_DE_MAQUINAS);
    case 'personal':
      return separacionDeObra((reporte as ReporteDe<'personal'>).sinConfirmar, MEDIDAS_DE_PERSONAL, MEDIDAS_DE_PERSONAL);
    case 'actividades':
      return separacionDeObra((reporte as ReporteDe<'actividades'>).sinConfirmar, [], MEDIDAS_DE_ACTIVIDADES);
    case 'cantera':
      return separacionDeObra((reporte as ReporteDe<'cantera'>).sinConfirmar, MEDIDAS_DE_CANTERA, MEDIDAS_DE_CANTERA);
    case 'calidad':
      return separacionDeObra((reporte as ReporteDe<'calidad'>).sinConfirmar, MEDIDAS_DE_CALIDAD, MEDIDAS_DE_CALIDAD);
    case 'clima':
      return separacionDeObra((reporte as ReporteDe<'clima'>).sinConfirmar, MEDIDAS_DE_CLIMA, []);
    case 'mantenimiento':
      return null;
  }
}

/** El detalle por día de cada lista del reporte, que es lo que lo hace largo. */
const POR_DIA = ['dias', 'porDia'];

/**
 * El reporte para la IA: sus cifras de siempre, que son lo confirmado, y la separación. `cifras` es lo
 * que puede leer si es demasiado largo: los totales y cada máquina o persona, sin sus días ni los
 * renglones sin confirmar.
 */
export function reporteParaElAsistente<R extends object>(pestana: PestanaDeObra, reporte: R) {
  const separacion = separacionDelReporte(pestana, reporte);
  const { sinConfirmar: _, ...confirmado } = reporte as R & { sinConfirmar?: unknown };
  const resumido = Object.fromEntries(
    Object.entries(confirmado).map(([clave, valor]) => [
      clave,
      Array.isArray(valor)
        ? valor.map((f) =>
            f !== null && typeof f === 'object' ? Object.fromEntries(Object.entries(f).filter(([k]) => !POR_DIA.includes(k))) : f,
          )
        : valor,
    ]),
  );
  if (!separacion) return { datos: confirmado, cifras: resumido };
  const { renglonesSinConfirmar, ...totales } = separacion;
  return {
    datos: { ...confirmado, ...separacion },
    cifras: { ...resumido, ...totales, renglonesSinConfirmar: renglonesSinConfirmar.length },
  };
}
