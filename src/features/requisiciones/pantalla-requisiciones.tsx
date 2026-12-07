/**
 * Requisiciones (spec 046): la lista de una obra o de GeoLab y, en Elemental, la bandeja de
 * aprobación del grupo. Una pantalla para los dos, porque se leen igual: una fila por requisición
 * —RQ de compra o de pago, o una SC o SP anterior—, con su número, lo que se pide, para cuándo, en
 * qué paso va y quién la pidió.
 *
 * El lugar sale de la dirección (`useLugarDelPanel`): en Elemental es la bandeja (RF-47); en una
 * obra o en GeoLab, la lista del lugar (RF-1). El servidor la manda ya ordenada —primero las que
 * esperan mi aprobación (RF-45), luego las abiertas y al final las cerradas (RF-49)— y con las
 * marcas de hoy. Aquí se busca y se filtra con la regla (`pasaLosFiltrosDeRequisicion`, RF-50,
 * RF-51), para que «rq7» encuentre la RQ-0007 igual que en el servidor, y responda mientras se
 * escribe.
 *
 * Pedir: una requisición de compra o de pago (RF-4), con los formularios de la 036 y la 037 en su
 * modo requisición. El detalle es el de la 036 o la 037 según la clase: la requisición vive en
 * esas tablas, y todo lo que pasa después de aprobarla sigue allí.
 *
 * Las columnas caben en `MaxContentWidthPanel` (1 280): 120 + 240 + 120 + 240 + 140 + 170 + 100 =
 * 1 130, más 6 separaciones de 16 (96) y 16 a cada lado (32): 1 258.
 *
 * Spec 047: en OCC se pide con la requisición de pagos del viernes (RF-1), que va en su propia tabla
 * arriba —con «Nueva requisición de pagos» e «Importar planilla»— y las de antes debajo (RF-3). En
 * Elemental, las de OCC en autorización van en la bandeja, con «OCC» (RF-49). Su tabla: 120 + 130 +
 * 220 + 90 + 150 + 150 + 170 + 100 = 1 130, más 7 separaciones (112) y los dos lados (32): 1 274.
 */
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Spacing, TextoPanel } from '@/constants/theme';
import { useAvisos } from '@/features/panel/avisos';
import { FormularioDeSolicitud } from '@/features/compras/formulario-de-solicitud';
import { PasosDeGerencia } from '@/features/compras/pasos-de-gerencia';
import { VistaDeLaSolicitud } from '@/features/compras/vista-de-la-solicitud';
import { useLugarDelPanel } from '@/features/empresas/contexto-empresa';
import { CifrasDeEstado, estadosDelTramite } from '@/features/panel/cifras-de-estado';
import { api } from '@/features/panel/cliente-api';
import { contarPorEstado } from '@/features/panel/contar-por-estado';
import {
  Aviso,
  BarraDeListado,
  Boton,
  CampoDeFecha,
  Casilla,
  Celda,
  Etiqueta,
  Seccion,
  Selector,
  Tabla,
  type Columna,
} from '@/features/panel/componentes';
import { MarcoPantalla, useListado } from '@/features/panel/marco';
import type { ImportacionObraDetalle, LugarDeRequisiciones, RequisicionEnLaLista } from '@/features/panel/requisiciones';
import type { RequisicionOccEnLaLista } from '@/features/panel/requisiciones-occ';
import { useParametroDeDireccion } from '@/features/panel/usar-parametro-direccion';
import { FormularioDePago } from '@/features/tesoreria/formulario-de-pago';
import { PasosDeTesoreria } from '@/features/tesoreria/pasos-de-tesoreria';
import { VistaDelPago } from '@/features/tesoreria/vista-del-pago';
import { ESTADOS_DE_SOLICITUD } from '@/shared/rules/compras';
import { fechaDelCorte } from '@/shared/rules/cortes';
import { ESTADOS_DE_PAGO } from '@/shared/rules/pagos';
import { enPesos } from '@/shared/rules/pesos';
import { TEXTO_DE_LA_MARCA } from '@/shared/rules/requisicion-planificacion';
import {
  NOMBRE_DEL_PASO,
  pasaLosFiltrosDeRequisicion,
  PASOS_DE_LA_CADENA,
  type FiltrosDeRequisiciones,
  type PasoDeLaCadena,
  type TipoDeRequisicion,
} from '@/shared/rules/requisiciones';

