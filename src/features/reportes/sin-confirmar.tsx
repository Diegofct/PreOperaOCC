/**
 * Lo sin confirmar al pie de un reporte de obra (spec 060, RF-29 a RF-33, RF-55).
 *
 * Las tablas de arriba son lo confirmado, como siempre. Aquí va quién cambia de total si se cuenta
 * lo que falta por confirmar, y cada renglón con su motivo y el enlace a su día, que es donde se
 * identifica. Si todo está confirmado no sale nada: en una obra sin WhatsApp sobraría.
 *
 * La tabla de renglones la usan también «En las obras» de OCC y la Bitácora de Geolab, que son
 * listas de varias obras y no llevan totales.
 */
import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import {
  Acciones,
  Aviso,
  Boton,
  Celda,
  Etiqueta,
  Paginacion,
  Seccion,
  Tabla,
  type Columna,
} from '@/features/panel/componentes';
import type { RenglonDeLasObrasFila } from '@/features/panel/contratos';
import { usePersona } from '@/features/panel/sesion';
import { POR_PAGINA, usePaginacion } from '@/features/panel/usar-listado-filtrado';
import { alcanzaLaObraDeLaRuta, rutaDeObra } from '@/shared/rules/empresas';
import { diaCorto } from '@/shared/rules/jornada';
import type {
  FilaConDosTotales,
  RenglonSinConfirmar,
  RenglonSinConfirmarDelReporte,
  SinConfirmarDelReporte,
} from '@/shared/rules/reportes-sin-confirmar';
import { normalizar } from '@/shared/rules/texto';

import { marcasDelRenglon } from './exportar-occ';
import { enElReportado, fueraDeLosTotales, titulosDeLaMedida, type MedidaDelReporte, type QuienDelReporte } from './exportar-sin-confirmar';

/**
 * Los renglones sin confirmar, con su motivo y el enlace a su día. El Encargado de OCC y el
 * laboratorista los ven, pero no entran a las obras: a ellos no les sale el botón (033/RF-22).
 */
export function TablaSinConfirmar<R extends RenglonSinConfirmar>({
  renglones,
  obraDe,
  otras = [],
  clave,
  vacio,
}: {
  renglones: readonly R[];
  obraDe: (renglon: R) => string;
  /** Las columnas propias de cada pantalla, antes del botón. */
  otras?: readonly Columna<R>[];
  /** Al cambiar, la tabla vuelve a su primera página. */
  clave: string;
  vacio: string;
}) {
  const router = useRouter();
  const persona = usePersona();
  const pagina = usePaginacion<R>([...renglones], clave);
  const columnas: Columna<R>[] = [
    { clave: 'fecha', titulo: 'Día', ancho: 70, pintar: (r) => <Celda>{diaCorto(r.fecha)}</Celda> },
    {
      clave: 'estado',
      titulo: 'Estado',
      ancho: 180,
      pintar: (r) => (
        <View style={estilos.celda}>
          {marcasDelRenglon(r).map((m) => (
            <Etiqueta key={m} tono={r.estado === 'por_revisar' ? 'malo' : r.estado === 'repetido' ? 'neutro' : 'atencion'}>
              {m}
            </Etiqueta>
          ))}
        </View>
      ),
    },
    {
      clave: 'que',
      titulo: 'Lo que reportaron',
      principal: true,
      ancho: 270,
      pintar: (r) => (
        <View style={estilos.celda}>
          <Celda lineas={2}>{r.titulo}</Celda>
          {r.detalle ? <Celda lineas={4}>{r.detalle}</Celda> : null}
        </View>
      ),
    },
    { clave: 'motivo', titulo: 'Motivo', ancho: 230, pintar: (r) => <Celda lineas={4}>{r.motivo}</Celda> },
    { clave: 'reporto', titulo: 'Reportó', ancho: 130, pintar: (r) => <Celda lineas={2}>{r.reportadoPor}</Celda> },
    ...otras,
    ...(renglones.some((r) => alcanzaLaObraDeLaRuta(persona, obraDe(r)))
      ? [
          {
            clave: 'acciones',
            titulo: '',
            ancho: 110,
            anchoMinimo: 110,
            pintar: (r: R) => (
              <Acciones>
                <Boton
                  titulo="Ver el día"
                  tono="secundario"
                  onPress={() => router.push(`${rutaDeObra(obraDe(r), 'bitacoras')}?${new URLSearchParams({ fecha: r.fecha })}` as Href)}
                />
              </Acciones>
            ),
          },
        ]
      : []),
  ];
  return (
    <Seccion titulo="Sin confirmar">
      <Tabla columnas={columnas} filas={pagina.pagina} vacio={vacio} />
      <Paginacion pagina={pagina.paginaActual} porPagina={POR_PAGINA} total={pagina.total} onCambiar={pagina.irAPagina} />
    </Seccion>
  );
}

