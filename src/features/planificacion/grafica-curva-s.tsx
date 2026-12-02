/**
 * La gráfica de la curva S (spec 055, RF-9, RF-10, RF-12, RF-13, RF-24, RF-57, RF-76, RF-92).
 *
 * ── Por qué SVG a mano y no una librería de gráficas ──
 *
 * Son tres líneas sobre un eje de tiempo. `react-native-svg` ya está en el proyecto y dibuja igual en el
 * navegador; una librería de gráficas sería una dependencia nueva para esto (constitución, principio 8).
 * El patrón es el de la curva granulométrica del laboratorio (`laboratorio/curva-granulometrica.tsx`).
 *
 * ── Cómo se lee ──
 *
 * El eje horizontal son los periodos de la curva (meses o semanas) y cada punto cae al final de su
 * periodo, con lo acumulado hasta ese día; todas las líneas salen de cero al empezar el primero. Lo
 * ejecutado del periodo en curso se dibuja en la raya de «Hoy», no al final del periodo: es lo que va
 * hasta hoy, y ponerlo al final del mes lo haría parecer más atrasado de lo que va.
 *
 * ── El color nunca es la única señal ──
 *
 * La línea programada es continua y sin marcas; la línea base, a rayas; lo ejecutado lleva un punto en
 * cada periodo. Se distinguen también en blanco y negro, y la leyenda lo dice (RF-24).
 *
 * ── El detalle de un punto (RF-92) ──
 *
 * Encima del dibujo hay una franja transparente por periodo, hecha con `Pressable`: pasar el ratón
 * (`onHoverIn`) o tocarla (`onPress`) muestra el periodo, lo programado de cada línea y lo ejecutado.
 * No se escuchan los nodos del SVG porque `react-native-svg` en el navegador no da el hover de forma
 * uniforme, y una franja es más fácil de acertar con el dedo que un punto de 7 px. El detalle vive
 * dentro de la gráfica y no en cada pantalla: Cumplimiento y Planificación lo muestran igual.
 *
 * ── Ninguna cifra se calcula aquí ──
 *
 * Los acumulados, el % y la diferencia vienen hechos del servidor (`curvaDeLaObra`). Aquí solo se
 * reparten en el espacio: escala, rejilla y rótulos.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Rect, Text as TextoSvg } from 'react-native-svg';

import { Estado, FuentePanel, Panel, Radio, Sombra, Spacing, TextoPanel } from '@/constants/theme';
import type { CurvaRespuesta } from '@/features/panel/planificacion';

export type UnidadDeLaCurva = 'porcentaje' | 'pesos';

const ALTO = 320;
const MARGEN = { derecha: 16, arriba: 16, abajo: 40 };
/** El margen izquierdo depende de los rótulos: los pesos son más anchos que los porcentajes. */
const IZQUIERDA: Record<UnidadDeLaCurva, number> = { porcentaje: 48, pesos: 84 };

const COLOR = {
  programado: Panel.texto,
  base: Estado.info,
  ejecutado: Estado.conforme,
  hoy: Estado.atencion,
  rejilla: Panel.bordeSuave,
  senalado: Panel.fondoHover,
  eje: Panel.borde,
  texto: Estado.na,
} as const;

/** Rayas para la línea base y para la raya de hoy: se distinguen también en blanco y negro. */
const TRAZO_BASE = '8 5';
const TRAZO_HOY = '3 3';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** El ancho de la tarjeta del detalle: a 390 px cabe con margen. */
const ANCHO_DETALLE = 220;

/** «mayo de 2026» para un mes; «semana del 27 abr al 3 may» para una semana. */
function periodoCompleto(desde: string, hasta: string, tipo: 'mes' | 'semana'): string {
  if (tipo === 'mes') return `${MESES_LARGOS[Number(desde.slice(5, 7)) - 1]} de ${desde.slice(0, 4)}`;
  const corto = (f: string) => `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1]}`;
  return `semana del ${corto(desde)} al ${corto(hasta)}`;
}

