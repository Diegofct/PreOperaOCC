/**
 * Un día abierto de la Bitácora de OCC (spec 038, RF-8 a RF-9f, RF-12a, RF-18 a RF-20,
 * RF-24, D12): sus cinco secciones, filtros por equipo y por estado, y corregir, cerrar y
 * anular.
 *
 * ── Se pide el día entero y se filtra aquí ──
 *
 * La corrección manda cada sección entera (`PATCH`): si la pantalla tuviera solo lo
 * filtrado, corregir un renglón con un filtro puesto borraría los demás. Por eso el día se
 * pide sin filtro y se filtra con la misma regla del servidor, `filtrarDia`.
 *
 * ── Corregir sin una pantalla de edición entera ──
 *
 * Lo que llega por WhatsApp casi siempre está bien y lo que falla es un renglón: el estado
 * o el motivo de un equipo, el tipo o la descripción de un trabajo, o uno que sobra. Por eso
 * se corrige renglón por renglón, en una ventana, y se quita con confirmación. Cerrada, solo
 * se ve; para cambiarla se anula (RF-19, RF-20).
 *
 * Lo que llegó y no se pudo confirmar va debajo de la tabla de su sección, con su marca (spec
 * 060, RF-1 a RF-5). Los filtros no lo esconden: todavía no se sabe de qué equipo es.
 *
 * Lo que llegó después del cierre va al final, en un anexo que no es parte del documento; impreso,
 * en su propia página (060/RF-52 a RF-54).
 */
import { useCallback, useMemo, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Radio, Spacing, TextoPanel } from '@/constants/theme';
import { api, ErrorApi } from '@/features/panel/cliente-api';
import {
  Acciones,
  AccionesFormulario,
  ANCHOS_DE_CAMPO,
  Aviso,
  Boton,
  Campo,
  Celda,
  Confirmacion,
  Etiqueta,
  Formulario,
  Modal,
  Seccion,
  Selector,
  Tabla,
  type Columna,
} from '@/features/panel/componentes';
import type { BitacoraDeEmpresaDelDia } from '@/features/panel/contratos';
import { MarcoPantalla, useListado } from '@/features/panel/marco';
import { useAccionDeVentana } from '@/features/panel/usar-accion-de-ventana';
import { usePersona } from '@/features/panel/sesion';
import { AccionesPorConfirmar } from '@/features/panel/whatsapp/acciones-por-confirmar';
import { RenglonesPorConfirmar, type LecturaDeRenglon } from '@/features/panel/whatsapp/renglon-por-confirmar';
import {
  bloqueDelApartado,
  equipoDelApartado,
  claveDelEquipo,
  estadoActual,
  filtrarDia,
  lecturaDelApartado,
  momentoEnColombia,
  NOMBRE_DE_SECCION_DE_EMPRESA,
  NOMBRE_DE_TIPO_DE_TRABAJO,
  NOMBRE_DEL_CAMBIO,
  NOMBRE_DEL_ESTADO,
  TIPOS_DE_TRABAJO,
  type ActividadDeMantenimiento,
  type BloqueDelDia,
  type EquipoDelRenglon,
  type EstadoDeEquipo,
  type EstadoDelEquipo,
  type PendienteDelDia,
  type TipoDeTrabajo,
  type TrabajoDeMantenimiento,
} from '@/shared/rules/bitacora-occ';
import { fechaDelCorte } from '@/shared/rules/cortes';
import { alcanza } from '@/shared/rules/permisos';
import { avisoDeSinConfirmar, candidatosDe, type RenglonDelDiaSinConfirmar } from '@/shared/rules/por-confirmar';
import { claveDeNombreEnWhatsapp } from '@/shared/rules/whatsapp';

import { PARTES_DE_LA_HOJA, useHojaDeImpresion } from './hoja-de-impresion-occ';

type Correccion = Partial<Pick<BitacoraDeEmpresaDelDia, 'estadoEquipos' | 'trabajos' | 'actividades' | 'pendientes'>>;