import { ImportarPlanillaObra } from './importar-planilla-obra';
import { ImportarPlanillaOcc } from './occ/importar-planilla-occ';
import { EstadoOcc } from './occ/partes-occ';
import { VentanaNuevaOcc } from './occ/ventanas-occ';
import { VistaDeRequisicionOcc } from './occ/vista-requisicion-occ';

type Fila = RequisicionEnLaLista;

/** Lo que llega del servidor, en las dos formas de la pantalla. */
interface Cargado {
  requisiciones: Fila[];
  sePuedePedir: boolean;
  resumen: { esperan: number; urgentes: number; vencidas: number } | null;
  sinAdministradora: boolean;
  /** Spec 047: las requisiciones de pagos de OCC (en OCC, todas; en la bandeja, las que esperan). */
  pagosOcc: RequisicionOccEnLaLista[];
  sePuedePedirOcc: boolean;
}

const SIN_FILTROS: FiltrosDeRequisiciones = {
  tipo: null,
  paso: null,
  estado: null,
  soloUrgentes: false,
  desde: null,
  hasta: null,
  texto: '',
};

/** Los estados que se pueden escoger: los de compra y los de pago, sin repetir, por nombre. */
const ESTADOS = [...ESTADOS_DE_SOLICITUD, ...ESTADOS_DE_PAGO].filter(
  (e, i, todos) => todos.findIndex((x) => x.id === e.id) === i,
);
/** Los mismos, como cifras encima de la lista (spec 050, RF-48). */
const ESTADOS_COMO_CIFRAS = estadosDelTramite(ESTADOS);

