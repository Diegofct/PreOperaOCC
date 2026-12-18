/**
 * Recupera lo que llegó por WhatsApp antes de la spec 061 (RF-51 a RF-58).
 *
 *   npx tsx --env-file=.env scripts/recuperar-061.ts                           # desarrollo, solo cuenta
 *   npx tsx --env-file=.env scripts/recuperar-061.ts --aplicar                 # desarrollo, lo hace
 *   npx tsx --env-file=.env scripts/recuperar-061.ts --produccion              # producción, solo cuenta
 *   npx tsx --env-file=.env scripts/recuperar-061.ts --produccion --aplicar    # producción, lo hace
 *
 * Con `--sin="<grupo>"` ese grupo se queda como está; se puede repetir. El nombre va como sale en el conteo, y uno que no
 * está en él es un error: mal escrito, se recuperaría lo que se quería dejar fuera.
 *
 * Por defecto **solo lee**. Dice por grupo y por tema cuántos renglones cambiarían en las bitácoras abiertas, y al final
 * la lista de los reportes que ya reemplazaron a otro del mismo día: esos no se deshacen, los revisa la
 * gerencia con cada residente. En producción se muestra ese conteo y se aplica cuando la gerencia lo confirme.
 * Al aplicar cuenta otra vez, para ver que no quedó nada. Se puede correr de nuevo sin repetir nada.
 *
 * En producción va **después** de encender la imagen nueva: la base anterior no tiene las columnas que lee.
 */
import type { GrupoDeLa061, ReemplazoHecho } from '@/features/whatsapp/servidor/recuperar-061';

import { apuntarAProduccion } from './produccion';

const aplicar = process.argv.includes('--aplicar');
const enProduccion = process.argv.includes('--produccion');
const SIN = '--sin=';
const fuera = new Set(process.argv.filter((a) => a.startsWith(SIN)).map((a) => a.slice(SIN.length)));

async function principal() {
  // Una opción mal escrita no puede pasar por «solo contar» ni por «desarrollo» sin que nadie lo note.
  const raro = process.argv.slice(2).find((a) => a !== '--produccion' && a !== '--aplicar' && !a.startsWith(SIN));
  if (raro) throw new Error(`No se conoce la opción «${raro}».`);
  if (enProduccion) apuntarAProduccion(aplicar ? 'Recuperando' : 'Contando');
  console.log(aplicar ? 'Modo: APLICAR\n' : 'Modo: solo contar (agregue --aplicar para hacerlo)\n');

  // Después de apuntar: un `import` estático leería la cadena de antes (ver produccion.ts).
  const { aplicarLa061, planDeLa061, reemplazosYaHechos } = await import('@/features/whatsapp/servidor/recuperar-061');
  const completo = await planDeLa061();
  for (const grupo of fuera) {
    if (!completo.some((g) => g.grupo === grupo)) throw new Error(`El grupo «${grupo}» no está en el conteo.`);
    console.log(`Se deja fuera: ${grupo}`);
  }
  const losQueEntran = (grupos: readonly GrupoDeLa061[]) => grupos.filter((g) => !fuera.has(g.grupo));
  const plan = losQueEntran(completo);
  const reemplazos = await reemplazosYaHechos();

  const total = mostrar(plan);
  console.log(`\nTotal: ${total} renglón(es) ${aplicar ? 'por cambiar' : 'cambiarían'} en las bitácoras abiertas.`);
  listar(reemplazos);

  if (aplicar) {
    const hecho = await aplicarLa061(plan, fuera);
    console.log(`\nHecho: ${hecho.nombres} nombre(s) confirmado(s), ${hecho.maquinas} máquina(s) y ${hecho.correctivos} correctivo(s).`);
    for (const f of hecho.fallos) console.error(`  No se pudo — ${f}`);
    console.log('\nConteo después de aplicar:');
    const quedan = mostrar(losQueEntran(await planDeLa061()));
    console.log(`Quedan: ${quedan}.`);
    if (quedan > 0 || hecho.fallos.length > 0) process.exitCode = 1;
  }
}

/** Solo cuántos: lo que dicen los renglones son nombres de personas, y esto se copia y se pega. */
function mostrar(plan: readonly GrupoDeLa061[]): number {
  let total = 0;
  for (const { grupo, nombres, maquinas, maquinasEnOtroDia, correctivos } of plan) {
    const sinIdentificar = maquinas.filter((m) => m.apartado.clase === 'sin_identificar').length;
    const repetidas = maquinas.filter((m) => m.repetida).length;
    const deNombres = nombres.confirma + nombres.repetidos + nombres.sinConfirmar;
    total += deNombres + maquinas.length + correctivos.length;
    console.log(grupo);
    console.log(`  nombres que ahora se reconocen:  ${deNombres}`);
    if (deNombres > 0) {
      console.log(`    quedan confirmados:            ${nombres.confirma}`);
      console.log(`    quedan como posible repetido:  ${nombres.repetidos}`);
      console.log(`    les falta otra cosa:           ${nombres.sinConfirmar}`);
    }
    console.log(`  máquinas sin lectura que entran: ${maquinas.length}`);
    if (maquinas.length > 0) {
      console.log(`    por completar o revisar:       ${maquinas.length - sinIdentificar - repetidas}`);
      console.log(`    sin identificar:               ${sinIdentificar}`);
      console.log(`    posible repetido:              ${repetidas}`);
    }
    if (maquinasEnOtroDia > 0) console.log(`    no se tocan, su mensaje es de otro día: ${maquinasEnOtroDia}`);
    console.log(`  correctivos por registrar:       ${correctivos.length}`);
    const resueltos = correctivos.filter((c) => c.cierre).length;
    if (resueltos > 0) console.log(`    entran ya resueltos:           ${resueltos}`);
  }
  return total;
}

function listar(reemplazos: readonly ReemplazoHecho[]) {
  console.log(`\nReportes que ya reemplazaron a otro del mismo día: ${reemplazos.length}. No se deshacen.`);
  const hora = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' });
  let obra = '';
  for (const r of reemplazos) {
    if (r.obra !== obra) console.log(`  ${(obra = r.obra)}`);
    const que = [r.maquinas > 0 ? `${r.maquinas} máquina(s)` : '', r.personas > 0 ? `${r.personas} persona(s)` : '', r.clima ? 'el clima' : ''];
    const escrita = r.fechaEscrita ?? 'no dice';
    console.log(
      `    bitácora ${r.fecha}${r.cerrada ? ' (cerrada)' : ''} · fecha escrita ${escrita} · enviado ${hora.format(r.enviadoEn)} · cambió ${que.filter(Boolean).join(', ')}`,
    );
  }
}

principal().catch((fallo) => {
  console.error(fallo instanceof Error ? fallo.message : fallo);
  process.exit(1);
});
