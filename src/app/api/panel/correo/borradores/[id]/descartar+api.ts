import { descartarBorrador } from '@/features/correo/servidor/borradores';
import { descarteDeBorrador } from '@/features/panel/contratos';
import { esDeSusObras } from '@/features/servidor/alcance';
import { requerirPermiso } from '@/features/servidor/guardia';
import { cuerpoJson, ok, responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Descartar un borrador. `POST /api/panel/correo/borradores/:id/descartar` con `{ motivo }` (spec 053,
 * RF-40, RF-60).
 *
 * Con el permiso `correo` → `aprobar`: lo descarta quien puede enviarlo, no el residente (RF-40).
 * Queda «Descartado» con su motivo, quién y cuándo; no se borra. 422 sin motivo; 404 si es de otra
 * obra; 409 si ya no se puede descartar.
 */
export async function POST(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'aprobar');
    if (sesion instanceof Response) return sesion;
    const { motivo } = await cuerpoJson(peticion, descarteDeBorrador);
    const r = await descartarBorrador(sesion, idDeLaRuta(id), motivo, (obraId) => esDeSusObras(sesion, obraId));
    return r instanceof Response ? r : ok(r);
  });
}