/** Una cifra del detalle: el % con dos decimales, o los pesos enteros. */
function cifraDelDetalle(v: number, unidad: UnidadDeLaCurva): string {
  return unidad === 'pesos'
    ? `$ ${Math.round(v).toLocaleString('es-CO')}`
    : `${v.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
}

/** «may 26» para un mes; «27 abr» para una semana (su lunes). */
function rotuloDelPeriodo(periodo: string, tipo: 'mes' | 'semana'): string {
  const [anio, mes, dia] = periodo.split('-');
  const nombre = MESES[Number(mes) - 1];
  return tipo === 'mes' ? `${nombre} ${anio.slice(2)}` : `${Number(dia)} ${nombre}`;
}

/** Días entre dos fechas `YYYY-MM-DD`. */
function diasEntre(desde: string, hasta: string): number {
  const fecha = (f: string) => Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1, Number(f.slice(8, 10)));
  return Math.round((fecha(hasta) - fecha(desde)) / 86_400_000);
}

/** Los pesos de un rótulo, en millones: «$ 12.345 M». */
export function pesosEnMillones(pesos: number): string {
  return `$ ${Math.round(pesos / 1_000_000).toLocaleString('es-CO')} M`;
}

/** El tope del eje vertical: 100 % (o lo que pase de ahí) en porcentaje; un número redondo en pesos. */
function topeDelEje(maximo: number, unidad: UnidadDeLaCurva): number {
  if (unidad === 'porcentaje') return Math.max(100, Math.ceil(maximo / 10) * 10);
  if (maximo <= 0) return 1;
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  const pasos = [1, 2, 2.5, 5, 10];
  return (pasos.find((p) => p * potencia >= maximo) ?? 10) * potencia;
}

type ValorLeido = { porcentaje: number; pesos?: number } | null | undefined;

export function GraficaCurvaS({ curva, unidad, alto = ALTO }: {
  curva: CurvaRespuesta;
  unidad: UnidadDeLaCurva;
  alto?: number;
}) {
  const [ancho, setAncho] = useState(0);
  // RF-92: el periodo señalado, con el ratón encima o tocado.
  const [elegido, setElegido] = useState<number | null>(null);
  const alMedir = (e: LayoutChangeEvent) => setAncho(Math.round(e.nativeEvent.layout.width));

  // RF-57: sin planificación vigente no hay curva a medias, se dice qué falta.
  if (curva.sinPlanificacion) {
    return (
      <View style={[estilos.vacio, { height: alto }]}>
        <Text style={estilos.vacioTitulo}>La curva S aparece cuando la obra tenga una planificación aprobada.</Text>
        <Text style={estilos.vacioDetalle}>Primero hay que aprobar una planificación en Planificación.</Text>
      </View>
    );
  }

  const { puntos, hoy, tipo } = curva;
  const conBase = 'mismaLinea' in curva && !curva.mismaLinea;
  const mismaLinea = 'mismaLinea' in curva && curva.mismaLinea;
  const leer = (v: ValorLeido): number | null => (v ? (unidad === 'pesos' ? (v.pesos ?? null) : v.porcentaje) : null);

  const izquierda = IZQUIERDA[unidad];
  const w = Math.max(ancho - izquierda - MARGEN.derecha, 0);
  const h = alto - MARGEN.arriba - MARGEN.abajo;
  const n = Math.max(puntos.length, 1);

  // Dónde cae hoy dentro de su periodo: los días que van sobre los que tiene (RF-13).
  const indiceDeHoy = puntos.findIndex((p) => p.periodo <= hoy.fecha && hoy.fecha <= p.hasta);
  const tHoy =
    indiceDeHoy < 0
      ? null
      : indiceDeHoy + (diasEntre(puntos[indiceDeHoy].periodo, hoy.fecha) + 1) / (diasEntre(puntos[indiceDeHoy].periodo, puntos[indiceDeHoy].hasta) + 1);

  const valores = puntos.flatMap((p) => [leer(p.programado), leer('base' in p ? p.base : null), leer(p.ejecutado)]).filter((v): v is number => v !== null);
  const tope = topeDelEje(Math.max(0, ...valores), unidad);
  const x = (t: number) => izquierda + (t / n) * w;
  const y = (v: number) => MARGEN.arriba + (1 - Math.min(Math.max(v, 0), tope) / tope) * h;

  const linea = (sacar: (p: (typeof puntos)[number], i: number) => { t: number; v: number } | null) =>
    [{ t: 0, v: 0 }, ...puntos.flatMap((p, i) => sacar(p, i) ?? [])].map(({ t, v }) => `${x(t)},${y(v)}`).join(' ');
  const programado = linea((p, i) => ({ t: i + 1, v: leer(p.programado) ?? 0 }));
  const base = conBase ? linea((p, i) => ('base' in p && p.base ? { t: i + 1, v: leer(p.base) ?? 0 } : null)) : '';
  /** Dónde cae lo ejecutado de un periodo: al final, o en la raya de hoy si es el periodo en curso. */
  const tEjecutado = (i: number) => (i === indiceDeHoy && tHoy !== null ? tHoy : i + 1);
  const puntosEjecutados = puntos.flatMap((p, i) => {
    const v = leer(p.ejecutado);
    if (v === null) return [];
    return [{ t: tEjecutado(i), v }];
  });

  // La tarjeta del detalle va a la derecha del periodo; si no cabe, a la izquierda.
  const posicionDelDetalle = (i: number) => {
    const derecha = x(i + 1) + Spacing.two;
    return derecha + ANCHO_DETALLE <= ancho ? derecha : Math.max(x(i) - ANCHO_DETALLE - Spacing.two, 0);
  };
  const ejecutado = [{ t: 0, v: 0 }, ...puntosEjecutados].map(({ t, v }) => `${x(t)},${y(v)}`).join(' ');

  // Unos ocho rótulos en el eje horizontal, sin amontonarse en una curva semanal de dos años.
  const cada = Math.max(1, Math.ceil(n / 8));
  const divisiones = [0, 0.25, 0.5, 0.75, 1].map((f) => f * tope);
  const rotuloVertical = (v: number) => (unidad === 'pesos' ? pesosEnMillones(v) : `${Math.round(v)} %`);

  const descripcion =
    `Curva S de la obra, ${tipo === 'mes' ? 'por mes' : 'por semana'}. ` +
    `A hoy, programado ${hoy.programado.porcentaje.toLocaleString('es-CO')} % y ejecutado ${hoy.ejecutado.porcentaje.toLocaleString('es-CO')} %.`;

  return (
    <View onLayout={alMedir} style={estilos.contenedor}>
      {ancho === 0 ? (
        <View style={{ height: alto }} />
      ) : (
        <View>
          {/* La fuente va en el grupo: el texto de un SVG no hereda la del panel y saldría con serifa. */}
          <Svg width={ancho} height={alto} accessibilityLabel={descripcion}>
            <G fontFamily={FuentePanel.texto}>
              {elegido !== null ? (
                <Rect x={x(elegido)} y={MARGEN.arriba} width={x(elegido + 1) - x(elegido)} height={h} fill={COLOR.senalado} />
              ) : null}
              <Rect x={izquierda} y={MARGEN.arriba} width={w} height={h} fill="none" stroke={COLOR.eje} />
              {divisiones.slice(1, -1).map((v) => (
                <Line key={`h${v}`} x1={izquierda} x2={izquierda + w} y1={y(v)} y2={y(v)} stroke={COLOR.rejilla} />
              ))}
              {divisiones.map((v) => (
                <TextoSvg key={`ty${v}`} x={izquierda - 6} y={y(v) + 4} fontSize={TextoPanel.micro} fill={COLOR.texto} textAnchor="end">
                  {rotuloVertical(v)}
                </TextoSvg>
              ))}
              {puntos.map((p, i) =>
                i % cada === 0 ? (
                  <G key={`tx${p.periodo}`}>
                    <Line x1={x(i)} x2={x(i)} y1={MARGEN.arriba + h} y2={MARGEN.arriba + h + 4} stroke={COLOR.eje} />
                    <TextoSvg x={x(i)} y={MARGEN.arriba + h + 18} fontSize={TextoPanel.micro} fill={COLOR.texto} textAnchor="start">
                      {rotuloDelPeriodo(p.periodo, tipo)}
                    </TextoSvg>
                  </G>
                ) : null,
              )}

              {tHoy !== null ? (
                <G>
                  <Line x1={x(tHoy)} x2={x(tHoy)} y1={MARGEN.arriba} y2={MARGEN.arriba + h} stroke={COLOR.hoy} strokeWidth={1.5} strokeDasharray={TRAZO_HOY} />
                  <TextoSvg x={x(tHoy) + 4} y={MARGEN.arriba + 12} fontSize={TextoPanel.micro} fill={COLOR.hoy}>
                    Hoy
                  </TextoSvg>
                </G>
              ) : null}

              {conBase ? <Polyline points={base} fill="none" stroke={COLOR.base} strokeWidth={2} strokeDasharray={TRAZO_BASE} /> : null}
              <Polyline points={programado} fill="none" stroke={COLOR.programado} strokeWidth={2.5} />
              <Polyline points={ejecutado} fill="none" stroke={COLOR.ejecutado} strokeWidth={2.5} />
              {puntosEjecutados.map(({ t, v }) => (
                <Circle key={`e${t}`} cx={x(t)} cy={y(v)} r={3.5} fill={COLOR.ejecutado} />
              ))}
              {elegido !== null ? (
                <MarcasDelPunto punto={puntos[elegido]} t={elegido + 1} tEjecutado={tEjecutado(elegido)} x={x} y={y} leer={leer} />
              ) : null}
            </G>
          </Svg>

          {/* RF-92: una franja por periodo, la misma para el ratón y para el dedo. */}
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            {puntos.map((p, i) => (
              <Pressable
                key={`f${p.periodo}`}
                onHoverIn={() => setElegido(i)}
                onHoverOut={() => setElegido((actual) => (actual === i ? null : actual))}
                onPress={() => setElegido(i)}
                accessibilityRole="button"
                accessibilityLabel={`Ver el detalle de ${periodoCompleto(p.periodo, p.hasta, tipo)}`}
                style={[estilos.franja, { left: x(i), top: MARGEN.arriba, width: x(i + 1) - x(i), height: h }]}
              />
            ))}
            {elegido !== null ? (
              <DetalleDeUnPunto
                punto={puntos[elegido]}
                tipo={tipo}
                unidad={unidad}
                conBase={conBase}
                esHoy={elegido === indiceDeHoy}
                leer={leer}
                left={posicionDelDetalle(elegido)}
              />
            ) : null}
          </View>
        </View>
      )}

      <View style={[estilos.leyenda, { paddingLeft: izquierda }]}>
        <ElementoDeLeyenda etiqueta={mismaLinea ? 'Programado (la línea base es la misma versión)' : 'Programado'}>
          <Line x1={0} x2={24} y1={8} y2={8} stroke={COLOR.programado} strokeWidth={2.5} />
        </ElementoDeLeyenda>
        {conBase ? (
          <ElementoDeLeyenda etiqueta="Línea base (primera versión aprobada)">
            <Line x1={0} x2={24} y1={8} y2={8} stroke={COLOR.base} strokeWidth={2} strokeDasharray={TRAZO_BASE} />
          </ElementoDeLeyenda>
        ) : null}
        <ElementoDeLeyenda etiqueta="Ejecutado">
          <Line x1={0} x2={24} y1={8} y2={8} stroke={COLOR.ejecutado} strokeWidth={2.5} />
          <Circle cx={12} cy={8} r={3.5} fill={COLOR.ejecutado} />
        </ElementoDeLeyenda>
        {tHoy !== null ? (
          <ElementoDeLeyenda etiqueta="Hoy">
            <Line x1={12} x2={12} y1={0} y2={16} stroke={COLOR.hoy} strokeWidth={1.5} strokeDasharray={TRAZO_HOY} />
          </ElementoDeLeyenda>
        ) : null}
      </View>
    </View>
  );
}

type PuntoDibujado = Extract<CurvaRespuesta, { sinPlanificacion: false }>['puntos'][number];
type Lector = (v: ValorLeido) => number | null;

/** Los puntos del periodo señalado, más grandes y con borde, sobre cada línea. */
function MarcasDelPunto({ punto, t, tEjecutado, x, y, leer }: {
  punto: PuntoDibujado;
  t: number;
  tEjecutado: number;
  x: (t: number) => number;
  y: (v: number) => number;
  leer: Lector;
}) {
  const programado = leer(punto.programado);
  const base = leer('base' in punto ? punto.base : null);
  const ejecutado = leer(punto.ejecutado);
  return (
    <G>
      {base !== null ? <Circle cx={x(t)} cy={y(base)} r={5} fill={Panel.superficie} stroke={COLOR.base} strokeWidth={2} /> : null}
      {programado !== null ? <Circle cx={x(t)} cy={y(programado)} r={5} fill={Panel.superficie} stroke={COLOR.programado} strokeWidth={2} /> : null}
      {ejecutado !== null ? <Circle cx={x(tEjecutado)} cy={y(ejecutado)} r={5.5} fill={COLOR.ejecutado} stroke={Panel.superficie} strokeWidth={2} /> : null}
    </G>
  );
}

/** RF-92: la tarjeta con el periodo, lo programado de cada línea y lo ejecutado. */
function DetalleDeUnPunto({ punto, tipo, unidad, conBase, esHoy, leer, left }: {
  punto: PuntoDibujado;
  tipo: 'mes' | 'semana';
  unidad: UnidadDeLaCurva;
  conBase: boolean;
  esHoy: boolean;
  leer: Lector;
  left: number;
}) {
  const programado = leer(punto.programado);
  const base = leer('base' in punto ? punto.base : null);
  const ejecutado = leer(punto.ejecutado);
  const titulo = periodoCompleto(punto.periodo, punto.hasta, tipo);
  const cierre = tipo === 'mes' ? 'del mes' : 'de la semana';
  return (
    <View style={[estilos.detalle, { left }]} pointerEvents="none" accessibilityLiveRegion="polite">
      <Text style={estilos.detalleTitulo}>{titulo.charAt(0).toUpperCase() + titulo.slice(1)}</Text>
      {/* En el periodo en curso lo programado es al cierre y lo ejecutado va hasta hoy: se dice. */}
      <Text style={estilos.detalleNota}>
        {esHoy ? `Programado al cierre ${cierre}; ejecutado hasta hoy` : `Acumulado al cierre ${cierre}`}
      </Text>
      <FilaDelDetalle etiqueta="Programado" valor={programado === null ? '—' : cifraDelDetalle(programado, unidad)}>
        <Line x1={0} x2={24} y1={8} y2={8} stroke={COLOR.programado} strokeWidth={2.5} />
      </FilaDelDetalle>
      {conBase ? (
        <FilaDelDetalle etiqueta="Línea base" valor={base === null ? '—' : cifraDelDetalle(base, unidad)}>
          <Line x1={0} x2={24} y1={8} y2={8} stroke={COLOR.base} strokeWidth={2} strokeDasharray={TRAZO_BASE} />
        </FilaDelDetalle>
      ) : null}
      <FilaDelDetalle etiqueta={esHoy ? 'Ejecutado a hoy' : 'Ejecutado'} valor={ejecutado === null ? 'Aún no llega' : cifraDelDetalle(ejecutado, unidad)}>
        <Line x1={0} x2={24} y1={8} y2={8} stroke={COLOR.ejecutado} strokeWidth={2.5} />
        <Circle cx={12} cy={8} r={3.5} fill={COLOR.ejecutado} />
      </FilaDelDetalle>
    </View>
  );
}

function FilaDelDetalle({ etiqueta, valor, children }: { etiqueta: string; valor: string; children: ReactNode }) {
  return (
    <View style={estilos.detalleFila}>
      <Svg width={24} height={16}>
        {children}
      </Svg>
      <Text style={estilos.detalleEtiqueta}>{etiqueta}</Text>
      <Text style={estilos.detalleValor}>{valor}</Text>
    </View>
  );
}

function ElementoDeLeyenda({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <View style={estilos.elemento}>
      <Svg width={24} height={16}>
        {children}
      </Svg>
      <Text style={estilos.etiqueta}>{etiqueta}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { width: '100%' },
  vacio: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Panel.borde,
    borderStyle: 'dashed',
    padding: Spacing.three,
    gap: Spacing.one,
  },
  vacioTitulo: {
    fontFamily: FuentePanel.texto,
    fontSize: TextoPanel.cuerpo,
    color: Estado.na,
    fontWeight: '600',
    textAlign: 'center',
  },
  vacioDetalle: {
    fontFamily: FuentePanel.texto,
    fontSize: TextoPanel.apoyo,
    color: Estado.na,
    textAlign: 'center',
  },
  leyenda: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    paddingTop: Spacing.one,
  },
  elemento: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  etiqueta: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Estado.na },
  franja: { position: 'absolute' },
  detalle: {
    position: 'absolute',
    top: MARGEN.arriba + Spacing.two,
    width: ANCHO_DETALLE,
    padding: Spacing.two,
    gap: Spacing.one,
    backgroundColor: Panel.superficie,
    borderRadius: Radio.sm,
    boxShadow: Sombra.flotante,
  },
  detalleTitulo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '600', color: Panel.texto },
  detalleNota: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.micro, color: Panel.textoApoyo },
  detalleFila: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  detalleEtiqueta: { flex: 1, fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
  detalleValor: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, fontWeight: '600', color: Panel.texto, fontVariant: ['tabular-nums'] },
});
