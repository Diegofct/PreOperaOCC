/**
 * Importar con IA la planilla de requisición en una obra (spec 056, RF-1 a RF-7, RF-48 a RF-52).
 * **Solo servidor.**
 *
 * ── Como la importación de OCC (047) ──
 *
 * La planilla se revisa entera antes de guardar nada: que sea el Excel, que abra, que tenga la hoja
 * de la requisición y que no pase de 100 filas con datos. Después se guarda en el almacén privado con
 * dueño `requisicion_obra` y la importación queda `en_curso`; la ruta responde 202 y la lectura sigue
 * en el mismo proceso, porque el proxy del VPS corta a los 120 s. Nadie espera esa promesa, así que no
 * lanza: termina en la fila, `lista` con su propuesta y un día para revisarla, o `fallida` con el
 * motivo. Si el proceso muere a mitad, la vigencia de la lectura deja que la siguiente consulta la dé
 * por perdida.
 *
 * ── Solo la hoja de la requisición (RF-51, RF-52) ──
 *
 * La planilla trae también las listas de ítems para imputar. No se mandan: la IA las tomaría por
 * renglones, y el código de imputación se compara después con la planificación de la obra, que es la
 * fuente de verdad y no una copia en el archivo. Por eso la hoja escogida se cita siempre «H1».
 *
 * Una tabla propia y no la de OCC: esa apunta a la requisición de pagos del viernes y su propuesta
 * tiene otra forma (ver el plan).
 *
 * ── Ver y descartar ──
 *
 * Una importación es de quien la subió: nadie más la ve ni la confirma. La propuesta vence al día y
 * eso se decide al leerla, no con un proceso aparte; el archivo nunca se borra, ni al vencer ni al
 * descartar (RF-36, RF-70). El archivo repetido se reconoce por el sha256 que ya guarda `media`, y solo
 * avisa: subir dos veces la misma planilla puede ser a propósito (RF-46, RF-68).
 */
import { and, desc, eq, gt, inArray, isNotNull, lt, ne, or } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

import { baseServidor } from '@/db/servidor/cliente';
import { almacenMateriales, media, obras, requisicionObraImportaciones, solicitudesCompra } from '@/db/servidor/esquema';
import { claveDeObjeto, guardar } from '@/features/media/servidor/almacen';
import type { ConfirmacionDeImportacionObra, ImportacionObraDetalle, ImportacionRepetida, RequisicionCreada } from '@/features/panel/requisiciones';
import { TIEMPO_MAXIMO_DE_LECTURA_MS } from '@/features/planificacion/servidor/leer-con-ia';
import { libroConNombres } from '@/features/presupuestos/servidor/leer-excel';
import { solicitudAlAlcance } from '@/features/compras/servidor/solicitudes';
import type { PersonaEnSesion } from '@/features/servidor/guardia';
import { modulosDeLaObra } from '@/features/servidor/modulos-de-obra';
import { errorDePeticion, noEncontrado } from '@/features/servidor/respuestas';
import { aHex } from '@/shared/cripto/formato-pbkdf2';
import { textoDelExcelParaImportar, type MaterialParaLaIa } from '@/shared/rules/almacen-importacion-ia';
import { BYTES_MAXIMOS_PARA_IMPORTAR, esZip } from '@/shared/rules/archivos-subidos';
import { veLosValores } from '@/shared/rules/compras';
import { alcanzaLaObraDeLaRuta } from '@/shared/rules/empresas';
import type { HojaDelLibro } from '@/shared/rules/planificacion-ia';
import { alcanza } from '@/shared/rules/permisos';
import {
  esExcelParaImportarObra,
  faltaDeTamanoDeLaPlanilla,
  filasConDatos,
  hojaDeLaRequisicion,
  NO_ES_EXCEL_OBRA,
  NO_ES_LA_PLANILLA,
  propuestaDeLaLecturaObra,
  propuestaSinValores,
  textoParaLeerObra,
  valoresDeLaPlanilla,
  type PropuestaDeRequisicionObra,
} from '@/shared/rules/requisicion-obra-ia';
import type { OpcionParaImputar } from '@/shared/rules/requisicion-planificacion';
import { numeroQueSeVe } from '@/shared/rules/requisiciones';

