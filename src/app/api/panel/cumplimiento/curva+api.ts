import { obraDelContrato } from '@/features/contratos/servidor/contrato';
import { pedidoDeCurva } from '@/features/panel/planificacion';
import { curvaParaLaPersona } from '@/features/planificacion/servidor/cumplimiento';
import { requerirPermiso } from '@/features/servidor/guardia';
import { errorDeValidacion, ok, responder } from '@/features/servidor/respuestas';

/**
 * La curva S de una obra (spec 055, RF-8 a RF-25, RF-59, RF-67, RF-69).
 *
 * `GET /api/panel/cumplimiento/curva?obraId=&tipo=semana|mes` responde la curva de toda la obra: los
 * puntos acumulados de la línea programada, la línea base y lo ejecutado, lo de hoy y los avisos. Mismo
 * permiso y alcance que `GET /cumplimiento`: Gerencia y los directores la reciben con pesos; el
 * Residente, solo en %, sin pesos ni línea base en la respuesta. Los demás, 403.
 *
 * Va aparte del informe porque el informe es de un periodo y la curva de la obra entera: juntarlos haría
 * más lenta cada flecha de «semana anterior».
 */
export async function GET(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'cumplimiento', 'listar');
    if (sesion instanceof Response) return sesion;

    const parametros = new URL(peticion.url).searchParams;
    const obraId = await obraDelContrato(sesion, parametros.get('obraId'));
    if (obraId instanceof Response) return obraId;

    const pedido = pedidoDeCurva.safeParse({ tipo: parametros.get('tipo') ?? undefined });
    if (!pedido.success) return errorDeValidacion(pedido.error);

    return ok(await curvaParaLaPersona(sesion, obraId, pedido.data.tipo));
  });
}
