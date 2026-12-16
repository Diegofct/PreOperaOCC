/**
 * La recuperación de lo apartado antes de la spec 060, en OCC (RF-58 a RF-62). **Solo servidor.** La
 * corre `scripts/recuperar-por-confirmar.ts`; las reglas están en `rules/recuperar-occ.ts`.
 *
 *  1. `planDeRecuperacion` solo lee: qué se lleva, qué se deja y por qué, por grupo.
 *  2. `aplicarRecuperacion` marca lo que se lleva como renglón de la bitácora de su día, y después
 *     confirma lo que hoy ya se reconoce con `reevaluarDeEmpresa`, la de siempre.
 *
 * ── Dos veces es lo mismo que una (RF-62) ──
 *
 * El renglón es la misma fila y solo cambia de lista: no hay qué duplicar. Los que ya pasaron no se
 * vuelven a encontrar, y lo que faltara por confirmar lo recoge la siguiente corrida.
 */
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { bitacorasEmpresa, mantenimientos, whatsappExcepciones, whatsappGrupos, whatsappMensajes } from '@/db/servidor/esquema';
import { horaDeColombia, seIdentifica, type RenglonDeEmpresaApartado } from '@/shared/rules/bitacora-occ';
import { ensayarElDia, porQueSeDeja, recuperarRenglon, type MotivoDeDejar, type RenglonRecuperado } from '@/shared/rules/recuperar-occ';

import { ACTOR_SISTEMA } from './actor';
import { equiposConocidos } from './empresa';
import { idDeMantenimiento } from './mantenimientos';
import { diaDelMensaje, empresaDelMensaje } from './obra';
import { reevaluarDeEmpresa } from './reevaluar';

/** Cuántos renglones se escriben a la vez: cada uno es una petición. */
const A_LA_VEZ = 10;

export interface RenglonPorLlevar extends RenglonRecuperado {
  id: string;
  fecha: string;
  seccion: RenglonDeEmpresaApartado['seccion'];
  /** Es de una lista que otra reemplazó: no sale en el día, porque vale la última (038/RF-9b). */
  deListaReemplazada: boolean;
}

export interface GrupoDelPlan {
  grupo: string;
  lleva: RenglonPorLlevar[];
  deja: Partial<Record<MotivoDeDejar, number>>;
  /** De los que lleva, cuántos quedan confirmados de una vez y cuántos como posible repetido. */
  confirmados: number;
  repetidos: number;
  /** Los que se crearían en Mantenimientos, sin los que ya están. */
  mantenimientos: number;
}