import { leerRequisicionObra } from './con-ia-obra';
import { opcionesDeLaObra } from './planificacion';
import { crearRequisicion, lugarDeRequisiciones, type LugarDeRequisiciones } from './requisiciones';

/** Más que el tope de la IA: si se pasa, el proceso murió a mitad. */
export const VIGENCIA_DE_UNA_LECTURA_MS = TIEMPO_MAXIMO_DE_LECTURA_MS + 2 * 60 * 1000;
/** Un día para revisarla, como la 042 y la 047. */
export const VIGENCIA_DE_UNA_PROPUESTA_MS = 24 * 60 * 60 * 1000;
const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const LECTURA_PERDIDA = 'Se pasó del tiempo y se dio por perdida. Vuelva a subir la planilla.';
/** RF-47, RF-69. */
const PROPUESTA_VENCIDA = 'La lectura venció: pasó más de un día sin crear la requisición. Vuelva a subir la planilla.';

type Importacion = typeof requisicionObraImportaciones.$inferSelect;

/** El archivo como llega de la ruta (multipart). */
export interface ArchivoSubidoObra {
  nombre: string;
  contenido: Uint8Array<ArrayBuffer>;
}

/** Lo que la lectura necesita del archivo: el texto citado de la hoja y la hoja, para comprobar el valor. */
interface PlanillaLeida {
  texto: string;
  hojas: HojaDelLibro[];
}

/** RF-3, RF-4, RF-48, RF-51, RF-52: el Excel, que abra, que sea la planilla y que no pase del tope. */
async function textoDeLaPlanilla(archivo: ArchivoSubidoObra): Promise<PlanillaLeida | Response> {
  if (!esExcelParaImportarObra(archivo.nombre)) return errorDePeticion(NO_ES_EXCEL_OBRA, 422);
  if (archivo.contenido.byteLength === 0) return errorDePeticion('El archivo llegó vacío.', 422);
  if (archivo.contenido.byteLength > BYTES_MAXIMOS_PARA_IMPORTAR) {
    return errorDePeticion('La planilla pesa más de 20 MB. Redúzcala antes de subirla.', 413);
  }
  if (!esZip(archivo.contenido)) return errorDePeticion(`«${archivo.nombre}» no es un Excel. ${NO_ES_EXCEL_OBRA}`, 422);
  let libro: HojaDelLibro[];
  try {
    libro = await libroConNombres(archivo.contenido.slice().buffer);
  } catch {
    return errorDePeticion(`«${archivo.nombre}» no se pudo abrir como Excel. Revise que no esté dañado ni protegido.`, 422);
  }
  const requisicion = hojaDeLaRequisicion(libro);
  if (!requisicion) return errorDePeticion(NO_ES_LA_PLANILLA, 422);
  const tamano = faltaDeTamanoDeLaPlanilla(filasConDatos(requisicion.hoja, requisicion.filaDeTitulos));
  if (tamano) return errorDePeticion(tamano, 422);
  // Solo la hoja de la requisición: queda como «H1» en las citas (RF-52).
  const leido = textoDelExcelParaImportar([requisicion.hoja]);
  if ('error' in leido) return errorDePeticion(leido.error, 422);
  return { texto: leido.texto, hojas: leido.hojas };
}

/**
 * Lo que la lectura compara (RF-17 a RF-20): el nombre de la obra, sus materiales —`null` si no lleva
 * Almacén— y sus opciones para imputar —`null` si no tiene planificación aprobada—.
 */
async function obraParaLeer(obraId: string): Promise<{ obra: string; materiales: MaterialParaLaIa[] | null; opciones: OpcionParaImputar[] | null }> {
  const db = baseServidor();
  const [[obra], modulos, { planificaciones, opciones }] = await Promise.all([
    db.select({ codigo: obras.codigo, nombre: obras.nombre }).from(obras).where(eq(obras.id, obraId)).limit(1),
    modulosDeLaObra(obraId),
    opcionesDeLaObra(obraId),
  ]);
  const materiales = modulos.almacen
    ? (
        await db
          .select({ id: almacenMateriales.id, nombre: almacenMateriales.nombre, unidad: almacenMateriales.unidad, eliminadoEn: almacenMateriales.eliminadoEn })
          .from(almacenMateriales)
          .where(eq(almacenMateriales.obraId, obraId))
      ).map((m) => ({ id: m.id, nombre: m.nombre, unidad: m.unidad, vigente: m.eliminadoEn === null }))
    : null;
  return {
    obra: obra ? `${obra.codigo} ${obra.nombre}` : '',
    materiales,
    opciones: planificaciones.length > 0 ? opciones : null,
  };
}

