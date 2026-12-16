import { and, eq, isNull } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { vehiculos } from '@/db/servidor/esquema';
import { vehiculoEditado } from '@/features/panel/contratos';
import { alcanzaLaObra } from '@/features/servidor/alcance';
import { requerirPermiso, type PersonaEnSesion } from '@/features/servidor/guardia';
import { nombresEnWhatsappOcupados, placaOcupada } from '@/features/servidor/placas';
import {
  cuerpoJson,
  errorDePeticion,
  noEncontrado,
  ok,
  responder,
} from '@/features/servidor/respuestas';
import { reevaluarPorElEquipo } from '@/features/whatsapp/servidor/reevaluar';
import { validarMedidor } from '@/shared/rules/inspeccion';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { cambiaComoSeReconoce } from '@/shared/rules/por-confirmar';
import { normalizarPlaca } from '@/shared/rules/vehiculos';

/** Editar y dar de baja un vehículo. `PATCH` y `DELETE /api/panel/vehiculos/:id`. */

const COLUMNAS = {
  id: vehiculos.id,
  codigoInterno: vehiculos.codigoInterno,
  placa: vehiculos.placa,
  tipoVehiculoId: vehiculos.tipoVehiculoId,
  marca: vehiculos.marca,
  modelo: vehiculos.modelo,
  obraId: vehiculos.obraId,
  odometroKm: vehiculos.odometroKm,
  horometroH: vehiculos.horometroH,
  nombresWhatsapp: vehiculos.nombresWhatsapp,
  estado: vehiculos.estado,
};

/** Con qué se reconoce el equipo en un mensaje, para saber si cambió. */
const IDENTIFICACION = {
  placa: vehiculos.placa,
  codigoInterno: vehiculos.codigoInterno,
  codigoAnterior: vehiculos.codigoAnterior,
  marca: vehiculos.marca,
  modelo: vehiculos.modelo,
  tipoId: vehiculos.tipoVehiculoId,
  nombresWhatsapp: vehiculos.nombresWhatsapp,
};

/**
 * ¿Está este vehículo dentro del alcance de quien pregunta?
 *
 * Filtrar el listado no basta: quien conozca un id puede llamar a esta ruta
 * directamente sin haber pasado nunca por la pantalla.
 */
async function fueraDeAlcance(sesion: PersonaEnSesion, id: string): Promise<Response | null> {
  const [fila] = await baseServidor()
    .select({ obraId: vehiculos.obraId })
    .from(vehiculos)
    .where(and(eq(vehiculos.id, id), isNull(vehiculos.eliminadoEn)))
    .limit(1);

  // Un vehículo de otra obra se responde "no existe" y no "no puede": decir
  // "no puede" confirma que ese id es real, que es información que quien
  // pregunta no tenía.
  if (!fila || !alcanzaLaObra(sesion, fila.obraId)) return noEncontrado('ese vehículo');
  return null;
}

