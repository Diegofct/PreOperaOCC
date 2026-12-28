/**
 * Qué significa que el servidor no renueve el acceso del celular (spec 062, RF-5,
 * RF-6, RF-8 y RF-19).
 *
 * Existe porque la app los confundía: cualquier respuesta que no fuera un 200 se
 * leía como «hay que volver a activar». Un reinicio del servidor de diez segundos
 * bastaba para mandar al operador a pedir un código que no necesitaba.
 *
 * Solo hay dos respuestas que dicen algo del acceso, y ninguna se adivina: el 401
 * de la ruta de renovar, y el código `cuenta_inactiva`. El número 403 a secas no
 * basta, porque también lo usa la foto de una máquina ajena. **Todo lo demás es
 * pasajero**: ante la duda se vuelve a intentar, que no le cuesta nada a nadie.
 */

/** Lo que el servidor escribe en `codigo` cuando la persona está inactiva o de baja. */
export const CODIGO_CUENTA_INACTIVA = 'cuenta_inactiva';

/**
 * Cómo está el acceso de este celular.
 *
 *  · ok         — puede enviar y recibir
 *  · reactivar  — el servidor ya no lo reconoce: hace falta un código
 *  · inactiva   — la cuenta está de baja: un código no lo arregla, le toca al supervisor
 */
export type EstadoDeAcceso = 'ok' | 'reactivar' | 'inactiva';

/** ¿Esta respuesta, de cualquier ruta, dice que la cuenta está inactiva? */
export function esCuentaInactiva(estado: number, cuerpo: unknown): boolean {
  return (
    estado === 403 &&
    typeof cuerpo === 'object' &&
    cuerpo !== null &&
    'codigo' in cuerpo &&
    cuerpo.codigo === CODIGO_CUENTA_INACTIVA
  );
}

/** Qué hacer cuando la ruta de renovar no dio un acceso nuevo. */
export function motivoDeNoRenovar(
  estado: number,
  cuerpo: unknown,
): Exclude<EstadoDeAcceso, 'ok'> | 'pasajero' {
  if (estado === 401) return 'reactivar';
  return esCuentaInactiva(estado, cuerpo) ? 'inactiva' : 'pasajero';
}