export function DiaDeLaBitacoraDeOcc({ fecha, alVolver }: { fecha: string; alVolver: () => void }) {
  const { rol } = usePersona();
  const cargado = useListado<BitacoraDeEmpresaDelDia>(
    useCallback(() => api.bitacoraDeEmpresa.dia('occ', fecha).then((d) => [d]), [fecha]),
  );
  const dia = cargado.datos[0] ?? null;
  const [equipo, setEquipo] = useState<string | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [editandoEstado, setEditandoEstado] = useState<EstadoDelEquipo | null>(null);
  const [editandoTrabajo, setEditandoTrabajo] = useState<TrabajoDeMantenimiento | null>(null);
  const [porQuitar, setPorQuitar] = useState<{ seccion: 'trabajos' | 'actividades' | 'pendientes'; id: string; texto: string } | null>(null);
  const [cerrando, setCerrando] = useState(false);
  const [anulando, setAnulando] = useState(false);
  const [hecho, setHecho] = useState<string | null>(null);
  useHojaDeImpresion();

  const visto = useMemo(
    () => (dia ? filtrarDia(dia, { equipo, estado: (estado as EstadoDeEquipo | null) ?? null }) : null),
    [dia, equipo, estado],
  );

  if (!dia || !visto) {
    return (
      <MarcoPantalla titulo={`Bitácora de OCC · ${fechaDelCorte(fecha)}`} descripcion="" error={cargado.error} cargando={cargado.cargando}>
        <Acciones>
          <Boton titulo="← Volver a los días" tono="secundario" onPress={alVolver} />
        </Acciones>
      </MarcoPantalla>
    );
  }

  const cerrada = dia.estado === 'cerrada';
  const puedeAtender = !cerrada && alcanza(rol, 'bitacora_empresa', 'escribir');
  const nombre = (e: EquipoDelRenglon | null) => (e ? (e.vehiculoId ? (dia.equipos[e.vehiculoId] ?? e.escrito) : e.escrito) : '—');
  /** Lo que escribieron, si el nombre del equipo no lo dice ya: «PRU 044» está en «Volqueta PRU044» (060/RF-46). */
  const comoLoEscribieron = (e: EquipoDelRenglon | null) =>
    e?.vehiculoId && e.escrito && !claveDeNombreEnWhatsapp(nombre(e)).includes(claveDeNombreEnWhatsapp(e.escrito)) ? e.escrito : null;
  /** El equipo con la nota de la placa mal escrita (RF-12a), en dos renglones. */
  const celdaDeEquipo = (e: EquipoDelRenglon | null) => (
    <View style={estilos.celdaDoble}>
      <Text style={estilos.fuerte}>{nombre(e)}</Text>
      {comoLoEscribieron(e) ? <Text style={estilos.apoyo}>{`Escribieron «${comoLoEscribieron(e)}»`}</Text> : null}
      {e?.posiblePlaca ? (
        <Text style={estilos.apoyo}>{`Posiblemente sea la placa registrada ${e.posiblePlaca.placa}`}</Text>
      ) : null}
    </View>
  );

  /** Las opciones del filtro de equipo: los que nombra el día, una vez cada uno. */
  const equipos = [
    ...new Map(
      [...dia.estadoEquipos, ...dia.trabajos, ...dia.actividades.map((a) => a.equipo), ...dia.pendientes.map((p) => p.equipo)]
        .filter((e): e is EquipoDelRenglon => !!e)
        .map((e) => [claveDelEquipo(e), { valor: claveDelEquipo(e), etiqueta: nombre(e) }]),
    ).values(),
  ].sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'));

  async function corregir(cambios: Correccion, mensaje: string) {
    await api.bitacoraDeEmpresa.corregir('occ', fecha, { version: dia!.version, ...cambios });
    setHecho(mensaje);
    cargado.recargar();
  }

  const columnasDeEstado: Columna<EstadoDelEquipo>[] = [
    { clave: 'equipo', titulo: 'Equipo', ancho: 230, pintar: (r) => celdaDeEquipo(r) },
    {
      clave: 'lista',
      titulo: 'Según la lista',
      ancho: 240,
      pintar: (r) => (
        <View style={estilos.celdaDoble}>
          <Text style={estilos.fuerte}>{r.estado ? NOMBRE_DEL_ESTADO[r.estado] : 'No estaba en la lista'}</Text>
          {r.motivo ? <Text style={estilos.apoyo}>{r.motivo}</Text> : null}
        </View>
      ),
    },
    {
      clave: 'cambios',
      titulo: 'En el día',
      ancho: 280,
      pintar: (r) =>
        r.cambios.length === 0 ? (
          <Celda>—</Celda>
        ) : (
          <View style={estilos.celdaDoble}>
            {r.cambios.map((c) => (
              <Text key={`${c.mensajeId}|${c.estado}`} style={estilos.texto}>
                {`${c.hora} · ${NOMBRE_DEL_CAMBIO[c.estado]}${c.texto ? ` — ${c.texto}` : ''}`}
              </Text>
            ))}
          </View>
        ),
    },
    {
      clave: 'final',
      titulo: 'Quedó',
      ancho: 120,
      pintar: (r) => {
        const final = estadoActual(r);
        return final ? (
          <Etiqueta tono={final === 'operativo' ? 'bueno' : 'malo'}>{NOMBRE_DEL_ESTADO[final]}</Etiqueta>
        ) : (
          <Celda>—</Celda>
        );
      },
    },
    { clave: 'reporto', titulo: 'Reportó', ancho: 140, pintar: (r) => <Celda lineas={2}>{r.origen?.reportadoPor ?? '—'}</Celda> },
    {
      clave: 'accion', acciones: true,
      titulo: '',
      ancho: 110,
      anchoMinimo: 94,
      pintar: (r) =>
        cerrada ? null : <Boton titulo="Corregir" tono="secundario" onPress={() => setEditandoEstado(r)} />,
    },
  ];

  const columnasDeTrabajos: Columna<TrabajoDeMantenimiento>[] = [
    { clave: 'hora', titulo: 'Hora', ancho: 70, pintar: (t) => <Celda>{t.hora}</Celda> },
    { clave: 'equipo', principal: true, titulo: 'Equipo', ancho: 210, pintar: (t) => celdaDeEquipo(t) },
    { clave: 'tipo', titulo: 'Tipo', ancho: 170, pintar: (t) => <Celda>{NOMBRE_DE_TIPO_DE_TRABAJO[t.tipo]}</Celda> },
    { clave: 'descripcion', titulo: 'Qué se hizo', ancho: 370, pintar: (t) => <Celda lineas={3}>{t.descripcion}</Celda> },
    { clave: 'reporto', titulo: 'Reportó', ancho: 130, pintar: (t) => <Celda lineas={2}>{t.reportadoPor}</Celda> },
    {
      clave: 'accion', acciones: true,
      titulo: '',
      ancho: 110,
      anchoMinimo: 94,
      pintar: (t) =>
        cerrada ? null : (
          <Acciones>
            <Boton titulo="Corregir" tono="secundario" onPress={() => setEditandoTrabajo(t)} />
            <Boton
              titulo="Quitar"
              tono="peligro"
              onPress={() => setPorQuitar({ seccion: 'trabajos', id: t.id, texto: `el trabajo «${t.descripcion}»` })}
            />
          </Acciones>
        ),
    },
  ];

  const columnasDeActividades: Columna<ActividadDeMantenimiento>[] = [
    { clave: 'persona', titulo: 'Persona', ancho: 180, pintar: (a) => <Celda lineas={2}>{a.persona}</Celda> },
    { clave: 'actividad', titulo: 'Actividad', ancho: 520, pintar: (a) => <Celda lineas={3}>{a.descripcion}</Celda> },
    { clave: 'equipo', titulo: 'Equipo', ancho: 220, pintar: (a) => (a.equipo ? celdaDeEquipo(a.equipo) : <Celda>—</Celda>) },
    {
      clave: 'accion', acciones: true,
      titulo: '',
      ancho: 110,
      anchoMinimo: 94,
      pintar: (a) =>
        cerrada ? null : (
          <Boton
            titulo="Quitar"
            tono="peligro"
            onPress={() => setPorQuitar({ seccion: 'actividades', id: a.id, texto: `la actividad «${a.descripcion}»` })}
          />
        ),
    },
  ];

  const columnasDePendientes: Columna<PendienteDelDia>[] = [
    { clave: 'texto', titulo: 'Pendiente', ancho: 640, pintar: (p) => <Celda lineas={3}>{p.texto}</Celda> },
    { clave: 'equipo', titulo: 'Equipo', ancho: 260, pintar: (p) => (p.equipo ? celdaDeEquipo(p.equipo) : <Celda>—</Celda>) },
    {
      clave: 'accion', acciones: true,
      titulo: '',
      ancho: 110,
      anchoMinimo: 94,
      pintar: (p) =>
        cerrada ? null : (
          <Boton titulo="Quitar" tono="peligro" onPress={() => setPorQuitar({ seccion: 'pendientes', id: p.id, texto: `el pendiente «${p.texto}»` })} />
        ),
    },
  ];

  const delBloque = (bloque: BloqueDelDia) => dia.sinConfirmar.filter((r) => bloqueDelApartado(r.seccion) === bloque);
  /** Lo que se leyó de un renglón sin confirmar y, si puede estar repetido, con cuál (060/RF-17). */
  const leerApartado = (r: RenglonDelDiaSinConfirmar): LecturaDeRenglon => {
    const { titulo, detalle } = lecturaDelApartado(r.seccion, r.datos);
    // Ya se sabe qué equipo es y le falta otra cosa: su nombre, con lo que escribieron (060/RF-46).
    const suyo = dia.equipos[equipoDelApartado(r.datos) ?? ''];
    const loEscrito = typeof r.datos?.escrito === 'string' ? r.datos.escrito.trim() : '';
    const otro = r.repiteA ? dia.estadoEquipos.find((e) => e.id === r.repiteA) : null;
    const comoEsta = otro ? estadoActual(otro) : null;
    // El nombre del panel puede ser una placa que no está en el mensaje: va con lo que escribieron.
    const escrito = otro && otro.escrito && otro.escrito !== nombre(otro) ? ` «${otro.escrito}»` : '';
    return {
      titulo: suyo && r.seccion !== 'actividades' ? `${suyo}${loEscrito && loEscrito !== suyo ? ` «${loEscrito}»` : ''}` : titulo,
      detalle,
      seccion: NOMBRE_DE_SECCION_DE_EMPRESA[r.seccion],
      repiteA: otro ? `${nombre(otro)}${escrito}${comoEsta ? ` (${NOMBRE_DEL_ESTADO[comoEsta]})` : ''}, que ya está en «Estado de los equipos».` : null,
    };
  };
  /** Qué pasa si un estado se guarda con un equipo que ya tiene el suyo ese día (060/RF-16, RF-19). */
  const avisoDelEquipo = (r: RenglonDelDiaSinConfirmar, vehiculoId: string): string | null => {
    const ya = r.seccion === 'estado_equipos' ? dia.estadoEquipos.find((e) => e.vehiculoId === vehiculoId && e.estado) : null;
    if (!ya?.estado) return null;
    // Con ese equipo entre los suyos y sin la marca de repetido, alguien ya dijo que no lo es.
    const yaDijeronQueNo = r.estado !== 'posible_repetido' && r.estado !== 'por_revisar' && [equipoDelApartado(r.datos), ...candidatosDe(r.datos)].includes(vehiculoId);
    return `Este equipo ya tiene su estado en este día: ${NOMBRE_DEL_ESTADO[ya.estado]}. ${
      yaDijeronQueNo ? 'Al guardar, este renglón lo reemplaza.' : 'Al guardar, este renglón queda como posible repetido y el otro no cambia.'
    }`;
  };
  const porConfirmar = (bloque: BloqueDelDia) => (
    <RenglonesPorConfirmar
      renglones={delBloque(bloque)}
      fecha={fecha}
      leer={leerApartado}
      acciones={
        puedeAtender
          ? (r, lectura) => (
              <AccionesPorConfirmar
                renglon={r}
                titulo={lectura.titulo}
                fecha={fecha}
                avisoDelEquipo={(vehiculoId) => avisoDelEquipo(r, vehiculoId)}
                alCambiar={cargado.recargar}
              />
            )
          : undefined
      }
      nota={equipo || estado ? 'El filtro no los esconde: todavía no se sabe de qué equipo son.' : null}
    />
  );

  const fotos = dia.fotos.filter((f) => !f.quitada);
  // Con un filtro puesto, una sección vacía es por el filtro, no porque falte el reporte.
  const conFiltro = !!equipo || !!estado;
  const vacio = (sinFiltro: string, bloque?: BloqueDelDia) =>
    conFiltro ? 'Nada con este filtro.' : bloque && delBloque(bloque).length > 0 ? 'Nada confirmado todavía.' : sinFiltro;
  const cuandoSeCerro = dia.cerradoEn ? `Esta bitácora se cerró el ${momentoEnColombia(Date.parse(dia.cerradoEn))}.` : '';
  const resumen = () => `Al final del día: ${equiposEn(dia.operativos, 'operativo')} y ${equiposEn(dia.inoperativos, 'inoperativo')}.`;
  /** Lo que el papel tiene que decir porque no se ven los avisos ni los filtros de la pantalla. */
  const notasImpresas = () =>
    [
      cerrada ? cuandoSeCerro : 'Esta bitácora todavía no está cerrada.',
      resumen(),
      dia.fechaDudosa && !cerrada ? 'Fecha dudosa.' : '',
      conFiltro
        ? `Filtrada: ${[equipo ? equipos.find((e) => e.valor === equipo)?.etiqueta : null, estado ? NOMBRE_DEL_ESTADO[estado as EstadoDeEquipo] : null].filter(Boolean).join(', ')}. No es el día entero.`
        : '',
    ].filter((n) => n !== '');
  const equiposEn = (n: number, estadoDe: string) => `${n} ${n === 1 ? 'equipo' : 'equipos'} ${estadoDe}${n === 1 ? '' : 's'}`;

  return (
    <MarcoPantalla
      titulo={`Bitácora de OCC · ${fechaDelCorte(fecha)}`}
      descripcion={resumen()}
      error={cargado.error}
      cargando={cargado.cargando}
      // Spec 050, RF-30: cerrar y anular el día van en el encabezado; volver y el estado, en el cuerpo.
      acciones={
        <>
          {!cerrada ? <Boton titulo="Cerrar el día" onPress={() => setCerrando(true)} /> : null}
          <Boton
            titulo="Imprimir"
            tono="secundario"
            onPress={() => {
              if (Platform.OS === 'web') window.print();
            }}
          />
          <Boton titulo="Anular" tono="peligro" onPress={() => setAnulando(true)} />
        </>
      }
    >
      <Acciones>
        <Boton titulo="← Volver a los días" tono="secundario" onPress={alVolver} />
        <Etiqueta tono={cerrada ? 'neutro' : dia.estado === 'incompleta' ? 'atencion' : 'bueno'}>
          {cerrada ? 'Cerrada' : dia.estado === 'incompleta' ? 'Incompleta' : dia.estado === 'en_espera' ? 'En espera' : 'Armada'}
        </Etiqueta>
      </Acciones>

      {dia.fechaDudosa && !cerrada ? (
        <Aviso tono="info">
          Fecha dudosa: la lista de equipos de este día decía un día que ya había pasado, o llegó de noche para el mismo día.
          Revísela antes de cerrar: si era de otro día, corrija los equipos o anule esta bitácora.
        </Aviso>
      ) : null}
      {cerrada ? <Aviso tono="info">Esta bitácora está cerrada: no se cambia. Para corregirla, anúlela.</Aviso> : null}
      {hecho ? <Aviso tono="exito">{hecho}</Aviso> : null}
      {dia.anuladas.length > 0 ? (
        <Aviso tono="info">
          {`Este día tiene ${dia.anuladas.length === 1 ? 'una bitácora anulada' : `${dia.anuladas.length} bitácoras anuladas`}: ${dia.anuladas.map((a) => a.motivo).join(' · ')}`}
        </Aviso>
      ) : null}

      {/* Spec 050, RF-25: los filtros en rejilla, no en el grupo de botones. */}
      <Formulario desnudo>
        <Selector etiqueta="Equipo" valor={equipo} opciones={equipos} onChange={setEquipo} permiteVacio vacio="Todos los equipos" ancho={ANCHOS_DE_CAMPO.medio} />
        <Selector
          etiqueta="Quedó"
          valor={estado}
          opciones={[
            { valor: 'operativo', etiqueta: 'Operativos' },
            { valor: 'inoperativo', etiqueta: 'Inoperativos' },
          ]}
          onChange={setEstado}
          permiteVacio
          vacio="Todos"
          ancho={ANCHOS_DE_CAMPO.medio}
        />
      </Formulario>

      <View id={PARTES_DE_LA_HOJA.hoja} style={estilos.hoja}>
        <View id={PARTES_DE_LA_HOJA.encabezado} style={estilos.soloImpreso}>
          <Text style={estilos.tituloImpreso}>{`Bitácora de OCC · ${fechaDelCorte(fecha)}`}</Text>
          <Text style={estilos.apoyo}>{notasImpresas().join(' ')}</Text>
        </View>
        <Seccion titulo="Estado de los equipos">
          <Tabla columnas={columnasDeEstado} filas={visto.estadoEquipos} vacio={vacio('Todavía no llega la lista de equipos de este día.', 'equipos')} />
          {porConfirmar('equipos')}
        </Seccion>
        <Seccion titulo="Trabajos de mantenimiento">
          <Tabla columnas={columnasDeTrabajos} filas={visto.trabajos} vacio={vacio('Sin trabajos de mantenimiento este día.', 'trabajos')} />
          {porConfirmar('trabajos')}
        </Seccion>
        {delBloque('lecturas').length > 0 ? (
          <Seccion titulo="Lecturas de medidor sin confirmar">{porConfirmar('lecturas')}</Seccion>
        ) : null}
        <Seccion titulo="Actividades del personal de mantenimiento">
          <Tabla columnas={columnasDeActividades} filas={visto.actividades} vacio={vacio('Todavía no llega el informe de este día.', 'actividades')} />
          {porConfirmar('actividades')}
        </Seccion>
        <Seccion titulo="Pendientes">
          <Tabla columnas={columnasDePendientes} filas={visto.pendientes} vacio={vacio('Sin pendientes este día.', 'pendientes')} />
          {porConfirmar('pendientes')}
        </Seccion>
        {delBloque('otros').length > 0 ? <Seccion titulo="Otros reportes sin confirmar">{porConfirmar('otros')}</Seccion> : null}
        <Seccion titulo="Fotos del día">
          {fotos.length === 0 ? (
            <Text style={estilos.apoyo}>Sin fotos este día.</Text>
          ) : (
            <View style={estilos.cuadricula}>
              {fotos.map((f) => (
                <Image key={f.id} source={{ uri: `/api/panel/media/${f.mediaId}` }} style={estilos.miniatura} resizeMode="cover" />
              ))}
            </View>
          )}
        </Seccion>
        {dia.anexo.length > 0 ? (
          <View id={PARTES_DE_LA_HOJA.anexo} style={estilos.anexo}>
            <View id={PARTES_DE_LA_HOJA.tituloDelAnexo} style={estilos.soloImpreso}>
              <Text style={estilos.tituloImpreso}>{`Anexo de la Bitácora de OCC · ${fechaDelCorte(fecha)}`}</Text>
            </View>
            <Seccion titulo="Llegó después del cierre">
              <RenglonesPorConfirmar
                anexo
                renglones={dia.anexo}
                fecha={fecha}
                leer={leerApartado}
                nota={`${cuandoSeCerro} Esto llegó después: no es parte de la bitácora cerrada ni la cambia.`}
              />
            </Seccion>
          </View>
        ) : null}
      </View>

      {editandoEstado ? (
        <VentanaEstado
          renglon={editandoEstado}
          nombre={nombre(editandoEstado)}
          onCerrar={() => setEditandoEstado(null)}
          onGuardar={async (cambio) => {
            await corregir(
              { estadoEquipos: dia.estadoEquipos.map((r) => (r.id === editandoEstado.id ? { ...r, ...cambio } : r)) },
              `${nombre(editandoEstado)} quedó corregido.`,
            );
            setEditandoEstado(null);
          }}
        />
      ) : null}
      {editandoTrabajo ? (
        <VentanaTrabajo
          trabajo={editandoTrabajo}
          nombre={nombre(editandoTrabajo)}
          onCerrar={() => setEditandoTrabajo(null)}
          onGuardar={async (cambio) => {
            await corregir(
              { trabajos: dia.trabajos.map((t) => (t.id === editandoTrabajo.id ? { ...t, ...cambio } : t)) },
              'El trabajo quedó corregido.',
            );
            setEditandoTrabajo(null);
          }}
        />
      ) : null}
      {porQuitar ? (
        <Confirmacion
          titulo="Quitar"
          aviso={`Se quita ${porQuitar.texto} de la bitácora de este día. El mensaje de WhatsApp no se borra.`}
          confirmar="Quitar"
          onConfirmar={async () => {
            const { seccion, id } = porQuitar;
            await corregir(
              seccion === 'trabajos'
                ? { trabajos: dia.trabajos.filter((t) => t.id !== id) }
                : seccion === 'actividades'
                  ? { actividades: dia.actividades.filter((a) => a.id !== id) }
                  : { pendientes: dia.pendientes.filter((p) => p.id !== id) },
              'Quedó quitado.',
            );
            setPorQuitar(null);
          }}
          onCancelar={() => setPorQuitar(null)}
        />
      ) : null}
      {cerrando && !cerrada ? (
        <Confirmacion
          titulo="Cerrar el día"
          aviso={[
            avisoDeSinConfirmar(dia.sinConfirmar),
            `La bitácora de OCC del ${fechaDelCorte(fecha)} queda cerrada: ya no se cambia${dia.sinConfirmar.length > 0 ? ', y esos renglones quedan como están' : ''}. Lo que llegue después por WhatsApp va a su anexo.`,
          ]
            .filter(Boolean)
            .join('\n\n')}
          confirmar="Cerrar el día"
          onConfirmar={async () => {
            try {
              await api.bitacoraDeEmpresa.cerrar('occ', fecha, { version: dia.version, sinConfirmar: dia.sinConfirmar.length });
            } catch (fallo) {
              // Cambió algo mientras tanto: la ventana sigue abierta, con la cuenta nueva (060/RF-49).
              if (fallo instanceof ErrorApi && fallo.estado === 409) cargado.recargar();
              throw fallo;
            }
            setCerrando(false);
            setHecho('El día quedó cerrado.');
            cargado.recargar();
          }}
          onCancelar={() => setCerrando(false)}
        />
      ) : null}
      {anulando ? (
        <VentanaAnular
          fecha={fecha}
          onCerrar={() => setAnulando(false)}
          onAnular={async (motivo) => {
            await api.bitacoraDeEmpresa.anular('occ', fecha, dia.version, motivo);
            setAnulando(false);
            alVolver();
          }}
        />
      ) : null}
    </MarcoPantalla>
  );
}

