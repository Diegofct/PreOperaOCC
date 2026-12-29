/**
 * Abre un libro de Excel y lo devuelve como filas de celdas, una matriz por hoja, para
 * `leerFormulario` (spec 031, RF-41). **Solo servidor**: es, con `reportes/servidor/
 * excel.ts`, uno de los dos sitios que importan `exceljs`.
 *
 * Aquí no se decide nada del presupuesto: solo se aplana lo que `exceljs` entrega en
 * formas distintas —un número, un texto, el resultado de una fórmula, un texto con
 * formato— a número, texto o vacío. Las fórmulas valen por su resultado guardado: es
 * lo que se ve al abrir el archivo.
 */
import ExcelJS from 'exceljs';

import type { Celda } from '@/shared/rules/formulario-presupuesto';
import type { HojaDelLibro } from '@/shared/rules/planificacion-ia';

function celda(valor: ExcelJS.CellValue): Celda {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number' || typeof valor === 'string') return valor;
  if (typeof valor === 'boolean') return valor ? 'VERDADERO' : 'FALSO';
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  if ('result' in valor) return celda((valor.result ?? null) as ExcelJS.CellValue);
  if ('richText' in valor) return valor.richText.map((t) => t.text).join('');
  if ('text' in valor) return String(valor.text);
  return null;
}

/**
 * Una hoja como matriz. Solo se recorren las celdas con contenido: pedir cada celda con `getCell`
 * la crea, y un libro de planificación con un APU por ítem tardaba minutos (RF-74). La matriz
 * queda igual, con `null` donde no hay nada.
 */
function matrizDeLaHoja(hoja: ExcelJS.Worksheet): Celda[][] {
  const columnas = hoja.columnCount;
  const filas: Celda[][] = Array.from({ length: hoja.rowCount }, () => new Array<Celda>(columnas).fill(null));
  hoja.eachRow({ includeEmpty: false }, (fila, r) => {
    fila.eachCell({ includeEmpty: false }, (c, col) => {
      if (col <= columnas) filas[r - 1][col - 1] = celda(c.value);
    });
  });
  return filas;
}

/** Una fecha que no existe (un número enorme con formato de fecha): Excel la pinta «#####». */
function esFechaImposible(valor: unknown): boolean {
  return valor instanceof Date && Number.isNaN(valor.getTime());
}

/**
 * Solo las filas con algo, y cada una hasta su última celda con dato. **La fila no conserva su
 * número**: sirve para sacar el texto, no para ubicar una celda.
 *
 * La matriz completa reserva un lugar por cada celda vacía. Un Excel de 6 KB con un dato en la última
 * fila de la hoja pedía 63 millones, y agotaba la memoria del panel entero (spec 059, T33).
 */
function filasConDatos(hoja: ExcelJS.Worksheet): Celda[][] {
  const filas: Celda[][] = [];
  hoja.eachRow({ includeEmpty: false }, (fila) => {
    const celdas: Celda[] = [];
    fila.eachCell({ includeEmpty: false }, (c, col) => {
      const original = c.value;
      // Una sola fecha imposible dejaba sin leer el libro entero.
      if (esFechaImposible(original) || (original instanceof Object && 'result' in original && esFechaImposible(original.result))) return;
      const valor = celda(original);
      if (valor === null) return;
      while (celdas.length < col - 1) celdas.push(null);
      celdas.push(valor);
    });
    if (celdas.length > 0) filas.push(celdas);
  });
  return filas;
}

/**
 * El libro para leer su texto, sin las celdas vacías (spec 059, T33). Lo usan SharePoint y el correo.
 *
 * Tampoco carga las validaciones de datos ni los nombres definidos: `exceljs` los despliega celda por
 * celda, y una validación en toda la hoja, o miles de nombres sobre columnas enteras, agotan la
 * memoria. No son texto del documento.
 */
export async function libroSinVacias(contenido: ArrayBuffer): Promise<{ nombre: string; filas: Celda[][] }[]> {
  const libro = new ExcelJS.Workbook();
  // `load` los entrega por aquí, y no trae una opción para saltarlos.
  Object.defineProperty(libro.definedNames, 'model', { get: () => [], set: () => undefined });
  await libro.xlsx.load(contenido, { ignoreNodes: ['dataValidations'] });
  return libro.worksheets.map((hoja) => ({ nombre: hoja.name, filas: filasConDatos(hoja) }));
}

/** Las hojas del libro como matrices: `[hoja][fila][columna]`, empezando en 0. */
export async function hojasDelLibro(contenido: ArrayBuffer): Promise<Celda[][][]> {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(contenido);
  return libro.worksheets.map(matrizDeLaHoja);
}

/**
 * El libro con el nombre de cada hoja y si está a la vista (spec 043, RF-5, RF-6): la planificación
 * se escoge por hojas, y las ocultas no se proponen ni se leen. Una hoja «muy oculta» también lo es.
 */
export async function libroConNombres(contenido: ArrayBuffer): Promise<HojaDelLibro[]> {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(contenido);
  return libro.worksheets.map((hoja) => ({ nombre: hoja.name, visible: hoja.state === 'visible', filas: matrizDeLaHoja(hoja) }));
}
