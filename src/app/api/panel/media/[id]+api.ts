import { eq } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import {
  almacenImportaciones,
  asistenteConversaciones,
  asistenteMensajes,
  bitacoras,
  contratos,
  driveArchivos,
  driveCarpetas,
  driveVersiones,
  media,
  partesDeObra,
  preoperacionales,
  requisicionesOcc,
  requisicionOccImportaciones,
} from '@/db/servidor/esquema';
import { adjuntoDelCorreoAlAlcance } from '@/features/correo/servidor/buzones';
import { archivoGeneradoAlAlcance } from '@/features/asistente/servidor/conversaciones';
import { disposicionDelArchivo, documentoAlAlcance } from '@/features/documentos/servidor/documentos';
import { extensionConocida, leer } from '@/features/media/servidor/almacen';
import { alcanzaLaImagen, alcanzaLaObra, esDeSusObras, veTodasLasObras } from '@/features/servidor/alcance';
import { modulosDeLaObra } from '@/features/servidor/modulos-de-obra';
import { requerirSesion, type PersonaEnSesion } from '@/features/servidor/guardia';
import { errorDePeticion, noEncontrado, responder } from '@/features/servidor/respuestas';
import { planillaImportadaAlAlcance } from '@/features/requisiciones/servidor/importar-obra';
import { obraDeUnMensaje } from '@/features/whatsapp/servidor/obra';
import { entregaDelArchivo, nombreParaGuardar } from '@/shared/rules/entrega-de-archivos';
import { alcanza, type ModuloConPermiso } from '@/shared/rules/permisos';
import { veRequisicionesOcc } from '@/shared/rules/requisicion-occ';

/**
 * Sirve una imagen al panel. `GET /api/panel/media/:id`.
 *
 * **Los bytes pasan por aquí y no por una URL del bucket.** Es la decisión
 * importante de este archivo: el bucket de R2 es privado y no se expone jamás,
 * ni siquiera con un enlace temporal. Son actas con la firma de una persona y
 * fotos del estado de la maquinaria; con un bucket público, adivinar un id
 * bastaría para leer la evidencia de cualquier obra.
 *
 * Pasando por el servidor, cada imagen atraviesa las dos puertas que ya protegen
 * al resto del panel: la sesión y el filtro por obra. Un residente no puede ver
 * la evidencia de una obra que no es la suya, igual que no puede ver sus
 * preoperacionales.
 *
 * Los documentos de Elemental, OCC, Geolab y las obras (spec 034) salen con su nombre
 * original: para abrirlos en otra pestaña (RF-35) o, con `?descargar=1`, para guardarlos
 * (RF-36).
 *
 * **El tipo con que llegó el archivo no se le repite al navegador** (spec 062, RF-40 a RF-47). Lo
 * declara quien lo mandó, y un correo o un WhatsApp con una página web dentro se abriría como
 * página del panel, con la sesión de quien le dio clic. Decide `entregaDelArchivo`: PDF, imagen,
 * audio y video se muestran; todo lo demás se descarga. Va aquí, a la salida, y no al recibirlo,
 * para que valga también para lo guardado antes y para quien abra la dirección directa.
 */
