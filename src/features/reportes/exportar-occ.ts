/**
 * Las hojas del reporte «Bitácora de OCC» (spec 060, RF-29 a RF-33, RF-35). **Puro**, como
 * `exportar.ts`: las usan el Excel y la versión para imprimir, y las cifras salen del mismo
 * resumen que la pantalla y el asistente.
 *
 * Lo confirmado y lo reportado van siempre en columnas distintas, con su nombre: en el papel
 * nadie puede preguntar qué incluye un número.
 */
import { NOMBRE_DE_SECCION_DE_EMPRESA, NOMBRE_DE_TIPO_DE_TRABAJO } from '@/shared/rules/bitacora-occ';
import { diaCorto } from '@/shared/rules/jornada';
import { NOMBRE_DE_ESTADO_SIN_CONFIRMAR } from '@/shared/rules/por-confirmar';
import type { Cuenta, ResumenDeOcc, SinConfirmarDelResumen } from '@/shared/rules/resumen-occ';

import type { HojaDeReporte } from './exportar';

export const TITULO_DE_LA_BITACORA_DE_OCC = 'Bitácora de OCC';

/** «Del 1-dic al 7-dic de 2026». Con el año en los dos si el periodo cruza de uno a otro. */
export function textoDelRango({ desde, hasta }: { desde: string; hasta: string }): string {
  const [del, al] = [desde, hasta].map((f) => f.slice(0, 4));
  if (desde === hasta) return `Día ${diaCorto(desde)} de ${del}`;
  return `Del ${diaCorto(desde)}${del === al ? '' : ` de ${del}`} al ${diaCorto(hasta)} de ${al}`;
}

export const nombreDelArchivoDeOcc = ({ desde, hasta }: { desde: string; hasta: string }) =>
  `bitacora-occ-${desde}-${hasta}.xlsx`;

/** Por qué no está confirmado; si llegó tarde, también se dice (RF-55). */
export function marcasDelRenglon(r: Pick<SinConfirmarDelResumen, 'estado' | 'delAnexo'>): string[] {
  return [
    ...(r.estado ? [NOMBRE_DE_ESTADO_SIN_CONFIRMAR[r.estado]] : []),
    ...(r.delAnexo ? ['Llegó después del cierre'] : []),
  ];
}

/** En qué total entró un renglón. */
export const SUMA_EN = { trabajos: 'Sí, en trabajos', equipos: 'Sí, en equipos', no: 'No' } as const;

/** Lo que no entró en ningún total, con su cuenta (RF-31 a RF-33). Solo lo que hay. */
export function loQueQuedoFuera(fuera: ResumenDeOcc['fuera']): { motivo: string; renglones: number }[] {
  return [
    { motivo: 'Por revisar', renglones: fuera.por_revisar },
    { motivo: 'Posible repetido', renglones: fuera.posible_repetido },
    { motivo: 'Repetido', renglones: fuera.repetido },
    { motivo: 'No trae algo que se pueda sumar', renglones: fuera.sin_sumar },
  ].filter((f) => f.renglones > 0);
}

/** Las tres medidas con su nombre, en el orden en que se leen. */
export const MEDIDAS = [
  { clave: 'trabajos', titulo: 'Trabajos de mantenimiento', corto: 'Trabajos' },
  { clave: 'diasOperativo', titulo: 'Días de equipo operativo', corto: 'Días operativo' },
  { clave: 'diasInoperativo', titulo: 'Días de equipo inoperativo', corto: 'Días inoperativo' },
] as const;

const PARTES = ['Confirmados', 'Sin confirmar', 'Después del cierre', 'Reportados'];
const FORMATO_DE_PARTES = Object.fromEntries(PARTES.map((p) => [p, 'entero' as const]));
const partes = (c: Cuenta) => [c.confirmado, c.sinConfirmar, c.delAnexo, c.reportado];

export function hojasDeLaBitacoraDeOcc(r: ResumenDeOcc): HojaDeReporte[] {
  const deEquipo = MEDIDAS.flatMap((m) => [`${m.corto} (confirmados)`, `${m.corto} (reportados)`]);
  const hoja = (nombre: string, encabezados: string[], filas: HojaDeReporte['filas'], formatos?: HojaDeReporte['formatos']) => ({
    nombre,
    encabezados,
    filas,
    formatos,
  });
  return [
    hoja('Totales', ['Qué se cuenta', ...PARTES], MEDIDAS.map((m) => [m.titulo, ...partes(r[m.clave])]), FORMATO_DE_PARTES),
    hoja(
      'Fuera de los totales',
      ['Por qué', 'Renglones'],
      loQueQuedoFuera(r.fuera).map((f) => [f.motivo, f.renglones]),
      { Renglones: 'entero' },
    ),
    hoja(
      'Por equipo',
      ['Equipo', 'Identificado', ...deEquipo],
      r.porEquipo.map((e) => [
        e.nombre,
        e.sinIdentificar ? 'No' : 'Sí',
        ...MEDIDAS.flatMap((m) => [e[m.clave].confirmado, e[m.clave].reportado]),
      ]),
      Object.fromEntries(deEquipo.map((c) => [c, 'entero' as const])),
    ),
    hoja('Por tipo de trabajo', ['Tipo', ...PARTES], r.porTipo.map((t) => [t.nombre, ...partes(t)]), FORMATO_DE_PARTES),
    hoja(
      'Trabajos en la bitácora',
      ['Fecha', 'Hora', 'Equipo', 'Identificado', 'Tipo', 'Descripción', 'Reportó'],
      r.listaDeTrabajos.map((t) => [
        t.fecha,
        t.hora,
        t.equipo,
        t.sinIdentificar ? 'No' : 'Sí',
        NOMBRE_DE_TIPO_DE_TRABAJO[t.tipo],
        t.descripcion,
        t.reportadoPor,
      ]),
    ),
    hoja(
      'Sin confirmar',
      ['Fecha', 'Estado', 'Qué es', 'Equipo o persona', 'Qué dice', 'Motivo', 'Reportó', 'Entra en el reportado'],
      r.listaSinConfirmar.map((s) => [
        s.fecha,
        marcasDelRenglon(s).join(' · '),
        NOMBRE_DE_SECCION_DE_EMPRESA[s.seccion] ?? s.seccion,
        s.titulo,
        s.detalle,
        s.motivo,
        s.reportadoPor,
        SUMA_EN[s.suma ?? 'no'],
      ]),
    ),
    hoja(
      'Días',
      ['Fecha', 'Bitácora', 'Sin confirmar', 'Después del cierre'],
      r.dias.map((d) => [d.fecha, d.cerrada ? 'Cerrada' : 'Abierta', d.sinConfirmar, d.anexo]),
      { 'Sin confirmar': 'entero', 'Después del cierre': 'entero' },
    ),
  ];
}
