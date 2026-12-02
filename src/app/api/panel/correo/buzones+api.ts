import { buzonesSinObra } from '@/features/correo/servidor/buzones';
import { requerirPermiso } from '@/features/servidor/guardia';
import { ok, responder } from '@/features/servidor/respuestas';

/**
 * Los buzones de correo que todavía no tienen obra. `GET /api/panel/correo/buzones` (spec 053, RF-11,
 * RF-13). Solo la gerencia (`correo` → `activar`): es la que los conecta.
 */
export async function GET(peticion: Request) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'correo', 'activar');
    if (sesion instanceof Response) return sesion;
    return ok({ buzones: await buzonesSinObra() });
  });
}
