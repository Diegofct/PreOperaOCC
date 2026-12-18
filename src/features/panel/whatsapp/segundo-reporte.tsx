/**
 * Un segundo reporte del mismo día, aparte de lo que ya está en la bitácora (spec 061, RF-5 a RF-7).
 *
 * ── Entero y no repartido por secciones ──
 *
 * La pregunta es una sola: ¿es de otro día, o corrige al primero? Con sus máquinas en una sección y
 * su personal en otra, nadie vería que todo vino en el mismo mensaje.
 *
 * ── Las dos fechas, juntas ──
 *
 * Casi siempre es el reporte de hoy con la fecha de ayer. La fecha escrita al lado del día de envío
 * es lo que lo delata.
 */
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Radio, Spacing, TextoPanel } from '@/constants/theme';
import { momentoEnColombia } from '@/shared/rules/bitacora-occ';
import { fechaDelCorte } from '@/shared/rules/cortes';
import { esFechaReal } from '@/shared/rules/jornada';
import type { RenglonDelDiaSinConfirmar } from '@/shared/rules/por-confirmar';
import type { SegundoDelDia } from '@/shared/rules/segundo-reporte';

import { MensajeDeWhatsapp, RenglonesPorConfirmar, type LecturaDeRenglon } from './renglon-por-confirmar';

export function SegundoReporte({
  segundo,
  renglones,
  fecha,
  leer,
  titulo,
  decisiones,
}: {
  segundo: SegundoDelDia;
  renglones: readonly RenglonDelDiaSinConfirmar[];
  /** El día de la bitácora. */
  fecha: string;
  leer: (renglon: RenglonDelDiaSinConfirmar) => LecturaDeRenglon;
  /** En el anexo, donde llega junto a otros reportes y la sección no dice qué es. */
  titulo?: string;
  /** Los botones para decidir; sin esto solo se lee: el día está cerrado, o esa persona no lo lleva. */
  decisiones?: ReactNode;
}) {
  const { fechaEscrita } = segundo;
  const escrita = !fechaEscrita ? 'no trae' : esFechaReal(fechaEscrita) ? fechaDelCorte(fechaEscrita) : fechaEscrita;
  return (
    <View style={estilos.marco}>
      {titulo ? <Text style={estilos.fuerte}>{titulo}</Text> : null}
      <View style={estilos.fechas}>
        <Dato titulo="Fecha escrita en el reporte" valor={escrita} />
        <Dato titulo="Enviado" valor={momentoEnColombia(Date.parse(segundo.enviadoEn))} />
      </View>
      {decisiones}
      <MensajeDeWhatsapp deQuien={segundo.reportadoPor} texto={renglones[0]?.texto ?? null} />
      <RenglonesPorConfirmar deUnReporte renglones={renglones} fecha={fecha} leer={leer} />
    </View>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <View>
      <Text style={estilos.apoyo}>{titulo}</Text>
      <Text style={estilos.fuerte}>{valor}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  marco: {
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radio.sm,
    borderWidth: 1,
    borderColor: Panel.borde,
  },
  fechas: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four },
  fuerte: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '600', color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
