/**
 * El aviso de que este celular dejó de poder enviar, y la ventana para arreglarlo
 * (spec 062, RF-8 a RF-19).
 *
 * Existe porque esto pasaba en silencio: el servidor dejaba de reconocer el equipo,
 * el operador seguía firmando y nadie se enteraba hasta que en la oficina faltaban
 * días enteros.
 *
 * Tres decisiones:
 *
 *  1. **No se puede cerrar, y no detiene nada.** Se queda mientras dure el problema,
 *     pero el botón del preoperacional sigue debajo: perder la jornada por esto
 *     sería peor que el problema (RF-10).
 *  2. **La cuenta inactiva es otro aviso, sin botón.** Un código no la arregla, y
 *     pedirlo mandaría al operador a dar una vuelta para nada (RF-19).
 *  3. **La ventana es un modal y no una ruta**: una ruta nueva del operador entraría
 *     al bundle del panel.
 */
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Colors, Estado, Marca, Radio, Spacing, Texto, Toque } from '@/constants/theme';
import type { EstadoDeAcceso } from '@/shared/rules/acceso-del-celular';

import { useSesion } from './sesion';

interface Props {
  acceso: Exclude<EstadoDeAcceso, 'ok'>;
  /** Cuántos registros esperan envío en este equipo. */
  esperan: number;
  /** Se intentó reactivar, con éxito o sin él: quien muestra el aviso lo vuelve a leer. */
  alIntentar: () => void;
}

export function AvisoDeAcceso({ acceso, esperan, alIntentar }: Props) {
  const [abierta, setAbierta] = useState(false);

  if (acceso === 'inactiva') {
    return (
      <View accessibilityRole="alert" style={estilos.aviso}>
        <Text style={estilos.avisoTitulo}>Su cuenta está inactiva</Text>
        <Text style={estilos.avisoTexto}>
          Comuníquese con su supervisor. {textoDeLoQueFalta(esperan)}
        </Text>
      </View>
    );
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Abre la ventana para escribir el código de activación"
        onPress={() => setAbierta(true)}
        style={({ pressed }) => [estilos.aviso, pressed && estilos.presionado]}
      >
        <Text style={estilos.avisoTitulo}>Este celular no está enviando</Text>
        <Text style={estilos.avisoTexto}>
          Pida un código de activación a la administración. {textoDeLoQueFalta(esperan)}
        </Text>
        <View style={estilos.avisoBoton}>
          <Text style={estilos.avisoBotonTexto}>Escribir el código</Text>
        </View>
      </Pressable>

      <VentanaDelCodigo
        visible={abierta}
        alCerrar={() => setAbierta(false)}
        alIntentar={alIntentar}
      />
    </>
  );
}

/** Lo que falta, y que no se pierde: es lo primero que teme quien lee el aviso. */
function textoDeLoQueFalta(esperan: number): string {
  if (esperan === 0) return 'Puede seguir trabajando: lo que firme queda guardado aquí.';
  const cuantos = esperan === 1 ? 'Falta 1 registro' : `Faltan ${esperan} registros`;
  return `${cuantos} por enviar y ${esperan === 1 ? 'está guardado' : 'están guardados'} aquí. Puede seguir trabajando.`;
}

interface PropsDeVentana {
  visible: boolean;
  alCerrar: () => void;
  alIntentar: () => void;
}

function VentanaDelCodigo({ visible, ...resto }: PropsDeVentana) {
  const { ocupado } = useSesion();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      // Con el código ya enviado se espera la respuesta: cerrar no lo cancelaría, y
      // el operador no sabría si quedó.
      onRequestClose={() => {
        if (!ocupado) resto.alCerrar();
      }}
    >
      {/* Solo existe abierta: al reabrirla arranca vacía, sin el error anterior. */}
      {visible ? <FormularioDelCodigo {...resto} /> : null}
    </Modal>
  );
}

