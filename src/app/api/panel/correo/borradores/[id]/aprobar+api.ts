import { aprobarBorrador } from '@/features/correo/servidor/aprobar';
import { aprobacionDeBorrador } from '@/features/panel/contratos';
import { esDeSusObras } from '@/features/servidor/alcance';
import { requerirPermiso } from '@/features/servidor/guardia';
import { cuerpoJson, ok, responder } from '@/features/servidor/respuestas';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Aprobar la respuesta de un borrador. `POST /api/panel/correo/borradores/:id/aprobar` (spec 053,
 * RF-39, RF-41, RF-42, RF-44 a RF-51).
 *
 * Con el permiso `correo` → `aprobar`: la gerencia, el director de proyectos y el director de obra
 * (RF-39); al residente, 403 con quién lo hace. La obra del borrador se comprueba con el alcance
 * (RF-58): de otra obra, 404. La respuesta queda «Enviando» hasta que n8n confirme (D7).
 *
 * Responde 201 con el envío; 409 si el borrador ya se aprobó, se descartó, se reemplazó o se
 * respondió desde Gmail, con quién y cuándo (RF-42, RF-55); 422 si no queda a quién enviar, si un
 * adjunto no es de esa obra o si entre todos pasan de 25 MB.
 */
export async function POST(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'aprobar');
    if (sesion instanceof Response) return sesion;

    const pedido = await cuerpoJson(peticion, aprobacionDeBorrador);
    const aprobado = await aprobarBorrador(sesion, idDeLaRuta(id), pedido, (obraId) => esDeSusObras(sesion, obraId));
    return aprobado instanceof Response ? aprobado : ok(aprobado, 201);
  });
}
