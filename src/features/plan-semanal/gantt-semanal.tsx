/**
 * El Gantt de un plan semanal, día por día (spec 055, RF-43 a RF-46, RF-49, RF-83 a RF-86, RF-89,
 * RF-90).
 *
 * ── Una celda por día, con lo programado y lo ejecutado ──
 *
 * El lookahead de Last Planner no es una barra: es qué se prometió cada día y qué se hizo. Cada celda
 * lleva la cantidad del plan y, si el día ya pasó o es hoy, lo que dicen los partes. Las marcas van
 * escritas: «No se trabaja», «Fuera del plan», «No cumplida», «No se mide». El color acompaña, nunca
 * va solo.
 *
 * ── Lo que no se decide aquí ──
 *
 * Qué día es «no cumplido», qué es «fuera del plan», qué actividades comparten ítem y el % de
 * cumplimiento vienen hechos del servidor (`ganttDelPlan`, `cumplimientoDelPlan`). Lo que es de la
 * semana y no del plan —«sin plan», «sin aprobar», la fecha de aprobación tardía, elegir entre las
 * cinco semanas y un plan— lo pone quien lo monta (`pantalla-plan-semanal.tsx`).
 *
 * ── La columna de la actividad fija ──
 *
 * Igual que el Gantt mensual: los días se desplazan dentro de su marco y la actividad se queda pegada
 * a la izquierda con `position: sticky`.
 */
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Estado, FuentePanel, Panel, Radio, Spacing, TextoPanel } from '@/constants/theme';
import { Etiqueta } from '@/features/panel/componentes';
import { useEsAngosto } from '@/features/panel/usar-ancho';
import { PEGADA_A_LA_IZQUIERDA } from '@/features/planificacion/gantt-mensual';
import type { CeldaDelGanttSemanal, FilaDelGanttSemanal, SemanaDelGantt } from '@/shared/rules/gantt';

const ANCHO_ACTIVIDAD = { normal: 300, angosto: 150 } as const;
const ANCHO_DIA = 104;

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** «lun 23 nov». */
function rotuloDelDia(fecha: string): string {
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  return `${DIAS[dia]} ${Number(fecha.slice(8, 10))} ${MESES[Number(fecha.slice(5, 7)) - 1]}`;
}

function cantidad(n: number): string {
  return n.toLocaleString('es-CO', { maximumFractionDigits: 3 });
}

/** RF-46, RF-49: «Cumplimiento de la semana: 70 % (7 de 10 actividades)». */
export function textoDelCumplimiento(c: NonNullable<SemanaDelGantt['cumplimiento']>): string {
  return `Cumplimiento de la semana: ${c.porcentaje} % (${c.cumplidas} de ${c.total} ${c.total === 1 ? 'actividad cumplida' : 'actividades cumplidas'})`;
}

export function GanttDeLaSemana({ semana }: { semana: SemanaDelGantt }) {
  const angosto = useEsAngosto();
  const anchoActividad = angosto ? ANCHO_ACTIVIDAD.angosto : ANCHO_ACTIVIDAD.normal;
  const { gantt, cumplimiento } = semana;
  if (!gantt) return null;

  return (
    <View style={estilos.columna}>
      {cumplimiento ? (
        <View style={estilos.cumplimiento}>
          <Text style={estilos.textoCumplimiento}>{textoDelCumplimiento(cumplimiento)}</Text>
        </View>
      ) : null}

      {gantt.filas.length === 0 ? (
        <Text style={estilos.nota}>Este plan no tiene actividades.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator style={estilos.marco} contentContainerStyle={estilos.contenido}>
          <View>
            <View style={[estilos.fila, estilos.cabecera]}>
              <View style={[estilos.celdaActividad, { width: anchoActividad }, estilos.fondoCabecera, PEGADA_A_LA_IZQUIERDA]}>
                <Text style={estilos.titulo}>Actividad</Text>
              </View>
              {gantt.dias.map((d) => (
                <View key={d.fecha} style={estilos.celdaDia}>
                  <Text style={estilos.titulo}>{rotuloDelDia(d.fecha)}</Text>
                </View>
              ))}
            </View>
            {gantt.filas.map((f, i) => (
              <FilaDeActividad key={i} fila={f} anchoActividad={anchoActividad} />
            ))}
          </View>
        </ScrollView>
      )}

      <Text style={estilos.nota}>
        En cada día, «Prog.» es lo que el plan programó y «Ejec.» lo que registran los partes de obra. Un día pasado con menos
        ejecutado que programado queda «No cumplida».
      </Text>
    </View>
  );
}

