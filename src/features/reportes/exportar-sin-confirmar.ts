/**
 * Lo sin confirmar de un reporte de obra, como se escribe (spec 060, RF-29 a RF-33, RF-35). **Puro**,
 * como `exportar.ts`: lo usan el Excel, la versión para imprimir y la pantalla, con las mismas
 * palabras en los tres.
 */
import { redondearLectura } from '@/shared/rules/lecturas';
import {
  MOTIVOS_DE_FUERA,
  NOMBRE_DE_MOTIVO_DE_FUERA,
  type CuentaDeObra,
  type MedidaDeCalidad,
  type MedidaDeMaquinas,
  type MedidaDePersonal,
  type MotivoDeFuera,
  type SinConfirmarDelReporte,
} from '@/shared/rules/reportes-sin-confirmar';

import type { FormatoDeColumna, HojaDeReporte } from './exportar';
import { marcasDelRenglon } from './exportar-occ';

/** Cómo se nombra y se escribe cada medida de un reporte. */
export interface MedidaDelReporte<M extends string> {
  clave: M;
  titulo: string;
  corto: string;
  /** «Horas confirmadas», «kilómetros confirmados». */
  genero: 'os' | 'as' | 'a';
  formato: FormatoDeColumna;
  /** De como se calcula a como se escribe: los minutos, en horas. */
  valor: (n: number) => number;
}

const horas = (minutos: number) => Math.round((minutos / 60) * 100) / 100;

export const MEDIDAS_DE_MAQUINAS: readonly MedidaDelReporte<MedidaDeMaquinas>[] = [
  { clave: 'horas', titulo: 'Horas de máquina', corto: 'Horas', genero: 'as', formato: 'lectura', valor: redondearLectura },
  { clave: 'kilometros', titulo: 'Kilómetros', corto: 'Kilómetros', genero: 'os', formato: 'lectura', valor: redondearLectura },
];

export const MEDIDAS_DE_PERSONAL: readonly MedidaDelReporte<MedidaDePersonal>[] = [
  { clave: 'laboradas', titulo: 'Horas laboradas', corto: 'Laboradas', genero: 'as', formato: 'numero', valor: horas },
  { clave: 'extraDiurna', titulo: 'Horas extra diurnas', corto: 'Extra diurnas', genero: 'as', formato: 'numero', valor: horas },
  { clave: 'extraNocturna', titulo: 'Horas extra nocturnas', corto: 'Extra nocturnas', genero: 'as', formato: 'numero', valor: horas },
];

const igual = (n: number) => n;

export const MEDIDAS_DE_ACTIVIDADES: readonly MedidaDelReporte<'cantidad'>[] = [
  { clave: 'cantidad', titulo: 'Cantidad', corto: 'Cantidad', genero: 'a', formato: 'numero', valor: igual },
];

export const MEDIDAS_DE_CANTERA: readonly MedidaDelReporte<'viajes'>[] = [
  { clave: 'viajes', titulo: 'Viajes', corto: 'Viajes', genero: 'os', formato: 'entero', valor: igual },
];

export const MEDIDAS_DE_CALIDAD: readonly MedidaDelReporte<MedidaDeCalidad>[] = [
  { clave: 'ensayos', titulo: 'Ensayos', corto: 'Ensayos', genero: 'os', formato: 'entero', valor: igual },
  { clave: 'cumplen', titulo: 'Cumplen', corto: 'Cumplen', genero: 'os', formato: 'entero', valor: igual },
  { clave: 'noCumplen', titulo: 'No cumplen', corto: 'No cumplen', genero: 'os', formato: 'entero', valor: igual },
  { clave: 'sinDato', titulo: 'Sin dato', corto: 'Sin dato', genero: 'os', formato: 'entero', valor: igual },
];

export const MEDIDAS_DE_CLIMA: readonly MedidaDelReporte<'diasConLluvia'>[] = [
  { clave: 'diasConLluvia', titulo: 'Días con lluvia', corto: 'Días con lluvia', genero: 'os', formato: 'entero', valor: igual },
];

/** De qué es cada fila, con su género. */
export type QuienDelReporte = 'Máquina' | 'Persona' | 'Actividad' | 'Volqueta' | 'Ensayo' | 'Qué es';

