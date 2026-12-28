/**
 * Volver a dar acceso a un equipo que **ya tiene dueño y PIN** (spec 062, RF-13 a
 * RF-18).
 *
 * Es canjear un código, igual que activar, y por eso usa la misma llamada. Lo que
 * cambia es todo lo que **no** hace: no pregunta quién es, no toca el PIN y no
 * pasa por el almacén de la persona. Hasta esta spec la única salida era volver a
 * activar desde cero, con PIN nuevo, y un operador con actas sin subir no tenía
 * cómo saber que no las iba a perder.
 *
 * El usuario sale del propio equipo. Lo que hay en la cola lo firmó esa persona:
 * con un código de otra, saldría a nombre de quien no lo hizo (RF-16).
 *
 * Nada se escribe hasta tener la respuesta completa. Si el código falla, el
 * teléfono queda exactamente como estaba.
 */
import { guardarEstadoDeAcceso } from '@/features/sync/estado-de-acceso';
import { sincronizacionCompleta } from '@/features/sync/motor';

import { guardarHashRespaldo, guardarTokens, leerEnrolamiento } from './almacen';
import { canjearActivacion, MENSAJES_AUTH } from './servicio';
import { usuarioPorId } from './usuario-local';

export type ResultadoDeReactivar =
  | { ok: true; hayRespaldoNuevo: boolean }
  | { ok: false; mensaje: string };

export async function reactivarEquipo(codigo: string): Promise<ResultadoDeReactivar> {
  if (!codigo.trim()) return { ok: false, mensaje: 'Escriba el código.' };

  const enrolamiento = await leerEnrolamiento();
  if (!enrolamiento) return { ok: false, mensaje: 'Este equipo no está activado.' };

  // La réplica primero: si la administración le cambió el nombre de usuario, el del
  // almacén es el viejo. Quien manda es el id, que se compara abajo.
  const persona = await usuarioPorId(enrolamiento.usuarioId);
  const resultado = await canjearActivacion(persona?.usuario ?? enrolamiento.usuario, codigo);

  if (!resultado.ok) {
    // La cuenta se dio de baja entre medias: ya no es cosa de un código (RF-19).
    if (resultado.error === 'inactivo') await guardarEstadoDeAcceso('inactiva');
    return { ok: false, mensaje: resultado.mensaje ?? MENSAJES_AUTH[resultado.error] };
  }

  // Un nombre de usuario que pasó a otra persona. No se guarda nada de lo que llegó.
  if (resultado.usuario.id !== enrolamiento.usuarioId) {
    return { ok: false, mensaje: 'Ese código es de otra persona. Pida uno a su nombre.' };
  }

  await guardarTokens(resultado.accessToken, resultado.refreshToken);
  // El papel de la carpeta es nuevo con cada código que se emite.
  if (resultado.hashRespaldo) await guardarHashRespaldo(resultado.hashRespaldo);
  await guardarEstadoDeAcceso('ok');

  // Sin esperarla (RF-15): lo pendiente sale por detrás.
  void sincronizacionCompleta();
  return { ok: true, hayRespaldoNuevo: resultado.hashRespaldo !== null };
}