/** Deja la importación `fallida`, solo si sigue en curso: una que ya venció no se toca. */
async function fallar(id: string, error: string): Promise<void> {
  await baseServidor()
    .update(requisicionObraImportaciones)
    .set({ estado: 'fallida', error, actualizadoEn: new Date() })
    .where(and(eq(requisicionObraImportaciones.id, id), eq(requisicionObraImportaciones.estado, 'en_curso')));
}

/** RF-6, RF-23, RF-24, RF-49: la lectura por detrás. No lanza: todo termina en la fila. */
export async function correrLectura(id: string, obraId: string, leido: PlanillaLeida): Promise<void> {
  try {
    const obra = await obraParaLeer(obraId);
    const respuesta = await leerRequisicionObra(textoParaLeerObra({ obra: obra.obra, materiales: obra.materiales, contenido: leido.texto }));
    if (!respuesta.ok) return fallar(id, respuesta.error);
    const resultado = propuestaDeLaLecturaObra(respuesta.datos, { hojas: leido.hojas, opciones: obra.opciones, materiales: obra.materiales });
    if (!resultado.ok) return fallar(id, resultado.error);
    const ahora = new Date();
    await baseServidor()
      .update(requisicionObraImportaciones)
      .set({
        estado: 'lista',
        propuesta: resultado.propuesta,
        vencePropuestaEn: new Date(ahora.getTime() + VIGENCIA_DE_UNA_PROPUESTA_MS),
        version: 2,
        actualizadoEn: ahora,
      })
      .where(and(eq(requisicionObraImportaciones.id, id), eq(requisicionObraImportaciones.estado, 'en_curso')));
  } catch (fallo) {
    console.error(`[requisicion-obra] la importación ${id} falló:`, fallo);
    await fallar(id, 'No se pudo leer la planilla. Vuelva a intentarlo.').catch(() => undefined);
  }
}

/**
 * RF-1 a RF-4, RF-7, RF-48: sube la planilla a una obra. El lugar ya viene comprobado por
 * `lugarDeRequisiciones`; aquí se mira que sea una obra activa y que quien sube pueda pedir en ella.
 */
export async function iniciarImportacionObra(
  sesion: PersonaEnSesion,
  lugar: LugarDeRequisiciones,
  archivo: ArchivoSubidoObra,
): Promise<{ importacionId: string } | Response> {
  if (!alcanza(sesion.rol, 'solicitudes', 'escribir')) return errorDePeticion('No puede pedir requisiciones en esta obra.', 403);
  // RF-2: GeoLab y Elemental no importan planillas.
  if (lugar.tipo !== 'obra') return errorDePeticion('La planilla de requisición solo se importa en una obra.', 422);
  if (!lugar.activa) return errorDePeticion('La obra no está activa: no recibe requisiciones nuevas.', 409);

  const leido = await textoDeLaPlanilla(archivo);
  if (leido instanceof Response) return leido;

  const id = uuidv7();
  const mediaId = uuidv7();
  const clave = claveDeObjeto('requisicion_obra', id, mediaId, MIME_XLSX);
  await guardar(clave, archivo.contenido, MIME_XLSX);
  const ahora = new Date();
  const db = baseServidor();
  // RF-7: el archivo y su importación, juntos. El sha256 es el que reconoce un archivo repetido (RF-46).
  await db.batch([
    db.insert(media).values({
      id: mediaId,
      duenoTipo: 'requisicion_obra',
      duenoId: id,
      proposito: 'evidencia',
      mime: MIME_XLSX,
      bytes: archivo.contenido.byteLength,
      sha256: aHex(new Uint8Array(await crypto.subtle.digest('SHA-256', archivo.contenido))),
      claveR2: clave,
      subidoEn: ahora,
    }),
    db.insert(requisicionObraImportaciones).values({
      id,
      obraId: lugar.obraId,
      mediaId,
      nombreArchivo: archivo.nombre,
      estado: 'en_curso',
      venceLecturaEn: new Date(ahora.getTime() + VIGENCIA_DE_UNA_LECTURA_MS),
      creadoPor: sesion.id,
    }),
  ]);

  void correrLectura(id, lugar.obraId, leido);
  return { importacionId: id };
}

