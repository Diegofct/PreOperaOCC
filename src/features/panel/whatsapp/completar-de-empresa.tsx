/**
 * Completar un renglón del grupo de una empresa en «No se pudo guardar» (spec 038, RF-11,
 * RF-12c, RF-14, RF-26).
 *
 * Lo que casi siempre falta es el equipo: el grupo de OCC lo nombró de una forma que no se
 * reconoce («Grúa», una placa que no existe). Aquí se elige de la flota y, según la sección,
 * se ajusta lo demás: el estado del equipo en la lista, lo que pasó en el día, el trabajo o la
 * lectura. El servidor lo vuelve a leer con las mismas reglas que si hubiera llegado bien; lo
 * que siga sin cuadrar vuelve como falta, con su motivo.
 *
 * ── Desde la bitácora de su día (spec 060, RF-37, RF-43, RF-47) ──
 *
 * Ahí basta con elegir el equipo: lo que siga faltando queda «por completar» y no es un error, así
 * que el botón no exige los demás campos. En «No se pudo guardar» sí, porque el renglón no tiene
 * dónde quedar a medias.
 *
 * Aparte de la ventana de las obras porque sus campos son otros y no necesita el detalle del
 * mensaje: el grupo de OCC no tiene un reporte de obra que revisar.
 */
import { useCallback, useState } from 'react';

import {
  cambioDeEstadoDeTexto,
  equipoDelApartado,
  estadoDeEquipoDeTexto,
  NOMBRE_DE_SECCION_DE_EMPRESA,
  NOMBRE_DE_TIPO_DE_TRABAJO,
  TIPOS_DE_TRABAJO,
  tipoDeTrabajoDeTexto,
} from '@/shared/rules/bitacora-occ';
import { leerLectura } from '@/shared/rules/lecturas';
import { candidatosDe } from '@/shared/rules/por-confirmar';
import { identificacionDelVehiculo } from '@/shared/rules/vehiculos';

import { useAvisos } from '../avisos';
import { api, ErrorApi, mensajeDe } from '../cliente-api';
import { AccionesFormulario, ANCHOS_DE_CAMPO, Aviso, Ayuda, Boton, Campo, Formulario, Modal, Selector } from '../componentes';
import type { ExcepcionFila, VehiculoFila } from '../contratos';
import { useListado } from '../marco';

/** Las que se completan aquí; lo demás (la bitácora cerrada) se reintenta. */
export const SE_COMPLETAN_EN_EMPRESA = ['estado_equipos', 'cambios', 'trabajos', 'lecturas', 'actividades', 'pendientes'];

/** Donde el equipo es opcional: una viñeta del informe o un pendiente pueden no ser de ninguno. */
const SIN_EQUIPO_OBLIGATORIO = ['actividades', 'pendientes'];

type Datos = Record<string, unknown>;

const texto = (v: unknown) => (typeof v === 'string' ? v : '');

/** Cómo quedó el renglón, como lo responde el servidor. */
type ComoQuedo = Awaited<ReturnType<typeof api.whatsapp.excepciones.guardar>>;

/** Lo escrito en el mensaje, como una opción del selector: si no es ninguna, que se elija. */
function estadoInicial(seccion: string, escrito: string): string | null {
  if (seccion === 'estado_equipos') return estadoDeEquipoDeTexto(escrito);
  return seccion === 'cambios' ? cambioDeEstadoDeTexto(escrito) : null;
}