export async function GET(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    // Guardia genérica a propósito: una imagen puede colgar de un
    // preoperacional o de una bitácora, así que el módulo no se sabe hasta
    // haber leído la fila. El control real es el alcance por obra de más
    // abajo, que sí mira de quién es la imagen.
    const sesion = await requerirSesion(peticion);
    if (sesion instanceof Response) return sesion;

    const db = baseServidor();

    const [fila] = await db
      .select({
        duenoTipo: media.duenoTipo,
        duenoId: media.duenoId,
        claveR2: media.claveR2,
        mime: media.mime,
        proposito: media.proposito,
      })
      .from(media)
      .where(eq(media.id, id))
      .limit(1);

    // Sin `claveR2` la fila existe pero el archivo todavía no ha subido: el
    // teléfono lo tiene en la cola esperando una WiFi. No es un error.
    if (!fila?.claveR2) return noEncontrado('esa imagen');

    /** El nombre original, si se guardó. Las fotos y lo que llega por WhatsApp no lo tienen. */
    let nombreArchivo: string | null = null;
    /** Spec 040: un archivo del asistente se descarga siempre, y no se guarda en caché (vence). */
    let generado = false;

    // "No existe" y no "no puede", igual que en el resto del panel: confirmar
    // que el id es real ya le diría a un residente qué se registra en las obras
    // que no le tocan.
    if (fila.duenoTipo === 'whatsapp') {
      if (!(await alcanzaElMensaje(sesion, fila.duenoId))) return noEncontrado('esa imagen');
    } else if (fila.duenoTipo === 'asistente' && fila.proposito === 'archivo_generado') {
      // Spec 040, RF-24, D7: quien lo pidió, si sigue alcanzando la conversación y antes de 30 días.
      const archivo = await archivoGeneradoAlAlcance(sesion, id, fila.duenoId);
      if (!archivo) return errorDePeticion('Ese archivo ya no está disponible.', 404);
      nombreArchivo = archivo.nombre;
      generado = true;
    } else if (fila.duenoTipo === 'asistente') {
      // Spec 028, RF-40 y RF-71: un adjunto al asistente lo ve solo quien hizo la pregunta.
      if (!(await esSuConversacion(sesion, fila.duenoId))) return noEncontrado('esa imagen');
      nombreArchivo = await nombreDelAdjunto(fila.duenoId, id);
    } else if (fila.duenoTipo === 'repositorio') {
      // Spec 034, RF-35, RF-51: el de su empresa u obra, con las reglas de su lugar.
      const documento = await documentoAlAlcance(sesion, fila.duenoId);
      if (!documento) return noEncontrado('ese documento');
      nombreArchivo = documento.nombreArchivo;
    } else if (fila.duenoTipo === 'planificacion') {
      // Spec 043, RF-50: el Excel original lleva costos y nómina, y aquí la guardia es genérica.
      // Sale solo por su propia ruta, con su permiso.
      return noEncontrado('ese archivo');
    } else if (fila.duenoTipo === 'drive') {
      // Spec 052, RF-10, RF-24, RF-32, RF-37: la copia de una versión del Drive de la obra, a quien
      // ve el Drive de esa obra. Sale con el nombre del archivo, para abrirla o descargarla.
      const documento = await versionDelDriveAlAlcance(sesion, fila.duenoId);
      if (!documento) return noEncontrado('ese archivo');
      nombreArchivo = documento.nombre;
    } else if (fila.duenoTipo === 'correo') {
      // Spec 053, RF-3, RF-58: un adjunto de un correo de la obra, a quien ve el correo de esa obra.
      // Sale con el nombre del adjunto, para abrirlo o descargarlo.
      const adjunto = await adjuntoDelCorreoAlAlcance(sesion, fila.duenoId);
      if (!adjunto) return noEncontrado('ese archivo');
      nombreArchivo = adjunto.nombre;
    } else if (fila.duenoTipo === 'almacen') {
      // Spec 042, RF-47, RF-92 a RF-95: el documento original de una importación, solo confirmada
      // y a quien puede ver el Almacén de esa obra. Una descartada o a medio revisar no sale.
      const importacion = await importacionConfirmadaAlAlcance(sesion, fila.duenoId);
      if (!importacion) return noEncontrado('ese archivo');
      nombreArchivo = importacion.nombreArchivo;
    } else if (fila.duenoTipo === 'requisicion_occ') {
      // Spec 047, RF-15, RF-68, RF-73: el RUT, la cuenta y la planilla importada, a quien ve las
      // requisiciones de OCC; una planilla sin confirmar, solo a quien la subió.
      if (!(await alcanzaLaRequisicionOcc(sesion, fila.duenoId))) return noEncontrado('ese archivo');
      nombreArchivo = await nombreDeLaPlanillaOcc(id);
    } else if (fila.duenoTipo === 'requisicion_obra') {
      // Spec 056, RF-7, RF-77, RF-83: la planilla importada a una requisición de obra. Confirmada, a
      // quien ve la requisición; sin confirmar, a quien la subió; nunca al Almacenista.
      const planilla = await planillaImportadaAlAlcance(sesion, fila.duenoId);
      if (!planilla) return noEncontrado('ese archivo');
      nombreArchivo = planilla.nombreArchivo;
    } else if (
      !alcanzaLaImagen(sesion, await duenoDeLaImagen(fila.duenoTipo, fila.duenoId), MODULO_DEL_DUENO[fila.duenoTipo])
    ) {
      return noEncontrado('esa imagen');
    }

    const archivo = await leer(fila.claveR2);
    if (!archivo) return noEncontrado('esa imagen');

    const declarado = archivo.mime || fila.mime;
    const entrega = entregaDelArchivo(declarado);
    const descargar =
      entrega.modo === 'descargar' ||
      generado ||
      new URL(peticion.url).searchParams.get('descargar') === '1';

    return new Response(archivo.contenido, {
      headers: {
        'Content-Type': entrega.tipo,
        // Sin esto el navegador mira los bytes y puede decidir que un «PDF» es una página (RF-44).
        'X-Content-Type-Options': 'nosniff',
        'Content-Length': String(archivo.contenido.byteLength),
        // La imagen no cambia nunca: su clave sale de un id que no se reutiliza.
        // `private` importa tanto como el tiempo — sin él, un proxy compartido
        // podría guardar el acta de un operador y servírsela a otro.
        'Cache-Control': generado ? 'private, no-store' : 'private, max-age=86400',
        'Content-Disposition': disposicionDelArchivo(
          nombreParaGuardar(nombreArchivo, id, extensionConocida(declarado)),
          descargar,
        ),
      },
    });
  });
}