export async function PATCH(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'vehiculos', 'escribir');
    if (sesion instanceof Response) return sesion;

    const rechazo = await fueraDeAlcance(sesion, id);
    if (rechazo) return rechazo;

    const cambios = await cuerpoJson(peticion, vehiculoEditado);
    if (Object.keys(cambios).length === 0) return errorDePeticion('Diga qué va a cambiar del vehículo.', 400);

    const tocaMedidor = cambios.odometroKm !== undefined || cambios.horometroH !== undefined;

    // Spec 038 (D11): un nombre en WhatsApp no se repite entre equipos vigentes. Quién los
    // escribe ya lo decidió el permiso de la ruta: gerencia y el Encargado de OCC.
    if (cambios.nombresWhatsapp !== undefined) {
      const ocupado = await nombresEnWhatsappOcupados(cambios.nombresWhatsapp, id);
      if (ocupado) return ocupado;
    }

    // Spec 003 / RF-7. El celular ya rechazaba una lectura que retrocede; esta
    // ruta no, y era la puerta de atrás: corregir un medidor desde el panel
    // podía dejarlo por debajo de lo que el operador ya había reportado, y a
    // partir de ahí ninguna lectura del día cuadraba.
    if (tocaMedidor) {
      const [actual] = await baseServidor()
        .select({ odometroKm: vehiculos.odometroKm, horometroH: vehiculos.horometroH })
        .from(vehiculos)
        .where(and(eq(vehiculos.id, id), isNull(vehiculos.eliminadoEn)))
        .limit(1);

      const lecturas = [
        { clase: 'odometro' as const, valor: cambios.odometroKm, anterior: actual?.odometroKm },
        { clase: 'horometro' as const, valor: cambios.horometroH, anterior: actual?.horometroH },
      ];

      for (const { clase, valor, anterior } of lecturas) {
        if (typeof valor !== 'number') continue;
        const veredicto = validarMedidor(clase, valor, anterior ?? null);
        if (veredicto.estado === 'retrocede') {
          return errorDePeticion(veredicto.mensaje, 400);
        }
      }
    }

    // Spec 032 (RF-9 a RF-11): cambiar la placa cambia el código interno, que es la
    // placa. Un código que no era la placa —VOL-MAG-04, WA-MOTONIVELADORA-0FEF— se
    // guarda como anterior para que WhatsApp lo siga reconociendo (RF-19); si ya
    // había uno guardado, ese se queda: es el que la obra escribía en sus reportes.
    const deLaPlaca: Partial<typeof vehiculos.$inferInsert> = {};
    if (cambios.placa !== undefined) {
      const ocupada = await placaOcupada(cambios.placa, id);
      if (ocupada) return ocupada;

      const [actual] = await baseServidor()
        .select({
          codigoInterno: vehiculos.codigoInterno,
          placa: vehiculos.placa,
          codigoAnterior: vehiculos.codigoAnterior,
        })
        .from(vehiculos)
        .where(and(eq(vehiculos.id, id), isNull(vehiculos.eliminadoEn)))
        .limit(1);
      if (actual && actual.codigoInterno !== cambios.placa) {
        deLaPlaca.codigoInterno = cambios.placa;
        const eraUnCodigoPropio = actual.codigoInterno !== normalizarPlaca(actual.placa);
        if (!actual.codigoAnterior && eraUnCodigoPropio) deLaPlaca.codigoAnterior = actual.codigoInterno;
      }
    }

    const [antes] = await baseServidor().select(IDENTIFICACION).from(vehiculos).where(eq(vehiculos.id, id)).limit(1);
    const [guardado] = await baseServidor()
      .update(vehiculos)
      .set({
        ...cambios,
        ...deLaPlaca,
        ...(tocaMedidor ? { medidorActualizadoEn: new Date(), medidorDia: fechaDeJornada() } : {}),
      })
      .where(and(eq(vehiculos.id, id), isNull(vehiculos.eliminadoEn)))
      .returning({ fila: COLUMNAS, identificacion: IDENTIFICACION });
    if (!guardado) return noEncontrado('ese vehículo');

    // Spec 060, RF-44: con un nombre, una placa o una marca nuevos, lo que el grupo de OCC ya
    // había dicho de este equipo queda confirmado.
    if (antes && cambiaComoSeReconoce(antes, guardado.identificacion)) await reevaluarPorElEquipo(sesion);
    return ok(guardado.fila);
  });
}

/**
 * Baja lógica de un vehículo.
 *
 * Aquí la lápida es especialmente importante: un vehículo dado de baja tiene
 * detrás preoperacionales firmados y bitácoras cerradas. Además, mientras la
 * baja no llegue al celular por el pull, el operador que lo tuviera asignado
 * seguiría viéndolo — y esa es la razón de que el pull nunca haga `DELETE` sino
 * baja lógica también en el teléfono.
 */
export async function DELETE(peticion: Request, { id }: { id: string }) {
  return responder(async () => {
    const sesion = await requerirPermiso(peticion, 'vehiculos', 'escribir');
    if (sesion instanceof Response) return sesion;

    const rechazo = await fueraDeAlcance(sesion, id);
    if (rechazo) return rechazo;

    const [fila] = await baseServidor()
      .update(vehiculos)
      .set({ eliminadoEn: new Date(), estado: 'fuera_servicio' })
      .where(and(eq(vehiculos.id, id), isNull(vehiculos.eliminadoEn)))
      .returning(COLUMNAS);

    return fila ? ok(fila) : noEncontrado('ese vehículo');
  });
}