/** Corregir el estado y el motivo de un equipo en la lista del día (RF-18). */
function VentanaEstado({
  renglon,
  nombre,
  onCerrar,
  onGuardar,
}: {
  renglon: EstadoDelEquipo;
  nombre: string;
  onCerrar: () => void;
  onGuardar: (cambio: { estado: EstadoDeEquipo | null; motivo: string }) => Promise<void>;
}) {
  const [estado, setEstado] = useState<string | null>(renglon.estado);
  const [motivo, setMotivo] = useState(renglon.motivo);
  const accion = useAccionDeVentana();
  return (
    <Modal titulo={`Corregir ${nombre}`} onCerrar={onCerrar} angosta>
      {accion.error ? <Aviso tono="error">{accion.error}</Aviso> : null}
      <Formulario>
        <Selector
          etiqueta="Según la lista"
          valor={estado}
          opciones={[
            { valor: 'operativo', etiqueta: 'Operativo' },
            { valor: 'inoperativo', etiqueta: 'Inoperativo' },
          ]}
          onChange={setEstado}
          permiteVacio
          vacio="No estaba en la lista"
          ancho={220}
        />
        <Campo etiqueta="Motivo u observación" valor={motivo} onChange={setMotivo} multilinea />
        <AccionesFormulario>
          <Acciones>
            <Boton
              titulo={accion.ejecutando ? 'Guardando…' : 'Guardar'}
              deshabilitado={accion.ejecutando}
              onPress={() => accion.ejecutar(() => onGuardar({ estado: (estado as EstadoDeEquipo | null) ?? null, motivo: motivo.trim() }))}
            />
            <Boton titulo="Cancelar" tono="secundario" onPress={onCerrar} />
          </Acciones>
        </AccionesFormulario>
      </Formulario>
    </Modal>
  );
}