/* ── Ver, retomar y descartar (RF-36, RF-44, RF-46, RF-47, RF-68 a RF-70) ── */

/** La importación, si es de quien pregunta; antes da por perdida la lectura que se pasó de tiempo. */
async function importacionDeQuienPregunta(sesion: PersonaEnSesion, id: string): Promise<Importacion | null> {
  const db = baseServidor();
  await db
    .update(requisicionObraImportaciones)
    .set({ estado: 'fallida', error: LECTURA_PERDIDA, actualizadoEn: new Date() })
    .where(
      and(
        eq(requisicionObraImportaciones.id, id),
        eq(requisicionObraImportaciones.estado, 'en_curso'),
        lt(requisicionObraImportaciones.venceLecturaEn, new Date()),
      ),
    );
  const [fila] = await db.select().from(requisicionObraImportaciones).where(eq(requisicionObraImportaciones.id, id)).limit(1);
  return fila && fila.creadoPor === sesion.id ? fila : null;
}

/** RF-47: una propuesta lista de más de un día ya no se confirma. */
export const propuestaVencida = (fila: Pick<Importacion, 'estado' | 'vencePropuestaEn'>, ahora = new Date()) =>
  fila.estado === 'lista' && fila.vencePropuestaEn !== null && fila.vencePropuestaEn < ahora;

/**
 * RF-46, RF-68: las importaciones confirmadas de la misma obra con un archivo idéntico (el mismo
 * sha256), con cuándo se confirmaron y la RQ que crearon. Avisa, no impide: subir dos veces el mismo
 * archivo puede ser a propósito.
 */
async function importacionesRepetidas(fila: Importacion): Promise<ImportacionRepetida[]> {
  const db = baseServidor();
  const [archivo] = await db.select({ sha256: media.sha256 }).from(media).where(eq(media.id, fila.mediaId)).limit(1);
  if (!archivo?.sha256) return [];
  const iguales = await db
    .select({ confirmadaEn: requisicionObraImportaciones.confirmadaEn, numero: solicitudesCompra.numero, numeroRequisicion: solicitudesCompra.numeroRequisicion })
    .from(requisicionObraImportaciones)
    .innerJoin(media, eq(media.id, requisicionObraImportaciones.mediaId))
    .innerJoin(solicitudesCompra, eq(solicitudesCompra.id, requisicionObraImportaciones.solicitudId))
    .where(
      and(
        eq(requisicionObraImportaciones.obraId, fila.obraId),
        eq(requisicionObraImportaciones.estado, 'confirmada'),
        ne(requisicionObraImportaciones.id, fila.id),
        eq(media.sha256, archivo.sha256),
        isNotNull(requisicionObraImportaciones.confirmadaEn),
      ),
    )
    .orderBy(requisicionObraImportaciones.confirmadaEn);
  return iguales.map((r) => ({
    fecha: (r.confirmadaEn ?? new Date()).toISOString(),
    codigo: numeroQueSeVe({ tipo: 'compra', numero: r.numero, numeroRequisicion: r.numeroRequisicion }),
  }));
}

/** La fila como la ve quien pregunta: vencida si pasó el día, y sin valores si no los ve (RF-44). */
async function detalleDe(sesion: PersonaEnSesion, fila: Importacion): Promise<ImportacionObraDetalle> {
  const vencida = propuestaVencida(fila);
  const propuesta = vencida ? null : (fila.propuesta as PropuestaDeRequisicionObra | null);
  return {
    id: fila.id,
    obraId: fila.obraId,
    nombreArchivo: fila.nombreArchivo,
    estado: vencida ? 'fallida' : fila.estado,
    error: vencida ? PROPUESTA_VENCIDA : fila.error,
    propuesta: propuesta && !veLosValores(sesion.rol) ? propuestaSinValores(propuesta) : propuesta,
    version: fila.version,
    repetida: fila.estado === 'lista' && !vencida ? await importacionesRepetidas(fila) : [],
  };
}

