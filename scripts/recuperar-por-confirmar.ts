/**
 * Lleva a la bitácora lo que se apartó en «No se pudo guardar» antes de la spec 060 (RF-58 a RF-62).
 *
 *   npx tsx --env-file=.env scripts/recuperar-por-confirmar.ts --etapa=occ                          # desarrollo, solo cuenta
 *   npx tsx --env-file=.env scripts/recuperar-por-confirmar.ts --etapa=occ --aplicar                # desarrollo, lo hace
 *   npx tsx --env-file=.env scripts/recuperar-por-confirmar.ts --etapa=occ --produccion             # producción, solo cuenta
 *   npx tsx --env-file=.env scripts/recuperar-por-confirmar.ts --etapa=occ --produccion --aplicar   # producción, lo hace
 *
 * Por defecto **solo lee**, y dice por grupo cuántos renglones lleva, cuántos quedan confirmados de
 * una vez, cuántos mantenimientos crea y cuántos deja, con su motivo. En producción se muestra ese
 * conteo y se aplica cuando la gerencia lo confirme: lo confirmado mueve medidores y Mantenimientos.
 *
 * Va **después** de encender la imagen nueva: la anterior no sabe mostrar estos renglones en su día.
 * Se puede correr otra vez sin repetir nada. La etapa de las obras llega con la T39.
 */
import { NOMBRE_DEL_MOTIVO_DE_DEJAR, type MotivoDeDejar } from '../src/shared/rules/recuperar-occ';

import { apuntarAProduccion } from './produccion';

const aplicar = process.argv.includes('--aplicar');
const enProduccion = process.argv.includes('--produccion');
const etapa = process.argv.find((a) => a.startsWith('--etapa='))?.slice('--etapa='.length);
const CONOCIDOS = ['--aplicar', '--produccion'];

async function principal() {
  // Un `--aplicarr` mal escrito no puede pasar por «solo contar» sin que nadie lo note.
  const raro = process.argv.slice(2).find((a) => !CONOCIDOS.includes(a) && !a.startsWith('--etapa='));
  if (raro) throw new Error(`No se conoce la opción «${raro}».`);
  if (etapa !== 'occ') throw new Error('Diga la etapa: --etapa=occ. La de las obras todavía no está.');
  if (enProduccion) apuntarAProduccion(aplicar ? 'Recuperando' : 'Contando');
  // Después de apuntar: un `import` estático leería la cadena de antes (ver produccion.ts).
  const { aplicarRecuperacion, planDeRecuperacion } = await import('@/features/whatsapp/servidor/recuperar');

  console.log(aplicar ? 'Modo: APLICAR\n' : 'Modo: solo contar (agregue --aplicar para hacerlo)\n');
  const plan = await planDeRecuperacion();
  for (const g of plan) {
    const dejados = Object.entries(g.deja) as [MotivoDeDejar, number][];
    console.log(g.grupo);
    console.log(`  lleva a la bitácora:  ${g.lleva.length}`);
    if (g.lleva.length > 0) {
      const reemplazados = g.lleva.filter((r) => r.deListaReemplazada).length;
      const dias = [...new Set(g.lleva.map((r) => r.fecha))].sort();
      console.log(`    de ${dias.length} día(s), del ${dias[0]} al ${dias.at(-1)}`);
      console.log(`    confirmados de una vez: ${g.confirmados}`);
      console.log(`    posibles repetidos, de los que ya se reconocen: ${g.repetidos}`);
      console.log(`    mantenimientos nuevos: ${g.mantenimientos}`);
      if (reemplazados > 0) console.log(`    de una lista que otra reemplazó (no se ven en el día): ${reemplazados}`);
    }
    console.log(`  deja como están:      ${dejados.reduce((a, [, n]) => a + n, 0)}`);
    for (const [motivo, n] of dejados) console.log(`    ${NOMBRE_DEL_MOTIVO_DE_DEJAR[motivo]}: ${n}`);
  }
  const total = plan.reduce((a, g) => a + g.lleva.length, 0);
  console.log(`\nTotal: ${total} renglón(es) ${aplicar ? 'por llevar' : 'se llevarían'} a la bitácora.`);

  if (aplicar) {
    const { llevados, confirmados } = await aplicarRecuperacion(plan);
    console.log(`Hecho: ${llevados} llevado(s) a la bitácora y ${confirmados} confirmado(s).`);
    if (llevados < total) console.log(`${total - llevados} cambiaron mientras tanto (los resolvieron o cerraron su día) y quedaron como estaban.`);
  }
}

principal().catch((fallo) => {
  console.error(fallo instanceof Error ? fallo.message : fallo);
  process.exit(1);
});