/** Corregir el tipo y la descripción de un trabajo (RF-18). */
function VentanaTrabajo({
  trabajo,
  nombre,
  onCerrar,
  onGuardar,
}: {
  trabajo: TrabajoDeMantenimiento;
  nombre: string;
  onCerrar: () => void;
  onGuardar: (cambio: { tipo: TipoDeTrabajo; descripcion: string }) => Promise<void>;
}) {
  const [tipo, setTipo] = useState<string | null>(trabajo.tipo);
  const [descripcion, setDescripcion] = useState(trabajo.descripcion);
  const accion = useAccionDeVentana();
  const falta = !tipo || descripcion.trim() === '';
  return (
    <Modal titulo={`Corregir el trabajo de ${nombre}`} onCerrar={onCerrar} angosta>
      {accion.error ? <Aviso tono="error">{accion.error}</Aviso> : null}
      <Formulario>
        <Selector
          etiqueta="Tipo"
          obligatorio
          valor={tipo}
          opciones={TIPOS_DE_TRABAJO.map((t) => ({ valor: t, etiqueta: NOMBRE_DE_TIPO_DE_TRABAJO[t] }))}
          onChange={setTipo}
          ancho={280}
        />
        <Campo etiqueta="Qué se hizo" obligatorio valor={descripcion} onChange={setDescripcion} multilinea />
        <AccionesFormulario>
          <Acciones>
            <Boton
              titulo={accion.ejecutando ? 'Guardando…' : 'Guardar'}
              deshabilitado={accion.ejecutando || falta}
              onPress={() => accion.ejecutar(() => onGuardar({ tipo: tipo as TipoDeTrabajo, descripcion: descripcion.trim() }))}
            />
            <Boton titulo="Cancelar" tono="secundario" onPress={onCerrar} />
          </Acciones>
        </AccionesFormulario>
      </Formulario>
    </Modal>
  );
}