/**
 * El registro al que cuelga la imagen —si existe— y su obra, para filtrar por alcance.
 *
 * `existe` importa tanto como la obra: un dueño que no aparece no es «de todos»
 * (`alcanzaLaImagen`). Las fotos del día del **parte diario** (spec 004) cuelgan de
 * `partes_de_obra` con tipo `bitacora`; antes de la spec 004 colgaban de `bitacoras`,
 * así que se busca en las dos, primero en la nueva. Buscar solo en la vieja era el
 * defecto corregido el 2026-10-06.
 */
async function duenoDeLaImagen(
  tipo: 'preoperacional' | 'bitacora' | 'documento' | 'contrato',
  duenoId: string,
): Promise<{ existe: boolean; obraId: string | null }> {
  const db = baseServidor();

  if (tipo === 'preoperacional') {
    const [fila] = await db
      .select({ obraId: preoperacionales.obraId })
      .from(preoperacionales)
      .where(eq(preoperacionales.id, duenoId))
      .limit(1);
    return { existe: Boolean(fila), obraId: fila?.obraId ?? null };
  }

  if (tipo === 'bitacora') {
    const [parte] = await db
      .select({ obraId: partesDeObra.obraId })
      .from(partesDeObra)
      .where(eq(partesDeObra.id, duenoId))
      .limit(1);
    if (parte) return { existe: true, obraId: parte.obraId };

    const [vieja] = await db
      .select({ obraId: bitacoras.obraId })
      .from(bitacoras)
      .where(eq(bitacoras.id, duenoId))
      .limit(1);
    return { existe: Boolean(vieja), obraId: vieja?.obraId ?? null };
  }

  // Spec 031: las pólizas y los documentos cuelgan del contrato, que es de una obra.
  if (tipo === 'contrato') {
    const [contrato] = await db
      .select({ obraId: contratos.obraId })
      .from(contratos)
      .where(eq(contratos.id, duenoId))
      .limit(1);
    return { existe: Boolean(contrato), obraId: contrato?.obraId ?? null };
  }

  // Los documentos todavía no tienen dueño con obra: solo los ve la gerencia.
  return { existe: false, obraId: null };
}

/**
 * Spec 042: la importación al Almacén de la que cuelga un documento, si está confirmada y quien lo
 * pide puede ver el Almacén de esa obra, con el módulo activo; si no, `null` (RF-47, RF-92, RF-95).
 * El Residente lo ve: consulta el Almacén y ve sus valores (D3).
 */
async function importacionConfirmadaAlAlcance(sesion: PersonaEnSesion, importacionId: string): Promise<{ nombreArchivo: string } | null> {
  if (!alcanza(sesion.rol, 'almacen', 'ver')) return null;
  const [importacion] = await baseServidor()
    .select({ obraId: almacenImportaciones.obraId, estado: almacenImportaciones.estado, nombreArchivo: almacenImportaciones.nombreArchivo })
    .from(almacenImportaciones)
    .where(eq(almacenImportaciones.id, importacionId))
    .limit(1);
  if (!importacion || importacion.estado !== 'confirmada' || !alcanzaLaObra(sesion, importacion.obraId)) return null;
  if (!(await modulosDeLaObra(importacion.obraId)).almacen) return null;
  return { nombreArchivo: importacion.nombreArchivo };
}

/**
 * El módulo del registro del que cuelga cada archivo (spec 034): lo que el Encargado de OCC
 * necesita poder ver para abrirlo. Los documentos sueltos no tienen módulo: solo gerencia.
 */
const MODULO_DEL_DUENO: Record<'preoperacional' | 'bitacora' | 'documento' | 'contrato', ModuloConPermiso | null> = {
  preoperacional: 'preoperacionales',
  bitacora: 'bitacoras',
  contrato: 'contrato',
  documento: null,
};

/**
 * ¿Puede ver los archivos de este mensaje de WhatsApp? (spec 021, RF-53.)
 *
 * Aparte de `obraDeLaImagen` porque aquí «sin obra» no puede significar «de
 * todos»: un grupo que la gerencia todavía no asoció no es de ninguna bandeja
 * (RF-11), y sus fotos son de la gerencia y de nadie más. Y hace falta además el
 * permiso de la bandeja: un almacenista de esa obra no ve lo que se habló en el
 * grupo.
 */
