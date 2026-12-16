/**
 * La pestaña «Bitácora de OCC» de Reportes (spec 060, RF-29 a RF-33, RF-35, RF-55): lo que el
 * grupo de WhatsApp de OCC llevó a su bitácora en el periodo.
 *
 * No es de ninguna obra, así que no pide una. Cada cifra va dos veces: la confirmada, que es la
 * de los medidores y los mantenimientos, y la reportada, que le suma lo que falta por confirmar.
 * Lo que no entró en ninguna se dice arriba y se lista abajo, con el enlace a su día, que es
 * donde se identifica.
 */
import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { api } from '@/features/panel/cliente-api';
import {
  Acciones,
  Aviso,
  Ayuda,
  Boton,
  Celda,
  Cifra,
  Cifras,
  Etiqueta,
  Paginacion,
  Seccion,
  Tabla,
  type Columna,
} from '@/features/panel/componentes';
import { useListado } from '@/features/panel/marco';
import { POR_PAGINA, usePaginacion } from '@/features/panel/usar-listado-filtrado';
import { NOMBRE_DE_SECCION_DE_EMPRESA, NOMBRE_DE_TIPO_DE_TRABAJO } from '@/shared/rules/bitacora-occ';
import { rutaDeEmpresa } from '@/shared/rules/empresas';
import { diaCorto } from '@/shared/rules/jornada';
import type { Cuenta, FilaDeEquipoOcc, ResumenDeOcc, SinConfirmarDelResumen, TrabajoDelResumen } from '@/shared/rules/resumen-occ';

import { AvisoDeAbiertas, cifra } from './comunes';
import { loQueQuedoFuera, marcasDelRenglon, MEDIDAS, SUMA_EN } from './exportar-occ';

type FilaDeEquipo = FilaDeEquipoOcc & { id: string };
type FilaDeTipo = ResumenDeOcc['porTipo'][number] & { id: string };

/** Debajo de la cifra confirmada: la reportada, y de qué se compone la diferencia. */
function pieDeLaCuenta(c: Cuenta): string {
  const mas = [
    ...(c.sinConfirmar > 0 ? [`${cifra(c.sinConfirmar, 0)} sin confirmar`] : []),
    ...(c.delAnexo > 0 ? [`${cifra(c.delAnexo, 0)} después del cierre`] : []),
  ];
  return `confirmados · ${cifra(c.reportado, 0)} reportados${mas.length > 0 ? ` (${mas.join(', ')})` : ''}`;
}

/** Una columna de solo número. */
function numero<T extends { id: string }>(clave: string, titulo: string, ancho: number, de: (fila: T) => number): Columna<T> {
  return { clave, titulo, ancho, pintar: (fila) => <Celda>{cifra(de(fila), 0)}</Celda> };
}

const COLUMNAS_POR_EQUIPO: Columna<FilaDeEquipo>[] = [
  {
    clave: 'equipo',
    titulo: 'Equipo',
    ancho: 260,
    pintar: (e) => (
      <View style={estilos.celda}>
        <Celda lineas={2}>{e.nombre}</Celda>
        {e.sinIdentificar ? <Etiqueta tono="atencion">Sin identificar</Etiqueta> : null}
      </View>
    ),
  },
  ...MEDIDAS.flatMap((m) => [
    numero<FilaDeEquipo>(`${m.clave}-c`, `${m.corto}: confirmados`, 140, (e) => e[m.clave].confirmado),
    numero<FilaDeEquipo>(`${m.clave}-r`, `${m.corto}: reportados`, 140, (e) => e[m.clave].reportado),
  ]),
];

const COLUMNAS_POR_TIPO: Columna<FilaDeTipo>[] = [
  { clave: 'tipo', titulo: 'Tipo de trabajo', ancho: 260, pintar: (t) => <Celda>{t.nombre}</Celda> },
  numero('confirmado', 'Confirmados', 140, (t) => t.confirmado),
  numero('sinConfirmar', 'Sin confirmar', 140, (t) => t.sinConfirmar),
  numero('delAnexo', 'Después del cierre', 160, (t) => t.delAnexo),
  numero('reportado', 'Reportados', 140, (t) => t.reportado),
];

const COLUMNAS_DE_TRABAJOS: Columna<TrabajoDelResumen>[] = [
  { clave: 'fecha', titulo: 'Día', ancho: 80, pintar: (t) => <Celda>{diaCorto(t.fecha)}</Celda> },
  {
    clave: 'equipo',
    titulo: 'Equipo',
    ancho: 230,
    pintar: (t) => (
      <View style={estilos.celda}>
        <Celda lineas={2}>{t.equipo}</Celda>
        {t.sinIdentificar ? <Etiqueta tono="atencion">Sin identificar</Etiqueta> : null}
      </View>
    ),
  },
  { clave: 'tipo', titulo: 'Tipo', ancho: 150, pintar: (t) => <Celda lineas={2}>{NOMBRE_DE_TIPO_DE_TRABAJO[t.tipo]}</Celda> },
  { clave: 'descripcion', titulo: 'Qué se hizo', ancho: 440, pintar: (t) => <Celda lineas={4}>{t.descripcion}</Celda> },
  { clave: 'reporto', titulo: 'Reportó', ancho: 170, pintar: (t) => <Celda lineas={2}>{t.reportadoPor}</Celda> },
];