/** RF-25, RF-49, RF-69: en qué va la importación de quien pregunta. */
export async function detalleDeImportacionObra(sesion: PersonaEnSesion, id: string): Promise<ImportacionObraDetalle | Response> {
  const fila = await importacionDeQuienPregunta(sesion, id);
  if (!fila) return noEncontrado('esa importación');
  return detalleDe(sesion, fila);
}

/**
 * Para retomar al volver a la obra: la última importación de quien pregunta que sigue en curso o lista
 * sin vencer; `null` si no tiene. Una vencida no se ofrece: ya no se puede confirmar (RF-47).
 */
export async function importacionPendienteDeLaObra(sesion: PersonaEnSesion, obraId: string): Promise<ImportacionObraDetalle | null> {
  const ahora = new Date();
  const [ultima] = await baseServidor()
    .select({ id: requisicionObraImportaciones.id })
    .from(requisicionObraImportaciones)
    .where(
      and(
        eq(requisicionObraImportaciones.obraId, obraId),
        eq(requisicionObraImportaciones.creadoPor, sesion.id),
        or(
          and(eq(requisicionObraImportaciones.estado, 'en_curso'), gt(requisicionObraImportaciones.venceLecturaEn, ahora)),
          and(eq(requisicionObraImportaciones.estado, 'lista'), gt(requisicionObraImportaciones.vencePropuestaEn, ahora)),
        ),
      ),
    )
    .orderBy(desc(requisicionObraImportaciones.creadoEn))
    .limit(1);
  if (!ultima) return null;
  const detalle = await detalleDeImportacionObra(sesion, ultima.id);
  return detalle instanceof Response ? null : detalle;
}

/**
 * RF-36, RF-70: descarta la importación sin crear nada. El archivo se queda: es lo que se subió, y
 * nada se borra. Una confirmada o ya descartada no se descarta.
 */
export async function descartarImportacionObra(sesion: PersonaEnSesion, id: string): Promise<{ id: string } | Response> {
  const importacion = await importacionDeQuienPregunta(sesion, id);
  if (!importacion) return noEncontrado('esa importación');
  const yaNo = errorDePeticion('Esta importación ya creó su requisición, ya se descartó o cambió: no se descarta.', 409);
  if (importacion.estado === 'confirmada' || importacion.estado === 'descartada') return yaNo;
  const ahora = new Date();
  const [descartada] = await baseServidor()
    .update(requisicionObraImportaciones)
    .set({ estado: 'descartada', descartadaEn: ahora, version: importacion.version + 1, actualizadoEn: ahora })
    .where(
      and(
        eq(requisicionObraImportaciones.id, id),
        eq(requisicionObraImportaciones.version, importacion.version),
        inArray(requisicionObraImportaciones.estado, ['en_curso', 'lista', 'fallida']),
      ),
    )
    .returning({ id: requisicionObraImportaciones.id });
  return descartada ? { id } : yaNo;
}

/* ── Confirmar (RF-5, RF-33 a RF-35, RF-37, RF-43, RF-64 a RF-67) ── */

/**
 * Crea la requisición con los renglones que quedaron en la vista previa. Nada entra sin este paso
 * (RF-33). Se comprueba de nuevo que quien confirma entre a la obra y pueda pedir en ella (RF-66), y
 * `crearRequisicion` valida cada renglón como uno tecleado —faltas, imputación contra la planificación
 * de hoy, materiales vigentes, proveedor o «por cotizar»— (RF-34, RF-35, RF-64, RF-65). Las faltas
 * nombran el renglón por su número en la vista previa, porque llegan en ese orden.
 *
 * La importación se confirma en el mismo lote que la requisición; dos confirmaciones de la misma
 * lectura chocan con el índice único y la segunda recibe la RQ que ya quedó (RF-67).
 */