async function alcanzaElMensaje(sesion: PersonaEnSesion, mensajeId: string): Promise<boolean> {
  if (!alcanza(sesion.rol, 'whatsapp', 'ver')) return false;
  if (veTodasLasObras(sesion)) return true;

  // La misma regla que la bandeja (`whatsapp/servidor/obra.ts`): lo decidido, en
  // la obra donde se decidió; lo demás, en la de su grupo. Desde la 041, una foto
  // suelta de cualquiera de sus obras, no solo de la que tiene en uso (RF-19); sin
  // obra, de nadie más que de quien ve todas.
  const obraId = await obraDeUnMensaje(mensajeId);
  return esDeSusObras(sesion, obraId);
}

/** El adjunto cuelga de la conversación; solo su dueño lo ve, tampoco la gerencia (028/RF-40). */
async function esSuConversacion(sesion: PersonaEnSesion, conversacionId: string): Promise<boolean> {
  const [fila] = await baseServidor()
    .select({ usuarioId: asistenteConversaciones.usuarioId })
    .from(asistenteConversaciones)
    .where(eq(asistenteConversaciones.id, conversacionId))
    .limit(1);
  return fila?.usuarioId === sesion.id;
}

/** El nombre con que se adjuntó a la pregunta; está en el mensaje, no en `media`. */
async function nombreDelAdjunto(conversacionId: string, mediaId: string): Promise<string | null> {
  const mensajes = await baseServidor()
    .select({ adjuntos: asistenteMensajes.adjuntos })
    .from(asistenteMensajes)
    .where(eq(asistenteMensajes.conversacionId, conversacionId));
  return mensajes.flatMap((m) => m.adjuntos).find((a) => a.mediaId === mediaId)?.nombre ?? null;
}

/** El de la planilla importada. El RUT, la cuenta y el comprobante se guardan sin su nombre. */
async function nombreDeLaPlanillaOcc(mediaId: string): Promise<string | null> {
  const [fila] = await baseServidor()
    .select({ nombre: requisicionOccImportaciones.nombreArchivo })
    .from(requisicionOccImportaciones)
    .where(eq(requisicionOccImportaciones.mediaId, mediaId))
    .limit(1);
  return fila?.nombre ?? null;
}

/**
 * Spec 047: el dueño de un archivo de OCC es la requisición (RUT y cuenta de sus líneas) o la
 * importación (la planilla). Una importación confirmada se ve como su requisición; una pendiente,
 * solo quien la subió.
 */
async function alcanzaLaRequisicionOcc(sesion: PersonaEnSesion, duenoId: string): Promise<boolean> {
  if (!veRequisicionesOcc(sesion.rol)) return false;
  const db = baseServidor();
  const [requisicion] = await db.select({ id: requisicionesOcc.id }).from(requisicionesOcc).where(eq(requisicionesOcc.id, duenoId)).limit(1);
  if (requisicion) return true;
  const [importacion] = await db
    .select({ estado: requisicionOccImportaciones.estado, creadoPor: requisicionOccImportaciones.creadoPor })
    .from(requisicionOccImportaciones)
    .where(eq(requisicionOccImportaciones.id, duenoId))
    .limit(1);
  if (!importacion) return false;
  return importacion.estado === 'confirmada' || importacion.creadoPor === sesion.id;
}

/**
 * Spec 052, RF-10, RF-37: la versión del Drive de la que cuelga una copia, si quien la pide ve el
 * Drive de su obra; si no, `null`. Además de la obra hace falta el permiso `drive`, que
 * `alcanzaLaImagen` no mira para quien no ve todas las obras: sin él, el almacenista de la obra
 * abriría el Drive. Una carpeta sin obra solo la ve la gerencia, que es quien la asocia.
 */
async function versionDelDriveAlAlcance(sesion: PersonaEnSesion, versionId: string): Promise<{ nombre: string } | null> {
  if (!alcanza(sesion.rol, 'drive', 'ver')) return null;
  const [fila] = await baseServidor()
    .select({ nombre: driveArchivos.nombre, obraId: driveCarpetas.obraId })
    .from(driveVersiones)
    .innerJoin(driveArchivos, eq(driveArchivos.id, driveVersiones.archivoId))
    .innerJoin(driveCarpetas, eq(driveCarpetas.id, driveArchivos.carpetaId))
    .where(eq(driveVersiones.id, versionId))
    .limit(1);
  if (!fila) return null;
  if (!fila.obraId) return sesion.rol === 'admin' ? { nombre: fila.nombre } : null;
  return alcanzaLaImagen(sesion, { existe: true, obraId: fila.obraId }, 'drive') ? { nombre: fila.nombre } : null;
}
