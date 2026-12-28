import { importacionPendienteDeLaObra, iniciarImportacionObra } from '@/features/requisiciones/servidor/importar-obra';
import { lugarDeRequisiciones } from '@/features/requisiciones/servidor/requisiciones';
import { bytesDelCuerpo } from '@/features/servidor/cuerpo';
import { requerirPermiso } from '@/features/servidor/guardia';
import { errorDePeticion, ok, responder } from '@/features/servidor/respuestas';
import { BYTES_MAXIMOS_PARA_IMPORTAR } from '@/shared/rules/archivos-subidos';

/**
 * Importar con IA la planilla de requisición en una obra (spec 056, RF-1 a RF-4, RF-25, RF-48).
 *
 * `POST /api/panel/requisiciones/importaciones?obraId=` con los bytes del Excel en el cuerpo y su
 * nombre en `X-Nombre-Archivo` (codificado: una cabecera solo admite ASCII), igual que la importación
 * de OCC y la del Almacén. Responde 202 con el id; la lectura sigue por detrás. Importa quien puede
 * pedir requisiciones en la obra; GeoLab y Elemental no importan (RF-2): 422.
 *
 * `GET ?obraId=` devuelve la importación en curso o lista de quien pregunta en esa obra, o `null`, para
 * retomarla al volver.
 */
export async function POST(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'solicitudes', 'escribir');
    if (sesion instanceof Response) return sesion;

    const lugar = await lugarDeRequisiciones(sesion, lugarDeLaPeticion(peticion));
    if (lugar instanceof Response) return lugar;

    const iniciada = await iniciarImportacionObra(sesion, lugar, {
      nombre: nombreDelArchivo(peticion),
      contenido: await bytesDelCuerpo(peticion, BYTES_MAXIMOS_PARA_IMPORTAR),
    });
    return iniciada instanceof Response ? iniciada : ok(iniciada, 202);
  });
}

export async function GET(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'solicitudes', 'escribir');
    if (sesion instanceof Response) return sesion;

    const lugar = await lugarDeRequisiciones(sesion, lugarDeLaPeticion(peticion));
    if (lugar instanceof Response) return lugar;
    if (lugar.tipo !== 'obra') return errorDePeticion('La planilla de requisición solo se importa en una obra.', 422);

    return ok(await importacionPendienteDeLaObra(sesion, lugar.obraId));
  });
}

function lugarDeLaPeticion(peticion: Request) {
  const parametros = new URL(peticion.url).searchParams;
  return { empresa: parametros.get('empresa'), obraId: parametros.get('obraId') };
}

/** El nombre del archivo, de su cabecera; si llega mal codificado, tal cual. */
function nombreDelArchivo(peticion: Request): string {
  const crudo = peticion.headers.get('x-nombre-archivo')?.trim() || 'planilla';
  try {
    return decodeURIComponent(crudo);
  } catch {
    return crudo;
  }
}
