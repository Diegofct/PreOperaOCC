import { confirmacionDeImportacionObra } from '@/features/panel/requisiciones';
import { confirmarImportacionObra, descartarImportacionObra, detalleDeImportacionObra } from '@/features/requisiciones/servidor/importar-obra';
import { requerirPermiso } from '@/features/servidor/guardia';
import { cuerpoJson, ok, responder } from '@/features/servidor/respuestas';

/**
 * Una importación de planilla en una obra (spec 056, RF-25, RF-33 a RF-36, RF-44, RF-46, RF-47,
 * RF-64 a RF-70). Solo quien la subió: de otro, 404.
 *
 * `GET` dice en qué va y, si está lista, la propuesta —sin valores para el Almacenista— y si el mismo
 * archivo ya se importó en la obra. Liviana: la pantalla la consulta seguido mientras se lee.
 * `POST` la confirma con los renglones revisados y crea la RQ (201); el lugar y el permiso se vuelven a
 * mirar dentro, hoy y no al subir (RF-66). `DELETE` la descarta sin crear nada; el archivo se queda.
 */
export async function GET(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'solicitudes', 'escribir');
    if (sesion instanceof Response) return sesion;
    const detalle = await detalleDeImportacionObra(sesion, id);
    return detalle instanceof Response ? detalle : ok(detalle);
  });
}

export async function POST(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'solicitudes', 'escribir');
    if (sesion instanceof Response) return sesion;
    const confirmacion = await cuerpoJson(peticion, confirmacionDeImportacionObra);
    const creada = await confirmarImportacionObra(sesion, id, confirmacion);
    return creada instanceof Response ? creada : ok(creada, 201);
  });
}

export async function DELETE(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'solicitudes', 'escribir');
    if (sesion instanceof Response) return sesion;
    const descartada = await descartarImportacionObra(sesion, id);
    return descartada instanceof Response ? descartada : ok(descartada);
  });
}
