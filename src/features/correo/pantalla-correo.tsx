/**
 * La bandeja del correo de la obra en el panel (spec 053, RF-11, RF-19, RF-20, RF-33 a RF-36, RF-43).
 *
 * Es donde se revisan las respuestas que la IA dejó listas antes de que salgan en nombre del
 * consorcio. Aquí no se escribe un correo nuevo: solo se responden los que llegan.
 *
 * ── Lo que se ve ──
 *
 *  - El buzón de la obra y su **última entrega** de n8n (RF-43), con un aviso si pasó más de media
 *    hora, como en el Drive: una bandeja que deja de cambiar parece al día aunque no lo esté.
 *  - Las **cifras** por estado (spec 050), que a la vez filtran: pulsar «Borrador listo» deja solo
 *    lo que espera aprobación. Cuentan lo que cumple la búsqueda, no la página.
 *  - El **buscador** (RF-36) busca en el servidor, en el remitente, el asunto y el texto de todo el
 *    hilo, sin tildes ni mayúsculas; se espera a que se deje de escribir.
 *  - Una fila por **hilo** (`bandeja.ts`): el último correo recibido y el estado de su borrador
 *    vigente, del más reciente al más viejo (RF-35). «Abrir» muestra el hilo entero, con el borrador
 *    y sus botones (`hilo-del-correo.tsx`), en una ventana amplia: al cerrarla se vuelve a la bandeja
 *    tal como estaba, con su búsqueda y su filtro.
 *  - **«Lista fija»** junto al buzón (RF-19, `lista-fija.tsx`): los remitentes que siempre llevan
 *    borrador. Va en una ventana y no en otra pantalla porque se toca poco y es de esta obra.
 *
 * El estado lleva su símbolo además del color: el color nunca va solo.
 *
 * ── Una obra sin buzón (RF-11 a RF-13) ──
 *
 * El buzón nace solo en Kontrola con la primera entrega de n8n, sin obra; asociarlo es de la
 * gerencia (`activar`), y aquí se le ofrece desde la obra: «Conectar buzón», con los que todavía no
 * tienen obra. Los demás ven que la obra no tiene buzón y quién lo conecta.
 *
 * Quién ve esta pantalla lo decide el menú de la obra y, de verdad, la ruta del servidor (RF-57).
 */
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Spacing, TextoPanel } from '@/constants/theme';
import { useObraDeLaRuta } from '@/features/empresas/contexto-empresa';
import { CifrasDeEstado, type EstadoDeLaLista } from '@/features/panel/cifras-de-estado';
import { api } from '@/features/panel/cliente-api';
import {
  Acciones,
  Aviso,
  BarraDeListado,
  Boton,
  Celda,
  Etiqueta,
  ListaVacia,
  Modal,
  Paginacion,
  Selector,
  Tabla,
  type Columna,
} from '@/features/panel/componentes';
import { contarPorEstado } from '@/features/panel/contar-por-estado';
import type { BandejaDelCorreo, FilaDeLaBandeja } from '@/features/panel/contratos';
import { MarcoPantalla, useListado } from '@/features/panel/marco';
import { usePersona } from '@/features/panel/sesion';
import { POR_PAGINA, usePaginacion } from '@/features/panel/usar-listado-filtrado';
import { opcionesDeBuzonesSinObra, TEXTO_DEL_ESTADO_DEL_CORREO, type EstadoDelCorreo } from '@/shared/rules/correo';
import { entregaAtrasada } from '@/shared/rules/drive';
import { alcanza } from '@/shared/rules/permisos';

import { HiloDelCorreoVista } from './hilo-del-correo';
import { VentanaDeListaFija } from './lista-fija';

/** Cuánto se espera después de la última letra antes de buscar. */
const ESPERA_DE_BUSQUEDA_MS = 350;

const SIN_BANDEJA: BandejaDelCorreo = { buzon: null, correos: [] };

/** El símbolo y el tono de cada estado: el color nunca va solo. En el orden de trabajo. */
const MARCA: Record<EstadoDelCorreo, { simbolo: string; tono: 'neutro' | 'bueno' | 'atencion' | 'malo' }> = {
  borrador_listo: { simbolo: '✎', tono: 'atencion' },
  esperando_redaccion: { simbolo: '◷', tono: 'neutro' },
  no_se_pudo_redactar: { simbolo: '✕', tono: 'malo' },
  enviando: { simbolo: '→', tono: 'neutro' },
  no_se_envio: { simbolo: '✕', tono: 'malo' },
  enviado: { simbolo: '✓', tono: 'bueno' },
  fuera_de_kontrola: { simbolo: '↗', tono: 'neutro' },
  descartado: { simbolo: '⊘', tono: 'neutro' },
  sin_respuesta: { simbolo: '–', tono: 'neutro' },
};

