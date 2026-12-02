/**
 * El Gantt mensual de una versión de la planificación (spec 055, RF-28 a RF-36, RF-69, RF-77 a RF-80).
 *
 * ── Vistas y no SVG ──
 *
 * Son celdas de texto que tienen que poder leerse, cortarse y desplazarse con la columna del ítem
 * fija; eso el panel ya lo hace con vistas. La curva S sí es SVG, porque es una gráfica de líneas.
 *
 * ── La columna del ítem fija ──
 *
 * Una obra de 24 meses no cabe a lo ancho. Los meses se desplazan dentro de su marco (spec 050,
 * cuadrícula) y la celda del ítem se queda pegada a la izquierda con `position: sticky`, para que al
 * mirar el mes 18 se siga sabiendo de qué ítem es la barra. `sticky` es de la web, donde vive el panel;
 * no está en los tipos de React Native y por eso lleva su conversión, como en `secciones-con-indice`.
 * No se usa `Tabla tipo="cuadricula"` porque no tiene columna fija ni filas de capítulo.
 *
 * ── El avance va escrito ──
 *
 * El % de cada ítem se escribe en su celda (RF-32), además de pintarse dentro de la barra; «Atrasado»
 * se escribe con una etiqueta (RF-78), y el mes en curso dice «en curso» bajo su nombre (RF-33). El
 * color nunca es la única señal.
 *
 * ── Ninguna cifra se calcula aquí ──
 *
 * Los meses de cada barra, el avance, lo programado a hoy y el atraso vienen hechos del servidor
 * (`ganttMensual`). Aquí solo se reparte el relleno de la barra entre sus meses.
 */
import { useCallback } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Estado, FuentePanel, Panel, Radio, Spacing, TextoPanel } from '@/constants/theme';
import { api } from '@/features/panel/cliente-api';
import { Aviso, Etiqueta, Seccion } from '@/features/panel/componentes';
import { useListado } from '@/features/panel/marco';
import type { GanttMensualRespuesta } from '@/features/panel/planificacion';
import { useEsAngosto } from '@/features/panel/usar-ancho';
import type { FilaDelGanttMensual } from '@/shared/rules/gantt';

import { momentoDelCalculo } from './seccion-curva-s';

/** Lo que mide la columna del ítem: en el celular, lo justo para no tapar los meses. */
const ANCHO_ITEM = { normal: 320, angosto: 150 } as const;
const ANCHO_MES = 56;
const ALTO_BARRA = 14;

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** «may 26». */
function rotuloDelMes(mes: string): string {
  return `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(2, 4)}`;
}

function porcentaje(n: number): string {
  return `${n.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`;
}

/**
 * Cuánto de la barra se rellena en cada uno de sus meses: el avance se reparte de izquierda a derecha
 * sobre la barra entera. Pasado el 100 % la barra se llena y el % escrito dice el real (RF-34).
 */
function rellenoDelMes(avance: number, mesesDeLaBarra: number, posicion: number): number {
  const llenos = (Math.min(avance, 100) / 100) * mesesDeLaBarra;
  return Math.min(Math.max(llenos - posicion, 0), 1);
}

/** `sticky` solo existe en la web; en otro lado la celda se queda donde está. La usa también el Gantt semanal. */
export const PEGADA_A_LA_IZQUIERDA = Platform.OS === 'web' ? ({ position: 'sticky', left: 0, zIndex: 1 } as object) : null;