export async function confirmarImportacionObra(
  sesion: PersonaEnSesion,
  id: string,
  confirmacion: ConfirmacionDeImportacionObra,
): Promise<RequisicionCreada | Response> {
  const fila = await importacionDeQuienPregunta(sesion, id);
  if (!fila) return noEncontrado('esa importación');
  if (fila.estado === 'confirmada' && fila.solicitudId) {
    const [ya] = await baseServidor()
      .select({ numero: solicitudesCompra.numero, numeroRequisicion: solicitudesCompra.numeroRequisicion })
      .from(solicitudesCompra)
      .where(eq(solicitudesCompra.id, fila.solicitudId))
      .limit(1);
    const codigo = ya ? numeroQueSeVe({ tipo: 'compra', numero: ya.numero, numeroRequisicion: ya.numeroRequisicion }) : null;
    return Response.json({ error: codigo ? `Esta lectura ya creó la ${codigo}.` : 'Esta lectura ya creó su requisición.', id: fila.solicitudId, codigo }, { status: 409 });
  }
  if (fila.estado !== 'lista') return errorDePeticion('Esta importación no tiene una lectura lista para confirmar.', 409);
  if (propuestaVencida(fila)) return errorDePeticion(PROPUESTA_VENCIDA, 409);
  if (fila.version !== confirmacion.version) {
    return errorDePeticion('La importación cambió desde que la abrió. Vuelva a abrirla antes de confirmar.', 409);
  }

  // RF-66: el permiso y la obra, hoy y no al subir.
  if (!alcanza(sesion.rol, 'solicitudes', 'escribir')) return errorDePeticion('Ya no puede pedir requisiciones en esta obra.', 403);
  const lugar = await lugarDeRequisiciones(sesion, { empresa: null, obraId: fila.obraId });
  if (lugar instanceof Response) return lugar;

  // RF-45, D10: quien no ve valores confirma sin ellos, y se toman de la lectura guardada, por su fila.
  const propuesta = fila.propuesta as PropuestaDeRequisicionObra | null;
  const valores =
    !veLosValores(sesion.rol) && propuesta ? valoresDeLaPlanilla(confirmacion.renglones.map((r) => r.cita), propuesta) : undefined;

  return crearRequisicion(
    sesion,
    lugar,
    {
      tipo: 'compra',
      urgente: confirmacion.urgente,
      nota: confirmacion.nota,
      proveedorSugerido: '',
      valorEstimado: null,
      renglones: confirmacion.renglones.map(({ cita: _cita, ...r }) => r),
    },
    { importacion: { id: fila.id, version: fila.version, nombreArchivo: fila.nombreArchivo, valoresDeLaPlanilla: valores } },
  );
}

/* ── El archivo (RF-7, RF-41, RF-77, RF-83) ── */

/**
 * A quién sale la planilla importada por `/api/panel/media/[id]`: el nombre del archivo, o `null` si a
 * esa persona no le sale (y la ruta responde 404, sin decir que existe).
 *
 * - **Nunca al Almacenista**, ni la que subió él (RF-83, D15): la planilla trae los valores que a él
 *   no se le muestran en ninguna parte, y abrir el Excel sería saltarse eso.
 * - **Confirmada**, a quien alcanza la requisición que creó, con las mismas reglas que su detalle (RF-77).
 * - **Sin confirmar** (en lectura, lista, fallida o descartada), solo a quien la subió y mientras siga
 *   entrando a la obra: todavía no es de nadie más.
 */
export async function planillaImportadaAlAlcance(sesion: PersonaEnSesion, importacionId: string): Promise<{ nombreArchivo: string } | null> {
  if (sesion.rol === 'almacenista') return null;
  const [fila] = await baseServidor()
    .select({
      nombreArchivo: requisicionObraImportaciones.nombreArchivo,
      estado: requisicionObraImportaciones.estado,
      solicitudId: requisicionObraImportaciones.solicitudId,
      creadoPor: requisicionObraImportaciones.creadoPor,
      obraId: requisicionObraImportaciones.obraId,
    })
    .from(requisicionObraImportaciones)
    .where(eq(requisicionObraImportaciones.id, importacionId))
    .limit(1);
  if (!fila) return null;
  if (fila.estado === 'confirmada' && fila.solicitudId) {
    return (await solicitudAlAlcance(sesion, fila.solicitudId)) ? { nombreArchivo: fila.nombreArchivo } : null;
  }
  return fila.creadoPor === sesion.id && alcanzaLaObraDeLaRuta(sesion, fila.obraId) ? { nombreArchivo: fila.nombreArchivo } : null;
}
