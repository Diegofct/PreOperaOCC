/**
 * Borra lo que se copió del Google Drive (spec 059, RF-46, RF-48, RF-48a, D12).
 *
 * Es la única baja física de datos de Kontrola, y existe por la excepción del principio 4 de
 * `docs/constitucion.md`: las copias de una fuente externa que se deja de usar. El Drive del
 * consorcio sigue teniendo los originales; lo que se borra son las copias en la base y en el
 * almacén. Lo que capturan las personas en Kontrola no entra nunca aquí.
 *
 * ── Cómo se usa ──
 *
 *   npx tsx --env-file=.env scripts/borrar-el-drive.ts               cuenta en desarrollo (neondb)
 *   npx tsx --env-file=.env scripts/borrar-el-drive.ts --produccion  cuenta en producción
 *   … --borrar --confirmo=<número de control>                          borra (con o sin --produccion)
 *
 * Contar es lo único que hace sin más argumentos, y no cambia nada. Imprime cuántas carpetas,
 * archivos, versiones, fragmentos y copias se borran y cuántas se quedan, y el **número de
 * control**: el total de filas que se borrarían. Borrar pide ese número escrito a mano, para que
 * nadie borre sin haber leído la cuenta (RF-48a): se vuelve a contar, y si el número no es el de
 * esta cuenta, no se borra nada.
 *
 * ── Cómo borra ──
 *
 *  1. Las copias en el almacén, de una en una, con `almacen.borrar`. Una que ya no está cuenta
 *     como borrada. Si una falla, el script se detiene **antes** de tocar la base.
 *  2. Las filas, en **una sola sentencia** con CTE: fragmentos, versiones, copias (`media`),
 *     archivos y carpetas. Neon por HTTP no da transacciones interactivas, pero una sentencia
 *     pasa entera o no pasa; y las llaves (`no action`) se comprueban al final de la sentencia,
 *     así que el orden de los borrados dentro del CTE no importa. Cada `delete` lleva, además de
 *     los ids contados, la condición de que su carpeta sea `origen = 'drive'`: aunque la cuenta
 *     tuviera un error, nada de SharePoint ni de otro módulo puede caer. Si una copia del Drive
 *     estuviera usada en otra tabla, la llave hace fallar la sentencia entera y no se borra nada.
 *
 * Si se corta entre el paso 1 y el 2, las filas apuntan a copias que ya no están; nada las
 * muestra (RF-47), y volver a correrlo termina el trabajo.
 *
 * No se guarda respaldo: Diego lo decidió el 2026-12-09 al aprobar el plan. El original sigue en
 * el Drive del consorcio.
 *
 * Qué se borra y qué se queda lo decide `queSeBorraDelDrive`, en `rules/drive.ts`, con sus
 * casos en `verificar-reglas.ts`: todo lo del Drive, salvo las versiones que ya salieron
 * adjuntas en una respuesta de correo, en cualquier estado (RF-48).
 *
 * Lee la base con el cliente HTTP de Neon directamente, después de decidir a qué base apunta:
 * con `--produccion`, `apuntarAProduccion` reescribe la cadena en memoria antes de abrirla.
 */
import { neon } from '@neondatabase/serverless';

import { queSeBorraDelDrive, type OrigenDeCarpeta } from '../src/shared/rules/drive';
import { apuntarAProduccion } from './produccion';

const argumentos = process.argv.slice(2);
const enProduccion = argumentos.includes('--produccion');

const quiereBorrar = argumentos.includes('--borrar');
const confirmo = argumentos.find((a) => a.startsWith('--confirmo='))?.slice('--confirmo='.length);

if (quiereBorrar && (confirmo === undefined || !/^\d+$/.test(confirmo))) {
  console.error('Para borrar hace falta --confirmo=<número de control>: corra primero el script sin --borrar y lea la cuenta.');
  process.exit(1);
}

if (enProduccion) apuntarAProduccion(quiereBorrar ? 'Borrando' : 'Contando');

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Falta DATABASE_URL en .env');
  process.exit(1);
}
const sql = neon(url);

const MB = 1024 * 1024;
const mb = (bytes: number) => `${(bytes / MB).toLocaleString('es-CO', { maximumFractionDigits: 1 })} MB`;

async function contar() {
  const [{ base }] = (await sql`select current_database() as base`) as { base: string }[];

  const carpetas = (await sql`select id, origen::text as origen from drive_carpetas where origen = 'drive'`) as {
    id: string;
    origen: OrigenDeCarpeta;
  }[];
  const archivos = (await sql`
    select a.id, a.carpeta_id as "carpetaId" from drive_archivos a
    join drive_carpetas c on c.id = a.carpeta_id where c.origen = 'drive'`) as { id: string; carpetaId: string }[];
  const versiones = (await sql`
    select v.id, v.archivo_id as "archivoId" from drive_versiones v
    join drive_archivos a on a.id = v.archivo_id join drive_carpetas c on c.id = a.carpeta_id
    where c.origen = 'drive'`) as { id: string; archivoId: string }[];
  const copias = (await sql`
    select m.id, m.dueno_id as "duenoId", m.bytes from media m
    join drive_versiones v on v.id = m.dueno_id join drive_archivos a on a.id = v.archivo_id
    join drive_carpetas c on c.id = a.carpeta_id
    where m.dueno_tipo = 'drive' and c.origen = 'drive'`) as { id: string; duenoId: string; bytes: number | null }[];
  // RF-48: los adjuntos de **cualquier** envío, por enviar, enviado o fallido.
  const adjuntos = (await sql`select distinct unnest(adjuntos) as id from correo_envios`) as { id: string }[];

  const decision = queSeBorraDelDrive({ carpetas, archivos, versiones, copias }, new Set(adjuntos.map((a) => a.id)));

  const fragmentosDe = async (ids: string[]) =>
    ids.length === 0
      ? 0
      : ((await sql`select count(*)::int as n from drive_fragmentos where version_id = any(${ids})`) as { n: number }[])[0].n;
  const fragmentosQueSeBorran = await fragmentosDe(decision.seBorra.versiones);
  const fragmentosQueSeQuedan = await fragmentosDe(decision.seQueda.versiones);
  const pesoQueSeQueda = copias.filter((c) => decision.seQueda.copias.includes(c.id)).reduce((s, c) => s + (c.bytes ?? 0), 0);

  return { base, decision, fragmentosQueSeBorran, fragmentosQueSeQuedan, pesoQueSeQueda };
}