export default function PantallaRequisiciones() {
  const lugar = useLugarDelPanel();
  const enBandeja = lugar?.tipo === 'empresa' && lugar.empresa === 'elemental';
  // RF-86: una obra, GeoLab u OCC. En Elemental no se pide: es la lista del grupo.
  const pedido: LugarDeRequisiciones | null =
    lugar?.tipo === 'obra'
      ? { obraId: lugar.obraId }
      : lugar?.tipo === 'empresa' && (lugar.empresa === 'geolab' || lugar.empresa === 'occ')
        ? { empresa: lugar.empresa }
        : null;
  const clave = enBandeja ? 'bandeja' : pedido ? ('obraId' in pedido ? pedido.obraId : pedido.empresa) : null;
  // La abierta va en la dirección (`?requisicion=compra:<id>`), como la solicitud en la 036.
  const [abierta, setAbierta] = useParametroDeDireccion('requisicion', '');
  // Spec 048, RF-52: el resumen de la planificación abre una requisición con un enlace dentro de la
  // app; al montarse, la dirección todavía no cambió, así que se toma también la del router.
  const { requisicion: delEnlace } = useLocalSearchParams<{ requisicion?: string }>();
  useEffect(() => {
    if (delEnlace && delEnlace !== abierta) setAbierta(delEnlace);
    // Solo cuando llega un enlace nuevo; cerrar la abierta no debe volver a abrirla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delEnlace]);
  const [pidiendo, setPidiendo] = useState<TipoDeRequisicion | 'occ' | 'importar_occ' | 'importar_obra' | null>(null);
  // Spec 056, RF-1, RF-2: la planilla se importa solo en una obra, y la importa quien puede pedir ahí.
  const obraDeImportar = pedido && 'obraId' in pedido ? pedido.obraId : null;
  // La importación que quien pregunta dejó leyéndose o lista en esta obra, para retomarla al volver.
  const [pendiente, setPendiente] = useState<ImportacionObraDetalle | null>(null);
  const [retomando, setRetomando] = useState<ImportacionObraDetalle | null>(null);
  // Spec 050, RF-55: lo que salió bien va al aviso de abajo, que se va solo.
  const avisos = useAvisos();
  const avisarHecho = (texto: string | null) => {
    if (texto) avisos.exito(texto);
  };
  const [filtros, setFiltros] = useState<FiltrosDeRequisiciones>(SIN_FILTROS);

  const cargadas = useListado<Cargado>(
    useCallback(
      () =>
        enBandeja
          ? api.requisiciones.bandeja().then((b) => [
              { requisiciones: b.requisiciones, sePuedePedir: false, resumen: b.resumen, sinAdministradora: b.sinAdministradora, pagosOcc: b.pagosOcc, sePuedePedirOcc: false },
            ])
          : pedido
            ? api.requisiciones.listar(pedido).then((l) => [
                { ...l, resumen: null, sinAdministradora: false, pagosOcc: l.pagosOcc ?? [], sePuedePedirOcc: l.sePuedePedirOcc ?? false },
              ])
            : Promise.resolve([]),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [clave],
    ),
  );
  const cargado = cargadas.datos[0];
  const importaAqui = Boolean(obraDeImportar && cargado?.sePuedePedir);
  const buscarPendiente = useCallback(() => {
    const deAqui = importaAqui ? obraDeImportar : null;
    (deAqui ? api.requisiciones.importaciones.pendiente(deAqui) : Promise.resolve(null)).then(setPendiente).catch(() => setPendiente(null));
  }, [obraDeImportar, importaAqui]);
  useEffect(buscarPendiente, [buscarPendiente]);
  const filas = cargado?.requisiciones ?? [];
  const conValores = filas.some((f) => 'valor' in f);
  const pasaCon = (f: (typeof filas)[number], conFiltros: FiltrosDeRequisiciones) =>
    pasaLosFiltrosDeRequisicion({ ...f, pedidaPor: f.pedidaPor.id, textos: [f.resumen, f.pedidaPor.nombre, f.lugar.nombre] }, conFiltros);
  const visibles = filas.filter((f) => pasaCon(f, filtros));
  const cambiar = (cambio: Partial<FiltrosDeRequisiciones>) => setFiltros((f) => ({ ...f, ...cambio }));
  // Spec 050, RF-54, RF-78: hay requisiciones, pero la búsqueda o los filtros no dejan ver ninguna.
  const quitarFiltros = () => setFiltros(SIN_FILTROS);
  const sinResultados = filas.length > 0 && visibles.length === 0 ? { alQuitar: quitarFiltros } : undefined;

  if (abierta) {
    const [tipo, id] = abierta.split(':');
    const volver = () => {
      setAbierta('');
      cargadas.recargar();
    };
    // Spec 047: una requisición de pagos de OCC tiene su propio detalle.
    if (tipo === 'occ') return <VistaDeRequisicionOcc id={id} alVolver={volver} volverA={enBandeja ? 'la bandeja' : 'las requisiciones'} />;
    // En la bandeja se deciden también las SC y SP de antes y las de OCC (RF-83), con los botones
    // de la gerencia; una RQ se decide con los de su cadena, que pone el propio detalle.
    return tipo === 'pago' ? (
      <VistaDelPago
        id={id}
        alVolver={volver}
        volverA="las requisiciones"
        accionesExtra={enBandeja ? (s, listo) => <PasosDeTesoreria solicitud={s} listo={listo} donde="requisiciones" /> : undefined}
      />
    ) : (
      <VistaDeLaSolicitud
        id={id}
        alVolver={volver}
        volverA="las requisiciones"
        accionesExtra={enBandeja ? (s, listo) => <PasosDeGerencia solicitud={s} listo={listo} donde="requisiciones" /> : undefined}
      />
    );
  }

  const columnas: Columna<Fila>[] = [
    {
      clave: 'numero',
      titulo: 'Número',
      ancho: 120,
      pintar: (f) => (
        <View style={estilos.celdaDoble}>
          <Text style={estilos.fuerte}>{f.codigo}</Text>
          <Text style={estilos.apoyo}>{f.tipo === 'compra' ? 'Compra' : 'Pago'}</Text>
          {f.urgente ? <Etiqueta tono="malo">Urgente</Etiqueta> : null}
        </View>
      ),
    },
    {
      clave: 'resumen',
      titulo: 'Qué se pide',
      ancho: 240,
      pintar: (f) => <Celda>{f.resumen}</Celda>,
    },
    {
      clave: 'paraCuando',
      titulo: 'Para cuándo',
      ancho: 120,
      pintar: (f) => <Celda>{fechaDelCorte(f.paraCuando)}</Celda>,
    },
    {
      clave: 'estado',
      titulo: 'Estado',
      // «En aprobación: Director de Proyectos» es la etiqueta más larga.
      ancho: 240,
      pintar: (f) => (
        <View style={estilos.marcas}>
          {f.esperaMiAprobacion ? <Etiqueta tono="atencion">Espera su aprobación</Etiqueta> : null}
          {/* «Devuelta: corrígela» ya dice el estado. */}
          {f.estado === 'devuelta' ? null : <Etiqueta tono="neutro">{f.estadoQueSeVe}</Etiqueta>}
          {f.marcas.map((m) => (
            <Etiqueta key={m} tono={m === 'Anterior' || m === 'OCC' ? 'neutro' : 'malo'}>
              {m}
            </Etiqueta>
          ))}
          {/* Spec 056, RF-71, RF-72: cuántos renglones faltan por cotizar; la misma tabla es la de la bandeja. */}
          {f.porCotizar ? <Etiqueta tono="atencion">{`${f.porCotizar} por cotizar`}</Etiqueta> : null}
          {/* Spec 048, RF-31: se pasa de lo planeado, o algo va fuera de la planificación. */}
          {f.marcaDePlanificacion ? (
            <Etiqueta tono={f.marcaDePlanificacion === 'se_pasa' ? 'malo' : 'atencion'}>{TEXTO_DE_LA_MARCA[f.marcaDePlanificacion]}</Etiqueta>
          ) : null}
        </View>
      ),
    },
    {
      clave: 'valor',
      titulo: 'Valor',
      ancho: 140,
      pintar: (f) => <Celda>{conValores && f.valor ? enPesos(f.valor) : '—'}</Celda>,
    },
    {
      clave: 'pedida',
      titulo: enBandeja ? 'Lugar y quién' : 'Pedida por',
      ancho: 170,
      pintar: (f) => (
        <View style={estilos.celdaDoble}>
          {enBandeja ? <Text style={estilos.texto}>{f.lugar.nombre}</Text> : null}
          <Text style={enBandeja ? estilos.apoyo : estilos.texto}>{f.pedidaPor.nombre}</Text>
          <Text style={estilos.apoyo}>{fechaDelCorte(f.pedidaEl)}</Text>
        </View>
      ),
    },
    {
      clave: 'abrir', acciones: true,
      titulo: '',
      ancho: 100,
      anchoMinimo: 100,
      pintar: (f) => <Boton titulo="Abrir" tono="secundario" onPress={() => setAbierta(`${f.tipo}:${f.id}`)} />,
    },
  ];

  const columnasOcc: Columna<RequisicionOccEnLaLista>[] = [
    { clave: 'numero', titulo: 'Número', ancho: 120, pintar: (r) => <Text style={estilos.fuerte}>{r.codigo}</Text> },
    { clave: 'viernes', titulo: 'Viernes de entrega', ancho: 130, pintar: (r) => <Celda>{fechaDelCorte(r.viernes)}</Celda> },
    {
      clave: 'estado',
      titulo: 'Estado',
      ancho: 220,
      pintar: (r) => (
        <View style={estilos.marcas}>
          {/* «Devuelta: corrígela» ya dice el estado, como en la lista de la 046. */}
          {r.marcas.includes('Devuelta: corrígela') ? null : <EstadoOcc estado={r.estado} />}
          {r.marcas.map((m) => (
            <Etiqueta key={m} tono={m === 'OCC' ? 'neutro' : 'malo'}>
              {m}
            </Etiqueta>
          ))}
          {r.faltanPorResponder > 0 ? <Etiqueta tono="atencion">{`Faltan ${r.faltanPorResponder}`}</Etiqueta> : null}
        </View>
      ),
    },
    { clave: 'lineas', titulo: 'Líneas', ancho: 90, pintar: (r) => <Celda>{String(r.lineas)}</Celda> },
    { clave: 'pedido', titulo: 'Total pedido', ancho: 150, pintar: (r) => <Celda>{enPesos(r.totalPedido)}</Celda> },
    {
      clave: 'pagar',
      titulo: 'Total a pagar',
      ancho: 150,
      // Solo hay algo que pagar cuando está autorizada; en una cancelada o sin autorizar, nada.
      pintar: (r) => <Celda>{r.estado === 'autorizada' || r.estado === 'pagada_en_parte' || r.estado === 'pagada' ? enPesos(r.totalAPagar) : '—'}</Celda>,
    },
    { clave: 'elaborada', titulo: 'Elaborada por', ancho: 170, pintar: (r) => <Celda>{r.elaboradaPor.nombre}</Celda> },
    {
      clave: 'abrir', acciones: true,
      titulo: '',
      ancho: 100,
      anchoMinimo: 100,
      pintar: (r) => <Boton titulo="Abrir" tono="secundario" onPress={() => setAbierta(`occ:${r.id}`)} />,
    },
  ];
  const enOcc = pedido !== null && !('obraId' in pedido) && pedido.empresa === 'occ';
  const pagosOcc = cargado?.pagosOcc ?? [];

  const esperan = filas.filter((f) => f.esperaMiAprobacion).length;
  const listo = (mensaje: string) => {
    setPidiendo(null);
    avisarHecho(mensaje);
    cargadas.recargar();
  };
  return (
    <MarcoPantalla
      titulo="Requisiciones"
      descripcion={
        enBandeja
          ? 'Lo que el grupo pide comprar o pagar: aquí se aprueba en el último paso, se registra la compra y se marca lo recibido.'
          : // Spec 047: OCC arma una requisición de pagos por viernes; la autorizan línea por línea.
            enOcc
            ? 'Lo que OCC pide pagar: una requisición por viernes de entrega, que la Administradora de Elemental o la Gerencia autorizan línea por línea.'
            : // RF-19: en GeoLab no hay pasos de obra; va directo a la Administradora.
              pedido && !('obraId' in pedido)
              ? 'Lo que GeoLab pide comprar o pagar. Cada requisición va directo a la Administradora de Elemental.'
            : 'Lo que se pide comprar o pagar. Cada requisición pasa por el Residente, el Director de Obra, el Director de Proyectos y la Administradora de Elemental.'
      }
      error={cargadas.error}
      cargando={cargadas.cargando}
      // Spec 050, RF-30, RF-32: pedir es la acción principal, solo donde y para quien se puede pedir.
      acciones={
        (pedido && cargado?.sePuedePedir) || cargado?.sePuedePedirOcc ? (
          <>
            {pedido && cargado?.sePuedePedir ? (
              <>
                <Boton titulo="Nueva requisición de compra" onPress={() => setPidiendo('compra')} />
                <Boton titulo="Nueva requisición de pago" tono="secundario" onPress={() => setPidiendo('pago')} />
                {importaAqui ? (
                  <Boton
                    titulo="Importar planilla"
                    tono="secundario"
                    onPress={() => {
                      setRetomando(null);
                      setPidiendo('importar_obra');
                    }}
                  />
                ) : null}
              </>
            ) : null}
            {cargado?.sePuedePedirOcc ? (
              <>
                <Boton titulo="Nueva requisición de pagos" onPress={() => setPidiendo('occ')} />
                <Boton titulo="Importar planilla" tono="secundario" onPress={() => setPidiendo('importar_occ')} />
              </>
            ) : null}
          </>
        ) : undefined
      }
    >
      {cargado?.sinAdministradora ? (
        <Aviso tono="error">No hay ninguna Administradora de Elemental activa: lo que espera ese paso lo aprueba la Gerencia.</Aviso>
      ) : null}
      {pidiendo === 'compra' && pedido ? (
        <FormularioDeSolicitud requisicion lugar={pedido} alCerrar={() => setPidiendo(null)} alGuardar={listo} />
      ) : null}
      {pidiendo === 'pago' && pedido ? (
        <FormularioDePago requisicion lugar={pedido} alCerrar={() => setPidiendo(null)} alGuardar={listo} />
      ) : null}
      {pendiente && pidiendo !== 'importar_obra' ? (
        <View style={estilos.pendiente}>
          <Aviso tono="info">
            {pendiente.estado === 'en_curso'
              ? `La IA sigue leyendo «${pendiente.nombreArchivo}».`
              : `«${pendiente.nombreArchivo}» ya está leída y espera su revisión.`}
          </Aviso>
          <Boton
            titulo="Seguir con la planilla"
            tono="secundario"
            onPress={() => {
              setRetomando(pendiente);
              setPidiendo('importar_obra');
            }}
          />
        </View>
      ) : null}
      {pidiendo === 'importar_obra' && obraDeImportar ? (
        <ImportarPlanillaObra
          obraId={obraDeImportar}
          inicial={retomando}
          alCerrar={() => {
            setPidiendo(null);
            buscarPendiente();
          }}
          alCrearAMano={() => {
            setPidiendo('compra');
            buscarPendiente();
          }}
          alCrear={(mensaje, id) => {
            // Spec 056, RF-33: creada, se abre la RQ.
            setPidiendo(null);
            setPendiente(null);
            avisarHecho(mensaje);
            setAbierta(`compra:${id}`);
          }}
        />
      ) : null}
      {pidiendo === 'occ' ? (
        <VentanaNuevaOcc
          alCerrar={() => setPidiendo(null)}
          alCrear={(id) => {
            setPidiendo(null);
            setAbierta(`occ:${id}`);
          }}
          alAbrirExistente={(id) => {
            setPidiendo(null);
            setAbierta(`occ:${id}`);
          }}
        />
      ) : null}
      {pidiendo === 'importar_occ' ? (
        <ImportarPlanillaOcc
          alCerrar={() => setPidiendo(null)}
          alConfirmar={(_mensaje, id) => {
            setPidiendo(null);
            setAbierta(`occ:${id}`);
          }}
        />
      ) : null}
      {enOcc || pagosOcc.length ? (
        <Seccion titulo={enBandeja ? `Requisiciones de pagos de OCC · ${pagosOcc.length} esperan autorización` : 'Requisiciones de pagos'}>
          <Tabla
            columnas={columnasOcc}
            filas={pagosOcc}
            // Spec 050, RF-53: con la misma condición que el botón del encabezado.
            vacio={{
              icono: '🗎',
              texto: 'Todavía no hay requisiciones de pagos. Cree la del próximo viernes o importe la planilla.',
              accion: cargado?.sePuedePedirOcc ? <Boton titulo="Nueva requisición de pagos" onPress={() => setPidiendo('occ')} /> : undefined,
            }}
          />
        </Seccion>
      ) : null}
      {cargado?.resumen ? (
        <Text style={estilos.texto}>
          {`Esperan el último paso: ${cargado.resumen.esperan} · urgentes: ${cargado.resumen.urgentes} · vencidas: ${cargado.resumen.vencidas}`}
        </Text>
      ) : null}
      <Seccion titulo={enOcc ? 'Requisiciones anteriores' : esperan > 0 ? `Requisiciones · ${esperan} esperan su aprobación` : 'Requisiciones'}>
        {/* Spec 050, RF-48, RF-75: una cifra por estado en lugar del selector. Cuentan con la búsqueda y
            los demás filtros (RF-52), que aquí aplica la misma regla de la lista sin el estado. */}
        <CifrasDeEstado
          estados={ESTADOS_COMO_CIFRAS}
          conteos={
            cargadas.cargando
              ? null
              : contarPorEstado(filas, {
                  textoDe: () => [],
                  estadoDe: (f) => f.estado,
                  busqueda: '',
                  pasaOtrosFiltros: (f) => pasaCon(f, { ...filtros, estado: null }),
                })
          }
          elegido={filtros.estado}
          alElegir={(estado) => cambiar({ estado })}
        />
        <BarraDeListado onLimpiar={quitarFiltros} busqueda={filtros.texto} onBuscar={(texto) => cambiar({ texto })} total={filas.length} mostradas={visibles.length}>
          <Selector
            etiqueta="Clase"
            valor={filtros.tipo}
            opciones={[
              { valor: 'compra', etiqueta: 'Compra' },
              { valor: 'pago', etiqueta: 'Pago' },
            ]}
            onChange={(v) => cambiar({ tipo: (v as TipoDeRequisicion | null) ?? null })}
            permiteVacio
            vacio="Todas"
            ancho={140}
          />
          {enBandeja ? null : (
            <Selector
              etiqueta="Paso"
              valor={filtros.paso}
              opciones={PASOS_DE_LA_CADENA.map((p) => ({ valor: p, etiqueta: NOMBRE_DEL_PASO[p] }))}
              onChange={(v) => cambiar({ paso: (v as PasoDeLaCadena | null) ?? null })}
              permiteVacio
              vacio="Todos"
              ancho={200}
            />
          )}
          <CampoDeFecha etiqueta="Pedidas desde" valor={filtros.desde ?? ''} onChange={(v) => cambiar({ desde: v || null })} ancho={150} />
          <CampoDeFecha etiqueta="Hasta" valor={filtros.hasta ?? ''} onChange={(v) => cambiar({ hasta: v || null })} ancho={150} />
          <View style={estilos.casilla}>
            <Casilla etiqueta="Solo urgentes" marcada={filtros.soloUrgentes} onChange={(soloUrgentes) => cambiar({ soloUrgentes })} />
          </View>
        </BarraDeListado>
        <Tabla
          sinResultados={sinResultados}
          columnas={columnas}
          filas={visibles}
          // Spec 050, RF-53: vacía de verdad, con el botón a quien puede pedir; con filtros, `sinResultados`.
          vacio={
            enBandeja
              ? { icono: '✓', texto: 'No hay requisiciones esperando el último paso.' }
              : {
                  icono: '🗎',
                  texto: 'Todavía no hay requisiciones aquí.',
                  accion:
                    pedido && cargado?.sePuedePedir ? (
                      <Boton titulo="Nueva requisición de compra" onPress={() => setPidiendo('compra')} />
                    ) : undefined,
                }
          }
        />
      </Seccion>
    </MarcoPantalla>
  );
}

const estilos = StyleSheet.create({
  celdaDoble: { gap: Spacing.half, alignItems: 'flex-start' },
  marcas: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.half },
  casilla: { paddingBottom: Spacing.two },
  pendiente: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  fuerte: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '600', color: Panel.texto },
  texto: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
