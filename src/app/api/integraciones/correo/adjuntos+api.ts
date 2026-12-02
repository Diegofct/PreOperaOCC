import { guardarAdjunto } from '@/features/correo/servidor/adjuntos';
import { subidaDeAdjunto } from '@/features/panel/contratos';
import { requerirIntegracion } from '@/features/servidor/guardia-integracion';
import { errorDePeticion, errorDeValidacion, noEncontrado, ok, responder } from '@/features/servidor/respuestas';
import { pasaDelTopeDeAdjunto } from '@/shared/rules/correo';

/**
 * La copia de un adjunto. `PUT /api/integraciones/correo/adjuntos?buzon=&mensaje=&adjunto=`
 * (spec 053, RF-2, RF-3, RF-6).
 *
 * n8n la llama una vez por cada adjunto que la entrega le pidió en `subir`, con los bytes en el
 * cuerpo y su `content-type`. Abre con **el token del correo** (RF-4, RF-5).
 *
 * Responde:
 *  · 201 `{ estado: 'guardado', adjuntoId }` — la copia quedó en el almacén privado, y el adjunto
 *    espera al pulso que lo lee;
 *  · 200 `{ estado: 'ya_estaba', adjuntoId }` — ese adjunto ya tenía copia: un reintento no sube
 *    nada (RF-6). Es un éxito, para que n8n no reintente para siempre;
 *  · 404 si el adjunto no vino en ninguna entrega;
 *  · 413 si pasa de 25 MB, **sin guardar nada**. n8n no debería mandarlo, porque la entrega no lo
 *    pide; si llega, se mira primero la cabecera para no leer el cuerpo entero en memoria.
 */
export async function PUT(peticion: Request) {
  return responder(async () => {
    const rechazo = await requerirIntegracion(peticion, 'TOKEN_INTEGRACION_CORREO');
    if (rechazo) return rechazo;

    const consulta = subidaDeAdjunto.safeParse(Object.fromEntries(new URL(peticion.url).searchParams));
    if (!consulta.success) return errorDeValidacion(consulta.error);

    const demasiadoGrande = errorDePeticion('El adjunto pasa de 25 MB: no se copia, se abre en Gmail.', 413);
    const declarado = peticion.headers.get('content-length');
    if (pasaDelTopeDeAdjunto(declarado === null ? null : Number(declarado))) return demasiadoGrande;

    const contenido = new Uint8Array(await peticion.arrayBuffer());
    if (pasaDelTopeDeAdjunto(contenido.byteLength)) return demasiadoGrande;
    if (contenido.byteLength === 0) return errorDePeticion('El adjunto llegó vacío.', 400);

    const resultado = await guardarAdjunto(consulta.data, contenido, peticion.headers.get('content-type'));
    if (resultado.estado === 'sin_adjunto') return noEncontrado('ese adjunto');
    if (resultado.estado === 'demasiado_grande') return demasiadoGrande;
    return ok(resultado, resultado.estado === 'guardado' ? 201 : 200);
  });
}
