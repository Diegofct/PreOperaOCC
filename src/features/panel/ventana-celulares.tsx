/**
 * Los celulares activos de una persona, para dar de baja uno (spec 062, RF-66 a RF-71).
 *
 * Existe por el teléfono perdido: antes, la única forma de cortarlo era dar de baja a
 * la persona entera.
 *
 * Lista y confirmación son **un solo `Modal` que cambia de cuerpo**, por lo mismo que
 * en `ventana-de-secreto`: una ventana encima de otra se disputaría el foco. Cancelar
 * vuelve a la lista sin haber llamado al servidor.
 *
 * Si la baja falla se recarga la lista igual: el fallo más probable es que otra persona
 * ya lo dio de baja, y entonces lo que se ve aquí está viejo.
 */
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Radio, Spacing, TextoPanel } from '@/constants/theme';
import { momentoEnColombia } from '@/shared/rules/bitacora-occ';

import { api } from './cliente-api';
import { Acciones, AccionesFormulario, Aviso, Ayuda, Boton, Modal } from './componentes';
import type { CelularFila, PersonaFila } from './contratos';
import { useListado } from './marco';
import { useAccionDeVentana } from './usar-accion-de-ventana';

const momento = (iso: string) => momentoEnColombia(Date.parse(iso));

/** Los celulares activados antes de guardar su nombre se distinguen por sus fechas. */
const nombreDe = (celular: CelularFila) => celular.etiqueta ?? 'Celular sin nombre';

export function VentanaCelulares({
  persona,
  onCerrar,
  onCambio,
}: {
  persona: PersonaFila;
  onCerrar: () => void;
  /** Se dio de baja uno: la tabla de atrás puede tener que quitar el botón. */
  onCambio: () => void;
}) {
  const { id } = persona;
  const celulares = useListado<CelularFila>(useCallback(() => api.personas.celulares(id), [id]));
  const [porCortar, setPorCortar] = useState<CelularFila | null>(null);
  const accion = useAccionDeVentana();

  async function darDeBaja(celular: CelularFila) {
    const hecho = await accion.ejecutar(() => api.personas.darDeBajaCelular(id, celular.id), {
      exito: `${nombreDe(celular)} de ${persona.nombreCompleto} quedó sin acceso.`,
    });
    setPorCortar(null);
    celulares.recargar();
    if (hecho) onCambio();
  }

  return (
    <Modal
      titulo={`Celulares de ${persona.nombreCompleto}`}
      onCerrar={accion.ejecutando ? () => {} : onCerrar}
      angosta
    >
      {porCortar ? (
        <>
          <Text style={estilos.texto}>
            {`Se va a dar de baja «${nombreDe(porCortar)}», activado el ${momento(porCortar.activadoEn)}. ` +
              'Deja de enviar y recibir en este momento, y lo que no haya subido no llegará mientras ' +
              'siga de baja. No se borra a distancia lo que tiene guardado. ' +
              `${persona.nombreCompleto} conserva su cuenta y sus demás celulares; para volver a usar ` +
              'este hace falta un código de activación nuevo.'}
          </Text>
          <AccionesFormulario>
            <Acciones>
              <Boton
                titulo={accion.ejecutando ? 'Un momento…' : 'Dar de baja este celular'}
                tono="peligro"
                onPress={() => void darDeBaja(porCortar)}
                deshabilitado={accion.ejecutando}
              />
              <Boton
                titulo="Cancelar"
                tono="secundario"
                onPress={() => setPorCortar(null)}
                deshabilitado={accion.ejecutando}
              />
            </Acciones>
          </AccionesFormulario>
        </>
      ) : celulares.error ? (
        <>
          <Aviso tono="error">{celulares.error}</Aviso>
          <Acciones>
            <Boton titulo="Volver a intentar" tono="secundario" onPress={celulares.recargar} />
          </Acciones>
        </>
      ) : celulares.cargando ? (
        <Text style={estilos.texto}>Cargando…</Text>
      ) : celulares.datos.length === 0 ? (
        <Text style={estilos.texto}>No tiene ningún celular activo.</Text>
      ) : (
        <>
          {celulares.datos.map((celular) => (
            <View key={celular.id} style={estilos.celular}>
              <View style={estilos.datos}>
                <Text style={estilos.nombre}>{nombreDe(celular)}</Text>
                <Text style={estilos.apoyo}>{`Activado: ${momento(celular.activadoEn)}`}</Text>
                <Text style={estilos.apoyo}>
                  {`Última comunicación: ${celular.ultimaVezEn ? momento(celular.ultimaVezEn) : 'sin registro'}`}
                </Text>
              </View>
              <Boton titulo="Dar de baja" tono="peligro" onPress={() => setPorCortar(celular)} />
            </View>
          ))}
          <Ayuda>La última comunicación puede tener hasta una hora de atraso.</Ayuda>
        </>
      )}
    </Modal>
  );
}

const estilos = StyleSheet.create({
  texto: {
    fontFamily: FuentePanel.texto,
    fontSize: TextoPanel.cuerpo,
    lineHeight: 21,
    color: Panel.texto,
  },
  celular: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radio.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: Panel.borde,
  },
  datos: { flex: 1, minWidth: 200, gap: Spacing.one },
  nombre: {
    fontFamily: FuentePanel.texto,
    fontSize: TextoPanel.cuerpo,
    fontWeight: '700',
    color: Panel.texto,
  },
  apoyo: {
    fontFamily: FuentePanel.texto,
    fontSize: TextoPanel.apoyo,
    lineHeight: 19,
    color: Panel.textoApoyo,
  },
});
