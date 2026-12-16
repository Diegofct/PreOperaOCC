import { excepcionRepetida } from '@/features/panel/contratos';
import { requerirSesion } from '@/features/servidor/guardia';
import { cuerpoJson, ok, responder } from '@/features/servidor/respuestas';
import { decidirRepetido } from '@/features/whatsapp/servidor/excepciones';
import { idDeLaRuta } from '@/features/whatsapp/servidor/obra';

/**
 * Decir si un posible repetido lo es o no. `POST /api/panel/whatsapp/excepciones/:id/repetido`
 * con `{ repetido }` (spec 060, RF-19 a RF-22). Responde cómo quedó el renglón: `repetido`, o la
 * clase que le toca si no lo es. Se puede cambiar de parecer mientras el día esté abierto.
 *
 * 409 con el día cerrado, si otro ya lo resolvió, o si no está marcado como posible repetido.
 */
export async function POST(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    // Quién puede lo decide el renglón, como al guardarlo o descartarlo.
    const sesion = await requerirSesion(peticion);
    if (sesion instanceof Response) return sesion;

    const { repetido } = await cuerpoJson(peticion, excepcionRepetida);
    const resultado = await decidirRepetido(sesion, idDeLaRuta(id), repetido);
    return resultado instanceof Response ? resultado : ok(resultado);
  });
}