const ESTADOS_COMO_CIFRAS: EstadoDeLaLista[] = (Object.keys(MARCA) as EstadoDelCorreo[]).map((clave) => ({
  valor: clave,
  etiqueta: TEXTO_DEL_ESTADO_DEL_CORREO[clave],
  simbolo: MARCA[clave].simbolo,
  tono: MARCA[clave].tono,
}));

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
}

/** «Interventoría <oficios@…>» se lee como «Interventoría»; una dirección sola, tal cual. */
function nombreDelRemitente(de: string): string {
  const nombre = /^\s*"?([^"<]+?)"?\s*</.exec(de)?.[1]?.trim();
  return nombre || de.trim();
}

type FilaVisible = FilaDeLaBandeja & { id: string };

export default function PantallaCorreo() {
  const obraId = useObraDeLaRuta();
  const persona = usePersona();
  const puedeConectar = alcanza(persona.rol, 'correo', 'activar');
  const [conectando, setConectando] = useState(false);
  const [viendoListaFija, setViendoListaFija] = useState(false);
  // La hora con la que se juzga si la última entrega está atrasada: la de abrir la pantalla.
  const [abiertaEn] = useState(() => Date.now());

  const [busqueda, setBusqueda] = useState('');
  const [buscada, setBuscada] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => setBuscada(busqueda.trim()), ESPERA_DE_BUSQUEDA_MS);
    return () => clearTimeout(espera);
  }, [busqueda]);
  const [estado, setEstado] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<FilaVisible | null>(null);

  const bandeja = useListado<BandejaDelCorreo>(
    useCallback(() => (obraId ? api.correo.bandeja(obraId, buscada).then((b) => [b]) : Promise.resolve([])), [obraId, buscada]),
  );
  const datos = bandeja.datos[0] ?? SIN_BANDEJA;
  const filas: FilaVisible[] = datos.correos.map((c) => ({ ...c, id: c.hiloId }));
  const visibles = estado ? filas.filter((f) => f.estado.clave === estado) : filas;
  const pagina = usePaginacion(visibles, `${buscada}|${estado ?? ''}`);
  // Spec 050, RF-52: las cifras cuentan lo que cumple la búsqueda (ya la hizo el servidor), sin el estado.
  const conteos = bandeja.cargando ? null : contarPorEstado(filas, { textoDe: () => [], estadoDe: (f) => f.estado.clave, busqueda: '' });

  const columnas: Columna<FilaVisible>[] = [
    {
      clave: 'asunto',
      titulo: 'Asunto',
      ancho: 360,
      principal: true,
      pintar: (f) => <Celda>{f.asunto || '(sin asunto)'}</Celda>,
      ordenar: (f) => f.asunto,
    },
    {
      clave: 'de',
      titulo: 'Remitente',
      ancho: 220,
      pintar: (f) => <Celda>{nombreDelRemitente(f.de)}</Celda>,
      ordenar: (f) => nombreDelRemitente(f.de),
    },
    {
      clave: 'fecha',
      titulo: 'Recibido',
      ancho: 170,
      pintar: (f) => <Celda>{fechaHora(f.fecha)}</Celda>,
      ordenar: (f) => f.fecha,
    },
    {
      clave: 'estado',
      titulo: 'Estado',
      ancho: 220,
      pintar: (f) => <Etiqueta tono={MARCA[f.estado.clave].tono}>{`${MARCA[f.estado.clave].simbolo} ${f.estado.texto}`}</Etiqueta>,
      ordenar: (f) => f.estado.texto,
    },
    {
      clave: 'acciones',
      titulo: '',
      ancho: 110,
      anchoMinimo: 110,
      pintar: (f) => <Boton titulo="Abrir" tono="secundario" onPress={() => setAbierto(f)} />,
    },
  ];

  return (
    <MarcoPantalla
      titulo="Correo"
      descripcion="Los correos que llegan al buzón de la obra, con el borrador de respuesta que preparó la IA para revisar y aprobar."
      cargando={bandeja.cargando && bandeja.datos.length === 0}
      error={bandeja.error}
      exigeObra
    >
      {!bandeja.cargando && !datos.buzon ? (
        <ListaVacia
          vacio={{
            texto: 'Esta obra todavía no tiene un buzón de correo conectado. Lo conecta la gerencia.',
            icono: '—',
            accion: puedeConectar ? <Boton titulo="Conectar buzón" onPress={() => setConectando(true)} /> : undefined,
          }}
        />
      ) : datos.buzon ? (
        <>
          <View style={estilos.cabezaBuzon}>
            <View style={estilos.buzon}>
              <Text style={estilos.buzonNombre}>{`Buzón ${datos.buzon.id}`}</Text>
              <Text style={estilos.apoyo}>
                {datos.buzon.ultimaEntregaEn
                  ? `Última entrega de n8n: ${fechaHora(datos.buzon.ultimaEntregaEn)}.`
                  : 'Todavía no ha llegado ninguna entrega de n8n.'}
              </Text>
            </View>
            {/* RF-19: la ven todos los que ven el correo; la ventana decide si quien mira la cambia. */}
            <Boton titulo="Lista fija" tono="secundario" onPress={() => setViendoListaFija(true)} />
          </View>
          {entregaAtrasada(datos.buzon.ultimaEntregaEn, abiertaEn) ? (
            <Aviso tono="info">
              No llega una entrega del correo desde hace más de media hora: puede que la integración de n8n se haya detenido. Los
              correos que llegaron desde entonces todavía no están aquí.
            </Aviso>
          ) : null}

          <CifrasDeEstado estados={ESTADOS_COMO_CIFRAS} conteos={conteos} elegido={estado} alElegir={setEstado} />

          <BarraDeListado
            busqueda={busqueda}
            onBuscar={setBusqueda}
            total={filas.length}
            mostradas={visibles.length}
            onLimpiar={() => {
              setBusqueda('');
              setEstado(null);
            }}
          />

          <Tabla
            columnas={columnas}
            filas={pagina.pagina}
            vacio={{ texto: 'Todavía no hay correos: aparecen cuando n8n entrega los del buzón.', icono: '—' }}
            sinResultados={
              buscada || estado
                ? {
                    alQuitar: () => {
                      setBusqueda('');
                      setEstado(null);
                    },
                  }
                : undefined
            }
          />
          <Paginacion pagina={pagina.paginaActual} porPagina={POR_PAGINA} total={pagina.total} onCambiar={pagina.irAPagina} />
        </>
      ) : null}
      {abierto ? (
        <Modal titulo={abierto.asunto || '(sin asunto)'} onCerrar={() => setAbierto(null)} amplia>
          <HiloDelCorreoVista hiloId={abierto.hiloId} alCambiar={bandeja.recargar} />
        </Modal>
      ) : null}
      {viendoListaFija && obraId ? <VentanaDeListaFija obraId={obraId} alCerrar={() => setViendoListaFija(false)} /> : null}
      {conectando && obraId ? (
        <VentanaDeConectar
          obraId={obraId}
          alCerrar={() => setConectando(false)}
          alConectar={async (buzonId) => {
            const listo = await bandeja.ejecutar(() => api.correo.buzones.asociar(buzonId, obraId), {
              exito: 'Buzón conectado. Sus correos se ven aquí desde ya.',
            });
            if (listo) setConectando(false);
          }}
        />
      ) : null}
    </MarcoPantalla>
  );
}

