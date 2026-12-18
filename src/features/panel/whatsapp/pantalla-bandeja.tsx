/**
 * El historial de los reportes de WhatsApp (spec 024, RF-58, RF-59; antes, la bandeja
 * de la spec 021, RF-10 a RF-25).
 *
 * Desde la spec 024 el sistema guarda solo lo que llega: la lista abre en lo guardado y
 * dice, de cada mensaje, dónde quedó —Control Cantera, Almacén o la bitácora de su
 * día— con un botón que lleva ahí. Lo que espera a la bitácora, lo pendiente de
 * procesar y lo aprobado a mano antes de la 024 siguen en el filtro.
 *
 * Lo que se reportó en los grupos de la obra, para revisarlo y pasarlo a la
 * bitácora. Arriba, solo para la gerencia, los grupos de WhatsApp con la obra a la
 * que pertenecen —los que todavía no tienen obra, primero (RF-10)—: hasta que se
 * asocian, sus mensajes no salen en ninguna bandeja (RF-11). Abajo, la bandeja: los
 * pendientes por defecto, del más antiguo al más reciente (RF-16), y con el filtro,
 * los ignorados, los aprobados o los descartados (RF-24).
 *
 * La lista no resuelve nada: muestra lo que dijo la IA —categoría, resumen y el
 * motivo de revisión cuando lo hay (RF-17 a RF-19)— para decidir qué abrir. El
 * detalle, con la corrección y la aprobación, va aparte (tareas T20 a T22).
 */
import { router, type Href } from 'expo-router';
import { useCallback, useState } from 'react';

import { alcanza } from '@/shared/rules/permisos';
import { etiquetaDeCategoria, type EstadoMensajeWhatsapp } from '@/shared/rules/whatsapp';

import { useLugarDelPanel, useObraDeLaRuta } from '@/features/empresas/contexto-empresa';
import { nombreDeEmpresa, rutaDeEmpresa, rutaDeObra } from '@/shared/rules/empresas';

import { api } from '../cliente-api';
import {
  ANCHOS_DE_CAMPO,
  Acciones,
  Aviso,
  Boton,
  Celda,
  Etiqueta,
  Formulario,
  Paginacion,
  Seccion,
  Selector,
  Tabla,
  type Columna,
  type Opcion,
} from '../componentes';
import type { GrupoFila, ObraFila, PropuestaFila } from '../contratos';
import { MarcoPantalla, useListado } from '../marco';
import { CamposDeFechas, useFiltroDeFechas } from './filtro-de-fechas';
import { CreadoAutomaticamente } from './creado-automaticamente';
import { EstadoDelDia } from './estado-del-dia';
import { NoSePudoGuardar } from './no-se-pudo-guardar';
import { DetalleDeReporte } from './propuesta-reporte';
import { ReportesEsperados } from './reportes-esperados';
import { usePersona } from '../sesion';
import { CifrasDeEstado, type EstadoDeLaLista } from '../cifras-de-estado';
import { contarPorEstado, POR_PAGINA, usePaginacion } from '../usar-listado-filtrado';

