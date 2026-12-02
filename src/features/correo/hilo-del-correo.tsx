/**
 * Un hilo del correo de la obra, abierto desde la bandeja (spec 053, RF-7, RF-21, RF-24, RF-25,
 * RF-27, RF-29, RF-32, RF-37, RF-38, RF-40, RF-55, RF-56, RF-65).
 *
 * ── Lo que se ve ──
 *
 *  - **Los correos del hilo**, del más viejo al más nuevo, con sus adjuntos. Los que escribió el
 *    consorcio se marcan, y los que salieron **desde Gmail** y no por Kontrola, aparte (RF-56): son
 *    los que bloquean el borrador.
 *  - **El borrador vigente**, con lo que la IA no encontró (faltantes, RF-27), lo que quien revisa
 *    debe saber antes de enviar (advertencias, RF-29) y **de dónde salió cada dato** (fuentes, RF-24),
 *    que se abren: un documento del Drive o un adjunto por su copia, una consulta por su pantalla
 *    (RF-25).
 *  - Los **borradores anteriores** (reemplazados o descartados), plegados: se conservan (RF-65).
 *
 * ── Lo que se hace ──
 *
 * Los botones los decide `botonesDelBorrador` (regla pura): el estado del borrador cruzado con el
 * permiso. El residente corrige y pide otra redacción, pero no descarta (D2); un borrador respondido
 * desde Gmail no ofrece nada (RF-55). «Pedir borrador» aparece en un correo apartado como «Sin
 * respuesta necesaria» que no tiene uno vivo (RF-21).
 *
 * Aprobar y Reintentar los decide `botonesDelEnvio`: solo quienes envían (D2). Aprobar abre su
 * propia ventana (`aprobar-respuesta.tsx`) con los destinatarios, los adjuntos y el texto con la
 * firma; si en la pantalla quedó una corrección sin guardar, se guarda antes de aprobar, para que
 * salga lo que se ve. Un envío muestra su registro: quién, cuándo, a quién, con qué documentos y el
 * texto exacto (RF-50); uno que no salió, el motivo y Reintentar (RF-52, RF-53).
 *
 * Todo lo que cambia algo vuelve a pedir el hilo y avisa a la bandeja, que también cambia de estado.
 */
import { useCallback, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Spacing, TextoPanel } from '@/constants/theme';
import { api } from '@/features/panel/cliente-api';
import { Acciones, Aviso, Boton, Campo, Etiqueta, Modal, Tarjeta } from '@/features/panel/componentes';
import type { BorradorDelHiloFila, HiloDelCorreo, MensajeDelHiloFila } from '@/features/panel/contratos';
import { useListado } from '@/features/panel/marco';
import { usePersona } from '@/features/panel/sesion';
import { botonesDelBorrador, botonesDelEnvio, puedePedirBorrador } from '@/shared/rules/correo';

import { VentanaDeAprobar } from './aprobar-respuesta';

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
}

function abrirEnOtraPestana(url: string) {
  if (Platform.OS === 'web') window.open(url, '_blank', 'noopener');
}

/** El nombre de cada estado del borrador, como lo dice la bandeja. */
const TEXTO_DEL_BORRADOR: Record<BorradorDelHiloFila['estado'], string> = {
  redactando: 'Esperando redacción',
  listo: 'Borrador listo',
  no_se_pudo: 'No se pudo redactar',
  reemplazado: 'Reemplazado',
  descartado: 'Descartado',
  fuera_de_kontrola: 'Respondido fuera de Kontrola',
  aprobado: 'Aprobado',
};

const TEXTO_DEL_ENVIO = { por_enviar: 'Enviando', enviando: 'Enviando', enviado: 'Enviado', no_se_envio: 'No se envió' } as const;

