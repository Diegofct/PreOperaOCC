/**
 * Aprobadas y Pagadas de Tesorería (spec 058, RF-1 a RF-15f).
 *
 * Lo aprobado de las tres clases —compra, pago y OCC— en una sola lista, con su estado en Tesorería: lo
 * que la Auxiliar tiene que comprar y pagar, sin saltar entre tres pestañas. Antes de la 058 eran
 * «Solicitudes de pago», «Compras por pagar» (que solo veía lo ya comprado) y «OCC por viernes». Las
 * pagadas salen de Aprobadas y van a su pestaña (D14): Aprobadas es lo pendiente.
 *
 * La lista llega entera del servidor, en su orden y con el resumen de todo el grupo; aquí se filtra con
 * la misma regla pura (`pasaLosFiltrosDeAprobadas`), como la bandeja de la 037. Las cifras de arriba no
 * cambian al filtrar (RF-13). Las dos pestañas viven en un archivo porque comparten la carga, las
 * celdas y los filtros de lugar y clase; el plan las ponía en dos.
 *
 * Columnas de Aprobadas: 120 + 90 + 150 + 220 + 120 + 160 + 160 + 100 = 1 120, más 7 separaciones de 16
 * (112) y 16 a cada lado (32): 1 264. De Pagadas: 120 + 90 + 160 + 280 + 160 + 130 + 100 = 1 040, más 6
 * separaciones (96) y 32: 1 168. Las dos dentro de `MaxContentWidthPanel`.
 */
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Spacing, TextoPanel } from '@/constants/theme';
import { api } from '@/features/panel/cliente-api';
import {
  BarraDeListado,
  Boton,
  CampoDeFecha,
  Celda,
  Cifra,
  Cifras,
  Etiqueta,
  Paginacion,
  Seccion,
  Selector,
  Tabla,
  type Columna,
} from '@/features/panel/componentes';
import { CifrasDeEstado, type EstadoDeLaLista } from '@/features/panel/cifras-de-estado';
import type { RequisicionEnTesoreria, TesoreriaAprobadas } from '@/features/panel/contratos';
import { MarcoPantalla, useListado } from '@/features/panel/marco';
import { POR_PAGINA } from '@/features/panel/paginas';
import { contarPorEstado, useListadoFiltrado } from '@/features/panel/usar-listado-filtrado';
import { fechaDelCorte } from '@/shared/rules/cortes';
import { enPesos } from '@/shared/rules/pesos';
import {
  estaVencidaEnTesoreria,
  NOMBRE_DEL_ESTADO_EN_TESORERIA,
  pasaLosFiltrosDeAprobadas,
  pasaLosFiltrosDePagadas,
  type ClaseEnTesoreria,
  type EstadoEnTesoreria,
} from '@/shared/rules/tesoreria';

/** Cómo se dice cada clase en la fila y en el filtro (RF-7). */
export const NOMBRE_DE_LA_CLASE: Record<ClaseEnTesoreria, string> = { compra: 'Compra', pago: 'Pago', occ: 'OCC' };

/** Los estados de Aprobadas como cifras (RF-8, RF-14): con su símbolo, porque el color nunca va solo. */
const ESTADOS_DE_APROBADAS: EstadoDeLaLista[] = (
  [
    ['por_comprar', '○', 'atencion'],
    ['por_pagar', '$', 'atencion'],
    ['pagada_en_parte', '◐', 'atencion'],
  ] as const
).map(([valor, simbolo, tono]) => ({ valor, etiqueta: NOMBRE_DEL_ESTADO_EN_TESORERIA[valor], simbolo, tono }));

const CLASES = (Object.keys(NOMBRE_DE_LA_CLASE) as ClaseEnTesoreria[]).map((c) => ({ valor: c, etiqueta: NOMBRE_DE_LA_CLASE[c] }));

const SIN_DATOS: TesoreriaAprobadas = {
  aprobadas: [],
  pagadas: [],
  resumen: { porComprar: 0, porPagar: 0, valorPorPagar: 0, vencidas: 0 },
  hoy: '',
};

