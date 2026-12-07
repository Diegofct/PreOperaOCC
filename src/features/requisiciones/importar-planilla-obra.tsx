/**
 * Importar con IA la planilla de requisición en una obra (spec 056).
 *
 * Es la ventana de OCC (`occ/importar-planilla-occ.tsx`) llevada a la obra: escoger el Excel, esperar
 * la lectura y revisar lo que propone. La lectura sigue en el servidor aunque se cierre la ventana o se
 * salga de la pantalla, así que quien vuelve **retoma** la suya: la pantalla le ofrece seguir con ella,
 * y esta ventana arranca en el estado en que la encontró (RF-25, RF-69).
 *
 * Cuando la lectura no sirve —la IA no estaba, el archivo no es la planilla, pasa de 100 filas, quedó
 * cortada o no trae ninguna fila reconocible— se dice el motivo que dio el servidor, y siempre quedan
 * dos salidas: volver a subir o crear la requisición a mano (RF-4, RF-6, RF-23, RF-24, RF-48 a RF-50).
 * Ninguna de las dos se queda esperando a la IA: crear a mano abre el formulario de siempre.
 *
 * ── La vista previa (RF-25 a RF-29, RF-31, RF-44, RF-60 a RF-63) ──
 *
 * Cada renglón es una tarjeta con su fila de la planilla y lo que hay que mirar: los campos que la IA
 * marcó, si parece un pago o un servicio a una persona (D13), y la imputación —con las mismas piezas
 * que la requisición a mano, «Fuera de lo planeado» y su explicación incluidos—. La fecha se pide
 * siempre, porque la planilla no la trae; el para qué viene propuesto cuando las especificaciones lo
 * dicen. Un renglón quitado —la caja menor llega así, con su motivo— se queda a la vista, apagado,
 * con «Volver a incluir»: quitar no es borrar lo que se leyó.
 *
 * Los valores no se pintan para quien no los ve: al Almacenista el servidor ya se los manda vacíos
 * (RF-44), y aquí además no hay campo ni aviso de valor para él.
 *
 * ── Confirmar (RF-32 a RF-36, RF-46, RF-47, RF-64 a RF-69) ──
 *
 * Antes de mandar se revisa con las mismas reglas del formulario a mano (`faltasPorCampo` y la
 * imputación), y cada falta sale debajo de su campo, en su tarjeta: la vista previa no se cierra. Lo
 * que solo sabe el servidor —una parte de la planificación o un material que dejaron de estar— llega
 * diciendo «renglón N», contado entre los incluidos; aquí se traduce a la fila de la planilla, que es
 * lo que la tarjeta muestra. Si la lectura venció o cambió mientras se revisaba (409), se vuelve a
 * pedir: una vencida llega como fallida, con su motivo y «Volver a subir» (RF-69).
 *
 * El archivo repetido se avisa arriba con la fecha y la RQ de cada importación anterior (RF-46,
 * RF-68): es un aviso y no un bloqueo, porque una planilla puede repetirse a propósito.
 */
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Grosor, Panel, Radio, Spacing, TextoPanel } from '@/constants/theme';
import { elegirArchivo } from '@/features/contratos/elegir-archivo';
import { useAvisos } from '@/features/panel/avisos';
import { api, ErrorApi, mensajeDe } from '@/features/panel/cliente-api';
import {
  AccionesFormulario,
  ANCHOS_DE_CAMPO,
  Aviso,
  Boton,
  Campo,
  CampoDeFecha,
  Casilla,
  Etiqueta,
  Formulario,
  Modal,
  Selector,
} from '@/features/panel/componentes';
import type { MaterialDeAlmacenFila } from '@/features/panel/contratos';
import { useListado } from '@/features/panel/marco';
import type { ImportacionObraDetalle, OpcionesParaImputar } from '@/features/panel/requisiciones';
import { usePersona } from '@/features/panel/sesion';
import { abreviaturaDeUnidad } from '@/shared/catalogos/almacen';
import { faltasPorCampo, veLosValores } from '@/shared/rules/compras';
import { fechaDeJornada } from '@/shared/rules/jornada';
import type { CampoMarcadoObra, RenglonPropuestoObra } from '@/shared/rules/requisicion-obra-ia';