export function HiloDelCorreoVista({ hiloId, alCambiar }: { hiloId: string; alCambiar: () => void }) {
  const persona = usePersona();
  const hilo = useListado<HiloDelCorreo>(useCallback(() => api.correo.hilo(hiloId).then((h) => [h]), [hiloId]));
  const datos = hilo.datos[0];
  const [descartando, setDescartando] = useState<string | null>(null);
  const [aprobando, setAprobando] = useState<{ borradorId: string; texto: string; corregido: boolean } | null>(null);

  /** Una acción que cambia el hilo: lo vuelve a pedir y avisa a la bandeja. */
  async function hacer(accion: () => Promise<unknown>, exito: string) {
    const listo = await hilo.ejecutar(accion, { exito });
    if (listo) alCambiar();
    return listo;
  }

  if (hilo.cargando && !datos) return <Text style={estilos.apoyo}>Abriendo el correo…</Text>;
  if (!datos) return hilo.error ? <Aviso tono="error">{hilo.error}</Aviso> : null;

  const vigente = datos.borradores.find((b) => b.vigente) ?? null;
  const anteriores = datos.borradores.filter((b) => !b.vigente);
  const ultimoRecibido = [...datos.mensajes].reverse().find((m) => !m.saliente && !m.historial) ?? null;
  const borradorVivo = vigente && ['redactando', 'listo', 'aprobado'].includes(vigente.estado);
  const ofrecePedir = ultimoRecibido?.clasificacion === 'sin_respuesta' && !borradorVivo && puedePedirBorrador(persona.rol);

  return (
    <View style={estilos.hilo}>
      {hilo.error ? <Aviso tono="error">{hilo.error}</Aviso> : null}

      <Text style={estilos.subtitulo}>Correos del hilo</Text>
      {datos.mensajes.map((m) => (
        <CorreoDelHilo key={m.id} mensaje={m} />
      ))}

      {ofrecePedir && ultimoRecibido ? (
        <Tarjeta>
          <View style={estilos.bloque}>
            <Text style={estilos.apoyo}>{`Este correo se apartó: ${(ultimoRecibido.motivoClasificacion ?? 'sin respuesta necesaria').replace(/.$/, '')}. Si sí necesita respuesta, pida un borrador.`}</Text>
            <Acciones>
              <Boton
                titulo="Pedir borrador"
                onPress={() => hacer(() => api.correo.pedirBorrador(ultimoRecibido.id), 'Pedido. La IA lo redacta en la próxima vuelta, en unos minutos.')}
              />
            </Acciones>
          </View>
        </Tarjeta>
      ) : null}

      {vigente ? (
        <>
          <Text style={estilos.subtitulo}>Borrador de respuesta</Text>
          <BorradorVigente
            borrador={vigente}
            rol={persona.rol}
            alGuardar={(texto) => hacer(() => api.correo.corregir(vigente.id, texto), 'Corrección guardada.')}
            alRedactarOtraVez={() =>
              hacer(() => api.correo.redactarOtraVez(vigente.id), 'Pedido. La IA lo vuelve a redactar en la próxima vuelta, en unos minutos.')
            }
            alDescartar={() => setDescartando(vigente.id)}
            alAprobar={(texto, corregido) => setAprobando({ borradorId: vigente.id, texto, corregido })}
            alReintentar={() => hacer(() => api.correo.reintentar(vigente.id), 'Se vuelve a enviar en el próximo minuto.')}
          />
        </>
      ) : null}

      {anteriores.length > 0 ? <BorradoresAnteriores borradores={anteriores} /> : null}

      {/* Si otra persona se adelantó, el hilo vuelve con el borrador ya aprobado y la ventana se
          cierra sola, dejando ver su envío (RF-42); un error que se corrige (una dirección) la deja abierta. */}
      {aprobando && datos.obraId && vigente?.id === aprobando.borradorId && vigente.estado === 'listo' ? (
        <VentanaDeAprobar
          obraId={datos.obraId}
          texto={aprobando.texto}
          firma={datos.firma}
          propuestos={datos.destinatariosPropuestos}
          alCerrar={() => setAprobando(null)}
          alEnviar={async (pedido) => {
            const listo = await hacer(async () => {
              // Lo que se ve es lo que sale: una corrección sin guardar se guarda primero (RF-37).
              if (aprobando.corregido) await api.correo.corregir(aprobando.borradorId, aprobando.texto);
              await api.correo.aprobar(aprobando.borradorId, pedido);
            }, 'Aprobado. Sale desde el buzón de la obra en el próximo minuto.');
            if (!listo) {
              hilo.recargar();
              alCambiar();
            }
            return listo;
          }}
        />
      ) : null}

      {descartando ? (
        <VentanaDeDescartar
          alCerrar={() => setDescartando(null)}
          alDescartar={async (motivo) => {
            const listo = await hacer(() => api.correo.descartar(descartando, motivo), 'Borrador descartado.');
            if (listo) setDescartando(null);
          }}
        />
      ) : null}
    </View>
  );
}