/** Lo que busca el buscador común: número, lugar, lo que se pide y a quién (RF-14). */
const textoDe = (r: RequisicionEnTesoreria) => [r.codigo, r.lugar.nombre, r.queSePide, ...r.textos];

/** Los lugares que aparecen, las empresas primero. */
function lugaresDe(filas: readonly RequisicionEnTesoreria[]) {
  return [...new Map(filas.map((r) => [r.lugar.id, r.lugar])).values()].sort((a, b) =>
    a.tipo === b.tipo ? a.nombre.localeCompare(b.nombre) : a.tipo === 'empresa' ? -1 : 1,
  );
}

/** Al volver de un detalle la pestaña se monta otra vez y se vuelve a cargar: lo pagado ya se ve. */
function useAprobadas() {
  const cargada = useListado<TesoreriaAprobadas>(useCallback(() => api.tesoreria.aprobadas().then((t) => [t]), []));
  return { ...cargada, datos: cargada.datos[0] ?? SIN_DATOS };
}

const celdaDelNumero = (r: RequisicionEnTesoreria, hoy: string, conMarcas: boolean) => (
  <View style={estilos.celdaDoble}>
    <Text style={estilos.fuerte}>{r.codigo}</Text>
    {conMarcas && estaVencidaEnTesoreria(r, hoy) ? <Etiqueta tono="malo">Vencida</Etiqueta> : null}
    {conMarcas && r.urgente ? <Etiqueta tono="malo">Urgente</Etiqueta> : null}
  </View>
);

const celdaDeLoQueSePide = (r: RequisicionEnTesoreria) => (
  <View style={estilos.celdaDoble}>
    <Text style={estilos.texto}>{r.queSePide || '—'}</Text>
  </View>
);

