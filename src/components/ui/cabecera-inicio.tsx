/**
 * Lo que comparten las dos pantallas de inicio — la del operador y la del jefe
 * de operadores: el estado de la cola de salida y quién tiene la sesión abierta.
 */
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Estado, Marca, Radio, Spacing, Texto, Toque } from '@/constants/theme';

const FECHA_Y_HORA = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'long',
  hour: 'numeric',
  minute: '2-digit',
});

const registros = (cuantos: number) => (cuantos === 1 ? '1 registro' : `${cuantos} registros`);

/**
 * El indicador de confianza más importante de la app: se tiene que poder ver de
 * un vistazo que el trabajo está guardado, aunque no haya señal.
 *
 * Son tres cosas distintas y no se mezclan (spec 062, RF-31 a RF-34). Lo que
 * **espera** sube solo y no pide nada. Lo **rechazado** no va a subir solo, y por
 * eso dice qué hacer. Y el **último envío** contesta la pregunta de quien duda si
 * el celular está enviando: en un equipo que no ha enviado nada no aparece, en vez
 * de inventar una hora.
 */
export function EstadoDeEnvio({
  esperan,
  rechazados,
  ultimoEnvioEn,
}: {
  esperan: number;
  rechazados: number;
  ultimoEnvioEn: number | null;
}) {
  return (
    <View style={estilos.envio}>
      {esperan > 0 ? (
        <Pildora
          texto={`${registros(esperan)} ${esperan === 1 ? 'espera' : 'esperan'} envío`}
          color={Estado.atencion}
          fondo={Estado.atencionFondo}
        />
      ) : rechazados === 0 ? (
        <Pildora
          texto="Todo guardado en este equipo"
          color={Estado.conforme}
          fondo={Estado.conformeFondo}
        />
      ) : null}

      {rechazados > 0 ? (
        <View accessibilityRole="alert" style={estilos.rechazados}>
          <Text style={estilos.rechazadosTitulo}>
            {registros(rechazados)} {rechazados === 1 ? 'rechazado' : 'rechazados'}
          </Text>
          <Text style={estilos.rechazadosTexto}>
            Avísele a su residente. {rechazados === 1 ? 'Sigue guardado' : 'Siguen guardados'} en
            este equipo.
          </Text>
        </View>
      ) : null}

      {ultimoEnvioEn !== null ? (
        <Text style={estilos.ultimoEnvio}>
          Último envío: {FECHA_Y_HORA.format(new Date(ultimoEnvioEn))}
        </Text>
      ) : null}
    </View>
  );
}

function Pildora({ texto, color, fondo }: { texto: string; color: string; fondo: string }) {
  return (
    <View style={[estilos.pildora, { backgroundColor: fondo }]}>
      <Text style={[estilos.pildoraTexto, { color }]}>{texto}</Text>
    </View>
  );
}

export function FilaUsuario({ nombre, onSalir }: { nombre: string; onSalir: () => void }) {
  function confirmar() {
    Alert.alert('Salir', 'Tendrá que ingresar su PIN para volver a entrar.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: onSalir },
    ]);
  }

  return (
    <View style={estilos.fila}>
      <Text style={estilos.nombre}>{nombre}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={confirmar}
        style={({ pressed }) => [estilos.salir, pressed && estilos.presionado]}
      >
        <Text style={estilos.salirTexto}>Salir</Text>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  envio: { gap: Spacing.two },
  pildora: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radio.pastilla,
  },
  pildoraTexto: { fontSize: Texto.pie, fontWeight: '700' },
  rechazados: {
    padding: Spacing.three,
    borderRadius: Radio.md,
    gap: Spacing.one,
    backgroundColor: Estado.noConformeFondo,
  },
  rechazadosTitulo: { fontSize: Texto.base, fontWeight: '800', color: Estado.noConforme },
  rechazadosTexto: { fontSize: Texto.base, lineHeight: 26, color: Estado.noConforme },
  ultimoEnvio: { fontSize: Texto.pie, color: Colors.light.textSecondary },
  fila: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  nombre: { flex: 1, fontSize: Texto.titulo, fontWeight: '700', color: Colors.light.text },
  salir: {
    minHeight: Toque.icono,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salirTexto: { fontSize: Texto.base, fontWeight: '600', color: Marca.primarioTexto },
  presionado: { opacity: 0.7 },
});