export function VentanaCompletarDeEmpresa({
  excepcion,
  enBitacora = false,
  avisoDelEquipo,
  alCerrar,
  alGuardar,
}: {
  excepcion: Pick<ExcepcionFila, 'id' | 'seccion' | 'motivo' | 'datos' | 'fecha'>;
  /** Se abrió desde la bitácora de su día: puede quedar a medias (060/RF-43). */
  enBitacora?: boolean;
  /** Lo que hay que saber antes de guardarlo con ese equipo. */
  avisoDelEquipo?: (vehiculoId: string) => string | null;
  alCerrar: () => void;
  alGuardar: (como: ComoQuedo) => void;
}) {
  const vehiculos = useListado<VehiculoFila>(useCallback(() => api.vehiculos.listar(), []));
  const original = (excepcion.datos ?? {}) as Datos;
  const seccion = excepcion.seccion;
  const [vehiculoId, setVehiculoId] = useState<string | null>(equipoDelApartado(original));
  const [estado, setEstado] = useState<string | null>(estadoInicial(seccion, texto(original.estado)));
  const [persona, setPersona] = useState(texto(original.persona));
  const [detalle, setDetalle] = useState(texto(original.motivo) || texto(original.texto) || texto(original.descripcion));
  const [tipo, setTipo] = useState<string | null>(tipoDeTrabajoDeTexto(texto(original.tipo)));
  const [valor, setValor] = useState(original.valor === null || original.valor === undefined ? '' : String(original.valor));
  const [unidad, setUnidad] = useState<string | null>(texto(original.unidad) || null);
  const [faltas, setFaltas] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Spec 050, RF-57: un fallo al guardar va al aviso de abajo, que se queda hasta que se cierra.
  const avisos = useAvisos();
  const [guardando, setGuardando] = useState(false);

  // Los que puede ser, primero: son los que se van a elegir casi siempre.
  const candidatos = candidatosDe(original);
  const opcionesDeEquipo = vehiculos.datos
    .map((v) => ({
      valor: v.id,
      etiqueta: identificacionDelVehiculo({ placa: v.placa, tipo: v.tipoNombre, marca: v.marca, modelo: v.modelo }),
      detalle: `${candidatos.includes(v.id) ? 'Puede ser este · ' : ''}${v.obraNombre ?? 'Sin obra'}`,
    }))
    .sort((a, b) => Number(candidatos.includes(b.valor)) - Number(candidatos.includes(a.valor)));

  /** Lo que no se eligió no se manda: así el servidor deja lo que decía el mensaje. */
  function datosDelRenglon(): Datos {
    switch (seccion) {
      case 'estado_equipos':
        return { vehiculoId, estado: estado ?? undefined, motivo: detalle };
      case 'cambios':
        return { vehiculoId, estado: estado ?? undefined, texto: detalle };
      case 'trabajos':
        return { vehiculoId, tipo_trabajo: tipo ?? undefined, descripcion: detalle };
      case 'actividades':
        return { vehiculoId, persona, descripcion: detalle };
      case 'pendientes':
        return { vehiculoId, texto: detalle };
      default:
        // Con coma o con punto, «4.250,32» incluido (spec 039, RF-15).
        return { vehiculoId, valor: leerLectura(valor) ?? undefined, unidad: unidad ?? undefined };
    }
  }

  const faltaElEquipo = !vehiculoId && !SIN_EQUIPO_OBLIGATORIO.includes(seccion);
  const faltaOtraCosa =
    (seccion === 'estado_equipos' && !estado) ||
    (seccion === 'cambios' && !estado) ||
    (seccion === 'trabajos' && (!tipo || detalle.trim() === '')) ||
    (seccion === 'lecturas' && (!unidad || !((leerLectura(valor) ?? 0) > 0))) ||
    (seccion === 'actividades' && (persona.trim() === '' || detalle.trim() === '')) ||
    (seccion === 'pendientes' && detalle.trim() === '');
  const falta = faltaElEquipo || (faltaOtraCosa && !enBitacora);
  const avisoDeEste = vehiculoId ? avisoDelEquipo?.(vehiculoId) : null;

  async function guardar() {
    setGuardando(true);
    setError(null);
    setFaltas([]);
    try {
      alGuardar(await api.whatsapp.excepciones.guardar(excepcion.id, datosDelRenglon()));
    } catch (fallo) {
      const cuerpo = fallo instanceof ErrorApi ? (fallo.cuerpo as { faltas?: { mensaje: string }[] } | undefined) : undefined;
      setFaltas((cuerpo?.faltas ?? []).map((f) => f.mensaje));
      avisos.error(mensajeDe(fallo));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={`Completar: ${NOMBRE_DE_SECCION_DE_EMPRESA[seccion] ?? seccion}`} onCerrar={alCerrar}>
      <Ayuda>{`${enBitacora ? 'Por qué no está confirmado' : 'Por qué no se guardó'}: ${excepcion.motivo}`}</Ayuda>
      {texto(original.escrito) ? <Ayuda>{`En el mensaje decía: «${texto(original.escrito)}»`}</Ayuda> : null}
      {excepcion.fecha ? <Ayuda>{`Día: ${excepcion.fecha}`}</Ayuda> : null}
      {vehiculos.error ? <Aviso tono="error">{vehiculos.error}</Aviso> : null}
      {/* Spec 050, RF-25: en rejilla, como los formularios; la fila de la bitácora lleva relleno y línea propios. */}
      <Formulario desnudo>
        <Selector
          etiqueta="Equipo"
          obligatorio={!SIN_EQUIPO_OBLIGATORIO.includes(seccion)}
          permiteVacio={SIN_EQUIPO_OBLIGATORIO.includes(seccion)}
          valor={vehiculoId}
          opciones={opcionesDeEquipo}
          onChange={setVehiculoId}
          vacio={SIN_EQUIPO_OBLIGATORIO.includes(seccion) ? 'Ninguno' : 'Elija el equipo de la flota'}
          ancho={300}
        />
        {seccion === 'estado_equipos' ? (
          <>
            <Selector
              etiqueta="Según la lista"
              obligatorio
              valor={estado}
              opciones={[
                { valor: 'operativo', etiqueta: 'Operativo' },
                { valor: 'inoperativo', etiqueta: 'Inoperativo' },
              ]}
              onChange={setEstado}
              vacio="Elija el estado"
              ancho={ANCHOS_DE_CAMPO.medio}
            />
            <Campo etiqueta="Motivo u observación" valor={detalle} onChange={setDetalle} ancho={300} />
          </>
        ) : null}
        {seccion === 'cambios' ? (
          <>
            <Selector
              etiqueta="Qué pasó"
              obligatorio
              valor={estado}
              opciones={[
                { valor: 'varado', etiqueta: 'Quedó varado' },
                { valor: 'en_mantenimiento', etiqueta: 'Entró a mantenimiento' },
                { valor: 'operativo', etiqueta: 'Volvió a estar operativo' },
              ]}
              onChange={setEstado}
              vacio="Elija qué pasó"
              ancho={ANCHOS_DE_CAMPO.medio}
            />
            <Campo etiqueta="Lo que dijo el grupo" valor={detalle} onChange={setDetalle} ancho={300} />
          </>
        ) : null}
        {seccion === 'trabajos' ? (
          <>
            <Selector
              etiqueta="Tipo"
              obligatorio
              valor={tipo}
              opciones={TIPOS_DE_TRABAJO.map((t) => ({ valor: t, etiqueta: NOMBRE_DE_TIPO_DE_TRABAJO[t] }))}
              onChange={setTipo}
              vacio="Elija el tipo"
              ancho={ANCHOS_DE_CAMPO.medio}
            />
            <Campo etiqueta="Qué se hizo" obligatorio valor={detalle} onChange={setDetalle} multilinea />
          </>
        ) : null}
        {seccion === 'actividades' ? (
          <>
            <Campo etiqueta="Persona" obligatorio valor={persona} onChange={setPersona} ancho={ANCHOS_DE_CAMPO.medio} />
            <Campo etiqueta="Actividad" obligatorio valor={detalle} onChange={setDetalle} multilinea />
          </>
        ) : null}
        {seccion === 'pendientes' ? (
          <Campo etiqueta="Pendiente" obligatorio valor={detalle} onChange={setDetalle} multilinea />
        ) : null}
        {seccion === 'lecturas' ? (
          <>
            <Campo etiqueta="Lectura" obligatorio valor={valor} onChange={setValor} soloNumeros ancho={ANCHOS_DE_CAMPO.corto} />
            <Selector
              etiqueta="Unidad"
              obligatorio
              valor={unidad}
              opciones={[
                { valor: 'km', etiqueta: 'Kilómetros' },
                { valor: 'horas', etiqueta: 'Horas' },
              ]}
              onChange={setUnidad}
              vacio="Elija la unidad"
              ancho={ANCHOS_DE_CAMPO.medio}
            />
          </>
        ) : null}
      </Formulario>
      {avisoDeEste ? <Aviso tono="info">{avisoDeEste}</Aviso> : null}
      {faltas.length > 0 ? <Aviso tono="error">{faltas.join(' ')}</Aviso> : error ? <Aviso tono="error">{error}</Aviso> : null}
      <AccionesFormulario>
        <Boton titulo={guardando ? 'Guardando…' : 'Guardar'} deshabilitado={guardando || falta} onPress={guardar} />
        <Boton titulo="Cancelar" tono="secundario" onPress={alCerrar} />
      </AccionesFormulario>
    </Modal>
  );
}