function FormularioDelCodigo({ alCerrar, alIntentar }: Omit<PropsDeVentana, 'visible'>) {
  const { usuarioEnrolado, ocupado, reactivar } = useSesion();
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** `ocupado` tarda un pintado en llegar, y un código sirve una sola vez. */
  const enviando = useRef(false);

  async function enviar() {
    if (enviando.current || !codigo.trim()) return;
    enviando.current = true;
    setError(null);
    try {
      const resultado = await reactivar(codigo);
      alIntentar();
      void Haptics.notificationAsync(
        resultado.ok
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Error,
      );
      if (resultado.ok) alCerrar();
      else setError(resultado.mensaje ?? 'No se pudo activar el equipo. Intente de nuevo.');
    } finally {
      enviando.current = false;
    }
  }

  return (
    <ScrollView
      style={estilos.ventana}
      contentContainerStyle={estilos.contenido}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={estilos.titulo}>Volver a activar este celular</Text>
      <Text style={estilos.ayuda}>
        Pida a la administración un código a nombre de {usuarioEnrolado}. Este paso necesita
        señal. Su PIN sigue siendo el mismo y sus registros no se pierden.
      </Text>

      <TextInput
        value={codigo}
        onChangeText={setCodigo}
        placeholder="Código de activación"
        accessibilityLabel="Código de activación"
        placeholderTextColor={Colors.light.textSecondary}
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!ocupado}
        onSubmitEditing={enviar}
        style={estilos.campo}
      />

      {ocupado ? (
        <View style={estilos.linea}>
          <ActivityIndicator color={Marca.primario} />
          <Text style={estilos.lineaTexto}>Comprobando…</Text>
        </View>
      ) : error ? (
        <Text accessibilityRole="alert" style={estilos.error}>
          {error}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={enviar}
        disabled={ocupado || !codigo.trim()}
        style={({ pressed }) => [
          estilos.principal,
          pressed && estilos.presionado,
          (ocupado || !codigo.trim()) && estilos.inactivo,
        ]}
      >
        <Text style={estilos.principalTexto}>Activar</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={alCerrar}
        disabled={ocupado}
        style={({ pressed }) => [
          estilos.secundario,
          pressed && estilos.presionado,
          ocupado && estilos.inactivo,
        ]}
      >
        <Text style={estilos.secundarioTexto}>Volver</Text>
      </Pressable>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  aviso: {
    padding: Spacing.three,
    borderRadius: Radio.lg,
    gap: Spacing.two,
    backgroundColor: Estado.noConformeFondo,
  },
  avisoTitulo: { fontSize: Texto.etiqueta, fontWeight: '800', color: Estado.noConforme },
  avisoTexto: { fontSize: Texto.base, lineHeight: 26, color: Estado.noConforme },
  avisoBoton: {
    minHeight: Toque.minimo,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radio.md,
    borderWidth: 2,
    borderColor: Estado.noConforme,
  },
  avisoBotonTexto: { fontSize: Texto.base, fontWeight: '800', color: Estado.noConforme },
  ventana: { flex: 1, backgroundColor: Colors.light.background },
  contenido: { padding: Spacing.four, paddingVertical: Spacing.six, gap: Spacing.four },
  titulo: { fontSize: Texto.titulo, fontWeight: '800', color: Colors.light.text },
  ayuda: { fontSize: Texto.base, lineHeight: 26, color: Colors.light.textSecondary },
  campo: {
    minHeight: Toque.primario,
    paddingHorizontal: Spacing.three,
    borderRadius: Radio.md,
    borderWidth: 2,
    borderColor: Colors.light.backgroundSelected,
    backgroundColor: Colors.light.backgroundElement,
    fontSize: Texto.etiqueta,
    color: Colors.light.text,
  },
  linea: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  lineaTexto: { fontSize: Texto.base, color: Colors.light.textSecondary },
  error: { fontSize: Texto.base, fontWeight: '600', lineHeight: 26, color: Estado.noConforme },
  principal: {
    minHeight: Toque.primario,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radio.md,
    backgroundColor: Marca.primario,
  },
  principalTexto: { fontSize: Texto.etiqueta, fontWeight: '800', color: Marca.sobreColor },
  secundario: { minHeight: Toque.minimo, alignItems: 'center', justifyContent: 'center' },
  secundarioTexto: { fontSize: Texto.base, fontWeight: '600', color: Marca.primarioTexto },
  inactivo: { opacity: 0.5 },
  presionado: { opacity: 0.7 },
});