/** Día y hora en la obra, corto: «3 oct, 07:30 p. m.». */
function momento(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ESTADOS: { valor: EstadoMensajeWhatsapp; etiqueta: string }[] = [
  { valor: 'guardado', etiqueta: 'Guardados' },
  { valor: 'en_espera', etiqueta: 'En espera de la bitácora' },
  { valor: 'pendiente', etiqueta: 'Sin procesar' },
  { valor: 'ignorado', etiqueta: 'Ignorados' },
  { valor: 'aprobado', etiqueta: 'Aprobados a mano' },
  { valor: 'descartado', etiqueta: 'Descartados' },
];

/** Los mismos estados como cifras, con su símbolo (spec 050, RF-48). */
const SIMBOLO_DEL_MENSAJE: Record<EstadoMensajeWhatsapp, Pick<EstadoDeLaLista, 'simbolo' | 'tono'>> = {
  guardado: { simbolo: '✓', tono: 'bueno' },
  en_espera: { simbolo: '◐', tono: 'atencion' },
  pendiente: { simbolo: '!', tono: 'atencion' },
  ignorado: { simbolo: '–', tono: 'neutro' },
  aprobado: { simbolo: '✓', tono: 'bueno' },
  descartado: { simbolo: '✕', tono: 'malo' },
};
const ESTADOS_COMO_CIFRAS: EstadoDeLaLista[] = ESTADOS.map((e) => ({ ...e, ...SIMBOLO_DEL_MENSAJE[e.valor] }));

/** Las pestañas del módulo (spec 024, RF-55 a RF-64). Las siguientes llegan con sus tareas. */
const PESTANAS = [
  { valor: 'historial', titulo: 'Historial' },
  { valor: 'dias', titulo: 'Estado del día' },
  { valor: 'excepciones', titulo: 'No se pudo guardar' },
  { valor: 'creados', titulo: 'Creado automáticamente' },
  { valor: 'esperados', titulo: 'Reportes esperados' },
] as const;

type Pestana = (typeof PESTANAS)[number]['valor'];

/** «1 viaje», «3 viajes». */
function cuenta(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Adónde lleva el botón de un mensaje del historial (RF-59). */
interface Enlace {
  titulo: string;
  /** Ya en la obra del mensaje (spec 033): `/panel/proyectos/<obra>/<página>?…`. */
  ruta: string;
}

/**
 * Dónde quedó un mensaje, en renglones cortos, y adónde lleva su botón (spec 024,
 * RF-58, RF-59). Sale del resultado que el sistema dejó al guardarlo.
 */
function dondeQuedo(p: PropuestaFila): { renglones: string[]; enlace: Enlace | null } {
  const r = p.resultado ?? {};
  const viajes = r.guardados?.length ?? 0;
  // Con todo sin confirmar también está en la bitácora de su día (060/RF-1).
  const enBitacora = !!r.parteId || !!r.sinConfirmar || !!r.anexo;
  const extra = [
    r.repetidos ? cuenta(r.repetidos, 'ya estaba guardado', 'ya estaban guardados') : null,
    r.anexo ? 'Llegó después del cierre: está en el anexo' : null,
    r.sinConfirmar ? `${cuenta(r.sinConfirmar, 'renglón', 'renglones')} sin confirmar${r.anexo ? '' : ' en la bitácora'}` : null,
    r.apartados ? `${cuenta(r.apartados, 'renglón', 'renglones')} en «No se pudo guardar»` : null,
  ].filter((x): x is string => !!x);
  // A la página de la obra del mensaje, el día del hecho si lo hay.
  const enLaObra = (pagina: string, conDia = true) =>
    p.obraId
      ? `${rutaDeObra(p.obraId, pagina)}${conDia && p.fechaHecho ? `?${new URLSearchParams({ fecha: p.fechaHecho })}` : ''}`
      : '#';

  // Spec 038 (RF-10, RF-25): lo del grupo de OCC queda en la bitácora de OCC de su día.
  if (p.estado === 'guardado' && r.modulo === 'bitacora_empresa' && p.empresaId) {
    const empresa = nombreDeEmpresa(p.empresaId);
    const diaDeLaBitacora = r.fecha ?? p.fechaHecho;
    // Con el día cerrado no entró a la bitácora, pero se ve en su anexo (060/RF-52).
    const llego = (r.guardados?.length ?? 0) > 0 || !!r.anexo;
    return {
      renglones: [
        llego ? `Bitácora de ${empresa} del ${diaDeLaBitacora}` : 'No trajo nada para la bitácora',
        ...(r.anexo ? ['Llegó después del cierre: está en el anexo'] : []),
        ...(r.fechaDudosa ? ['Con fecha dudosa: revísela'] : []),
        ...(r.mantenimientos?.guardados?.length ? [cuenta(r.mantenimientos.guardados.length, 'mantenimiento', 'mantenimientos')] : []),
        ...(r.sinConfirmar ? [`${cuenta(r.sinConfirmar, 'renglón', 'renglones')} sin confirmar${r.anexo ? '' : ' en la bitácora'}`] : []),
        ...(r.apartados ? [`${cuenta(r.apartados, 'renglón', 'renglones')} en «No se pudo guardar»`] : []),
      ],
      enlace:
        llego && diaDeLaBitacora
          ? {
              titulo: 'Ver bitácora',
              ruta: `${rutaDeEmpresa(p.empresaId, 'bitacora')}?${new URLSearchParams({ dia: diaDeLaBitacora })}`,
            }
          : null,
    };
  }
  // Del grupo de una empresa sin destino (una conversación, o el grupo de Geolab): se ve aquí y nada más.
  if (p.empresaId && !p.obraId && p.estado === 'pendiente') {
    return { renglones: ['Se ve aquí: no arma renglones (RF-9g, RF-28)'], enlace: null };
  }

  switch (p.estado) {
    case 'en_espera':
      return {
        renglones: [
          `Espera la bitácora del ${p.fechaHecho ?? 'día'}`,
          ...(viajes ? [`${cuenta(viajes, 'viaje', 'viajes')} ya en Control Cantera`] : []),
          ...extra,
        ],
        enlace: viajes ? { titulo: 'Ver viajes', ruta: enLaObra('cantera') } : null,
      };
    case 'guardado':
      // Solo queda en el historial (061/RF-61).
      if (r.identico) {
        return {
          renglones: [`Dice lo mismo que otro reporte del ${p.fechaHecho ?? 'mismo día'}: no se guardó otra vez`],
          enlace: { titulo: 'Ver bitácora', ruta: enLaObra('bitacoras') },
        };
      }
      if (r.modulo === 'cantera') {
        return {
          renglones: [`Control Cantera: ${cuenta(viajes, 'viaje', 'viajes')}`, ...extra],
          enlace: viajes ? { titulo: 'Ver viajes', ruta: enLaObra('cantera') } : null,
        };
      }
      if (r.modulo === 'almacen') {
        return {
          renglones: [`Almacén: ${cuenta(viajes, 'movimiento', 'movimientos')}`, ...extra],
          enlace: viajes ? { titulo: 'Ver almacén', ruta: enLaObra('almacen', false) } : null,
        };
      }
      return {
        renglones: [
          enBitacora ? `Bitácora del ${p.fechaHecho ?? 'día'}` : 'No llegó a la bitácora',
          ...(viajes ? [`${cuenta(viajes, 'viaje', 'viajes')} en Control Cantera`] : []),
          ...extra,
        ],
        enlace: enBitacora ? { titulo: 'Ver bitácora', ruta: enLaObra('bitacoras') } : null,
      };
    case 'aprobado':
      return { renglones: ['Aprobado a mano (antes del guardado automático)'], enlace: null };
    case 'pendiente':
      return { renglones: ['Todavía no se procesa'], enlace: null };
    default:
      return { renglones: ['—'], enlace: null };
  }
}

const TONO_DEL_ESTADO: Record<EstadoMensajeWhatsapp, 'neutro' | 'atencion' | 'malo' | 'bueno'> = {
  pendiente: 'atencion',
  ignorado: 'neutro',
  aprobado: 'bueno',
  descartado: 'malo',
  en_espera: 'atencion',
  guardado: 'bueno',
};

const NOMBRE_DEL_ESTADO: Record<EstadoMensajeWhatsapp, string> = {
  pendiente: 'Pendiente',
  ignorado: 'Ignorado',
  aprobado: 'Aprobado',
  descartado: 'Descartado',
  en_espera: 'En espera de la bitácora',
  guardado: 'Guardado',
};

export default function PantallaBandeja() {
  const { rol } = usePersona();
  // La gerencia ve todas las obras: asocia grupos y puede filtrar por obra (RF-9, RF-14).
  const esGerencia = alcanza(rol, 'obras', 'listar');
  // Asociar grupos es solo de la gerencia (su ruta exige `requerirAdmin`). El Encargado de
  // OCC (spec 034) también lista obras —filtra por obra—, pero no asocia grupos.
  const asociaGrupos = rol === 'admin';

  const [pestanaElegida, setPestana] = useState<Pestana>('historial');
  // Spec 033, RF-23: en OCC, lo de vehículos y maquinaria de todas las obras. Las demás
  // pestañas son del día de cada obra (armar la bitácora, reportes esperados…): van en la obra.
  const lugar = useLugarDelPanel();
  const empresa = lugar?.tipo === 'empresa' ? lugar.empresa : undefined;
  // Spec 038: en OCC, también «No se pudo guardar» y los reportes esperados de su grupo
  // (RF-16, RF-26); «Creado automáticamente» no, porque el grupo de OCC no crea nada (RF-13), y
  // el estado del día está en su Bitácora. En Geolab, solo el historial (RF-28).
  const pestanas =
    empresa === 'occ'
      ? PESTANAS.filter((p) => ['historial', 'excepciones', 'esperados'].includes(p.valor))
      : empresa === 'geolab'
        ? PESTANAS.filter((p) => p.valor === 'historial')
        : PESTANAS;
  const pestana: Pestana = pestanas.some((p) => p.valor === pestanaElegida) ? pestanaElegida : 'historial';
  // Spec 038 (RF-25): de dónde vienen los reportes en una empresa con grupo. Quien no tiene el
  // permiso de WhatsApp (el laboratorista) solo ve el grupo, y no se le ofrece elegir.
  const conGrupo = empresa === 'occ' || empresa === 'geolab';
  const eligeOrigen = conGrupo && alcanza(rol, 'whatsapp', 'listar');
  const [origen, setOrigen] = useState<string>('todos');
  // Sin estado, todos (spec 050, RF-50); al abrir, los guardados, como siempre.
  const [estado, setEstado] = useState<string | null>('guardado');
  const [obraDelSelector, setObraId] = useState<string | null>(null);
  // Spec 033, RF-24: dentro de una obra de Proyectos, solo lo de esa obra y sin selector.
  const obraDeLaRuta = useObraDeLaRuta();
  const obraId = obraDeLaRuta ?? obraDelSelector;
  // El reporte abierto. Al volver, la bandeja se vuelve a pedir: pudo cambiar.
  const [abierta, setAbierta] = useState<string | null>(null);

  const obras = useListado<ObraFila>(
    useCallback(() => (esGerencia ? api.obras.listar() : Promise.resolve([])), [esGerencia]),
  );
  // El rango de días del reporte, en la dirección (spec 025, RF-45, RF-49, RF-54).
  const fechas = useFiltroDeFechas();
  const { desde, hasta } = fechas.consultado;
  const propuestas = useListado<PropuestaFila>(
    useCallback(
      // Spec 050, RF-48, RF-52: los seis estados a la vez, con los mismos filtros, para que las cifras los
      // cuenten todos; el estado se filtra aquí. El servidor solo da uno por petición, y el plan de la 050
      // no cambia la API. Cambiar de cifra ya no vuelve a pedir nada.
      () =>
        Promise.all(
          ESTADOS.map((e) =>
            api.whatsapp.propuestas.listar(e.valor, obraId, { desde, hasta }, empresa, conGrupo ? origen : undefined),
          ),
        ).then((listas) => listas.flat()),
      [obraId, desde, hasta, empresa, conGrupo, origen],
    ),
  );

  const opcionesDeObra: Opcion[] = obras.datos
    .filter((o) => o.activa)
    .map((o) => ({ valor: o.id, etiqueta: o.nombre }));

  const columnas: Columna<PropuestaFila>[] = [
    {
      clave: 'recibido',
      titulo: 'Enviado',
      ancho: 115,
      ordenar: (p) => p.enviadoEn,
      pintar: (p) => <Celda lineas={2}>{momento(p.enviadoEn)}</Celda>,
    },
    {
      // Spec 024: el grupo se lee en el detalle; aquí, quién y de qué obra, para que
      // quepa «Dónde quedó» sin pasar del ancho de la pantalla (spec 022).
      clave: 'autor',
      titulo: 'Autor y obra',
      ancho: 150,
      pintar: (p) => (
        <>
          <Celda lineas={2}>{p.autorNombre ?? 'Sin nombre'}</Celda>
          <Celda>{p.obraNombre}</Celda>
        </>
      ),
    },
    {
      clave: 'categoria',
      titulo: 'Categoría',
      ancho: 120,
      pintar: (p) => <Celda lineas={2}>{etiquetaDeCategoria(p.categoria)}</Celda>,
    },
    {
      clave: 'resumen', principal: true,
      titulo: 'Qué entendió la IA',
      ancho: 255,
      // La que cede cuando falta sitio (spec 022, RF-27): es la de más texto y se
      // lee bien en varios renglones; así los botones conservan su ancho.
      anchoMinimo: 140,
      pintar: (p) => (
        <>
          <Celda lineas={3}>{p.resumen ?? '—'}</Celda>
          {p.motivoRevision ? <Celda lineas={3}>{`Revisar: ${p.motivoRevision}`}</Celda> : null}
        </>
      ),
    },
    {
      clave: 'archivos',
      titulo: 'Adjuntos',
      ancho: 90,
      // No por debajo de su título: «ADJUNTOS» se partía a media palabra (spec 022).
      anchoMinimo: 84,
      pintar: (p) => (
        <Celda lineas={2}>
          {p.archivos === 0 ? '—' : `${p.archivos} ${p.archivos === 1 ? 'archivo' : 'archivos'}`}
        </Celda>
      ),
    },
    {
      // Spec 024, RF-58, RF-59: el estado, qué se guardó, dónde, y un botón que lleva ahí.
      clave: 'donde',
      titulo: 'Estado y dónde quedó',
      ancho: 210,
      anchoMinimo: 170,
      pintar: (p) => {
        const { renglones, enlace } = dondeQuedo(p);
        return (
          <>
            <Etiqueta tono={TONO_DEL_ESTADO[p.estado]}>{NOMBRE_DEL_ESTADO[p.estado]}</Etiqueta>
            {p.viajesAprobados ? <Celda lineas={2}>Viajes ya registrados</Celda> : null}
            {renglones.map((r) => (
              <Celda key={r} lineas={2}>
                {r}
              </Celda>
            ))}
            {enlace ? (
              <Boton
                titulo={enlace.titulo}
                tono="secundario"
                onPress={() => router.push(enlace.ruta as Href)}
              />
            ) : null}
          </>
        );
      },
    },
    {
      clave: 'abrir', acciones: true,
      titulo: '',
      ancho: 100,
      // No por debajo de su botón: «Revisar» mide 87 (spec 022, RF-27).
      anchoMinimo: 90,
      // Lo del grupo de una empresa no tiene un reporte de obra que revisar (spec 038): se lee
      // en la fila y se ve en su bitácora con «Ver bitácora».
      pintar: (p) =>
        p.obraId ? (
          <Acciones>
            <Boton
              titulo={p.estado === 'pendiente' ? 'Revisar' : 'Ver'}
              tono={p.estado === 'pendiente' ? 'primario' : 'secundario'}
              onPress={() => setAbierta(p.id)}
            />
          </Acciones>
        ) : null,
    },
  ];

  // Páginas de 15 (spec 025, RF-55 a RF-58).
  const delEstado = estado ? propuestas.datos.filter((p) => p.estado === estado) : propuestas.datos;
  const paginaDelHistorial = usePaginacion(delEstado, `${estado}|${obraId}|${desde}|${hasta}`);

  return (
    <MarcoPantalla
      modulo="whatsapp"
      // En OCC y Geolab no hace falta obra: el laboratorista no tiene una y ve su grupo (RF-28).
      exigeObra={!conGrupo}
      titulo="Reportes de WhatsApp"
      descripcion="Lo que se reportó en los grupos de la obra se guarda solo en su módulo. Aquí se ve qué se guardó y dónde."
      error={propuestas.error}
      cargando={propuestas.cargando}
    >
      {abierta ? (
        <DetalleDeReporte
          id={abierta}
          alVolver={() => {
            setAbierta(null);
            propuestas.recargar();
          }}
        />
      ) : null}
      {/* Asociar los grupos a su obra es de todas las obras: dentro de una obra no va
          (spec 033, RF-24); la gerencia lo tiene en Reportes de WhatsApp de OCC. */}
      {!abierta && asociaGrupos && !obraDeLaRuta ? (
        <GruposDeWhatsapp opcionesDeObra={opcionesDeObra} alAsociar={propuestas.recargar} />
      ) : null}

      {abierta ? null : (
        <Acciones>
          {pestanas.map((p) => (
            <Boton
              key={p.valor}
              titulo={p.titulo}
              tono={pestana === p.valor ? 'primario' : 'secundario'}
              onPress={() => setPestana(p.valor)}
            />
          ))}
        </Acciones>
      )}
      {!abierta && pestana === 'dias' ? <EstadoDelDia opcionesDeObra={opcionesDeObra} /> : null}
      {!abierta && pestana === 'excepciones' ? <NoSePudoGuardar opcionesDeObra={opcionesDeObra} empresa={empresa} /> : null}
      {!abierta && pestana === 'creados' ? <CreadoAutomaticamente opcionesDeObra={opcionesDeObra} /> : null}
      {!abierta && pestana === 'esperados' ? <ReportesEsperados opcionesDeObra={opcionesDeObra} empresa={empresa} /> : null}

      {abierta || pestana !== 'historial' ? null : (
      <Seccion titulo="Historial">
        {/* Spec 050, RF-48, RF-75: una cifra por estado en lugar del selector. */}
        <CifrasDeEstado
          estados={ESTADOS_COMO_CIFRAS}
          conteos={propuestas.cargando ? null : contarPorEstado(propuestas.datos, { textoDe: () => [], estadoDe: (p) => p.estado, busqueda: '' })}
          elegido={estado}
          alElegir={setEstado}
        />
        {/* Spec 050, RF-25: los filtros en rejilla, con las etiquetas a la misma altura. */}
        <Formulario desnudo>
          {eligeOrigen ? (
            <Selector
              etiqueta="Origen"
              valor={origen}
              opciones={[
                { valor: 'todos', etiqueta: 'Todos' },
                { valor: 'grupo', etiqueta: `Grupo de ${nombreDeEmpresa(empresa!)}` },
                { valor: 'obras', etiqueta: 'Obras' },
              ]}
              onChange={(v) => setOrigen(v ?? 'todos')}
              ancho={ANCHOS_DE_CAMPO.medio}
            />
          ) : null}
          {esGerencia && !obraDeLaRuta && (!conGrupo || origen !== 'grupo') ? (
            <Selector
              etiqueta="Obra"
              valor={obraId}
              opciones={opcionesDeObra}
              onChange={setObraId}
              vacio="Todas las obras"
              permiteVacio
              ancho={ANCHOS_DE_CAMPO.medio}
            />
          ) : null}
          <CamposDeFechas filtro={fechas} />
        </Formulario>
        <>
          <Tabla
            columnas={columnas}
            filas={paginaDelHistorial.pagina}
            vacio={
              estado
                ? `No hay reportes en «${ESTADOS.find((e) => e.valor === estado)?.etiqueta ?? estado}» entre el ${desde} y el ${hasta}.`
                : `No hay reportes entre el ${desde} y el ${hasta}.`
            }
          />
          <Paginacion
            pagina={paginaDelHistorial.paginaActual}
            porPagina={POR_PAGINA}
            total={paginaDelHistorial.total}
            onCambiar={paginaDelHistorial.irAPagina}
          />
        </>
      </Seccion>
      )}
    </MarcoPantalla>
  );
}

/**
 * Los grupos de WhatsApp y su obra, para la gerencia (RF-8 a RF-13). Asociar es
 * elegir la obra y guardar; cambiarla, lo mismo. Al hacerlo, los pendientes del
 * grupo pasan a la bandeja de esa obra, y lo ya decidido se queda donde estaba.
 *
 * Desde la spec 038 (RF-1 a RF-3) un grupo también puede ser de una empresa —OCC o
 * Geolab—. Un solo selector, con las empresas arriba y las obras abajo, para no pedir
 * primero «obra o empresa»: el valor dice cuál es (`empresa:occ`, `obra:<id>`).
 */
function GruposDeWhatsapp({
  opcionesDeObra,
  alAsociar,
}: {
  opcionesDeObra: Opcion[];
  alAsociar: () => void;
}) {
  const grupos = useListado<GrupoFila>(useCallback(() => api.whatsapp.grupos.listar(), []));
  const [elegidas, setElegidas] = useState<Record<string, string | null>>({});
  const [hecho, setHecho] = useState<string | null>(null);

  // Spec 038: un grupo de OCC o de Geolab tampoco está sin asociar.
  const sinObra = grupos.datos.filter((g) => !g.obraId && !g.empresaId).length;

  // Spec 038 (RF-1, RF-2): las dos empresas que pueden tener grupo, arriba de las obras.
  const opcionesDeDueno: Opcion[] = [
    { valor: 'empresa:occ', etiqueta: 'OCC', detalle: 'Empresa' },
    { valor: 'empresa:geolab', etiqueta: 'Geolab', detalle: 'Empresa' },
    ...opcionesDeObra.map((o) => ({ ...o, valor: `obra:${o.valor}` })),
  ];
  const duenoActual = (g: GrupoFila) => (g.empresaId ? `empresa:${g.empresaId}` : g.obraId ? `obra:${g.obraId}` : null);

  async function asociar(grupo: GrupoFila) {
    const elegido = elegidas[grupo.id];
    if (!elegido) return;
    setHecho(null);
    const corte = elegido.indexOf(':');
    const tipo = elegido.slice(0, corte);
    const id = elegido.slice(corte + 1);
    const dueno = tipo === 'empresa' ? { empresaId: id as 'occ' | 'geolab' } : { obraId: id };
    const bien = await grupos.ejecutar(() => api.whatsapp.grupos.asociar(grupo.id, dueno));
    if (bien) {
      const nombre = opcionesDeDueno.find((o) => o.valor === elegido)?.etiqueta ?? 'la obra';
      setHecho(
        tipo === 'empresa'
          ? `«${grupo.nombre}» quedó en ${nombre}. Sus pendientes ya están en Reportes de WhatsApp de ${nombre}.`
          : `«${grupo.nombre}» quedó en ${nombre}. Sus pendientes ya están en esa bandeja.`,
      );
      setElegidas((antes) => ({ ...antes, [grupo.id]: null }));
      alAsociar();
    }
  }

  const columnas: Columna<GrupoFila>[] = [
    {
      clave: 'grupo',
      titulo: 'Grupo de WhatsApp',
      ancho: 250,
      pintar: (g) => <Celda lineas={2}>{g.nombre}</Celda>,
    },
    {
      clave: 'obra',
      // Spec 038 (RF-3): su obra o su empresa.
      titulo: 'Obra o empresa',
      ancho: 210,
      pintar: (g) =>
        g.obraNombre ? (
          <Celda lineas={2}>{g.obraNombre}</Celda>
        ) : g.empresaNombre ? (
          <Celda lineas={2}>{`${g.empresaNombre} (empresa)`}</Celda>
        ) : (
          <Etiqueta tono="atencion">Sin asociar</Etiqueta>
        ),
    },
    {
      clave: 'pendientes',
      titulo: 'Pendientes',
      ancho: 100,
      pintar: (g) => <Celda>{String(g.pendientes)}</Celda>,
    },
    {
      clave: 'ultimo',
      titulo: 'Último mensaje',
      ancho: 130,
      pintar: (g) => <Celda>{momento(g.ultimoMensajeEn)}</Celda>,
    },
    {
      clave: 'asociar',
      titulo: 'Asociar a',
      ancho: 260,
      pintar: (g) => (
        <Selector
          etiqueta={duenoActual(g) ? 'Cambiar a' : 'Obra o empresa'}
          valor={elegidas[g.id] ?? null}
          opciones={opcionesDeDueno.filter((o) => o.valor !== duenoActual(g))}
          onChange={(v) => setElegidas((antes) => ({ ...antes, [g.id]: v }))}
          vacio="Elija la obra o la empresa"
        />
      ),
    },
    {
      clave: 'accion', acciones: true,
      titulo: '',
      ancho: 110,
      // No por debajo de su botón: «Cambiar» y «Asociar» miden 91 (spec 022, RF-27).
      anchoMinimo: 94,
      pintar: (g) => (
        <Acciones>
          <Boton
            titulo={duenoActual(g) ? 'Cambiar' : 'Asociar'}
            tono={duenoActual(g) ? 'secundario' : 'primario'}
            deshabilitado={!elegidas[g.id]}
            onPress={() => asociar(g)}
          />
        </Acciones>
      ),
    },
  ];

  // Páginas de 15 (spec 025, RF-55 a RF-58).
  const paginaDeGrupos = usePaginacion(grupos.datos);

  return (
    <Seccion titulo="Grupos de WhatsApp">
      {sinObra > 0 ? (
        <Aviso tono="info">
          {sinObra === 1
            ? 'Hay un grupo sin asociar a una obra ni a una empresa: sus mensajes no salen en ninguna bandeja hasta que lo asocie.'
            : `Hay ${sinObra} grupos sin asociar a una obra ni a una empresa: sus mensajes no salen en ninguna bandeja hasta que los asocie.`}
        </Aviso>
      ) : null}
      {grupos.error ? <Aviso tono="error">{grupos.error}</Aviso> : null}
      {hecho ? <Aviso tono="exito">{hecho}</Aviso> : null}
      <>
        <Tabla columnas={columnas} filas={paginaDeGrupos.pagina} vacio="Todavía no ha llegado ningún grupo." />
        <Paginacion
          pagina={paginaDeGrupos.paginaActual}
          porPagina={POR_PAGINA}
          total={paginaDeGrupos.total}
          onCambiar={paginaDeGrupos.irAPagina}
        />
      </>
    </Seccion>
  );
}
