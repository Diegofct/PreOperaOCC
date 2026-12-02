import { obraDelContrato } from '@/features/contratos/servidor/contrato';
import { bandejaDeLaObra, bandejaDelBuzonSinObra } from '@/features/correo/servidor/bandeja';
import { requerirPermiso } from '@/features/servidor/guardia';
import { errorDePeticion, ok, responder } from '@/features/servidor/respuestas';
import { TEXTO_DEL_ESTADO_DEL_CORREO, type EstadoDelCorreo } from '@/shared/rules/correo';
import { alcanza } from '@/shared/rules/permisos';

/**
 * La bandeja del correo de una obra. `GET /api/panel/correo/bandeja?obraId=&buscar=&estado=` (spec
 * 053, RF-20, RF-33 a RF-36, RF-43, RF-57, RF-58).
 *
 * Con el permiso `correo` → `listar`. La obra la decide `obraDelContrato`, como en el Drive: la
 * gerencia y el director de proyectos, la pedida; los demás, una de las suyas, y una ajena es un 404.
 * Responde el buzón de la obra, con su última entrega (RF-43), y un hilo por fila, del más reciente
 * al más viejo; sin buzón conectado, `buzon: null`. `estado` filtra por una de las claves de
 * `TEXTO_DEL_ESTADO_DEL_CORREO`; `buscar`, sin tildes ni mayúsculas, en el remitente, el asunto y el
 * texto (RF-36).
 *
 * Con `?buzon=` en vez de la obra, la bandeja de un buzón **sin obra**: solo para quien lo asocia
 * (`activar`, la gerencia), que es quien la ve mientras no tiene obra (RF-13).
 */
export async function GET(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'listar');
    if (sesion instanceof Response) return sesion;

    const parametros = new URL(peticion.url).searchParams;
    const buscar = (parametros.get('buscar') ?? '').slice(0, 200);
    const pedido = parametros.get('estado')?.trim() || null;
    if (pedido && !(pedido in TEXTO_DEL_ESTADO_DEL_CORREO)) return errorDePeticion('Ese estado no existe.');
    const estado = pedido as EstadoDelCorreo | null;

    const buzon = parametros.get('buzon')?.trim();
    if (buzon) {
      if (!alcanza(sesion.rol, 'correo', 'activar')) return errorDePeticion('Los buzones sin obra solo los ve la gerencia.', 403);
      const bandeja = await bandejaDelBuzonSinObra(buzon, buscar, estado);
      return bandeja instanceof Response ? bandeja : ok(bandeja);
    }

    const obraId = await obraDelContrato(sesion, parametros.get('obraId'));
    if (obraId instanceof Response) return obraId;
    return ok(await bandejaDeLaObra(obraId, buscar, estado));
  });
}