/** Un correo del hilo: quién, cuándo, su texto y sus adjuntos (RF-7, RF-56). */
function CorreoDelHilo({ mensaje: m }: { mensaje: MensajeDelHiloFila }) {
  return (
    <Tarjeta>
      <View style={estilos.bloque}>
        <View style={estilos.cabeza}>
          <Text style={estilos.de}>{m.de}</Text>
          <View style={estilos.marcas}>
            {m.historial ? <Etiqueta tono="neutro">◷ Historial</Etiqueta> : null}
            {m.desdeGmail ? (
              <Etiqueta tono="atencion">↗ Respondido desde Gmail</Etiqueta>
            ) : m.saliente ? (
              <Etiqueta tono="bueno">✓ Enviado por Kontrola</Etiqueta>
            ) : null}
          </View>
        </View>
        <Text style={estilos.apoyo}>
          {`${fechaHora(m.fecha)}${m.para.length ? ` · para ${m.para.join(', ')}` : ''}${m.copia.length ? ` · copia ${m.copia.join(', ')}` : ''}`}
        </Text>
        <Text style={estilos.texto}>{m.texto || '(sin texto)'}</Text>
        {m.adjuntos.length > 0 ? <Text style={estilos.rotulo}>Adjuntos</Text> : null}
        {m.adjuntos.length > 0 ? (
          <Acciones>
            {m.adjuntos.map((a) =>
              a.mediaId ? (
                <Boton key={a.id} titulo={a.nombre} tono="secundario" onPress={() => abrirEnOtraPestana(api.documentos.urlDelArchivo(a.mediaId!))} />
              ) : (
                <Text key={a.id} style={estilos.apoyo}>{`${a.nombre}: ${a.motivo === 'demasiado grande' ? 'pasa de 25 MB, se abre en Gmail' : 'todavía sin copia'}`}</Text>
              ),
            )}
          </Acciones>
        ) : null}
      </View>
    </Tarjeta>
  );
}

