import { and, eq, isNull, or } from 'drizzle-orm';
import { z } from 'zod';

import { baseServidor } from '@/db/servidor/cliente';
import { dispositivos, usuarios } from '@/db/servidor/esquema';
import { hashDeToken } from '@/features/auth/servidor/cripto';
import { derivarRefreshSiguiente, emitirAccessToken } from '@/features/auth/servidor/tokens';
import {
  cuentaInactiva,
  cuerpoJson,
  errorDePeticion,
  ok,
  responder,
} from '@/features/servidor/respuestas';

/**
 * Renueva el token de un equipo. `POST /api/movil/refrescar`.
 *
 * El access token dura una hora para que el servidor no tenga que consultar la
 * base en cada petición; esta ruta es la que evita que el operador tenga que
 * volver a activar el equipo cada hora.
 *
 * **El refresh token se rota en cada uso, y el anterior sirve hasta que el equipo
 * use el nuevo** (spec 062, D1). Hasta el 2026-12-23 dejaba de servir en el acto,
 * y si la señal se cortaba antes de llegar la respuesta, el celular quedaba
 * desconectado hasta reactivarlo. Repetir con el mismo da siempre el mismo
 * siguiente, así que la petición se puede perder o llegar dos veces.
 *
 * El precio, aceptado: una copia del anterior sirve durante ese mismo rato. Lo
 * corta la guardia (`requerirEquipo`) al primer uso del nuevo.
 *
 * No exige que la app tenga señal en ningún momento fijo: si el refresco falla,
 * el operador sigue trabajando sin red y ya se sincronizará. Lo único que se
 * pierde entre tanto es la bajada de datos, nunca la captura.
 */
const refresco = z.object({
  refreshToken: z.string().trim().min(1, 'Falta el token.'),
});

function hayQueReactivar(): Response {
  return errorDePeticion('Este equipo tiene que volver a activarse.', 401);
}

export async function POST(peticion: Request) {
  return responder(async () => {
    const { refreshToken } = await cuerpoJson(peticion, refresco);
    const db = baseServidor();

    const recibido = await hashDeToken(refreshToken);
    const esSuyo = or(
      eq(dispositivos.hashRefresh, recibido),
      eq(dispositivos.hashRefreshAnterior, recibido),
    );

    const [fila] = await db
      .select({
        id: dispositivos.id,
        usuarioId: dispositivos.usuarioId,
        activo: usuarios.activo,
        eliminadoEn: usuarios.eliminadoEn,
        revocadoEn: dispositivos.revocadoEn,
      })
      .from(dispositivos)
      .innerJoin(usuarios, eq(usuarios.id, dispositivos.usuarioId))
      .where(esSuyo)
      .limit(1);

    // La cuenta antes que el equipo, por lo mismo que en la guardia (RF-19).
    if (fila && (!fila.activo || fila.eliminadoEn)) return cuentaInactiva();
    if (!fila || fila.revocadoEn) return hayQueReactivar();

    const nuevo = await derivarRefreshSiguiente(fila.id, refreshToken);
    const hashNuevo = await hashDeToken(nuevo);

    // La condición se repite aquí: si entre la lectura y esta línea el equipo ya
    // usó el nuevo, una petición atendida tarde no puede devolverlo al de antes.
    const guardadas = await db
      .update(dispositivos)
      .set({ hashRefresh: hashNuevo, hashRefreshAnterior: recibido, ultimaVistaEn: new Date() })
      .where(and(eq(dispositivos.id, fila.id), isNull(dispositivos.revocadoEn), esSuyo))
      .returning({ id: dispositivos.id });
    if (guardadas.length === 0) return hayQueReactivar();

    return ok({
      accessToken: await emitirAccessToken(fila.usuarioId, fila.id, hashNuevo),
      refreshToken: nuevo,
    });
  });
}