/** Qué haría la recuperación, por grupo (RF-61). No escribe nada. */
export async function planDeRecuperacion(): Promise<GrupoDelPlan[]> {
  const db = baseServidor();
  const pendientes = await db
    .select({
      id: whatsappExcepciones.id,
      mensajeId: whatsappExcepciones.mensajeId,
      seccion: whatsappExcepciones.seccion,
      renglon: whatsappExcepciones.renglon,
      motivo: whatsappExcepciones.motivo,
      datos: whatsappExcepciones.datos,
      grupo: whatsappGrupos.nombre,
      grupoId: whatsappGrupos.id,
      empresaId: empresaDelMensaje,
      mensaje: whatsappMensajes.estado,
      autorNombre: whatsappMensajes.autorNombre,
      autorId: whatsappMensajes.autorId,
      enviadoEn: whatsappMensajes.enviadoEn,
      fecha: sql<string>`(${diaDelMensaje})::text`,
    })
    .from(whatsappExcepciones)
    .innerJoin(whatsappMensajes, eq(whatsappMensajes.id, whatsappExcepciones.mensajeId))
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .where(and(eq(whatsappExcepciones.estado, 'pendiente'), eq(whatsappExcepciones.enBitacora, false)))
    // El orden en que los confirma `reevaluarDeEmpresa`: de él depende cuál queda como repetido.
    .orderBy(asc(whatsappMensajes.enviadoEn), asc(whatsappExcepciones.seccion), asc(whatsappExcepciones.renglon));
  const [dias, equipos] = await Promise.all([
    db.select().from(bitacorasEmpresa).where(and(eq(bitacorasEmpresa.empresaId, 'occ'), isNull(bitacorasEmpresa.anuladoEn))),
    equiposConocidos(),
  ]);
  const diaDe = new Map(dias.map((d) => [d.fecha, d]));

  const grupos = new Map<string, GrupoDelPlan>();
  const porConfirmar = new Map<string, (Parameters<typeof ensayarElDia>[1][number] & { grupoId: string })[]>();
  for (const p of pendientes) {
    const grupo = grupos.get(p.grupoId) ?? { grupo: p.grupo, lleva: [], deja: {}, confirmados: 0, repetidos: 0, mantenimientos: 0 };
    grupos.set(p.grupoId, grupo);
    const dia = diaDe.get(p.fecha);
    const deja = porQueSeDeja({ ...p, enProceso: p.mensaje === 'pendiente', dia: dia ? { cerrado: !!dia.cerradoEn } : null });
    if (deja || !dia || !seIdentifica(p.seccion)) {
      if (deja) grupo.deja[deja] = (grupo.deja[deja] ?? 0) + 1;
      continue;
    }
    const origen = {
      mensajeId: `${p.mensajeId}#excepcion-${p.seccion}-${p.renglon}`,
      reportadoPor: p.autorNombre?.trim() || p.autorId,
      hora: horaDeColombia(p.enviadoEn.getTime()),
    };
    const recuperado = recuperarRenglon({ ...p, seccion: p.seccion }, equipos, origen, p.fecha);
    const deListaReemplazada = p.seccion === 'estado_equipos' && dia.listas.some((l) => l.mensajeId === p.mensajeId);
    grupo.lleva.push({ ...recuperado, id: p.id, fecha: p.fecha, seccion: p.seccion, deListaReemplazada });
    if (recuperado.confirmable && !deListaReemplazada) {
      const suyos = porConfirmar.get(p.fecha) ?? [];
      porConfirmar.set(p.fecha, [...suyos, { datos: recuperado.datos, lectura: recuperado.confirmable.lectura, origen, grupoId: p.grupoId }]);
    }
  }

  for (const [fecha, renglones] of porConfirmar) {
    // OCC tiene un solo grupo; si tuviera dos, lo del día se le cuenta al del primer renglón.
    const grupo = grupos.get(renglones[0].grupoId)!;
    const ensayo = ensayarElDia(diaDe.get(fecha)!, renglones);
    grupo.confirmados += ensayo.confirmados;
    grupo.repetidos += ensayo.repetidos;
    const ids = await Promise.all(ensayo.mantenimientos.map((m) => idDeMantenimiento(m.vehiculoId, m.clase, fecha)));
    const ya = ids.length > 0 ? await db.select({ id: mantenimientos.id }).from(mantenimientos).where(inArray(mantenimientos.id, ids)) : [];
    grupo.mantenimientos += ids.length - ya.length;
  }
  return [...grupos.values()].sort((a, b) => a.grupo.localeCompare(b.grupo, 'es'));
}

/**
 * Lleva lo del plan a la bitácora de su día y confirma lo que ya se reconoce. Devuelve cuántos llevó
 * y cuántos confirmó; en lo segundo entra cualquier otro renglón de OCC que estuviera por confirmar.
 */
export async function aplicarRecuperacion(plan: readonly GrupoDelPlan[]): Promise<{ llevados: number; confirmados: number }> {
  const todos = plan.flatMap((g) => g.lleva);
  let llevados = 0;
  for (let i = 0; i < todos.length; i += A_LA_VEZ) {
    const hechos = await Promise.all(todos.slice(i, i + A_LA_VEZ).map(llevarALaBitacora));
    llevados += hechos.filter(Boolean).length;
  }
  return { llevados, confirmados: await reevaluarDeEmpresa('occ', ACTOR_SISTEMA) };
}

/** Solo si sigue pendiente y su día sigue abierto: alguien pudo cerrarlo después de contar (RF-59). */
async function llevarALaBitacora(r: RenglonPorLlevar): Promise<boolean> {
  const [hecho] = await baseServidor()
    .update(whatsappExcepciones)
    .set({ enBitacora: true, clase: r.clase, motivo: r.motivo, datos: r.datos })
    .where(
      and(
        eq(whatsappExcepciones.id, r.id),
        eq(whatsappExcepciones.estado, 'pendiente'),
        eq(whatsappExcepciones.enBitacora, false),
        sql`exists (select 1 from bitacoras_empresa b where b.empresa_id = 'occ' and b.fecha = ${r.fecha} and b.anulado_en is null and b.cerrado_en is null)`,
      ),
    )
    .returning({ id: whatsappExcepciones.id });
  return !!hecho;
}
