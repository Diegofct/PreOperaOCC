/**
 * La puerta de las rutas del celular.
 *
 * Deliberadamente **separada** de `guardia.ts`, la del panel, aunque las dos
 * hagan lo mismo de lejos. Son dos superficies con dos credenciales y dos
 * públicos: el panel entra con una cookie de sesión y una contraseña; el celular
 * con un token firmado y un PIN que nunca sale del equipo.
 *
 * Mezclarlas —una sola guardia que aceptara cualquiera de las dos— significaría
 * que un token de operador abre el panel de administración, o que la cookie del
 * residente sirve para pedir la instantánea de otro. Cada una acepta lo suyo y
 * rechaza lo demás.
 */
import { and, eq } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { dispositivos, usuarios } from '@/db/servidor/esquema';
import {
  huellaDeRenovacion,
  leerAccessToken,
  tokenDeLaPeticion,
} from '@/features/auth/servidor/tokens';
import type { Rol } from '@/shared/rules/permisos';

import { cuentaInactiva, errorDePeticion } from './respuestas';

export interface OperadorEnPeticion {
  id: string;
  usuario: string;
  nombreCompleto: string;
  rol: Rol;
  obraId: string | null;
  dispositivoId: string;
}

/**
 * Exige un token válido de un equipo vigente. Devuelve el operador, o el rechazo.
 *
 * El token se verifica por su firma, sin tocar la base — de eso se trata. Pero
 * el **dispositivo sí se consulta**: un equipo revocado tiene que dejar de
 * funcionar aunque su token siga sin caducar, y esa es la única forma de cortar
 * un celular perdido antes de que pase la hora.
 *
 * La cuenta se mira **antes** que el equipo: dar de baja a una persona revoca
 * también sus celulares, y si el equipo ganara, a quien ya no trabaja aquí se le
 * pediría un código en vez de mandarlo con su supervisor (spec 062, RF-19).
 *
 * De paso confirma la renovación: si el token es el que se entregó con el refresh
 * vigente, el teléfono ya lo recibió y el anterior deja de servir (RF-3). Es una
 * escritura por renovación, no por petición.
 */
export async function requerirEquipo(
  peticion: Request,
): Promise<OperadorEnPeticion | Response> {
  const token = tokenDeLaPeticion(peticion);
  if (!token) return errorDePeticion('Falta el token del equipo.', 401);

  const contenido = await leerAccessToken(token);
  if (!contenido) return errorDePeticion('El token no es válido o caducó.', 401);

  const [fila] = await baseServidor()
    .select({
      id: usuarios.id,
      usuario: usuarios.usuario,
      nombreCompleto: usuarios.nombreCompleto,
      rol: usuarios.rol,
      obraId: usuarios.obraId,
      activo: usuarios.activo,
      eliminadoEn: usuarios.eliminadoEn,
      dispositivoId: dispositivos.id,
      revocadoEn: dispositivos.revocadoEn,
      hashRefresh: dispositivos.hashRefresh,
      hashRefreshAnterior: dispositivos.hashRefreshAnterior,
    })
    .from(dispositivos)
    .innerJoin(usuarios, eq(usuarios.id, dispositivos.usuarioId))
    .where(eq(dispositivos.id, contenido.dis))
    .limit(1);

  if (!fila) return errorDePeticion('Este equipo ya no está autorizado.', 401);
  if (!fila.activo || fila.eliminadoEn) return cuentaInactiva();
  if (fila.revocadoEn) return errorDePeticion('Este equipo ya no está autorizado.', 401);
  if (fila.id !== contenido.sub) {
    // El token dice un usuario y el equipo pertenece a otro: o el equipo cambió
    // de dueño, o alguien está reusando un token viejo.
    return errorDePeticion('Este equipo ya no está autorizado.', 401);
  }

  if (
    fila.hashRefreshAnterior &&
    fila.hashRefresh &&
    contenido.ren === huellaDeRenovacion(fila.hashRefresh)
  ) {
    // Solo si no se renovó otra vez entre la lectura y esto: ese anterior sería otro.
    await baseServidor()
      .update(dispositivos)
      .set({ hashRefreshAnterior: null })
      .where(
        and(eq(dispositivos.id, fila.dispositivoId), eq(dispositivos.hashRefresh, fila.hashRefresh)),
      );
  }

  return {
    id: fila.id,
    usuario: fila.usuario,
    nombreCompleto: fila.nombreCompleto,
    rol: fila.rol,
    obraId: fila.obraId,
    dispositivoId: fila.dispositivoId,
  };
}
