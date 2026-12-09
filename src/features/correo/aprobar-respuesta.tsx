/**
 * La ventana de «Aprobar y enviar» de un borrador del correo (spec 053, RF-39, RF-41, RF-42,
 * RF-46 a RF-49).
 *
 * ── Por qué una ventana aparte ──
 *
 * Enviar es lo único del correo que no tiene vuelta atrás: lo que sale, sale en nombre del
 * consorcio. Por eso no es un botón más del borrador sino una ventana que muestra **todo lo que va
 * a salir** antes del último clic: a quién (RF-46, editable, RF-47), con qué documentos (RF-48) y
 * el texto exacto **con la firma** de quien aprueba (D9). Lo que se ve aquí es lo que guarda el
 * registro (RF-50).
 *
 * ── Los adjuntos ──
 *
 * Solo documentos de la obra: de SharePoint (la versión vigente que tiene copia; lo de más de 50 MB
 * no la tiene y no se puede adjuntar) o de Documentos (los vigentes). Lo copiado del Drive anterior
 * no se ofrece (spec 059, RF-47, RF-50). La carpeta de SharePoint de una obra real tiene
 * miles de archivos, así que ahí se busca por nombre antes de listar; Documentos son pocos y se
 * filtran aquí. Entre todos hasta 25 MB, lo que admite Gmail: pasado eso, Enviar se apaga y se dice
 * por qué. El servidor vuelve a comprobar las dos cosas.
 *
 * ── Dos personas a la vez ──
 *
 * La ventana no decide nada: si otra persona aprobó primero, el servidor responde 409 con quién y
 * cuándo (RF-42), el aviso lo dice y el hilo se vuelve a pedir, ya con el envío de la otra persona.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Radio, Spacing, TextoPanel } from '@/constants/theme';
import { api } from '@/features/panel/cliente-api';
import { Acciones, Aviso, Boton, Campo, Etiqueta, Modal } from '@/features/panel/componentes';
import { direccionDe, pasaDelTopeDeAdjunto, textoConFirma } from '@/shared/rules/correo';

/** Un documento escogido para salir con la respuesta. */
interface AdjuntoEscogido {
  mediaId: string;
  nombre: string;
  bytes: number | null;
  origen: 'SharePoint' | 'Documentos';
}

/** Lo que se ofrece de SharePoint: sin buscar nada, no se lista (miles de archivos). */
const MINIMO_PARA_BUSCAR = 2;
/** Las opciones que se muestran a la vez. */
const OPCIONES_A_LA_VEZ = 30;