/** La de varias obras: no sale si todo está confirmado. */
export function SinConfirmarDeLasObras({ renglones, clave }: { renglones: readonly RenglonDeLasObrasFila[]; clave: string }) {
  if (renglones.length === 0) return null;
  return (
    <TablaSinConfirmar
      renglones={renglones}
      obraDe={(r) => r.obraId}
      otras={[{ clave: 'obra', titulo: 'Obra', ancho: 160, pintar: (r) => <Celda lineas={2}>{r.obraNombre}</Celda> }]}
      clave={clave}
      vacio=""
    />
  );
}

export function SinConfirmarDeLaObra<T extends string, F extends string>({
  datos,
  medidas,
  quien,
  obraId,
  periodo,
  escribir,
  buscar = '',
}: {
  datos: SinConfirmarDelReporte<T, F>;
  /** Las de cada fila. Vacías, solo van los renglones. */
  medidas: readonly MedidaDelReporte<F>[];
  quien: QuienDelReporte;
  obraId: string;
  /** Al cambiar, las tablas vuelven a su primera página. */
  periodo: string;
  escribir: (n: number) => string;
  /** El nombre que se busca arriba. */
  buscar?: string;
}) {
  const buscado = normalizar(buscar);
  const clave = `${periodo}|${buscado}`;
  type Fila = FilaConDosTotales<F> & { id: string };
  const filas = usePaginacion<Fila>(
    datos.filas.filter((f) => normalizar(f.nombre).includes(buscado)).map((f) => ({ ...f, id: f.clave })),
    clave,
  );
  if (datos.lista.length === 0) return null;

  const cuanto = (f: Fila, n: number) => <Celda>{[escribir(n), f.unidad].filter(Boolean).join(' ')}</Celda>;
  const columnasDeFilas: Columna<Fila>[] = [
    {
      clave: 'quien',
      titulo: quien,
      ancho: 250,
      pintar: (f) => (
        <View style={estilos.celda}>
          <Celda lineas={2}>{f.nombre}</Celda>
          {f.sinIdentificar ? <Etiqueta tono="atencion">Sin identificar</Etiqueta> : null}
        </View>
      ),
    },
    ...medidas.flatMap((m): Columna<Fila>[] => {
      const [confirmado, reportado] = titulosDeLaMedida(m);
      return [
        { clave: `${m.clave}-c`, titulo: confirmado, ancho: 140, pintar: (f) => cuanto(f, f.totales[m.clave].confirmado) },
        { clave: `${m.clave}-r`, titulo: reportado, ancho: 140, pintar: (f) => cuanto(f, f.totales[m.clave].reportado) },
      ];
    }),
  ];

  const fuera = fueraDeLosTotales(datos.fuera);
  return (
    <>
      {fuera.length > 0 ? (
        <Aviso tono="info">
          {`Fuera de los totales — ${fuera.map((f) => `${f.motivo}: ${f.renglones}`).join(' · ')}. Están abajo, en «Sin confirmar».`}
        </Aviso>
      ) : null}
      {medidas.length > 0 ? (
        <Seccion titulo="Confirmado y reportado">
          <Tabla columnas={columnasDeFilas} filas={filas.pagina} vacio="Nada de lo que falta por confirmar trae una cantidad que sumar." />
          <Paginacion pagina={filas.paginaActual} porPagina={POR_PAGINA} total={filas.total} onCambiar={filas.irAPagina} />
        </Seccion>
      ) : null}
      <TablaSinConfirmar<RenglonSinConfirmarDelReporte>
        renglones={datos.lista.filter((r) => normalizar(r.titulo).includes(buscado))}
        obraDe={() => obraId}
        otras={[{ clave: 'suma', titulo: 'En el reportado', ancho: 130, pintar: (r) => <Celda lineas={3}>{enElReportado(r.fuera)}</Celda> }]}
        clave={clave}
        vacio="Ningún renglón coincide con el nombre buscado."
      />
    </>
  );
}

const estilos = StyleSheet.create({ celda: { gap: Spacing.one, alignItems: 'flex-start' } });