/** Aprobadas (RF-1 a RF-15): lo pendiente de comprar o de pagar. `alAbrir` lleva al detalle de su clase. */
export function PantallaAprobadas({ alAbrir }: { alAbrir: (r: RequisicionEnTesoreria) => void }) {
  const cargada = useAprobadas();
  const { aprobadas, resumen, hoy } = cargada.datos;
  const [lugar, setLugar] = useState<string | null>(null);
  const [clase, setClase] = useState<string | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const filtros = (conEstado: boolean) => ({
    lugar,
    clase: clase as ClaseEnTesoreria | null,
    estado: conEstado ? (estado as EstadoEnTesoreria | null) : null,
    desde: desde || null,
    hasta: hasta || null,
    // El texto lo busca el buscador común (`textoDe`).
    texto: '',
  });
  const pasa = (r: RequisicionEnTesoreria) => pasaLosFiltrosDeAprobadas(r, filtros(true));
  const hayFiltros = lugar !== null || clase !== null || estado !== null || desde !== '' || hasta !== '';
  const limpiar = () => {
    setLugar(null);
    setClase(null);
    setEstado(null);
    setDesde('');
    setHasta('');
  };
  const listado = useListadoFiltrado(aprobadas, textoDe, pasa, undefined, undefined, { hay: hayFiltros, limpiar });

  const columnas: Columna<RequisicionEnTesoreria>[] = [
    { clave: 'numero', titulo: 'Número', ancho: 120, pintar: (r) => celdaDelNumero(r, hoy, true) },
    { clave: 'clase', titulo: 'Clase', ancho: 90, pintar: (r) => <Celda>{NOMBRE_DE_LA_CLASE[r.clase]}</Celda> },
    { clave: 'lugar', titulo: 'Para', ancho: 150, pintar: (r) => <Celda>{r.lugar.nombre}</Celda> },
    { clave: 'que', titulo: 'Qué se pide o a quién', ancho: 220, pintar: celdaDeLoQueSePide },
    {
      clave: 'paraCuando',
      titulo: 'Para cuándo',
      ancho: 120,
      pintar: (r) => <Celda>{r.paraCuando ? `${r.clase === 'occ' ? 'Viernes ' : ''}${fechaDelCorte(r.paraCuando)}` : '—'}</Celda>,
    },
    {
      clave: 'valor',
      titulo: 'Valor',
      ancho: 160,
      pintar: (r) => (
        <View style={estilos.celdaDoble}>
          {/* Una SC de antes sin estimado ni compra no tiene valor: «$0» diría que es gratis. */}
          <Text style={estilos.texto}>{r.valor > 0 ? enPesos(r.valor) : 'Sin estimar'}</Text>
          {r.porPagar > 0 ? <Text style={estilos.apoyo}>{`Faltan ${enPesos(r.porPagar)}`}</Text> : null}
        </View>
      ),
    },
    {
      clave: 'estado',
      titulo: 'Estado',
      ancho: 160,
      pintar: (r) => (
        <Etiqueta tono="atencion">{`${ESTADOS_DE_APROBADAS.find((e) => e.valor === r.estado)?.simbolo ?? ''} ${NOMBRE_DEL_ESTADO_EN_TESORERIA[r.estado]}`}</Etiqueta>
      ),
    },
    {
      clave: 'abrir',
      acciones: true,
      titulo: '',
      ancho: 100,
      anchoMinimo: 100,
      pintar: (r) => <Boton titulo="Abrir" tono="secundario" onPress={() => alAbrir(r)} />,
    },
  ];

  return (
    <MarcoPantalla
      titulo="Tesorería"
      descripcion="Lo aprobado de las obras, GeoLab y OCC: lo que falta comprar y lo que falta pagar. Lo que espera aprobación se decide en «Requisiciones»."
      error={cargada.error}
      cargando={cargada.cargando}
    >
      {/* RF-13: del grupo entero, aunque se filtre. */}
      <Cifras>
        <Cifra titulo="Por comprar" valor={String(resumen.porComprar)} pie="Aprobadas sin comprar del todo" tono={resumen.porComprar > 0 ? 'atencion' : 'neutro'} />
        <Cifra
          titulo="Por pagar"
          valor={String(resumen.porPagar)}
          pie={resumen.valorPorPagar ? `Faltan ${enPesos(resumen.valorPorPagar)}` : undefined}
          tono={resumen.porPagar > 0 ? 'atencion' : 'neutro'}
        />
        <Cifra titulo="Vencidas" valor={String(resumen.vencidas)} pie="Pasó su fecha y no se ha pagado" tono={resumen.vencidas > 0 ? 'malo' : 'neutro'} />
      </Cifras>

      <Seccion titulo="Aprobadas">
        <CifrasDeEstado
          estados={ESTADOS_DE_APROBADAS}
          conteos={
            cargada.cargando
              ? null
              : contarPorEstado(aprobadas, {
                  textoDe,
                  estadoDe: (r) => r.estado,
                  busqueda: listado.busqueda,
                  pasaOtrosFiltros: (r) => pasaLosFiltrosDeAprobadas(r, filtros(false)),
                })
          }
          elegido={estado}
          alElegir={setEstado}
        />
        <BarraDeListado onLimpiar={listado.limpiar} busqueda={listado.busqueda} onBuscar={listado.buscar} total={listado.total} mostradas={listado.coincidencias}>
          <Selector
            etiqueta="Para"
            valor={lugar}
            opciones={lugaresDe(aprobadas).map((l) => ({ valor: l.id, etiqueta: l.nombre }))}
            onChange={setLugar}
            permiteVacio
            vacio="Todo el grupo"
            ancho={200}
          />
          <Selector etiqueta="Clase" valor={clase} opciones={CLASES} onChange={setClase} permiteVacio vacio="Todas" ancho={140} />
          <CampoDeFecha etiqueta="Para cuándo, desde" valor={desde} onChange={setDesde} />
          <CampoDeFecha etiqueta="Hasta" valor={hasta} onChange={setHasta} min={desde || undefined} />
        </BarraDeListado>
        <Tabla
          sinResultados={listado.sinResultados}
          columnas={columnas}
          filas={listado.pagina}
          vacio={aprobadas.length === 0 ? 'No hay nada aprobado pendiente de comprar o de pagar.' : 'Ninguna coincide con la búsqueda o los filtros.'}
        />
        <Paginacion pagina={listado.paginaActual} porPagina={POR_PAGINA} total={listado.coincidencias} onCambiar={listado.irAPagina} />
      </Seccion>
    </MarcoPantalla>
  );
}