async function principal() {
  const { base, decision, fragmentosQueSeBorran, fragmentosQueSeQuedan, pesoQueSeQueda } = await contar();
  const { seBorra, seQueda } = decision;
  const control = decision.filasQueSeBorran + fragmentosQueSeBorran;

  console.log('');
  console.log(`Lo copiado del Google Drive en la base «${base}»:`);
  console.log('');
  console.log('                 se borra   se queda (adjunto en un correo, RF-48)');
  const renglon = (nombre: string, borra: number, queda: number) =>
    console.log(`  ${nombre.padEnd(13)} ${String(borra).padStart(8)}   ${String(queda).padStart(8)}`);
  renglon('carpetas', seBorra.carpetas.length, seQueda.carpetas.length);
  renglon('archivos', seBorra.archivos.length, seQueda.archivos.length);
  renglon('versiones', seBorra.versiones.length, seQueda.versiones.length);
  renglon('fragmentos', fragmentosQueSeBorran, fragmentosQueSeQuedan);
  renglon('copias', seBorra.copias.length, seQueda.copias.length);
  console.log(`  ${'peso'.padEnd(13)} ${mb(decision.bytesQueSeBorran).padStart(8)}   ${mb(pesoQueSeQueda).padStart(8)}`);
  console.log('');
  console.log(`Número de control (filas que se borrarían): ${control}`);

  if (!quiereBorrar) {
    console.log('No se borró nada: este script solo cuenta.');
    return;
  }
  if (Number(confirmo) !== control) {
    console.error(`El número confirmado (${confirmo}) no es el de esta cuenta (${control}). No se borró nada.`);
    process.exit(1);
  }

  // 1. Las copias en el almacén. Se importa aquí, ya decidida la base, como pide `apuntarAProduccion`.
  const { borrar } = await import('../src/features/media/servidor/almacen');
  const claves = (seBorra.copias.length === 0
    ? []
    : await sql`select clave_r2 as clave from media where id = any(${seBorra.copias}) and dueno_tipo = 'drive' and clave_r2 is not null`) as {
    clave: string;
  }[];
  let borradas = 0;
  for (const { clave } of claves) {
    await borrar(clave);
    borradas++;
    if (borradas % 100 === 0) console.log(`  … ${borradas} de ${claves.length} copias borradas del almacén`);
  }
  console.log(`Copias borradas del almacén: ${borradas}.`);

  // 2. Las filas, en una sola sentencia; cada borrado exige además que sea del Drive.
  const [hecho] = (await sql`
    with del_drive as (
      select v.id as version_id, a.id as archivo_id, c.id as carpeta_id
      from drive_carpetas c
      left join drive_archivos a on a.carpeta_id = c.id
      left join drive_versiones v on v.archivo_id = a.id
      where c.origen = 'drive'
    ),
    f as (
      delete from drive_fragmentos
      where version_id = any(${seBorra.versiones}) and version_id in (select version_id from del_drive)
      returning 1
    ),
    v as (
      delete from drive_versiones
      where id = any(${seBorra.versiones}) and id in (select version_id from del_drive)
      returning 1
    ),
    m as (
      delete from media
      where id = any(${seBorra.copias}) and dueno_tipo = 'drive' and dueno_id in (select version_id from del_drive)
      returning 1
    ),
    a as (
      delete from drive_archivos
      where id = any(${seBorra.archivos}) and id in (select archivo_id from del_drive)
      returning 1
    ),
    c as (
      delete from drive_carpetas
      where id = any(${seBorra.carpetas}) and origen = 'drive'
      returning 1
    )
    select (select count(*) from f)::int as fragmentos, (select count(*) from v)::int as versiones,
           (select count(*) from m)::int as copias, (select count(*) from a)::int as archivos,
           (select count(*) from c)::int as carpetas`) as { fragmentos: number; versiones: number; copias: number; archivos: number; carpetas: number }[];
  const total = hecho.fragmentos + hecho.versiones + hecho.copias + hecho.archivos + hecho.carpetas;
  console.log(
    `Filas borradas: ${hecho.carpetas} carpetas, ${hecho.archivos} archivos, ${hecho.versiones} versiones, ${hecho.fragmentos} fragmentos y ${hecho.copias} copias (${total} en total).`,
  );
  if (total !== control) console.error(`Ojo: se borraron ${total} filas y la cuenta decía ${control}. Vuelva a contar.`);
}

principal().catch((fallo: unknown) => {
  console.error(fallo instanceof Error ? fallo.message : fallo);
  process.exit(1);
});