/** El borrador que se revisa: su texto, sus faltantes, advertencias y fuentes, y sus botones. */
function BorradorVigente({
  borrador: b,
  rol,
  alGuardar,
  alRedactarOtraVez,
  alDescartar,
  alAprobar,
  alReintentar,
}: {
  borrador: BorradorDelHiloFila;
  rol: Parameters<typeof botonesDelBorrador>[1];
  alGuardar: (texto: string) => Promise<boolean>;
  alRedactarOtraVez: () => void;
  alDescartar: () => void;
  alAprobar: (texto: string, corregido: boolean) => void;
  alReintentar: () => void;
}) {
  const botones = botonesDelBorrador(b.estado, rol);
  const envio = botonesDelEnvio(b.estado, b.envio?.estado ?? null, rol);
  const [texto, setTexto] = useState(b.texto ?? '');
  const cambiado = texto.trim() !== (b.texto ?? '').trim();
  const tono = b.estado === 'listo' ? 'atencion' : b.estado === 'no_se_pudo' ? 'malo' : 'neutro';

  return (
    <Tarjeta>
      <View style={estilos.bloque}>
        <View style={estilos.cabeza}>
          <Etiqueta tono={b.envio?.estado === 'enviado' ? 'bueno' : b.envio?.estado === 'no_se_envio' ? 'malo' : tono}>
            {b.envio ? TEXTO_DEL_ENVIO[b.envio.estado] : TEXTO_DEL_BORRADOR[b.estado]}
          </Etiqueta>
          {b.corregidoPor && b.corregidoEn ? <Text style={estilos.apoyo}>{`Corregido por ${b.corregidoPor} el ${fechaHora(b.corregidoEn)}`}</Text> : null}
        </View>

        {b.estado === 'fuera_de_kontrola' ? (
          <Aviso tono="info">
            Este correo ya se respondió desde Gmail (arriba, marcado «Respondido desde Gmail»). Este borrador no se puede enviar, para no
            responder dos veces.
          </Aviso>
        ) : null}
        {b.estado === 'redactando' ? <Aviso tono="info">La IA está redactando este borrador. Vuelva en unos minutos.</Aviso> : null}
        {b.estado === 'no_se_pudo' && b.motivo ? <Aviso tono="error">{`No se pudo redactar: ${b.motivo}`}</Aviso> : null}
        {b.estado === 'descartado' && b.motivoDescarte ? (
          <Aviso tono="info">{`Descartado por ${b.descartadoPor ?? 'alguien'}${b.descartadoEn ? ` el ${fechaHora(b.descartadoEn)}` : ''}: ${b.motivoDescarte}`}</Aviso>
        ) : null}
        {b.envio?.estado === 'no_se_envio' && b.envio.motivo ? <Aviso tono="error">{`No se envió: ${b.envio.motivo}`}</Aviso> : null}

        {b.advertencias.length > 0 && !b.envio ? (
          <View style={estilos.lista}>
            <Text style={estilos.rotulo}>⚠ Antes de enviar</Text>
            {b.advertencias.map((a) => (
              <Text key={a} style={estilos.punto}>{`• ${a}`}</Text>
            ))}
          </View>
        ) : null}
        {b.faltantes.length > 0 ? (
          <View style={estilos.lista}>
            <Text style={estilos.rotulo}>? Lo que no se encontró</Text>
            {b.faltantes.map((f) => (
              <Text key={f} style={estilos.punto}>{`• ${f}`}</Text>
            ))}
          </View>
        ) : null}

        {botones.corregir ? (
          <Campo etiqueta="Texto de la respuesta" valor={texto} onChange={setTexto} multilinea />
        ) : b.envio ? (
          <Text style={estilos.texto}>{b.envio.texto}</Text>
        ) : b.texto ? (
          <Text style={estilos.texto}>{b.texto}</Text>
        ) : null}

        {b.fuentes.length > 0 ? (
          <View style={estilos.lista}>
            <Text style={estilos.rotulo}>De dónde salió</Text>
            <Acciones>
              {b.fuentes.map((f) => {
                const url = f.mediaId ? api.documentos.urlDelArchivo(f.mediaId) : f.ruta;
                return url ? (
                  <Boton key={`${f.tipo}${f.etiqueta}`} titulo={f.etiqueta} tono="secundario" onPress={() => abrirEnOtraPestana(url)} />
                ) : (
                  <Text key={`${f.tipo}${f.etiqueta}`} style={estilos.apoyo}>{f.etiqueta}</Text>
                );
              })}
            </Acciones>
          </View>
        ) : null}

        {b.envio ? (
          <View style={estilos.lista}>
            <Text style={estilos.rotulo}>Registro del envío</Text>
            <Text style={estilos.apoyo}>
              {`Aprobado por ${b.envio.aprobadoPor} el ${fechaHora(b.envio.aprobadoEn)}${b.envio.enviadoEn ? ` · enviado el ${fechaHora(b.envio.enviadoEn)}` : ''}`}
            </Text>
            <Text style={estilos.apoyo}>{`Para ${b.envio.para.join(', ')}${b.envio.copia.length ? ` · copia ${b.envio.copia.join(', ')}` : ''}`}</Text>
            {b.envio.adjuntos.length > 0 ? (
              <Acciones>
                {b.envio.adjuntos.map((a) => (
                  <Boton key={a.mediaId} titulo={a.nombre} tono="secundario" onPress={() => abrirEnOtraPestana(api.documentos.urlDelArchivo(a.mediaId))} />
                ))}
              </Acciones>
            ) : (
              <Text style={estilos.apoyo}>Sin adjuntos.</Text>
            )}
          </View>
        ) : null}

        {botones.corregir || botones.descartar || botones.redactarOtraVez || envio.aprobar || envio.reintentar ? (
          <Acciones>
            {envio.aprobar ? <Boton titulo="Aprobar y enviar…" deshabilitado={!texto.trim()} onPress={() => alAprobar(texto.trim(), cambiado)} /> : null}
            {envio.reintentar ? <Boton titulo="Reintentar el envío" onPress={alReintentar} /> : null}
            {botones.corregir ? (
              <Boton titulo="Guardar corrección" tono={envio.aprobar ? 'secundario' : 'primario'} deshabilitado={!cambiado || !texto.trim()} onPress={() => alGuardar(texto.trim())} />
            ) : null}
            {botones.redactarOtraVez ? <Boton titulo="Redactar otra vez" tono="secundario" onPress={alRedactarOtraVez} /> : null}
            {botones.descartar ? <Boton titulo="Descartar" tono="secundario" onPress={alDescartar} /> : null}
          </Acciones>
        ) : null}
      </View>
    </Tarjeta>
  );
}