export function GanttMensual({ planificacionId }: { planificacionId: string }) {
  const angosto = useEsAngosto();
  const anchoItem = angosto ? ANCHO_ITEM.angosto : ANCHO_ITEM.normal;
  const consulta = useListado<GanttMensualRespuesta>(useCallback(() => api.planificaciones.gantt(planificacionId).then((g) => [g]), [planificacionId]));
  const gantt = consulta.datos[0];

  if (consulta.error) return <Aviso tono="error">{consulta.error}</Aviso>;
  if (!gantt) {
    return (
      <Seccion titulo="Programa de obra (Gantt)">
        <Text style={estilos.nota}>Armando el Gantt…</Text>
      </Seccion>
    );
  }

  const { meses, mesActual, capitulos, rubros } = gantt;
  const hayFilas = capitulos.some((c) => c.filas.length > 0) || rubros.length > 0;

  return (
    <Seccion titulo="Programa de obra (Gantt)">
      <View style={estilos.columna}>
        {meses.length === 0 ? (
          // Un borrador recién creado todavía no tiene mes de inicio en ningún ítem: no hay barras que dibujar.
          <Aviso tono="info">
            {hayFilas
              ? 'Esta versión todavía no tiene meses programados: el Gantt aparece cuando sus ítems tengan mes de inicio y duración.'
              : 'Esta versión no tiene ítems ni rubros.'}
          </Aviso>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator style={estilos.marco} contentContainerStyle={estilos.contenido}>
            <View>
              <View style={[estilos.fila, estilos.cabecera]}>
                <View style={[estilos.celdaItem, { width: anchoItem }, estilos.fondoCabecera, PEGADA_A_LA_IZQUIERDA]}>
                  <Text style={estilos.titulo}>Ítem</Text>
                </View>
                {meses.map((m) => (
                  <View key={m} style={[estilos.celdaMes, m === mesActual && estilos.mesActualCabecera]}>
                    <Text style={[estilos.titulo, m === mesActual && estilos.textoMesActual]}>{rotuloDelMes(m)}</Text>
                    {m === mesActual ? <Text style={estilos.enCurso}>en curso</Text> : null}
                  </View>
                ))}
              </View>

              {capitulos.map((c, i) => (
                <View key={`${i}-${c.nombre}`}>
                  <View style={[estilos.fila, estilos.filaCapitulo]}>
                    <View style={[estilos.celdaItem, { width: anchoItem }, estilos.fondoCapitulo, PEGADA_A_LA_IZQUIERDA]}>
                      <Text style={estilos.capitulo} numberOfLines={2}>{c.nombre}</Text>
                    </View>
                    {meses.map((m) => (
                      <View key={m} style={[estilos.celdaMes, m === mesActual && estilos.mesActualFila]} />
                    ))}
                  </View>
                  {c.filas.map((f, j) => (
                    <FilaDeItem key={`${j}-${f.llave}`} fila={f} meses={meses} mesActual={mesActual} anchoItem={anchoItem} />
                  ))}
                </View>
              ))}

              {rubros.length > 0 ? (
                <View>
                  <View style={[estilos.fila, estilos.filaCapitulo]}>
                    <View style={[estilos.celdaItem, { width: anchoItem }, estilos.fondoCapitulo, PEGADA_A_LA_IZQUIERDA]}>
                      <Text style={estilos.capitulo}>Rubros</Text>
                    </View>
                    {meses.map((m) => (
                      <View key={m} style={[estilos.celdaMes, m === mesActual && estilos.mesActualFila]} />
                    ))}
                  </View>
                  {rubros.map((r, k) => (
                    <View key={`${k}-${r.nombre}`} style={estilos.fila}>
                      <View style={[estilos.celdaItem, { width: anchoItem }, estilos.fondoFila, PEGADA_A_LA_IZQUIERDA]}>
                        <Text style={estilos.descripcion} numberOfLines={2}>{r.nombre}</Text>
                        {/* RF-79, RF-80: un rubro no tiene avance; sin mes de inicio, tampoco barra. */}
                        {r.sinMeses ? <Etiqueta tono="neutro">Sin meses</Etiqueta> : <Text style={estilos.apoyo}>Sin avance: es un rubro</Text>}
                      </View>
                      {meses.map((m) => (
                        <View key={m} style={[estilos.celdaMes, m === mesActual && estilos.mesActualFila]}>
                          {r.meses.includes(m) ? <View style={estilos.barra} /> : null}
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </ScrollView>
        )}
        {meses.length > 0 ? (
          <Text style={estilos.nota}>
            El avance de cada ítem es lo ejecutado hasta hoy sobre su medida en esta versión. «Atrasado» quiere decir que va 5 puntos
            o más por debajo de lo que tenía programado a hoy.
          </Text>
        ) : null}
        <Text style={estilos.nota}>{`Calculado ${momentoDelCalculo(gantt.calculadoEn)}.`}</Text>
      </View>
    </Seccion>
  );
}

function FilaDeItem({ fila, meses, mesActual, anchoItem }: { fila: FilaDelGanttMensual; meses: string[]; mesActual: string; anchoItem: number }) {
  const primero = fila.meses.length > 0 ? meses.indexOf(fila.meses[0]) : -1;
  const relleno = fila.atrasado ? estilos.rellenoAtrasado : estilos.relleno;
  return (
    <View style={estilos.fila}>
      <View style={[estilos.celdaItem, { width: anchoItem }, estilos.fondoFila, PEGADA_A_LA_IZQUIERDA]}>
        <Text style={estilos.descripcion} numberOfLines={2}>
          <Text style={estilos.numero}>{fila.item} </Text>
          {fila.descripcion}
        </Text>
        <View style={estilos.estadoDelItem}>
          {/* RF-32, RF-34: el % escrito, el real aunque pase de 100. */}
          <Text style={estilos.apoyo}>
            {fila.avance === null
              ? 'Sin medida: no se calcula el avance'
              : `Avance ${porcentaje(fila.avance)}${fila.programadoAHoy === null ? '' : ` · programado a hoy ${porcentaje(fila.programadoAHoy)}`}`}
          </Text>
          {fila.atrasado ? <Etiqueta tono="atencion">Atrasado</Etiqueta> : null}
        </View>
      </View>
      {meses.map((m) => {
        const enLaBarra = fila.meses.includes(m);
        const parte = enLaBarra && fila.avance !== null ? rellenoDelMes(fila.avance, fila.meses.length, meses.indexOf(m) - primero) : 0;
        return (
          <View key={m} style={[estilos.celdaMes, m === mesActual && estilos.mesActualFila]}>
            {enLaBarra ? (
              <View style={estilos.barra}>
                {parte > 0 ? <View style={[relleno, { width: `${parte * 100}%` }]} /> : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: Spacing.two },
  marco: { borderWidth: 1, borderColor: Panel.borde, borderRadius: Radio.sm, backgroundColor: Panel.superficie },
  contenido: { flexGrow: 1 },
  fila: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, borderBottomColor: Panel.bordeSuave },
  cabecera: { backgroundColor: Panel.fondoCabecera },
  filaCapitulo: { backgroundColor: Panel.fondoCabecera },
  celdaItem: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    gap: Spacing.half,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: Panel.borde,
  },
  // La celda pegada necesita fondo propio: sin él, las barras que pasan por debajo se verían a través.
  fondoCabecera: { backgroundColor: Panel.fondoCabecera },
  fondoCapitulo: { backgroundColor: Panel.fondoCabecera },
  fondoFila: { backgroundColor: Panel.superficie },
  celdaMes: { width: ANCHO_MES, justifyContent: 'center', alignItems: 'stretch', paddingVertical: Spacing.one },
  // RF-33: el mes en curso se rellena solo en la cabecera, donde además dice «en curso». En las filas
  // lo marcan dos rayas: un relleno azul debajo dejaba casi sin ver la barra gris de ese mes.
  mesActualCabecera: { backgroundColor: Estado.infoFondo },
  mesActualFila: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: Estado.info },
  titulo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.micro, fontWeight: '700', color: Panel.textoApoyo, textAlign: 'center' },
  textoMesActual: { color: Estado.info },
  enCurso: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.micro, color: Estado.info, textAlign: 'center' },
  capitulo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, fontWeight: '700', color: Panel.texto },
  descripcion: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.texto },
  numero: { fontWeight: '700' },
  estadoDelItem: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.one },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.micro, color: Panel.textoApoyo },
  // La barra ocupa la celda entera de borde a borde: los meses seguidos se leen como una sola barra.
  barra: { height: ALTO_BARRA, backgroundColor: Panel.borde, flexDirection: 'row' },
  relleno: { height: ALTO_BARRA, backgroundColor: Estado.info },
  rellenoAtrasado: { height: ALTO_BARRA, backgroundColor: Estado.atencion },
  nota: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
