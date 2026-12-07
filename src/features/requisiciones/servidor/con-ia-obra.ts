/**
 * Leer con IA la planilla de requisición de una obra (spec 056, RF-6, RF-9 a RF-21, RF-23, RF-53 a
 * RF-61). **Solo servidor.**
 *
 * Es la misma planilla de OCC y la misma clase de extracción mecánica, así que va igual que la 047:
 * una sola llamada con `llamarConEsquema`, salida estructurada, sin reintentos, con su tope de tiempo
 * y esfuerzo `low`. Qué se le manda y qué se hace con lo que vuelve lo decide la regla
 * (`requisicion-obra-ia.ts`); aquí solo se llama.
 *
 * El esquema no tiene nulos ni uniones —lo vacío es `''`, `0` o `false`— y el compilador comprueba que
 * coincide con `LecturaDeRequisicionObra`: si la regla gana un campo y el esquema no, la IA no lo
 * llenaría nunca; si el esquema gana uno que la regla no lee, se pagaría por nada. Las opciones para
 * imputar no van en el esquema ni en el mensaje: el código se compara después, en la regla (T5).
 */
import * as z from 'zod/v4';

import { llamarConEsquema, type RespuestaDeIa } from '@/features/planificacion/servidor/leer-con-ia';
import { FALLOS_DE_LA_REQUISICION_OCC } from '@/shared/rules/requisicion-occ-ia';
import { INSTRUCCIONES_PARA_IMPORTAR_OBRA, type LecturaDeRequisicionObra } from '@/shared/rules/requisicion-obra-ia';

const esquemaDeLectura = z.object({
  lineas: z.array(
    z.object({
      cita: z.string().describe('La marca «H<hoja>F<fila>» de la fila, tal como viene.'),
      beneficiario: z.string().describe('Tal como viene; "" si está vacío.'),
      concepto: z.string().describe('Tal como viene; "" si está vacío.'),
      especificaciones: z.string().describe('Tal como viene; "" si está vacío.'),
      proveedor: z.string().describe('Tal como viene; "" si está vacío.'),
      costoDirecto: z.string().describe('El código de la columna COSTO DIRECTO, sin cambiarlo; "" si está vacío.'),
      costoIndirecto: z.string().describe('El código de la columna COSTO INDIRECTO, sin cambiarlo; "" si está vacío.'),
      valor: z.number().describe('El valor en pesos tal como está en la celda, sin redondear; 0 si no lo trae.'),
      valorConTexto: z.boolean().describe('true si la celda de valor trae palabras o signos además de la cifra.'),
      cantidad: z.number().describe('La cantidad que diga el concepto o las especificaciones; 0 si no la dice.'),
      unidad: z.string().describe('La unidad que diga el texto, en minúscula y singular; "" si no la dice.'),
      materialId: z.string().describe('El id del material de la lista que sea exactamente lo mismo; "" si no hay.'),
      paraQue: z.string().describe('Para qué es, solo si las especificaciones lo dicen; "" si no.'),
      esPagoOServicio: z.boolean().describe('true si es el pago o el servicio de una persona y no la compra de algo.'),
      esCajaMenor: z.boolean().describe('true si es la reposición de la caja menor.'),
    }),
  ),
});

type Iguales<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const coincide: Iguales<z.infer<typeof esquemaDeLectura>, LecturaDeRequisicionObra> = true;
void coincide;

/** RF-6, RF-23: lee el mensaje armado por `textoParaLeerObra`. Los fallos se dicen como en OCC. */
export function leerRequisicionObra(texto: string): Promise<RespuestaDeIa<LecturaDeRequisicionObra>> {
  return llamarConEsquema(esquemaDeLectura, INSTRUCCIONES_PARA_IMPORTAR_OBRA, texto, 'leer requisición de obra', FALLOS_DE_LA_REQUISICION_OCC, 'low');
}
