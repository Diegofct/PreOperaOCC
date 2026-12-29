/**
 * Buscar en el Drive de una obra (spec 052, RF-22 a RF-27, RF-38). La usan el asistente
 * (`drive_de_la_obra`, T13) y, después, los borradores de correo de la spec 053.
 *
 * ── Qué decide quién ──
 *
 * Las palabras de la consulta y cuántos resultados vuelven los decide la regla
 * (`consultaDeBusqueda`, `recortarResultados`). **Quién puede buscar en qué obra no se decide
 * aquí**: lo comprueba quien llama, con el alcance y el permiso `drive` (RF-28, RF-37). Esta
 * función recibe una obra ya autorizada y nunca devuelve nada de otra. Una carpeta sin obra no
 * aparece en ninguna búsqueda (RF-39): el filtro es por la obra de la carpeta.
 *
 * ── Qué versión ──
 *
 * La vigente de cada archivo es la de fecha de modificación en Drive más reciente
 * (`versionVigente`), **aunque todavía no esté leída**: mientras se lee la nueva, el asistente
 * no responde con lo que decía la vieja como si fuera lo de hoy. Con `conVersiones` entran
 * también las viejas, y con `conRetirados` los archivos retirados del Drive; cada resultado
 * dice si es vigente y si está retirado, para que la respuesta lo marque (RF-25, RF-26).
 *
 * Spec 059 (RF-36, RF-47, D12): solo se busca en lo de SharePoint. Los orígenes salen de
 * `seMuestraElOrigen`, y lo del Drive no entra aunque quien llama lo pida.
 *
 * ── La búsqueda ──
 *
 * Texto completo de Postgres en español sobre el texto normalizado (plan, «Decisiones
 * técnicas»), con cualquiera de las palabras y ordenado por `ts_rank`. Se piden más filas de
 * las que vuelven, y `recortarResultados` deja las que caben.
 *
 * Solo servidor.
 */
import { sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import {
  consultaDeBusqueda,
  contarSinLeer,
  FRAGMENTOS_POR_BUSQUEDA,
  ORIGENES_DE_CARPETA,
  recortarResultados,
  seMuestraElOrigen,
  type DocumentosSinLeer,
  type EstadoDeLecturaDelDrive,
} from '@/shared/rules/drive';

/** Los orígenes en que se busca (spec 059, RF-47): hoy, solo SharePoint. */
const ORIGENES_MOSTRADOS = ORIGENES_DE_CARPETA.filter(seMuestraElOrigen);

export interface OpcionesDeBusqueda {
  /** Incluir las versiones viejas, no solo la vigente (RF-25). */
  conVersiones?: boolean;
  /** Incluir los archivos retirados del Drive (RF-26). */
  conRetirados?: boolean;
}

export interface FragmentoEncontrado {
  id: string;
  texto: string;
  pagina: number;
  documento: string;
  subcarpeta: string;
  /** La copia que se abre desde la cita (RF-24). */
  mediaId: string | null;
  versionId: string;
  /** Fecha de modificación en el Drive de esa versión, ISO. */
  modificadoEnDrive: string;
  vigente: boolean;
  retirado: boolean;
}

interface FilaEncontrada extends Record<string, unknown> {
  id: string;
  texto: string;
  pagina: number;
  documento: string;
  subcarpeta: string;
  media_id: string | null;
  version_id: string;
  modificado_en_drive: string;
  vigente: boolean;
  retirado: boolean;
}

/**
 * Cuántos documentos vigentes de la obra faltan por leer (spec 059, RF-61, RF-62, D14), para no
 * responder que la obra no tiene algo cuando no se ha leído todo. Un archivo sin ninguna versión es
 * uno que n8n ya listó y todavía no copia. Recibe, como la búsqueda, una obra ya autorizada.
 */
export async function documentosSinLeer(obraId: string): Promise<DocumentosSinLeer> {
  const resultado = await baseServidor().execute<{ estado: EstadoDeLecturaDelDrive | null; cuantos: number }>(sql`
    select vigente.estado, count(*)::int as cuantos
    from drive_archivos a
    join drive_carpetas c on c.id = a.carpeta_id
    left join lateral (
      select v.estado from drive_versiones v where v.archivo_id = a.id order by v.modificado_en_drive desc limit 1
    ) vigente on true
    where c.obra_id = ${obraId}
      and c.origen in (${sql.join(ORIGENES_MOSTRADOS.map((o) => sql`${o}`), sql`, `)})
      and a.retirado_en is null
    group by vigente.estado
  `);
  return contarSinLeer(resultado.rows);
}

/** Los fragmentos del Drive de la obra que mejor responden `texto`. Vacío si nada coincide. */
export async function buscarEnElDrive(
  obraId: string,
  texto: string,
  opciones: OpcionesDeBusqueda = {},
): Promise<FragmentoEncontrado[]> {
  const consulta = consultaDeBusqueda(texto);
  if (!consulta) return [];

  const resultado = await baseServidor().execute<FilaEncontrada>(sql`
    with q as (select to_tsquery('spanish', ${consulta}) as consulta)
    select f.id, f.texto, f.pagina, a.nombre as documento, a.subcarpeta, v.media_id, v.id as version_id,
           v.modificado_en_drive,
           v.modificado_en_drive = (
             select max(v2.modificado_en_drive) from drive_versiones v2 where v2.archivo_id = a.id
           ) as vigente,
           a.retirado_en is not null as retirado
    from q, drive_fragmentos f
    join drive_versiones v on v.id = f.version_id
    join drive_archivos a on a.id = v.archivo_id
    join drive_carpetas c on c.id = a.carpeta_id
    where c.obra_id = ${obraId}
      and c.origen in (${sql.join(ORIGENES_MOSTRADOS.map((o) => sql`${o}`), sql`, `)})
      and v.estado = 'leido'
      and f.buscable @@ q.consulta
      and (${opciones.conRetirados === true}::boolean or a.retirado_en is null)
      and (${opciones.conVersiones === true}::boolean or v.modificado_en_drive = (
        select max(v2.modificado_en_drive) from drive_versiones v2 where v2.archivo_id = a.id
      ))
    order by ts_rank(f.buscable, q.consulta) desc, v.modificado_en_drive desc, f.orden
    limit ${FRAGMENTOS_POR_BUSQUEDA * 4}
  `);

  return recortarResultados(
    resultado.rows.map((f) => ({
      id: f.id,
      texto: f.texto,
      pagina: f.pagina,
      documento: f.documento,
      subcarpeta: f.subcarpeta,
      mediaId: f.media_id,
      versionId: f.version_id,
      modificadoEnDrive: new Date(f.modificado_en_drive).toISOString(),
      vigente: f.vigente,
      retirado: f.retirado,
    })),
  );
}