/**
 * RF-11, RF-12: escoger uno de los buzones que todavía no tienen obra. Los pide al abrirse: es una
 * lista que solo ve la gerencia y que cambia cuando n8n entrega un buzón nuevo.
 */
function VentanaDeConectar({
  obraId,
  alCerrar,
  alConectar,
}: {
  obraId: string;
  alCerrar: () => void;
  alConectar: (buzonId: string) => Promise<void>;
}) {
  const buzones = useListado(useCallback(() => api.correo.buzones.sinObra(), []));
  const opciones = opcionesDeBuzonesSinObra(buzones.datos);
  const [elegido, setElegido] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  return (
    <Modal titulo="Conectar un buzón de correo" onCerrar={alCerrar} angosta>
      <View style={estilos.ventana} key={obraId}>
        {buzones.error ? <Aviso tono="error">{buzones.error}</Aviso> : null}
        {buzones.cargando ? (
          <Text style={estilos.apoyo}>Buscando los buzones sin obra…</Text>
        ) : opciones.length === 0 ? (
          <Text style={estilos.apoyo}>No hay buzones sin obra. Un buzón aparece aquí cuando n8n entrega sus primeros correos.</Text>
        ) : (
          <>
            <Text style={estilos.apoyo}>
              Sus correos los verán quienes ven el correo de esta obra. Una obra tiene un solo buzón.
            </Text>
            <Selector etiqueta="Buzón" valor={elegido} opciones={opciones} onChange={setElegido} vacio="Escoja un buzón" obligatorio />
          </>
        )}
        <Acciones>
          <Boton titulo="Cancelar" tono="secundario" onPress={alCerrar} />
          <Boton
            titulo={enviando ? 'Conectando…' : 'Conectar'}
            deshabilitado={!elegido || enviando}
            onPress={async () => {
              if (!elegido) return;
              setEnviando(true);
              await alConectar(elegido);
              setEnviando(false);
            }}
          />
        </Acciones>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  cabezaBuzon: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  buzon: { gap: Spacing.half, flexShrink: 1 },
  buzonNombre: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '700', color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
  ventana: { gap: Spacing.three },
});