/** Los títulos de los dos totales de una medida. */
export const titulosDeLaMedida = ({ corto, genero }: Pick<MedidaDelReporte<string>, 'corto' | 'genero'>) =>
  [`${corto} confirmad${genero}`, `${corto} reportad${genero}`] as const;

/** Si un renglón entró en el total reportado y, si no, por qué. */
export const enElReportado = (fuera: MotivoDeFuera | null) => (fuera ? `No: ${NOMBRE_DE_MOTIVO_DE_FUERA[fuera].toLowerCase()}` : 'Sí');

/** Lo que no entró en ningún total, con su cuenta (RF-31 a RF-33). Solo lo que hay. */
export function fueraDeLosTotales(fuera: Record<MotivoDeFuera, number>): { motivo: string; renglones: number }[] {
  return MOTIVOS_DE_FUERA.filter((m) => fuera[m] > 0).map((m) => ({ motivo: NOMBRE_DE_MOTIVO_DE_FUERA[m], renglones: fuera[m] }));
}

const PARTES = ['Confirmado', 'Sin confirmar', 'Después del cierre', 'Reportado'];
const partes = (c: CuentaDeObra) => [c.confirmado, c.sinConfirmar, c.delAnexo, c.reportado];

/**
 * Las hojas que se agregan al reporte: `medidas`, las de los totales, y `deFila`, las de cada fila. Un
 * reporte sin una de las dos no lleva esa hoja. La de totales va siempre; las demás, solo si algo no está
 * confirmado: en una obra que no usa WhatsApp serían cuatro hojas vacías.
 */
export function hojasSinConfirmar<T extends string, F extends string>(
  datos: SinConfirmarDelReporte<T, F>,
  medidas: readonly MedidaDelReporte<T>[],
  deFila: readonly MedidaDelReporte<F>[],
  quien: QuienDelReporte,
): HojaDeReporte[] {
  const hoja = (nombre: string, encabezados: string[], filas: HojaDeReporte['filas'], formatos?: HojaDeReporte['formatos']) => ({
    nombre,
    encabezados,
    filas,
    formatos,
  });
  const totales =
    medidas.length === 0
      ? []
      : [
          hoja(
            'Totales',
            ['Qué se cuenta', ...PARTES],
            medidas.map((m) => [m.titulo, ...partes(datos.totales[m.clave]).map(m.valor)]),
            Object.fromEntries(PARTES.map((p) => [p, medidas[0].formato])),
          ),
        ];
  if (datos.lista.length === 0) return totales;

  const columnas = deFila.flatMap(titulosDeLaMedida);
  const conUnidad = datos.filas.some((f) => f.unidad);
  const filas =
    deFila.length === 0
      ? []
      : [
          hoja(
            'Confirmado y reportado',
            [quien, quien === 'Ensayo' ? 'Identificado' : 'Identificada', ...(conUnidad ? ['Unidad'] : []), ...columnas],
            datos.filas.map((f) => [
              f.nombre,
              f.sinIdentificar ? 'No' : 'Sí',
              ...(conUnidad ? [f.unidad ?? null] : []),
              ...deFila.flatMap((m) => [m.valor(f.totales[m.clave].confirmado), m.valor(f.totales[m.clave].reportado)]),
            ]),
            Object.fromEntries(columnas.map((c) => [c, deFila[0].formato])),
          ),
        ];
  return [
    ...totales,
    ...filas,
    hoja(
      'Fuera de los totales',
      ['Por qué', 'Renglones'],
      fueraDeLosTotales(datos.fuera).map((f) => [f.motivo, f.renglones]),
      { Renglones: 'entero' },
    ),
    hoja(
      'Sin confirmar',
      ['Fecha', 'Estado', quien, 'Qué dice', 'Motivo', 'Reportó', 'En el reportado'],
      datos.lista.map((r) => [
        r.fecha,
        marcasDelRenglon(r).join(' · '),
        r.titulo,
        r.detalle,
        r.motivo,
        r.reportadoPor,
        enElReportado(r.fuera),
      ]),
    ),
  ];
}