export function PestanaBitacoraOcc({ desde, hasta }: { desde: string; hasta: string }) {
  const router = useRouter();
  const resumen = useListado<ResumenDeOcc>(
    useCallback(async () => [await api.bitacoraDeEmpresa.resumen('occ', { desde, hasta })], [desde, hasta]),
  );
  const datos = resumen.datos[0];
  const periodo = `${desde}|${hasta}`;
  const equipos = usePaginacion<FilaDeEquipo>((datos?.porEquipo ?? []).map((e) => ({ ...e, id: e.clave })), periodo);
  const trabajos = usePaginacion<TrabajoDelResumen>(datos?.listaDeTrabajos ?? [], periodo);
  const sinConfirmar = usePaginacion<SinConfirmarDelResumen>(datos?.listaSinConfirmar ?? [], periodo);

  const columnasSinConfirmar: Columna<SinConfirmarDelResumen>[] = [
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
      titulo: 'Lo que escribieron',
      ancho: 280,
      pintar: (r) => (
        <View style={estilos.celda}>
          <Celda lineas={2}>{r.titulo}</Celda>
          <Celda lineas={4}>{[NOMBRE_DE_SECCION_DE_EMPRESA[r.seccion] ?? r.seccion, r.detalle].filter(Boolean).join(': ')}</Celda>
        </View>
      ),
    },
    { clave: 'motivo', titulo: 'Motivo', ancho: 240, pintar: (r) => <Celda lineas={4}>{r.motivo}</Celda> },
    { clave: 'reporto', titulo: 'Reportó', ancho: 130, pintar: (r) => <Celda lineas={2}>{r.reportadoPor}</Celda> },
    { clave: 'suma', titulo: 'En el reportado', ancho: 110, pintar: (r) => <Celda lineas={2}>{SUMA_EN[r.suma ?? 'no']}</Celda> },
    {
      clave: 'acciones',
      titulo: '',
      ancho: 110,
      anchoMinimo: 110,
      pintar: (r) => (
        <Acciones>
          <Boton
            titulo="Ver el día"
            tono="secundario"
            onPress={() => router.push(`${rutaDeEmpresa('occ', 'bitacora')}?${new URLSearchParams({ dia: r.fecha })}` as Href)}
          />
        </Acciones>
      ),
    },
  ];

  if (resumen.error) return <Aviso tono="error">{resumen.error}</Aviso>;
  if (!datos) return <Ayuda>Cargando el reporte…</Ayuda>;
  if (datos.dias.length === 0) return <Aviso tono="info">No hay bitácoras de OCC en este periodo.</Aviso>;

  const fuera = loQueQuedoFuera(datos.fuera);
  return (
    <>
      <Cifras>
        {MEDIDAS.map((m) => (
          <Cifra
            key={m.clave}
            titulo={m.titulo}
            valor={cifra(datos[m.clave].confirmado, 0)}
            pie={pieDeLaCuenta(datos[m.clave])}
            tono={datos[m.clave].reportado > datos[m.clave].confirmado ? 'atencion' : 'neutro'}
          />
        ))}
      </Cifras>
      <AvisoDeAbiertas abiertas={datos.dias.filter((d) => !d.cerrada).map((d) => d.fecha)} />
      {fuera.length > 0 ? (
        <Aviso tono="info">
          {`Fuera de los totales — ${fuera.map((f) => `${f.motivo}: ${f.renglones}`).join(' · ')}. Están en «Sin confirmar», abajo.`}
        </Aviso>
      ) : null}

      <Seccion titulo="Por equipo">
        <Tabla columnas={COLUMNAS_POR_EQUIPO} filas={equipos.pagina} vacio="Ningún equipo en las bitácoras de este periodo." />
        <Paginacion pagina={equipos.paginaActual} porPagina={POR_PAGINA} total={equipos.total} onCambiar={equipos.irAPagina} />
      </Seccion>
      <Seccion titulo="Por tipo de trabajo">
        <Tabla
          columnas={COLUMNAS_POR_TIPO}
          filas={datos.porTipo.map((t) => ({ ...t, id: t.nombre }))}
          vacio="Ningún trabajo en las bitácoras de este periodo."
        />
      </Seccion>
      <Seccion titulo="Trabajos en la bitácora">
        <Tabla columnas={COLUMNAS_DE_TRABAJOS} filas={trabajos.pagina} vacio="Ningún trabajo confirmado en este periodo." />
        <Paginacion pagina={trabajos.paginaActual} porPagina={POR_PAGINA} total={trabajos.total} onCambiar={trabajos.irAPagina} />
      </Seccion>
      <Seccion titulo="Sin confirmar">
        <Tabla columnas={columnasSinConfirmar} filas={sinConfirmar.pagina} vacio="Todo lo de este periodo está confirmado." />
        <Paginacion pagina={sinConfirmar.paginaActual} porPagina={POR_PAGINA} total={sinConfirmar.total} onCambiar={sinConfirmar.irAPagina} />
      </Seccion>
    </>
  );
}

const estilos = StyleSheet.create({ celda: { gap: Spacing.one, alignItems: 'flex-start' } });