function FilaDeActividad({ fila, anchoActividad }: { fila: FilaDelGanttSemanal; anchoActividad: number }) {
  const { actividad } = fila;
  const unidad = actividad.unidad ? ` ${actividad.unidad}` : '';
  return (
    <View style={estilos.fila}>
      <View style={[estilos.celdaActividad, { width: anchoActividad }, estilos.fondoFila, PEGADA_A_LA_IZQUIERDA]}>
        <Text style={estilos.frente} numberOfLines={1}>{actividad.frenteDeTrabajo}</Text>
        <Text style={estilos.descripcion} numberOfLines={2}>
          {actividad.item ? <Text style={estilos.numero}>{actividad.item} </Text> : null}
          {actividad.descripcion}
        </Text>
        {actividad.metaSemana !== null ? <Text style={estilos.apoyo}>{`Meta de la semana: ${cantidad(actividad.metaSemana)}${unidad}`}</Text> : null}
        {/* RF-45: sin ítem no hay con qué medirla en el parte. */}
        {fila.noSeMide ? <Etiqueta tono="neutro">No se mide</Etiqueta> : null}
        {/* RF-90: lo ejecutado es del ítem, no de este frente. */}
        {fila.compartido ? <Text style={estilos.apoyo}>Lo ejecutado es del ítem entre todos sus frentes.</Text> : null}
      </View>
      {fila.celdas.map((c) => (
        <CeldaDelDia key={c.fecha} celda={c} />
      ))}
    </View>
  );
}

/** RF-43, RF-44, RF-84 a RF-86: una celda, con sus marcas escritas. */
function CeldaDelDia({ celda }: { celda: CeldaDelGanttSemanal }) {
  if (celda.noSeTrabaja) {
    return (
      <View style={[estilos.celdaDia, estilos.diaSinTrabajo]}>
        <Text style={estilos.apoyo}>No se trabaja</Text>
      </View>
    );
  }
  return (
    <View style={[estilos.celdaDia, celda.noCumplida && estilos.diaNoCumplido]}>
      {celda.programado !== null ? <Text style={estilos.cifra}>{`Prog. ${cantidad(celda.programado)}`}</Text> : null}
      {celda.ejecutado !== null ? <Text style={estilos.cifra}>{`Ejec. ${cantidad(celda.ejecutado)}`}</Text> : null}
      {celda.noCumplida ? <Etiqueta tono="malo">No cumplida</Etiqueta> : null}
      {celda.fueraDelPlan ? <Etiqueta tono="atencion">Fuera del plan</Etiqueta> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: Spacing.two },
  cumplimiento: { alignSelf: 'flex-start', paddingVertical: Spacing.one, paddingHorizontal: Spacing.two, borderRadius: Radio.sm, backgroundColor: Estado.infoFondo },
  textoCumplimiento: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '700', color: Estado.info },
  marco: { borderWidth: 1, borderColor: Panel.borde, borderRadius: Radio.sm, backgroundColor: Panel.superficie },
  contenido: { flexGrow: 1 },
  fila: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, borderBottomColor: Panel.bordeSuave },
  cabecera: { backgroundColor: Panel.fondoCabecera },
  celdaActividad: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    gap: Spacing.half,
    justifyContent: 'center',
    alignItems: 'flex-start',
    borderRightWidth: 1,
    borderRightColor: Panel.borde,
  },
  // La celda pegada necesita fondo propio: sin él, las celdas que pasan por debajo se verían a través.
  fondoCabecera: { backgroundColor: Panel.fondoCabecera },
  fondoFila: { backgroundColor: Panel.superficie },
  celdaDia: {
    width: ANCHO_DIA,
    padding: Spacing.one,
    gap: Spacing.half,
    justifyContent: 'center',
    alignItems: 'flex-start',
    borderRightWidth: 1,
    borderRightColor: Panel.bordeSuave,
  },
  diaSinTrabajo: { backgroundColor: Panel.fondoAlterno },
  diaNoCumplido: { backgroundColor: Estado.noConformeFondo },
  titulo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.micro, fontWeight: '700', color: Panel.textoApoyo },
  frente: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.micro, color: Panel.textoApoyo },
  descripcion: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.texto },
  numero: { fontWeight: '700' },
  cifra: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.texto, fontVariant: ['tabular-nums'] },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.micro, color: Panel.textoApoyo },
  nota: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
