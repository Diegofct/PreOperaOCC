import { segundoDecidido } from '@/features/panel/contratos';
import { requerirSesion } from '@/features/servidor/guardia';
import { cuerpoJson, errorDePeticion, ok, responder } from '@/features/servidor/respuestas';
import { aplicarDecision, verDecision } from '@/features/whatsapp/servidor/decidir-segundo';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';
import { DECISIONES_DE_SEGUNDO, type DecisionDePersona } from '@/shared/rules/segundo-reporte';

/**
 * Qué pasaría con cada renglón de un segundo reporte (spec 061, RF-22).
 * `GET /api/panel/whatsapp/segundos/:id?decision=otro_dia|corrige|complementa|descarta&dia=AAAA-MM-DD`.
 * No escribe nada. `dia` solo se usa con `otro_dia`.
 *
 * 400 sin decisión o con un día que no vale; 404 fuera del alcance; 409 si ya se decidió, si cerraron la
 * bitácora, o si el primer reporte todavía no ha entrado.
 */
export async function GET(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirSesion(peticion);
    if (sesion instanceof Response) return sesion;

    const parametros = new URL(peticion.url).searchParams;
    const decision = DECISIONES_DE_SEGUNDO.find(
      (d): d is DecisionDePersona => d !== 'identico' && d === parametros.get('decision'),
    );
    if (!decision) return errorDePeticion('Elija qué hacer con el reporte.', 400);

    const vista = await verDecision(sesion, idDeLaRuta(id), { decision, dia: parametros.get('dia') });
    return vista instanceof Response ? vista : ok(vista);
  });
}

/**
 * Aplica la decisión (RF-9 a RF-25). `POST /api/panel/whatsapp/segundos/:id` con `{ decision, version, dia?,
 * motivo? }`. Responde cuántos renglones hubo de cada acción.
 *
 * 400 sin motivo al descartar, o con un día que no vale; 404 y 409 como en la vista, y 409 si el reporte
 * cambió desde que se vio.
 */
export async function POST(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    // Quién puede lo decide el reporte, como al identificar un renglón.
    const sesion = await requerirSesion(peticion);
    if (sesion instanceof Response) return sesion;

    const pedido = await cuerpoJson(peticion, segundoDecidido);
    const hecho = await aplicarDecision(sesion, idDeLaRuta(id), pedido);
    return hecho instanceof Response ? hecho : ok(hecho);
  });
}