import { CampoDeImputacion, IMPUTACION_VACIA, imputacionAPedir, type ImputacionEscrita } from './campo-de-imputacion';

/** Cada cuánto se pregunta cómo va la lectura. */
const CADA_CUANTO_MS = 2500;

/** Un renglón mientras se revisa: los números como texto, y la imputación como en el formulario a mano. */
export type RenglonEnRevision = Omit<RenglonPropuestoObra, 'cantidad' | 'valorEstimado' | 'imputacion'> & {
  cantidad: string;
  valorEstimado: string;
  imputacion: ImputacionEscrita;
};

const NOMBRE_DEL_MARCADO: Record<CampoMarcadoObra, string> = {
  descripcion: 'qué se necesita',
  cantidad: 'la cantidad',
  unidad: 'la unidad',
  valorEstimado: 'el valor',
  paraQue: 'el para qué',
  materialId: 'el material',
  imputacion: 'a qué va',
};

/** Lo que propuso la IA, listo para editar. */
function enRevision(detalle: ImportacionObraDetalle | null | undefined): RenglonEnRevision[] {
  if (detalle?.estado !== 'lista' || !detalle.propuesta) return [];
  return detalle.propuesta.renglones.map(({ cantidad, valorEstimado, imputacion, ...r }) => ({
    ...r,
    cantidad: String(cantidad),
    valorEstimado: valorEstimado === null ? '' : String(valorEstimado),
    imputacion: !imputacion
      ? IMPUTACION_VACIA
      : imputacion.llave
        ? { llave: imputacion.llave, fuera: false, explicacion: '' }
        : { llave: null, fuera: true, explicacion: imputacion.explicacion ?? '' },
  }));
}

/** «H1F8» → «8». */
const filaDe = (cita: string) => cita.replace(/^H\d+F/, '');
/** «1.850.000» o «1850000» → 1850000; vacío → sin valor. */
const aPesos = (texto: string) => (texto.trim() ? Number(texto.replace(/[.\s$]/g, '')) : 0);
/** «2,5» o «2.5» → 2.5; vacío → NaN, que las reglas dan por falta. */
const aNumero = (texto: string) => (texto.trim() ? Number(texto.trim().replace(',', '.')) : Number.NaN);
/** ISO → «4 dic. 2026». */
const fechaLegible = (iso: string) => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });

export function ImportarPlanillaObra({
  obraId,
  inicial,
  alCerrar,
  alCrearAMano,
  alCrear,
}: {
  obraId: string;
  /** La importación que se retoma, tal como la devolvió el servidor; sin ella, se empieza subiendo. */
  inicial?: ImportacionObraDetalle | null;
  alCerrar: () => void;
  /** RF-6, RF-50: cerrar esta ventana y abrir el formulario de la requisición a mano. */
  alCrearAMano: () => void;
  /** RF-33: la RQ quedó creada; la pantalla la abre. */
  alCrear: (mensaje: string, id: string) => void;
}) {
  const [detalle, setDetalle] = useState<ImportacionObraDetalle | null>(inicial ?? null);
  const [renglones, setRenglones] = useState<RenglonEnRevision[]>(() => enRevision(inicial));
  const [error, setError] = useState<string | null>(null);
  const rol = usePersona().rol;
  const conValores = veLosValores(rol);
  // RF-32: la cabecera de la requisición, como al crearla a mano.
  const [urgente, setUrgente] = useState(false);
  const [nota, setNota] = useState('');
  const [intentado, setIntentado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  // Spec 048: las opciones para imputar de la obra, con sus cifras si se ven (RF-17, RF-62).
  const [imputables, setImputables] = useState<OpcionesParaImputar | null>(null);
  useEffect(() => {
    let vigente = true;
    api.requisiciones
      .imputables(obraId)
      .then((r) => vigente && setImputables(r))
      .catch((fallo) => vigente && setError(mensajeDe(fallo)));
    return () => {
      vigente = false;
    };
  }, [obraId]);
  // El catálogo del Almacén de la obra, para cambiar el material propuesto (RF-19, RF-20).
  const materiales = useListado<MaterialDeAlmacenFila>(
    useCallback(() => api.almacen.materiales.listar(obraId).catch(() => []), [obraId]),
  ).datos;
  const [enviando, setEnviando] = useState(false);
  // Spec 050, RF-57: un fallo al subir va al aviso de abajo, que se queda hasta que se cierra.
  const avisos = useAvisos();

  // La lectura sigue en el servidor: se pregunta cada poco hasta que termine.
  useEffect(() => {
    if (!detalle || detalle.estado !== 'en_curso') return;
    const espera = setTimeout(async () => {
      try {
        const d = await api.requisiciones.importaciones.de(detalle.id);
        setDetalle(d);
        setRenglones(enRevision(d));
      } catch (fallo) {
        setError(mensajeDe(fallo));
      }
    }, CADA_CUANTO_MS);
    return () => clearTimeout(espera);
  }, [detalle]);

  async function escoger() {
    const archivo = await elegirArchivo('.xlsx');
    if (!archivo) return;
    setError(null);
    setEnviando(true);
    try {
      const { importacionId } = await api.requisiciones.importaciones.subir(obraId, archivo);
      setDetalle({ id: importacionId, obraId, nombreArchivo: archivo.name, estado: 'en_curso', error: null, propuesta: null, version: 1, repetida: [] });
    } catch (fallo) {
      // RF-4, RF-48: el servidor dice qué archivo espera o que pasa del máximo, sin leer nada.
      avisos.error(mensajeDe(fallo));
    } finally {
      setEnviando(false);
    }
  }

  /** Una lista que se deja se descarta (RF-36); una en lectura sigue y se retoma al volver. */
  async function cerrar() {
    if (detalle?.estado === 'lista') {
      await api.requisiciones.importaciones.descartar(detalle.id).catch(() => undefined);
    }
    alCerrar();
  }

  const fallo = detalle && detalle.estado !== 'en_curso' && detalle.estado !== 'lista';
  const incluidos = renglones.filter((r) => !r.quitado).length;
  const propuesta = detalle?.estado === 'lista' ? detalle.propuesta : null;

  function cambiar(i: number, cambio: Partial<RenglonEnRevision>) {
    setRenglones((todos) => todos.map((r, j) => (j === i ? { ...r, ...cambio } : r)));
  }
  function elegirMaterial(i: number, id: string | null) {
    const material = materiales.find((m) => m.id === id);
    cambiar(i, material ? { materialId: material.id, descripcion: material.nombre, unidad: abreviaturaDeUnidad(material.unidad) } : { materialId: null });
  }
  /** Lo que la requisición entera pide a una opción, sumando sus renglones incluidos (para lo que queda). */
  const pideALaOpcion = (llave: string | null) =>
    llave ? renglones.filter((r) => !r.quitado && r.imputacion.llave === llave).reduce((t, r) => t + aPesos(r.valorEstimado), 0) : 0;
  const etiquetaDe = (llave: string) => imputables?.opciones.find((o) => o.llave === llave)?.etiqueta ?? llave;

  // RF-34, RF-35: las mismas reglas que la requisición a mano, sobre los renglones incluidos.
  const posiciones = renglones.flatMap((r, i) => (r.quitado ? [] : [i]));
  const faltas = faltasPorCampo(
    {
      renglones: posiciones.map((i) => {
        const r = renglones[i];
        return {
          descripcion: r.descripcion,
          cantidad: aNumero(r.cantidad),
          unidad: r.unidad,
          materialId: r.materialId,
          necesitaEl: r.necesitaEl || null,
          paraQue: r.paraQue,
          ...(conValores ? { valorEstimado: r.valorEstimado.trim() ? aPesos(r.valorEstimado) : null } : {}),
          proveedor: r.porCotizar ? '' : r.proveedor,
          porCotizar: r.porCotizar,
          nota: r.nota,
        };
      }),
      paraCuando: '',
      urgente,
      paraQue: nota,
      proveedorSugerido: '',
      valorEstimado: null,
    },
    undefined,
    { requisicion: true, deObra: true, delAlmacenista: rol === 'almacenista', proveedorPorRenglon: true },
  );
  /** La falta de un renglón de la vista previa, o nada si está quitado. */
  const faltaDe = (i: number) => {
    const n = posiciones.indexOf(i);
    return n < 0 ? null : faltas.porRenglon[n];
  };
  // 048, RF-2, RF-4: con planificación, cada renglón va a algo, y «Fuera de lo planeado» explica por qué.
  const faltaDeImputacion = (r: RenglonEnRevision): string | null => {
    if (r.quitado || !imputables?.hayPlanificacion) return null;
    if (r.imputacion.fuera) return r.imputacion.explicacion.trim() ? null : 'Explique por qué no cabe.';
    return r.imputacion.llave ? null : 'Escoja a qué va, o «Fuera de lo planeado».';
  };
  const hayFaltas =
    faltas.renglones !== null ||
    faltas.porRenglon.some((f) => f.descripcion || f.cantidad || f.unidad || f.necesitaEl || f.paraQue || f.valorEstimado || f.proveedor) ||
    renglones.some((r) => faltaDeImputacion(r) !== null) ||
    imputables === null;
  /**
   * «el renglón 3» —de las reglas o del servidor, contado entre los incluidos— dicho por su fila de la
   * planilla, que es lo que muestra la tarjeta.
   */
  const conFilas = (mensaje: string) =>
    mensaje.replace(/\b(del |al |el |un )?renglón (\d+)/gi, (todo, articulo: string | undefined, n: string) => {
      const r = renglones[posiciones[Number(n) - 1]];
      if (!r) return todo;
      const delante = { 'del ': 'de la ', 'al ': 'a la ', 'el ': 'la ', 'un ': 'una ' }[(articulo ?? '').toLowerCase()] ?? '';
      return `${delante}fila ${filaDe(r.cita)}`;
    });
  const ver = (falta: string | null | undefined) => (intentado && falta ? conFilas(falta) : undefined);

  async function confirmar() {
    if (!detalle || detalle.estado !== 'lista') return;
    setIntentado(true);
    if (hayFaltas) {
      avisos.error('Hay renglones por completar: lo que falta está marcado en cada uno.');
      return;
    }
    setConfirmando(true);
    try {
      const creada = await api.requisiciones.importaciones.confirmar(detalle.id, {
        version: detalle.version,
        urgente,
        nota,
        renglones: posiciones.map((i) => {
          const r = renglones[i];
          return {
            descripcion: r.descripcion,
            cantidad: aNumero(r.cantidad),
            unidad: r.unidad,
            materialId: r.materialId,
            necesitaEl: r.necesitaEl,
            paraQue: r.paraQue,
            valorEstimado: conValores && r.valorEstimado.trim() ? aPesos(r.valorEstimado) : null,
            imputacion: imputacionAPedir(r.imputacion),
            proveedor: r.porCotizar ? '' : r.proveedor,
            porCotizar: r.porCotizar,
            nota: r.nota,
            // RF-45: la fila, para que el servidor le ponga el valor de la planilla a quien no lo ve.
            cita: r.cita,
          };
        }),
      });
      alCrear(`Requisición ${creada.codigo} creada desde «${detalle.nombreArchivo}» y enviada.`, creada.id);
    } catch (fallo) {
      // RF-67: la lectura ya creó su RQ (otra pestaña, un doble clic): se abre esa.
      const ya = fallo instanceof ErrorApi && fallo.estado === 409 ? (fallo.cuerpo as { id?: string } | undefined)?.id : undefined;
      if (ya) {
        alCrear(mensajeDe(fallo), ya);
        return;
      }
      avisos.error(conFilas(mensajeDe(fallo)));
      // RF-47, RF-69: vencida o cambiada mientras se revisaba; se vuelve a pedir como está.
      if (fallo instanceof ErrorApi && fallo.estado === 409) {
        const d = await api.requisiciones.importaciones.de(detalle.id).catch(() => null);
        if (d && d.estado !== 'lista') setDetalle(d);
      }
      setConfirmando(false);
    }
  }

  return (
    <Modal titulo="Importar la planilla de requisición" onCerrar={cerrar} amplia>
      {!detalle ? (
        <>
          <Text style={estilos.texto}>
            Suba la planilla de requisición en Excel (.xlsx), con el formato de OCC. La IA lee sus filas y se las muestra para revisarlas antes de
            crear la requisición: nada se crea sin que usted lo confirme.
          </Text>
          <View style={estilos.inicio}>
            <Boton titulo={enviando ? 'Subiendo…' : 'Escoger la planilla'} onPress={escoger} deshabilitado={enviando} />
          </View>
        </>
      ) : detalle.estado === 'en_curso' ? (
        <Aviso tono="info">{`Leyendo «${detalle.nombreArchivo}»… suele tardar menos de un minuto. Puede cerrar esta ventana o salir de la pantalla: la lectura sigue, y al volver la retoma.`}</Aviso>
      ) : fallo ? (
        <>
          <Aviso tono="error">{detalle.error ?? 'No se pudo leer la planilla.'}</Aviso>
          <Text style={estilos.texto}>Puede subir el archivo otra vez o crear la requisición a mano.</Text>
        </>
      ) : (
        <>
          <Text style={estilos.texto}>
            {`«${detalle.nombreArchivo}»: ${renglones.length} ${renglones.length === 1 ? 'fila leída' : 'filas leídas'}, ${incluidos} ${incluidos === 1 ? 'va' : 'van'} a la requisición. Revíselas: lo marcado hay que mirarlo, y la fecha se pide en cada renglón.`}
          </Text>
          {detalle.repetida.length ? (
            // RF-46, RF-68: se avisa, no se bloquea.
            <Aviso tono="info">
              {`Este mismo archivo ya se importó en la obra: ${detalle.repetida.map((r) => `el ${fechaLegible(r.fecha)}, como ${r.codigo}`).join('; ')}. Revise que no esté pidiendo lo mismo dos veces.`}
            </Aviso>
          ) : null}
          {propuesta?.avisos.map((a) => (
            <Aviso key={a} tono="info">
              {a}
            </Aviso>
          ))}
          {conValores
            ? propuesta?.avisosDeValor.map((a) => (
                <Aviso key={a} tono="info">
                  {a}
                </Aviso>
              ))
            : null}
          {renglones.map((r, i) => {
            const f = faltaDe(i);
            return r.quitado ? (
              // RF-31, RF-63: quitado no se crea, pero sigue a la vista para volver a incluirlo.
              <View key={`${r.cita}-${i}`} style={[estilos.renglon, estilos.quitado]}>
                <View style={estilos.cabecera}>
                  <Text style={estilos.apoyo}>{`Fila ${filaDe(r.cita)} · ${r.descripcion || 'sin descripción'}`}</Text>
                  <Etiqueta tono="neutro">{r.motivoQuitado ? `Quitado: ${r.motivoQuitado}` : 'Quitado'}</Etiqueta>
                  <Boton titulo="Volver a incluir" tono="secundario" onPress={() => cambiar(i, { quitado: false })} />
                </View>
              </View>
            ) : (
              <View key={`${r.cita}-${i}`} style={[estilos.renglon, (r.marcados.length > 0 || r.esPagoOServicio) && estilos.marcado]}>
                <View style={estilos.cabecera}>
                  <Text style={estilos.numero}>{`Fila ${filaDe(r.cita)} de la planilla`}</Text>
                  {r.marcados.length ? <Etiqueta tono="atencion">{`Revisar ${r.marcados.map((m) => NOMBRE_DEL_MARCADO[m]).join(', ')}`}</Etiqueta> : null}
                  {/* RF-60, D13: se marca, no se quita: quien importa decide. */}
                  {r.esPagoOServicio ? <Etiqueta tono="atencion">Parece un pago o un servicio a una persona, no una compra</Etiqueta> : null}
                  <Boton titulo="Quitar" tono="secundario" onPress={() => cambiar(i, { quitado: true, motivoQuitado: null })} />
                </View>
                <Formulario desnudo>
                  {materiales.length ? (
                    <Selector
                      etiqueta={r.marcados.includes('materialId') ? 'Del catálogo del Almacén (revisar)' : 'Del catálogo del Almacén'}
                      valor={r.materialId}
                      opciones={materiales.map((m) => ({ valor: m.id, etiqueta: m.nombre, detalle: abreviaturaDeUnidad(m.unidad) }))}
                      onChange={(id) => elegirMaterial(i, id)}
                      permiteVacio
                      vacio="Escribirlo a mano"
                      ancho={ANCHOS_DE_CAMPO.medio}
                    />
                  ) : null}
                  <Campo
                    etiqueta={r.marcados.includes('descripcion') ? 'Qué se necesita (revisar)' : 'Qué se necesita'}
                    obligatorio
                    valor={r.descripcion}
                    onChange={(v) => cambiar(i, { descripcion: v, materialId: null })}
                    error={ver(f?.descripcion)}
                  />
                  <Campo
                    etiqueta={r.marcados.includes('cantidad') ? 'Cantidad (revisar)' : 'Cantidad'}
                    obligatorio
                    valor={r.cantidad}
                    onChange={(v) => cambiar(i, { cantidad: v })}
                    error={ver(f?.cantidad)}
                    ancho={ANCHOS_DE_CAMPO.corto}
                  />
                  <Campo
                    etiqueta={r.marcados.includes('unidad') ? 'Unidad (revisar)' : 'Unidad'}
                    obligatorio
                    valor={r.unidad}
                    onChange={(v) => cambiar(i, { unidad: v, materialId: null })}
                    error={ver(f?.unidad)}
                    ancho={ANCHOS_DE_CAMPO.corto}
                  />
                </Formulario>
                <Formulario desnudo>
                  {/* RF-27: la planilla no trae la fecha; se pide aquí. */}
                  <CampoDeFecha etiqueta="Para cuándo" obligatorio valor={r.necesitaEl} onChange={(v) => cambiar(i, { necesitaEl: v })}
                    min={fechaDeJornada()}
                    error={ver(f?.necesitaEl)}
                  />
                  <Campo
                    etiqueta={r.marcados.includes('paraQue') ? 'Para qué (revisar)' : 'Para qué'}
                    obligatorio
                    valor={r.paraQue}
                    onChange={(v) => cambiar(i, { paraQue: v })}
                    error={ver(f?.paraQue)}
                  />
                  {conValores ? (
                    <Campo
                      etiqueta={r.marcados.includes('valorEstimado') ? 'Valor estimado (revisar)' : 'Valor estimado (pesos)'}
                      obligatorio
                      valor={r.valorEstimado}
                      onChange={(v) => cambiar(i, { valorEstimado: v })}
                      error={ver(f?.valorEstimado)}
                      ancho={ANCHOS_DE_CAMPO.medio}
                    />
                  ) : null}
                </Formulario>
                {/* RF-29: el proveedor de la fila, o «Por cotizar». */}
                <Formulario desnudo>
                  <Campo
                    etiqueta="Proveedor"
                    obligatorio={!r.porCotizar}
                    valor={r.porCotizar ? '' : r.proveedor}
                    onChange={(v) => cambiar(i, { proveedor: v, porCotizar: false })}
                    ayuda={r.porCotizar ? 'Se cotiza al registrar la compra.' : undefined}
                    error={ver(f?.proveedor)}
                    ancho={ANCHOS_DE_CAMPO.medio}
                  />
                  <View style={estilos.casilla}>
                    <Casilla etiqueta="Por cotizar" marcada={r.porCotizar} onChange={(porCotizar) => cambiar(i, { porCotizar })} />
                  </View>
                  <Campo etiqueta="Nota del renglón" valor={r.nota} onChange={(v) => cambiar(i, { nota: v })} ancho={ANCHOS_DE_CAMPO.medio} />
                </Formulario>
                <View style={estilos.imputacion}>
                  {/* RF-18, RF-57, RF-58: por qué no se imputó solo. */}
                  {!r.imputacion.llave && !r.imputacion.fuera && r.coincidencias.length > 1 ? (
                    <Text style={estilos.apoyo}>{`El código de la fila coincide con varias partes de la planificación: ${r.coincidencias.map(etiquetaDe).join(' · ')}. Escoja una.`}</Text>
                  ) : !r.imputacion.llave && !r.imputacion.fuera && r.codigos.length && imputables?.hayPlanificacion ? (
                    <Text style={estilos.apoyo}>{`La fila traía ${r.codigos.join(' y ')}, que no está en la planificación vigente. Escoja a qué va.`}</Text>
                  ) : null}
                  <CampoDeImputacion
                    opciones={imputables}
                    valor={r.imputacion}
                    onChange={(imputacion) => cambiar(i, { imputacion })}
                    conValores={conValores}
                    pideEstaRequisicion={pideALaOpcion(r.imputacion.llave)}
                    error={ver(faltaDeImputacion(r))}
                  />
                </View>
              </View>
            );
          })}
          {intentado && faltas.renglones ? <Aviso tono="error">{faltas.renglones}</Aviso> : null}
          {/* RF-32: la cabecera, como al pedirla a mano. */}
          <Text style={estilos.subtitulo}>Urgencia y nota</Text>
          <View style={estilos.casilla}>
            <Casilla etiqueta="Es urgente" marcada={urgente} onChange={setUrgente} />
          </View>
          <Campo
            etiqueta="Nota general"
            valor={nota}
            onChange={setNota}
            multilinea
            compacto
            ayuda="Opcional: lo que valga para toda la requisición."
          />
        </>
      )}
      {error ? <Aviso tono="error">{error}</Aviso> : null}
      <AccionesFormulario>
        <Boton
          titulo={detalle?.estado === 'lista' ? 'Descartar' : 'Cerrar'}
          tono="secundario"
          onPress={cerrar}
          deshabilitado={confirmando}
        />
        {detalle?.estado === 'lista' ? (
          // RF-33, RF-67: nada se crea sin este botón, y no se pulsa dos veces mientras confirma.
          <Boton
            titulo={confirmando ? 'Creando…' : `Crear la requisición (${incluidos})`}
            onPress={confirmar}
            deshabilitado={confirmando || incluidos === 0}
          />
        ) : null}
        {fallo ? (
          <>
            <Boton titulo="Crear a mano" tono="secundario" onPress={alCrearAMano} />
            <Boton titulo="Volver a subir" onPress={() => setDetalle(null)} />
          </>
        ) : null}
      </AccionesFormulario>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  inicio: { alignItems: 'flex-start' },
  texto: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, color: Panel.texto },
  /** Un renglón, como tarjeta, igual que en la requisición a mano (spec 050, RF-22). */
  renglon: {
    gap: Spacing.two + Spacing.one,
    padding: Spacing.three,
    borderWidth: Grosor.linea,
    borderColor: Panel.bordeSuave,
    borderRadius: Radio.md,
    backgroundColor: Panel.fondo,
  },
  marcado: { borderLeftWidth: 4, borderLeftColor: Panel.accion },
  quitado: { opacity: 0.7, paddingVertical: Spacing.two },
  cabecera: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  subtitulo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '600', color: Panel.texto, marginTop: Spacing.two },
  numero: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '700', color: Panel.texto },
  casilla: { paddingBottom: Spacing.two },
  imputacion: { width: '100%', gap: Spacing.one },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