/** Anular el día con motivo (RF-20): no se borra, y el día queda libre para otra. */
function VentanaAnular({
  fecha,
  onCerrar,
  onAnular,
}: {
  fecha: string;
  onCerrar: () => void;
  onAnular: (motivo: string) => Promise<void>;
}) {
  const [motivo, setMotivo] = useState('');
  const accion = useAccionDeVentana();
  return (
    <Modal titulo={`Anular la bitácora de OCC del ${fechaDelCorte(fecha)}`} onCerrar={onCerrar} angosta>
      <Aviso tono="info">
        No se borra: queda anulada, con quién, cuándo y por qué. El siguiente mensaje de este día abre otra.
      </Aviso>
      {accion.error ? <Aviso tono="error">{accion.error}</Aviso> : null}
      <Formulario>
        <Campo etiqueta="Motivo" obligatorio valor={motivo} onChange={setMotivo} multilinea />
        <AccionesFormulario>
          <Acciones>
            <Boton
              titulo={accion.ejecutando ? 'Anulando…' : 'Anular'}
              tono="peligro"
              deshabilitado={accion.ejecutando || motivo.trim() === ''}
              onPress={() => accion.ejecutar(() => onAnular(motivo.trim()))}
            />
            <Boton titulo="Cancelar" tono="secundario" onPress={onCerrar} />
          </Acciones>
        </AccionesFormulario>
      </Formulario>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  hoja: { gap: Spacing.three + Spacing.one },
  /** Solo en el papel: lo muestra la hoja de impresión. */
  soloImpreso: { display: 'none', gap: Spacing.half },
  tituloImpreso: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.titulo, fontWeight: '700', color: Panel.texto },
  /** Una línea gruesa lo separa del documento cerrado. */
  anexo: { marginTop: Spacing.three, paddingTop: Spacing.three, borderTopWidth: 2, borderTopColor: Panel.texto },
  celdaDoble: { gap: Spacing.half, alignItems: 'flex-start' },
  fuerte: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '600', color: Panel.texto },
  texto: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
  cuadricula: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  miniatura: { width: 200, aspectRatio: 4 / 3, borderRadius: Radio.sm, backgroundColor: Panel.borde },
});
