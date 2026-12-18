/**
 * Los renglones de WhatsApp sin confirmar, dentro de la sección del día que les toca (spec
 * 060, RF-2 a RF-5, RF-17).
 *
 * ── Debajo de la tabla y no mezclados con ella ──
 *
 * La tabla es lo confirmado: lo que cuenta en los medidores, los mantenimientos y los totales.
 * Con los dos mezclados habría que leer la marca de cada fila para saber qué vale. Aparte, se
 * ve de una vez cuánto falta, y en cada renglón cabe el motivo sin robarle ancho a la tabla.
 *
 * ── El mensaje, cortado ──
 *
 * Una lista de equipos trae decenas de líneas y sale una vez por cada equipo sin reconocer.
 * Por eso se ven las dos primeras y el resto se abre. Impreso sale entero: en el papel no hay qué
 * pulsar.
 *
 * ── El anexo usa la misma tarjeta ──
 *
 * Lo que llegó después del cierre se lee igual; cambia que dice cuándo llegó (RF-53) y de qué
 * sección es, porque ahí van todas juntas.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Radio, Spacing, TextoPanel } from '@/constants/theme';
import { horaDeColombia, llegadaDelReporte } from '@/shared/rules/bitacora-occ';
import { fechaDelCorte } from '@/shared/rules/cortes';
import { fechaDeJornada } from '@/shared/rules/jornada';
import {
  NOMBRE_DE_ESTADO_SIN_CONFIRMAR,
  type EstadoSinConfirmar,
  type RenglonDelDiaSinConfirmar,
} from '@/shared/rules/por-confirmar';

import { Etiqueta } from '../componentes';

/** El color acompaña al texto de la marca; nunca va solo. */
const TONO: Record<EstadoSinConfirmar, 'neutro' | 'atencion' | 'malo'> = {
  por_revisar: 'malo',
  posible_repetido: 'atencion',
  sin_identificar: 'atencion',
  por_completar: 'atencion',
  repetido: 'neutro',
};

/** Un mensaje más largo que esto no cabe en dos líneas de la tarjeta. */
const LARGO_QUE_SE_CORTA = 140;

export interface LecturaDeRenglon {
  /** Lo que escribieron: el equipo, la persona, el ítem. */
  titulo: string;
  /** Lo demás que se leyó del renglón. */
  detalle: string;
  /** El renglón confirmado con el que puede estar repetido, por su nombre (RF-17). */
  repiteA: string | null;
  /** De qué sección es; solo se muestra en el anexo. */
  seccion?: string;
}

export function RenglonesPorConfirmar({
  renglones,
  fecha,
  leer,
  nota,
  anexo = false,
  deUnReporte = false,
  acciones,
}: {
  renglones: readonly RenglonDelDiaSinConfirmar[];
  /** El día de la bitácora: si el mensaje es de otro, se dice cuál. */
  fecha: string;
  leer: (renglon: RenglonDelDiaSinConfirmar) => LecturaDeRenglon;
  nota?: string | null;
  /** Son los que llegaron después del cierre. */
  anexo?: boolean;
  /**
   * Son todos del mismo mensaje, que quien los muestra ya puso una vez (spec 061): cada uno dice su
   * sección y no repite el mensaje.
   */
  deUnReporte?: boolean;
  /** Los botones de cada renglón; sin esto solo se leen: el día está cerrado, o esa persona no lo lleva. */
  acciones?: (renglon: RenglonDelDiaSinConfirmar, lectura: LecturaDeRenglon) => ReactNode;
}) {
  if (renglones.length === 0) return null;
  return (
    <View style={estilos.bloque}>
      <Text style={estilos.encabezado}>{`${anexo ? 'Reportes' : deUnReporte ? 'Renglones' : 'Sin confirmar'}: ${renglones.length}`}</Text>
      {nota ? <Text style={estilos.apoyo}>{nota}</Text> : null}
      {renglones.map((r) => {
        const lectura = leer(r);
        return (
          <RenglonPorConfirmar key={r.id} renglon={r} fecha={fecha} lectura={lectura} anexo={anexo} deUnReporte={deUnReporte} acciones={acciones?.(r, lectura)} />
        );
      })}
    </View>
  );
}

