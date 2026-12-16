/**
 * Descartar con motivo un renglón que llegó por WhatsApp (024/RF-63, 060/RF-48). La usan «No se
 * pudo guardar» y la bitácora de un día. No se borra: queda en la lista de descartados.
 */
import { useState } from 'react';

import { api } from '../cliente-api';
import { AccionesFormulario, Ayuda, Boton, Campo, Modal } from '../componentes';
import { useAccionDeVentana } from '../usar-accion-de-ventana';

export function VentanaDescartar({
  id,
  que,
  alCerrar,
  alDescartar,
}: {
  id: string;
  /** Qué renglón es y por qué está apartado. */
  que: string;
  alCerrar: () => void;
  alDescartar: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  // Spec 050, RF-57: un fallo va al aviso de abajo, que se queda hasta que se cierra.
  const accion = useAccionDeVentana();
  async function descartar() {
    if (await accion.ejecutar(() => api.whatsapp.excepciones.descartar(id, motivo.trim()))) alDescartar();
  }
  return (
    <Modal titulo="Descartar" onCerrar={alCerrar} angosta>
      <Ayuda>{que}</Ayuda>
      <Campo etiqueta="Motivo" valor={motivo} onChange={setMotivo} multilinea obligatorio />
      <AccionesFormulario>
        <Boton
          titulo={accion.ejecutando ? 'Descartando…' : 'Descartar'}
          tono="peligro"
          deshabilitado={accion.ejecutando || motivo.trim() === ''}
          onPress={descartar}
        />
        <Boton titulo="Cancelar" tono="secundario" onPress={alCerrar} />
      </AccionesFormulario>
    </Modal>
  );
}