/** RF-65: los borradores que se reemplazaron o se descartaron, plegados. Se conservan con sus correcciones. */
function BorradoresAnteriores({ borradores }: { borradores: BorradorDelHiloFila[] }) {
  const [abiertos, setAbiertos] = useState(false);
  return (
    <View style={estilos.bloque}>
      <Acciones>
        <Boton
          titulo={abiertos ? 'Ocultar borradores anteriores' : `Borradores anteriores (${borradores.length})`}
          tono="secundario"
          onPress={() => setAbiertos((a) => !a)}
        />
      </Acciones>
      {abiertos
        ? borradores.map((b) => (
            <Tarjeta key={b.id}>
              <View style={estilos.bloque}>
                <Text style={estilos.apoyo}>{`${TEXTO_DEL_BORRADOR[b.estado]} · ${fechaHora(b.creadoEn)}${b.corregidoPor ? ` · corregido por ${b.corregidoPor}` : ''}`}</Text>
                <Text style={estilos.texto}>{b.texto ?? b.textoPropuesto ?? '(sin texto)'}</Text>
              </View>
            </Tarjeta>
          ))
        : null}
    </View>
  );
}

/** RF-40: el motivo del descarte, escrito. Sin él no se descarta. */
function VentanaDeDescartar({ alCerrar, alDescartar }: { alCerrar: () => void; alDescartar: (motivo: string) => Promise<void> }) {
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  return (
    <Modal titulo="Descartar el borrador" onCerrar={alCerrar} angosta>
      <View style={estilos.bloque}>
        <Text style={estilos.apoyo}>El borrador queda guardado como descartado, con este motivo. El correo no se responde desde Kontrola.</Text>
        <Campo etiqueta="Por qué se descarta" valor={motivo} onChange={setMotivo} multilinea obligatorio />
        <Acciones>
          <Boton titulo="Cancelar" tono="secundario" onPress={alCerrar} />
          <Boton
            titulo={enviando ? 'Descartando…' : 'Descartar'}
            deshabilitado={!motivo.trim() || enviando}
            onPress={async () => {
              setEnviando(true);
              await alDescartar(motivo.trim());
              setEnviando(false);
            }}
          />
        </Acciones>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  hilo: { gap: Spacing.three },
  bloque: { gap: Spacing.two },
  lista: { gap: Spacing.one },
  cabeza: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  marcas: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  subtitulo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '700', color: Panel.texto },
  rotulo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, fontWeight: '700', color: Panel.texto },
  de: { flexShrink: 1, fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '700', color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
  punto: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, color: Panel.texto },
  texto: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, lineHeight: TextoPanel.cuerpo * 1.5, color: Panel.texto },
});