function tamano(bytes: number | null): string {
  if (bytes === null) return 'tamaño desconocido';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('es-CO')} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('es-CO', { maximumFractionDigits: 1 })} MB`;
}

/** Que parezca una dirección; el servidor la valida de verdad. */
function pareceDireccion(texto: string): boolean {
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(texto);
}

export function VentanaDeAprobar({
  obraId,
  texto,
  firma,
  propuestos,
  alCerrar,
  alEnviar,
}: {
  obraId: string;
  /** El texto del borrador tal como está en la pantalla, con las correcciones sin guardar. */
  texto: string;
  firma: string | null;
  propuestos: { para: string[]; copia: string[] } | null;
  alCerrar: () => void;
  alEnviar: (pedido: { para: string[]; copia: string[]; adjuntos: string[] }) => Promise<boolean>;
}) {
  const [para, setPara] = useState<string[]>(propuestos?.para ?? []);
  const [copia, setCopia] = useState<string[]>(propuestos?.copia ?? []);
  const [adjuntos, setAdjuntos] = useState<AdjuntoEscogido[]>([]);
  const [adjuntando, setAdjuntando] = useState<'SharePoint' | 'Documentos' | null>(null);
  const [enviando, setEnviando] = useState(false);

  const total = adjuntos.reduce((suma, a) => suma + (a.bytes ?? 0), 0);
  const pesaDemasiado = pasaDelTopeDeAdjunto(total);
  const textoFinal = firma ? textoConFirma(texto, firma) : texto;

  return (
    <Modal titulo="Aprobar y enviar la respuesta" onCerrar={alCerrar} amplia>
      <View style={estilos.bloque}>
        <Text style={estilos.apoyo}>
          Revise a quién sale, con qué documentos y el texto final. Al enviar, la respuesta sale desde el buzón de la obra en el mismo hilo, en el
          próximo minuto.
        </Text>

        <Direcciones titulo="Para" direcciones={para} alCambiar={setPara} />
        <Direcciones titulo="Copia" direcciones={copia} alCambiar={setCopia} />
        {para.length === 0 ? <Aviso tono="error">Falta a quién enviar la respuesta: agregue al menos una dirección en «Para».</Aviso> : null}

        <Text style={estilos.rotulo}>Adjuntos</Text>
        {adjuntos.length === 0 ? <Text style={estilos.apoyo}>Sin adjuntos.</Text> : null}
        {adjuntos.map((a) => (
          <View key={a.mediaId} style={estilos.renglon}>
            <Text style={estilos.dato}>{`${a.nombre} · ${a.origen} · ${tamano(a.bytes)}`}</Text>
            <Boton titulo="Quitar" tono="secundario" onPress={() => setAdjuntos((lista) => lista.filter((x) => x.mediaId !== a.mediaId))} />
          </View>
        ))}
        {pesaDemasiado ? (
          <Aviso tono="error">{`Los adjuntos suman ${tamano(total)}: Gmail admite hasta 25 MB entre todos. Quite alguno.`}</Aviso>
        ) : null}
        <Acciones>
          <Boton titulo="Adjuntar de SharePoint" tono="secundario" onPress={() => setAdjuntando('SharePoint')} />
          <Boton titulo="Adjuntar de Documentos" tono="secundario" onPress={() => setAdjuntando('Documentos')} />
        </Acciones>

        <Text style={estilos.rotulo}>Texto que sale</Text>
        <View style={estilos.vistaPrevia}>
          <Text style={estilos.texto}>{textoFinal}</Text>
        </View>
        {firma ? <Text style={estilos.apoyo}>La firma es la suya: nombre, cargo y el consorcio.</Text> : null}

        <Acciones>
          <Boton titulo="Cancelar" tono="secundario" onPress={alCerrar} />
          <Boton
            titulo={enviando ? 'Enviando…' : 'Enviar'}
            deshabilitado={enviando || para.length === 0 || pesaDemasiado || !texto.trim()}
            onPress={async () => {
              setEnviando(true);
              const listo = await alEnviar({ para, copia, adjuntos: adjuntos.map((a) => a.mediaId) });
              setEnviando(false);
              if (listo) alCerrar();
            }}
          />
        </Acciones>
      </View>

      {adjuntando ? (
        <VentanaDeAdjuntar
          origen={adjuntando}
          obraId={obraId}
          escogidos={adjuntos.map((a) => a.mediaId)}
          alCerrar={() => setAdjuntando(null)}
          alEscoger={(a) => setAdjuntos((lista) => (lista.some((x) => x.mediaId === a.mediaId) ? lista : [...lista, a]))}
        />
      ) : null}
    </Modal>
  );
}

/** RF-47: una lista de direcciones que se quitan y se agregan. */
function Direcciones({ titulo, direcciones, alCambiar }: { titulo: string; direcciones: string[]; alCambiar: (d: string[]) => void }) {
  const [nueva, setNueva] = useState('');
  const limpia = direccionDe(nueva);
  const valida = pareceDireccion(limpia);
  const repetida = direcciones.includes(limpia);

  function agregar() {
    if (!valida || repetida) return;
    alCambiar([...direcciones, limpia]);
    setNueva('');
  }

  return (
    <View style={estilos.lista}>
      <Text style={estilos.rotulo}>{titulo}</Text>
      {direcciones.length === 0 ? <Text style={estilos.apoyo}>Nadie.</Text> : null}
      {direcciones.map((d) => (
        <View key={d} style={estilos.renglon}>
          <Text style={estilos.dato}>{d}</Text>
          <Boton titulo="Quitar" tono="secundario" onPress={() => alCambiar(direcciones.filter((x) => x !== d))} />
        </View>
      ))}
      <View style={estilos.renglon}>
        <View style={estilos.campo}>
          <Campo
            etiqueta={`Agregar a «${titulo}»`}
            valor={nueva}
            onChange={setNueva}
            onEnviar={agregar}
            error={nueva.trim() && !valida ? 'No parece una dirección de correo.' : repetida ? 'Ya está en la lista.' : undefined}
          />
        </View>
        <Boton titulo="Agregar" tono="secundario" deshabilitado={!valida || repetida} onPress={agregar} />
      </View>
    </View>
  );
}

/**
 * RF-48: escoger un documento de la obra, del Drive o de Documentos. Cada uno con su tamaño, y lo
 * que no tiene copia (del Drive, más de 50 MB) se ve pero no se puede adjuntar.
 */
function VentanaDeAdjuntar({
  origen,
  obraId,
  escogidos,
  alCerrar,
  alEscoger,
}: {
  origen: 'SharePoint' | 'Documentos';
  obraId: string;
  escogidos: string[];
  alCerrar: () => void;
  alEscoger: (a: AdjuntoEscogido) => void;
}) {
  const [buscar, setBuscar] = useState('');
  const [buscada, setBuscada] = useState('');
  const [opciones, setOpciones] = useState<(AdjuntoEscogido & { detalle: string; sinCopia: boolean })[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // La búsqueda espera a que se deje de escribir.
  useEffect(() => {
    const t = setTimeout(() => setBuscada(buscar.trim()), 350);
    return () => clearTimeout(t);
  }, [buscar]);

  useEffect(() => {
    let vigente = true;
    async function cargar() {
      if (origen === 'SharePoint' && buscada.length < MINIMO_PARA_BUSCAR) {
        setOpciones([]);
        return;
      }
      setCargando(true);
      setError(null);
      try {
        if (origen === 'SharePoint') {
          const lista = await api.drive.documentos(obraId, buscada);
          const filas = lista.documentos
            .filter((d) => !d.retirado)
            .map((d) => {
              const version = d.versiones.find((v) => v.vigente) ?? null;
              return {
                mediaId: version?.mediaId ?? `sin-copia-${d.id}`,
                nombre: d.nombre,
                bytes: version?.bytes ?? null,
                origen: 'SharePoint' as const,
                detalle: d.subcarpeta || 'Carpeta principal',
                sinCopia: !version?.mediaId,
              };
            });
          if (vigente) setOpciones(filas);
        } else {
          const lista = await api.documentos.listar({ obraId });
          const termino = buscada.toLocaleLowerCase('es-CO');
          const filas = lista.documentos
            .filter((d) => !d.anulado)
            .filter((d) => !termino || `${d.nombre} ${d.nombreArchivo} ${d.claseNombre}`.toLocaleLowerCase('es-CO').includes(termino))
            .map((d) => ({
              mediaId: d.mediaId,
              nombre: d.nombreArchivo || d.nombre,
              bytes: d.bytes,
              origen: 'Documentos' as const,
              detalle: d.claseNombre,
              sinCopia: false,
            }));
          if (vigente) setOpciones(filas);
        }
      } catch (fallo) {
        if (vigente) setError(fallo instanceof Error ? fallo.message : 'No se pudieron traer los documentos.');
      } finally {
        if (vigente) setCargando(false);
      }
    }
    void cargar();
    return () => {
      vigente = false;
    };
  }, [origen, obraId, buscada]);

  const visibles = opciones.slice(0, OPCIONES_A_LA_VEZ);

  return (
    <Modal titulo={origen === 'SharePoint' ? 'Adjuntar de SharePoint de la obra' : 'Adjuntar de Documentos de la obra'} onCerrar={alCerrar}>
      <View style={estilos.bloque}>
        <Campo etiqueta="Buscar por nombre" valor={buscar} onChange={setBuscar} />
        {error ? <Aviso tono="error">{error}</Aviso> : null}
        {origen === 'SharePoint' && buscada.length < MINIMO_PARA_BUSCAR ? (
          <Text style={estilos.apoyo}>Escriba parte del nombre del documento: la carpeta de SharePoint de la obra tiene muchos archivos.</Text>
        ) : cargando ? (
          <Text style={estilos.apoyo}>Buscando…</Text>
        ) : opciones.length === 0 ? (
          <Text style={estilos.apoyo}>No hay documentos con ese nombre.</Text>
        ) : null}
        {visibles.map((o) => {
          const yaEsta = escogidos.includes(o.mediaId);
          return (
            <View key={o.mediaId} style={estilos.renglon}>
              <View style={estilos.campo}>
                <Text style={estilos.dato}>{o.nombre}</Text>
                <Text style={estilos.apoyo}>{`${o.detalle} · ${o.sinCopia ? 'pasa de 50 MB, sin copia en Kontrola' : tamano(o.bytes)}`}</Text>
              </View>
              {yaEsta ? (
                <Etiqueta tono="bueno">✓ Adjuntado</Etiqueta>
              ) : (
                <Boton titulo="Adjuntar" tono="secundario" deshabilitado={o.sinCopia} onPress={() => alEscoger(o)} />
              )}
            </View>
          );
        })}
        {opciones.length > OPCIONES_A_LA_VEZ ? (
          <Text style={estilos.apoyo}>{`Se muestran ${OPCIONES_A_LA_VEZ} de ${opciones.length}. Escriba más del nombre para encontrarlo.`}</Text>
        ) : null}
        <Acciones>
          <Boton titulo="Listo" onPress={alCerrar} />
        </Acciones>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: Spacing.three },
  lista: { gap: Spacing.one },
  renglon: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  campo: { flexGrow: 1, flexShrink: 1, minWidth: Spacing.six * 4 },
  rotulo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, fontWeight: '700', color: Panel.texto },
  dato: { flexShrink: 1, fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
  texto: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, lineHeight: TextoPanel.cuerpo * 1.5, color: Panel.texto },
  vistaPrevia: { padding: Spacing.three, borderWidth: 1, borderColor: Panel.borde, borderRadius: Radio.sm, backgroundColor: Panel.fondo },
});