/** Pagadas (RF-15a a RF-15e, D14): lo que ya se pagó entero, de la más reciente a la más antigua. */
export function PantallaPagadas({ alAbrir }: { alAbrir: (r: RequisicionEnTesoreria) => void }) {
  const cargada = useAprobadas();
  const { pagadas, hoy } = cargada.datos;
  const [lugar, setLugar] = useState<string | null>(null);
  const [clase, setClase] = useState<string | null>(null);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const pasa = (r: RequisicionEnTesoreria) =>
    pasaLosFiltrosDePagadas(r, { lugar, clase: clase as ClaseEnTesoreria | null, desde: desde || null, hasta: hasta || null, texto: '' });
  const hayFiltros = lugar !== null || clase !== null || desde !== '' || hasta !== '';
  const limpiar = () => {
    setLugar(null);
    setClase(null);
    setDesde('');
    setHasta('');
  };
  const listado = useListadoFiltrado(pagadas, textoDe, pasa, undefined, undefined, { hay: hayFiltros, limpiar });

  const columnas: Columna<RequisicionEnTesoreria>[] = [
    { clave: 'numero', titulo: 'Número', ancho: 120, pintar: (r) => celdaDelNumero(r, hoy, false) },
    { clave: 'clase', titulo: 'Clase', ancho: 90, pintar: (r) => <Celda>{NOMBRE_DE_LA_CLASE[r.clase]}</Celda> },
    { clave: 'lugar', titulo: 'Para', ancho: 160, pintar: (r) => <Celda>{r.lugar.nombre}</Celda> },
    { clave: 'que', titulo: 'Qué se pidió o a quién se pagó', ancho: 280, pintar: celdaDeLoQueSePide },
    { clave: 'pagado', titulo: 'Pagado', ancho: 160, pintar: (r) => <Celda>{enPesos(r.pagado)}</Celda> },
    { clave: 'ultimo', titulo: 'Último pago', ancho: 130, pintar: (r) => <Celda>{r.ultimoPago ? fechaDelCorte(r.ultimoPago) : '—'}</Celda> },
    {
      clave: 'abrir',
      acciones: true,
      titulo: '',
      ancho: 100,
      anchoMinimo: 100,
      pintar: (r) => <Boton titulo="Abrir" tono="secundario" onPress={() => alAbrir(r)} />,
    },
  ];

  return (
    <MarcoPantalla
      titulo="Tesorería"
      descripcion="Lo que ya se pagó entero. Si se anula un pago, vuelve a «Aprobadas»."
      error={cargada.error}
      cargando={cargada.cargando}
    >
      <Seccion titulo="Pagadas">
        <BarraDeListado onLimpiar={listado.limpiar} busqueda={listado.busqueda} onBuscar={listado.buscar} total={listado.total} mostradas={listado.coincidencias}>
          <Selector
            etiqueta="Para"
            valor={lugar}
            opciones={lugaresDe(pagadas).map((l) => ({ valor: l.id, etiqueta: l.nombre }))}
            onChange={setLugar}
            permiteVacio
            vacio="Todo el grupo"
            ancho={200}
          />
          <Selector etiqueta="Clase" valor={clase} opciones={CLASES} onChange={setClase} permiteVacio vacio="Todas" ancho={140} />
          <CampoDeFecha etiqueta="Último pago, desde" valor={desde} onChange={setDesde} />
          <CampoDeFecha etiqueta="Hasta" valor={hasta} onChange={setHasta} min={desde || undefined} />
        </BarraDeListado>
        <Tabla
          sinResultados={listado.sinResultados}
          columnas={columnas}
          filas={listado.pagina}
          vacio={pagadas.length === 0 ? 'Todavía no hay nada pagado entero.' : 'Ninguna coincide con la búsqueda o los filtros.'}
        />
        <Paginacion pagina={listado.paginaActual} porPagina={POR_PAGINA} total={listado.coincidencias} onCambiar={listado.irAPagina} />
      </Seccion>
    </MarcoPantalla>
  );
}

const estilos = StyleSheet.create({
  celdaDoble: { gap: Spacing.half, alignItems: 'flex-start' },
  fuerte: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '600', color: Panel.texto },
  texto: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