function RenglonPorConfirmar({
  renglon,
  fecha,
  lectura,
  anexo,
  deUnReporte,
  acciones,
}: {
  renglon: RenglonDelDiaSinConfirmar;
  fecha: string;
  lectura: LecturaDeRenglon;
  anexo: boolean;
  deUnReporte: boolean;
  acciones?: ReactNode;
}) {
  const enviado = Date.parse(renglon.enviadoEn);
  const dia = fechaDeJornada(enviado);
  const { llego, escrito } = llegadaDelReporte(renglon.enviadoEn, renglon.recibidoEn);
  const cuando = anexo
    ? `Llegó el ${llego}${escrito ? ` (lo escribieron el ${escrito})` : ''}`
    : `${dia === fecha ? '' : `${fechaDelCorte(dia)}, `}${horaDeColombia(enviado)}`;
  return (
    <View style={estilos.renglon}>
      <View style={estilos.linea}>
        {renglon.estado ? (
          <Etiqueta tono={TONO[renglon.estado]}>{NOMBRE_DE_ESTADO_SIN_CONFIRMAR[renglon.estado]}</Etiqueta>
        ) : null}
        <Text style={estilos.fuerte}>{lectura.titulo}</Text>
      </View>
      {(anexo || deUnReporte) && lectura.seccion ? <Text style={estilos.apoyo}>{lectura.seccion}</Text> : null}
      {lectura.detalle ? <Text style={estilos.texto}>{lectura.detalle}</Text> : null}
      {renglon.motivo && !deUnReporte ? <Text style={estilos.texto}>{`Por qué: ${renglon.motivo}`}</Text> : null}
      {lectura.repiteA ? <Text style={estilos.texto}>{`${renglon.estado === 'repetido' ? 'Repetido con' : 'Puede estar repetido con'}: ${lectura.repiteA}`}</Text> : null}
      {deUnReporte ? null : <MensajeDeWhatsapp deQuien={`${renglon.reportadoPor} · ${cuando}`} texto={renglon.texto} />}
      {acciones ? <View style={estilos.acciones}>{acciones}</View> : null}
    </View>
  );
}

/** El mensaje tal como llegó, cortado a dos líneas, con quién lo mandó. */
export function MensajeDeWhatsapp({ deQuien, texto: escrito }: { deQuien: string; texto: string | null }) {
  const [abierto, setAbierto] = useState(false);
  const texto = escrito?.trim() ?? '';
  const largo = texto.length > LARGO_QUE_SE_CORTA || texto.split('\n').length > 2;
  return (
    <View style={estilos.mensaje}>
      <Text style={estilos.apoyo}>{deQuien}</Text>
      {texto ? (
        <Text style={estilos.texto} numberOfLines={largo && !abierto ? 2 : undefined}>
          {texto}
        </Text>
      ) : (
        <Text style={estilos.apoyo}>El mensaje no trae texto.</Text>
      )}
      {largo ? (
        <Pressable accessibilityRole="button" aria-expanded={abierto} onPress={() => setAbierto(!abierto)}>
          <Text style={estilos.enlace}>{abierto ? 'Ver menos' : 'Ver el mensaje completo'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: Spacing.two },
  encabezado: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '600', color: Panel.texto },
  renglon: {
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: Radio.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Panel.borde,
    backgroundColor: Panel.superficie,
  },
  linea: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  mensaje: { gap: Spacing.half, marginTop: Spacing.one, paddingLeft: Spacing.two, borderLeftWidth: 2, borderLeftColor: Panel.borde },
  acciones: { marginTop: Spacing.two },
  fuerte: { flexShrink: 1, fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '600', color: Panel.texto },
  texto: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
  enlace: {
    fontFamily: FuentePanel.texto,
    fontSize: TextoPanel.apoyo,
    fontWeight: '600',
    color: Panel.texto,
    textDecorationLine: 'underline',
  },
});
