/**
 * Los botones de un renglón sin confirmar, en la bitácora de su día (spec 060, RF-19, RF-21,
 * RF-37, RF-47, RF-48): identificarlo o completarlo, decir si es repetido, y descartarlo.
 *
 * Cuáles salen lo decide `accionesDelRenglon`. Quien llama los pone solo con el día abierto y si la
 * persona lleva la bitácora; el servidor lo comprueba otra vez.
 *
 * ── El resultado va en el aviso que flota ──
 *
 * El renglón puede estar a media página y, al confirmarse, cambia de sitio. Un mensaje arriba del
 * día no lo vería quien acaba de pulsar.
 */
import { useState } from 'react';

import { accionesDelRenglon, avisoDeGuardado, NOMBRE_DE_ESTADO_SIN_CONFIRMAR, type RenglonDelDiaSinConfirmar } from '@/shared/rules/por-confirmar';

import { useAvisos } from '../avisos';
import { api } from '../cliente-api';
import { Acciones, Boton } from '../componentes';
import { useAccionDeVentana } from '../usar-accion-de-ventana';
import { SE_COMPLETAN_EN_EMPRESA, VentanaCompletarDeEmpresa } from './completar-de-empresa';
import { VentanaDescartar } from './ventana-descartar';

export function AccionesPorConfirmar({
  renglon,
  titulo,
  fecha,
  avisoDelEquipo,
  alCambiar,
}: {
  renglon: RenglonDelDiaSinConfirmar;
  /** Cómo se nombra el renglón en la tarjeta. */
  titulo: string;
  fecha: string;
  /** Lo que hay que saber antes de guardarlo con ese equipo. */
  avisoDelEquipo: (vehiculoId: string) => string | null;
  alCambiar: () => void;
}) {
  const [ventana, setVentana] = useState<'completar' | 'descartar' | null>(null);
  const avisos = useAvisos();
  const accion = useAccionDeVentana();
  // Lo que llegó como mensaje entero no tiene un renglón que tocar: lo vuelve a leer el pulso.
  const suyas = renglon.renglon === null ? [] : accionesDelRenglon(renglon.estado);
  if (suyas.length === 0) return null;
  const seCompleta = SE_COMPLETAN_EN_EMPRESA.includes(renglon.seccion);

  async function decidir(repetido: boolean) {
    const bien = await accion.ejecutar(async () => {
      const { estado } = await api.whatsapp.excepciones.repetido(renglon.id, repetido);
      avisos.exito(
        repetido
          ? 'Quedó como repetido: se ve en la bitácora, pero no cuenta.'
          : `Quedó como no repetido. Ahora está «${NOMBRE_DE_ESTADO_SIN_CONFIRMAR[estado]}».`,
      );
    });
    if (bien) alCambiar();
  }

  return (
    <>
      <Acciones>
        {seCompleta && (suyas.includes('identificar') || suyas.includes('completar')) ? (
          <Boton
            titulo={suyas.includes('identificar') ? 'Identificar' : 'Completar'}
            tono="secundario"
            deshabilitado={accion.ejecutando}
            onPress={() => setVentana('completar')}
          />
        ) : null}
        {suyas.includes('es_repetido') ? (
          <Boton titulo="Sí es repetido" tono="secundario" deshabilitado={accion.ejecutando} onPress={() => decidir(true)} />
        ) : null}
        {suyas.includes('no_es_repetido') ? (
          <Boton titulo="No es repetido" tono="secundario" deshabilitado={accion.ejecutando} onPress={() => decidir(false)} />
        ) : null}
        <Boton titulo="Descartar" tono="peligro" deshabilitado={accion.ejecutando} onPress={() => setVentana('descartar')} />
      </Acciones>
      {ventana === 'completar' ? (
        <VentanaCompletarDeEmpresa
          excepcion={{ ...renglon, fecha }}
          enBitacora
          avisoDelEquipo={avisoDelEquipo}
          alCerrar={() => setVentana(null)}
          alGuardar={(como) => {
            avisos.exito(avisoDeGuardado(como));
            setVentana(null);
            alCambiar();
          }}
        />
      ) : null}
      {ventana === 'descartar' ? (
        <VentanaDescartar
          id={renglon.id}
          que={`${titulo}: ${renglon.motivo} Sale de la bitácora; el mensaje de WhatsApp no se borra.`}
          alCerrar={() => setVentana(null)}
          alDescartar={() => {
            avisos.exito('El renglón quedó descartado.');
            setVentana(null);
            alCambiar();
          }}
        />
      ) : null}
    </>
  );
}
