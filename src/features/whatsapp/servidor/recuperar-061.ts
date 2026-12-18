/**
 * La recuperación de lo que llegó antes de la spec 061 (RF-51 a RF-58). **Solo servidor.** La corre
 * `scripts/recuperar-061.ts`; las reglas están en `rules/recuperar-061.ts`.
 *
 * `planDeLa061` solo lee. Parte de las bitácoras **abiertas** y dice, por grupo:
 *
 *  · **Nombres**: lo que está sin confirmar y ahora se reconoce, en plural o con la placa incompleta.
 *  · **Máquinas sin lectura**: las que el reporte decía que trabajaron y se dejaron fuera. Se buscan en lo
 *    que leyó la IA; el mensaje no se vuelve a procesar, porque lo demás ya está en su día y pudo corregirse.
 *  · **Correctivos**: los que no se registraron porque ese equipo ya tenía otro ese día.
 *
 * Nada de Berrio entra en esas tres cuentas (RF-57).
 *
 * `aplicarLa061` hace lo del plan. Cada cosa comprueba que su día siga abierto, porque alguien pudo cerrarlo
 * después de contar (RF-56), y lleva un id fijo: si se corta, la siguiente corrida hace solo lo que faltó (RF-58).
 *
 * `reemplazosYaHechos` es aparte: la lista de los reportes que ya reemplazaron a otro (RF-54). Se revisa a
 * mano y nada la deshace (RF-55), así que trae también los de bitácoras cerradas y los de Berrio.
 */
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { bitacorasEmpresa, mantenimientos, obras, partesDeObra, whatsappExcepciones, whatsappGrupos, whatsappMensajes } from '@/db/servidor/esquema';
import { reporteCorregido } from '@/features/panel/contratos';
import { horaDeColombia, mantenimientosDelTrabajo, seIdentifica } from '@/shared/rules/bitacora-occ';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { llaveDeMantenimiento } from '@/shared/rules/mantenimiento';
import { cierreQueLoAlcanzaba, elQueLoTapo, reemplazosDelDia, type Reemplazo } from '@/shared/rules/recuperar-061';
import { llaveUnica } from '@/shared/rules/recuperar-obras';
import { ensayarElDia, GRUPO_QUE_NO_SE_RECUPERA, recuperarRenglon } from '@/shared/rules/recuperar-occ';
import { CATEGORIAS_DE_REPORTE } from '@/shared/rules/segundo-reporte';
import {
  destinoDeCategoria,
  EMPRESAS_CON_BITACORA_PROPIA,
  resolverPropuesta,
  trabajoSinLectura,
  type PropuestaLeible,
  type ReporteDelDia,
} from '@/shared/rules/whatsapp';
import type { RenglonApartado } from '@/shared/rules/whatsapp-automatico';

import { ACTOR_SISTEMA } from './actor';
import { apartar } from './apartados';
import { catalogosDeLaObra } from './catalogos';
import { mirarRenglonDeObra } from './completar-de-obra';
import { leerSinCrear } from './dias';
import { equiposConocidos } from './empresa';
import { conSuRegistro } from './mantenimientos';
import { diaDelMensaje, obraDelMensaje } from './obra';
import { enTandas } from './recuperar-obras';
import { porCorregirEnEmpresa, reevaluarDeEmpresa } from './reevaluar';
import { conSuEquipo, porCorregirEnObras, reevaluarDeObras } from './reevaluar-obras';

/** Una máquina que se dejó fuera por no traer lectura, lista para apartarse en su día. */
export interface MaquinaPorApartar {
  mensajeId: string;
  parteId: string;
  fecha: string;
  apartado: RenglonApartado;
  /** Ya tiene su renglón ese día: se verá como posible repetido (RF-44). */
  repetida: boolean;
}

export interface CorrectivoPorRegistrar {
  mensajeId: string;
  /** `null` en OCC, que lleva los equipos de todas las obras. */
  obraId: string | null;
  vehiculoId: string;
  fecha: string;
  descripcion: string;
  /** La obra y la lectura del que ya estaba ese día: las de hoy pueden ser otras. */
  obraDelRegistro: string | null;
  lectura: number | null;
  /** Un mensaje posterior ya dio la máquina por reparada: entra resuelto. */
  cierre: { resueltoEn: string; notaResuelto: string | null } | null;
}

export interface GrupoDeLa061 {
  grupo: string;
  /** `sinConfirmar`: ya se sabe qué equipo es, pero le falta otra cosa. */
  nombres: { confirma: number; repetidos: number; sinConfirmar: number };
  maquinas: MaquinaPorApartar[];
  /** De un mensaje que se ve en otro día que su bitácora (aprobado a mano antes de la 024): no se apartan. */
  maquinasEnOtroDia: number;
  correctivos: CorrectivoPorRegistrar[];
}

/** Qué cambiaría la recuperación, por grupo y por tema (RF-53). No escribe nada. */
export async function planDeLa061(): Promise<GrupoDeLa061[]> {
  const [mensajes, delGrupo] = await Promise.all([mensajesDeLasAbiertas(), gruposDeLosMensajes()]);
  const plan = new Map<string, GrupoDeLa061>();
  const de = (mensajeId: string): GrupoDeLa061 | null => {
    const g = delGrupo.get(mensajeId);
    if (!g || g.nombre === GRUPO_QUE_NO_SE_RECUPERA) return null;
    const ya = plan.get(g.id) ?? { grupo: g.nombre, nombres: { confirma: 0, repetidos: 0, sinConfirmar: 0 }, maquinas: [], maquinasEnOtroDia: 0, correctivos: [] };
    plan.set(g.id, ya);
    return ya;
  };
  const [maquinas, correctivos] = await Promise.all([maquinasSinLectura(mensajes), correctivosSinRegistro(mensajes), contarNombres(de)]);
  for (const { enSuDia, ...m } of maquinas) {
    const grupo = de(m.mensajeId);
    if (enSuDia) grupo?.maquinas.push(m);
    else if (grupo) grupo.maquinasEnOtroDia++;
  }
  for (const c of correctivos) de(c.mensajeId)?.correctivos.push(c);
  return [...plan.values()].sort((a, b) => a.grupo.localeCompare(b.grupo, 'es'));
}

async function gruposDeLosMensajes(): Promise<Map<string, { id: string; nombre: string }>> {
  const filas = await baseServidor()
    .select({ mensajeId: whatsappMensajes.id, id: whatsappGrupos.id, nombre: whatsappGrupos.nombre })
    .from(whatsappMensajes)
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId));
  return new Map(filas.map((f) => [f.mensajeId, f]));
}

/* ── Nombres (RF-28 a RF-36) ───────────────────────────────────────────── */

async function contarNombres(de: (mensajeId: string) => GrupoDeLa061 | null): Promise<void> {
  const equipos = await equiposConocidos();

  for (const empresaId of EMPRESAS_CON_BITACORA_PROPIA) {
    const porDia = await porCorregirEnEmpresa(empresaId, equipos);
    const dias = await baseServidor()
      .select()
      .from(bitacorasEmpresa)
      .where(and(eq(bitacorasEmpresa.empresaId, empresaId), isNull(bitacorasEmpresa.anuladoEn), isNull(bitacorasEmpresa.cerradoEn)));
    for (const { fecha, renglones } of porDia) {
      let dia: Parameters<typeof ensayarElDia>[0] | undefined = dias.find((d) => d.fecha === fecha);
      for (const { renglon } of renglones) {
        const grupo = de(renglon.mensajeId);
        if (!grupo || !dia || !seIdentifica(renglon.seccion)) continue;
        const origen = {
          mensajeId: `${renglon.mensajeId}#excepcion-${renglon.seccion}-${renglon.renglon}`,
          reportadoPor: renglon.reportadoPor,
          hora: horaDeColombia(Date.parse(renglon.enviadoEn)),
        };
        const { confirmable } = recuperarRenglon({ ...renglon, seccion: renglon.seccion }, equipos, origen, fecha);
        if (!confirmable) {
          grupo.nombres.sinConfirmar++;
          continue;
        }
        const ensayo = ensayarElDia(dia, [{ datos: renglon.datos, lectura: confirmable.lectura, origen }]);
        dia = ensayo.dia;
        grupo.nombres.confirma += ensayo.confirmados;
        grupo.nombres.repetidos += ensayo.repetidos;
      }
    }
  }

  const deObras = (await porCorregirEnObras(equipos)).filter((r) => de(r.renglon.mensajeId));
  const mirados = await enTandas(deObras, async (r) => ({ r, hecho: await mirarRenglonDeObra(conSuEquipo(r, ACTOR_SISTEMA)) }));
  // De dos renglones de la misma máquina en un día, el segundo queda como posible repetido.
  const tomadas = new Set<string>();
  for (const { r, hecho } of mirados) {
    const { nombres } = de(r.renglon.mensajeId)!;
    if (!('corregido' in hecho)) {
      const repetido = 'falta' in hecho && hecho.falta.clase === 'posible_repetido';
      nombres[repetido ? 'repetidos' : 'sinConfirmar']++;
      continue;
    }
    const llave = llaveUnica(r.seccion, r.obraId, r.fecha, hecho.corregido);
    if (llave && tomadas.has(llave)) nombres.repetidos++;
    else nombres.confirma++;
    if (llave) tomadas.add(llave);
  }
}

/* ── Los mensajes de las bitácoras abiertas ────────────────────────────── */

/**
 * Los mensajes que ya entraron a una bitácora abierta de obra. También los que no dejaron nada en ella
 * (`parte_id` nulo): uno que solo nombraba máquinas sin lectura quedó así.
 *
 * No entran los que siguen otro camino: el segundo reporte sin decidir, el descartado o idéntico, el que
 * está en el anexo, y el que habla de un día posterior, que está entero por revisar.
 */
async function mensajesDeLasAbiertas() {
  const filas = await baseServidor()
    .select({
      id: whatsappMensajes.id,
      grupo: whatsappGrupos.nombre,
      categoria: whatsappMensajes.categoria,
      enviadoEn: whatsappMensajes.enviadoEn,
      propuestaIa: whatsappMensajes.propuestaIa,
      propuesta: whatsappMensajes.propuesta,
      decisiones: whatsappMensajes.decisionesDeSegundo,
      obraId: partesDeObra.obraId,
      parteId: partesDeObra.id,
      fecha: partesDeObra.fecha,
      enSuDia: sql<boolean>`${diaDelMensaje} = ${partesDeObra.fecha}`,
      maquinaria: partesDeObra.maquinaria,
    })
    .from(whatsappMensajes)
    .innerJoin(whatsappGrupos, eq(whatsappGrupos.id, whatsappMensajes.grupoId))
    .innerJoin(
      partesDeObra,
      or(
        eq(partesDeObra.id, whatsappMensajes.parteId),
        and(
          isNull(whatsappMensajes.parteId),
          eq(partesDeObra.fecha, whatsappMensajes.fechaHecho),
          sql`${partesDeObra.obraId} = ${obraDelMensaje}`,
        ),
      ),
    )
    .where(
      and(
        isNull(partesDeObra.cerradoEn),
        isNull(partesDeObra.anuladoEn),
        inArray(whatsappMensajes.estado, ['guardado', 'aprobado']),
        isNull(whatsappMensajes.segundoDe),
        sql`coalesce(${whatsappMensajes.resultado} ->> 'anexo', '') <> 'true'`,
      ),
    )
    .orderBy(asc(whatsappMensajes.enviadoEn), asc(whatsappMensajes.id));
  return filas.flatMap(({ decisiones, propuesta, ...m }) => {
    const ultima = decisiones?.at(-1)?.decision;
    if (m.grupo === GRUPO_QUE_NO_SE_RECUPERA || ultima === 'descarta' || ultima === 'identico') return [];
    const leido = reporteCorregido.safeParse(propuesta);
    const guardado = leido.success ? (leido.data as ReporteDelDia) : null;
    if (!guardado || (!ultima && guardado.fecha !== m.fecha)) return [];
    return [{ ...m, guardado }];
  });
}

type MensajeDeUnaAbierta = Awaited<ReturnType<typeof mensajesDeLasAbiertas>>[number];

/** Los renglones de esos mensajes que alguna vez se apartaron, en cualquier estado: `mensaje|renglón`. */
async function yaApartados(mensajes: readonly string[], seccion: string): Promise<Set<string>> {
  if (mensajes.length === 0) return new Set();
  const filas = await baseServidor()
    .select({ mensajeId: whatsappExcepciones.mensajeId, renglon: whatsappExcepciones.renglon })
    .from(whatsappExcepciones)
    .where(and(inArray(whatsappExcepciones.mensajeId, [...mensajes]), eq(whatsappExcepciones.seccion, seccion)));
  return new Set(filas.map((f) => `${f.mensajeId}|${f.renglon}`));
}

/* ── Máquinas sin lectura (RF-37 a RF-44) ──────────────────────────────── */

type MaquinaDelMensaje = MaquinaPorApartar & { enSuDia: boolean };

async function maquinasSinLectura(mensajes: readonly MensajeDeUnaAbierta[]): Promise<MaquinaDelMensaje[]> {
  const suyos = mensajes.filter((m) => {
    // Los de cantera y almacén no llevan máquinas a la bitácora.
    if (['cantera', 'almacen', 'ninguno'].includes(destinoDeCategoria(m.categoria))) return false;
    return ((m.propuestaIa as PropuestaLeible).maquinaria ?? []).some(trabajoSinLectura);
  });
  const apartados = await yaApartados(suyos.map((m) => m.id), 'maquinaria');
  const hechos = await enTandas(suyos, async (m) => {
    const diaDelMensaje = fechaDeJornada(m.enviadoEn.getTime());
    const { catalogos } = await catalogosDeLaObra(m.obraId, [diaDelMensaje, m.fecha]);
    const { reporte } = resolverPropuesta(m.propuestaIa as PropuestaLeible, catalogos, { diaDelMensaje, destino: destinoDeCategoria(m.categoria) });
    const faltan = new Set(
      reporte.maquinaria.flatMap((q, i) =>
        q.medidorInicial === null && q.medidorFinal === null && !apartados.has(`${m.id}|${i}`) ? [i] : [],
      ),
    );
    if (faltan.size === 0) return [];
    const leido = await leerSinCrear({ mensajeId: m.id, obraId: m.obraId, fecha: m.fecha, reporte, secciones: ['maquinaria'] });
    return leido.apartados.flatMap((apartado): MaquinaDelMensaje[] => {
      if (apartado.seccion !== 'maquinaria' || apartado.renglon === null || !faltan.has(apartado.renglon)) return [];
      const { vehiculoId } = apartado.datos as { vehiculoId?: string | null };
      // Con otro del mismo reporte, o con la fila que ya tiene ese día.
      const repetida = apartado.clase === 'posible_repetido' || (!!vehiculoId && m.maquinaria.some((q) => q.vehiculoId === vehiculoId));
      return [{ mensajeId: m.id, parteId: m.parteId, fecha: m.fecha, apartado, repetida, enSuDia: m.enSuDia }];
    });
  });
  return hechos.flat();
}

/* ── Correctivos (RF-45 a RF-50, RF-52) ────────────────────────────────── */

async function correctivosSinRegistro(mensajes: readonly MensajeDeUnaAbierta[]): Promise<CorrectivoPorRegistrar[]> {
  const conAlguno = mensajes.filter((m) => (m.guardado.mantenimientos ?? []).length > 0);
  const [apartados, deEmpresa] = await Promise.all([
    yaApartados(conAlguno.map((m) => m.id), 'mantenimientos'),
    baseServidor()
      .select({ fecha: bitacorasEmpresa.fecha, trabajos: bitacorasEmpresa.trabajos })
      .from(bitacorasEmpresa)
      .where(
        and(
          inArray(bitacorasEmpresa.empresaId, [...EMPRESAS_CON_BITACORA_PROPIA]),
          isNull(bitacorasEmpresa.anuladoEn),
          isNull(bitacorasEmpresa.cerradoEn),
        ),
      ),
  ]);
  const deObras = conAlguno.flatMap((m) =>
    (m.guardado.mantenimientos ?? []).flatMap((x, i) =>
      // Uno apartado espera a una persona, o ya pasó por ella.
      x.vehiculoId && x.clase && !apartados.has(`${m.id}|${i}`)
        ? [{ mensajeId: m.id, obraId: m.obraId as string | null, vehiculoId: x.vehiculoId, clase: x.clase, fecha: m.fecha, descripcion: x.descripcion, lectura: x.lectura }]
        : [],
    ),
  );
  const deOcc = deEmpresa.flatMap(({ fecha, trabajos }) =>
    trabajos.flatMap((t) =>
      mantenimientosDelTrabajo(t).flatMap(({ vehiculoId, clase, descripcion }) =>
        // El origen de un renglón completado a mano trae el renglón detrás de la almohadilla.
        vehiculoId && clase ? [{ mensajeId: t.mensajeId.split('#')[0], obraId: null, vehiculoId, clase, fecha, descripcion, lectura: null }] : [],
      ),
    ),
  );
  const todos = [...deObras, ...deOcc];
  if (todos.length === 0) return [];

  const registrados = await baseServidor()
    .select()
    .from(mantenimientos)
    .where(inArray(mantenimientos.vehiculoId, [...new Set(todos.map((c) => c.vehiculoId))]));
  const contados = new Set<string>();
  return todos.flatMap(({ clase, ...c }) => {
    const llave = [c.vehiculoId, c.fecha, llaveDeMantenimiento({ clase, descripcion: c.descripcion })].join('|');
    const otro = contados.has(llave) ? null : elQueLoTapo({ ...c, clase }, registrados);
    if (!otro) return [];
    contados.add(llave);
    const cierre = cierreQueLoAlcanzaba(c, registrados, ACTOR_SISTEMA.id);
    return [
      {
        ...c,
        obraDelRegistro: otro.obraId,
        lectura: c.lectura ?? otro.lectura,
        cierre: cierre && { resueltoEn: cierre.resueltoEn!, notaResuelto: cierre.notaResuelto },
      },
    ];
  });
}

/* ── Hacerlo (RF-51, RF-52) ────────────────────────────────────────────── */

export interface HechoDeLa061 {
  nombres: number;
  maquinas: number;
  correctivos: number;
  fallos: string[];
}

export async function aplicarLa061(plan: readonly GrupoDeLa061[], fuera: ReadonlySet<string> = new Set()): Promise<HechoDeLa061> {
  const fallos: string[] = [];
  const intentar = async (que: string, hacer: () => Promise<boolean>) => {
    try {
      return await hacer();
    } catch (fallo) {
      fallos.push(`${que}: ${fallo instanceof Error ? fallo.message : String(fallo)}`);
      return false;
    }
  };
  const cuantos = (hechos: readonly boolean[]) => hechos.filter(Boolean).length;

  const correctivos = cuantos(
    await enTandas(plan.flatMap((g) => g.correctivos), (c) => intentar(`correctivo de ${c.mensajeId}`, () => registrarCorrectivo(c))),
  );
  const maquinas = cuantos(
    await enTandas(plan.flatMap((g) => g.maquinas), (m) =>
      intentar(`máquina de ${m.mensajeId}`, async () => {
        if (!(await sigueAbierta(m.parteId))) return false;
        await apartar(m.mensajeId, [m.apartado]);
        return true;
      }),
    ),
  );

  // Los de siempre, sin Berrio ni los grupos que se dejaron `fuera`: estos dos no leen el plan. Un renglón que falla lo anotan ellos y no detiene a los demás.
  const delGrupo = await gruposDeLosMensajes();
  const entra = (mensajeId: string) => {
    const grupo = delGrupo.get(mensajeId)?.nombre ?? GRUPO_QUE_NO_SE_RECUPERA;
    return grupo !== GRUPO_QUE_NO_SE_RECUPERA && !fuera.has(grupo);
  };
  let nombres = 0;
  for (const empresaId of EMPRESAS_CON_BITACORA_PROPIA) nombres += await reevaluarDeEmpresa(empresaId, ACTOR_SISTEMA, entra);
  nombres += await reevaluarDeObras(ACTOR_SISTEMA, await equiposConocidos(), entra);
  return { nombres, maquinas, correctivos, fallos };
}

async function sigueAbierta(parteId: string): Promise<boolean> {
  const [parte] = await baseServidor()
    .select({ id: partesDeObra.id })
    .from(partesDeObra)
    .where(and(eq(partesDeObra.id, parteId), isNull(partesDeObra.cerradoEn), isNull(partesDeObra.anuladoEn)))
    .limit(1);
  return !!parte;
}

/** En una sola sentencia con la comprobación del día. `false` si ya está o si el día se cerró. */
async function registrarCorrectivo(c: CorrectivoPorRegistrar): Promise<boolean> {
  const clase = 'correctivo' as const;
  const [{ id, registrado }] = await conSuRegistro([{ vehiculoId: c.vehiculoId, clase, fecha: c.fecha, descripcion: c.descripcion }]);
  if (registrado) return false;
  const abierta = c.obraId
    ? sql`select 1 from partes_de_obra p where p.obra_id = ${c.obraId} and p.fecha = ${c.fecha} and p.anulado_en is null and p.cerrado_en is null`
    : sql`select 1 from bitacoras_empresa b where b.empresa_id = 'occ' and b.fecha = ${c.fecha} and b.anulado_en is null and b.cerrado_en is null`;
  const { rows } = await baseServidor().execute(sql`
    insert into mantenimientos
      (id, vehiculo_id, obra_id, clase, fecha, lectura, nota, origen, mensaje_id, registrado_por, resuelto_en, resuelto_por, nota_resuelto)
    select ${id}, ${c.vehiculoId}, ${c.obraDelRegistro}, 'correctivo'::clase_mantenimiento, ${c.fecha}::date, ${c.lectura}::double precision, ${c.descripcion},
      'whatsapp'::origen_mantenimiento, ${c.mensajeId}, ${ACTOR_SISTEMA.id}, ${c.cierre?.resueltoEn ?? null}::date,
      ${c.cierre ? ACTOR_SISTEMA.id : null}, ${c.cierre?.notaResuelto ?? null}
    where exists (${abierta})
    on conflict (id) do nothing
    returning id`);
  return rows.length > 0;
}

/* ── Los que ya reemplazaron a otro (RF-54) ────────────────────────────── */

export interface ReemplazoHecho extends Reemplazo {
  obra: string;
  /** El día en cuya bitácora quedaron los dos. */
  fecha: string;
  /** La que dice el mensaje; `null` si no dice ninguna y se tomó la del envío. */
  fechaEscrita: string | null;
  enviadoEn: Date;
  cerrada: boolean;
}

export async function reemplazosYaHechos(): Promise<ReemplazoHecho[]> {
  const filas = await baseServidor()
    .select({
      id: whatsappMensajes.id,
      categoria: whatsappMensajes.categoria,
      enviadoEn: whatsappMensajes.enviadoEn,
      propuestaIa: whatsappMensajes.propuestaIa,
      propuesta: whatsappMensajes.propuesta,
      decisiones: whatsappMensajes.decisionesDeSegundo,
      obraId: partesDeObra.obraId,
      obra: obras.nombre,
      parteId: partesDeObra.id,
      fecha: partesDeObra.fecha,
      cerradoEn: partesDeObra.cerradoEn,
    })
    .from(whatsappMensajes)
    .innerJoin(partesDeObra, eq(partesDeObra.id, whatsappMensajes.parteId))
    .innerJoin(obras, eq(obras.id, partesDeObra.obraId))
    .where(
      and(
        isNull(partesDeObra.anuladoEn),
        isNull(whatsappMensajes.segundoDe),
        inArray(whatsappMensajes.estado, ['guardado', 'aprobado']),
        inArray(whatsappMensajes.categoria, [...CATEGORIAS_DE_REPORTE]),
      ),
    )
    // El orden en que se escribieron en el día: es el último el que reemplaza.
    .orderBy(sql`coalesce(${whatsappMensajes.procesadoEn}, ${whatsappMensajes.recibidoEn})`, asc(whatsappMensajes.enviadoEn), asc(whatsappMensajes.id));

  const porDia = new Map<string, typeof filas>();
  for (const f of filas) {
    // El que alguien decidió que corrige o complementa no reemplazó a nadie sin avisar.
    if (f.decisiones?.length) continue;
    porDia.set(f.parteId, [...(porDia.get(f.parteId) ?? []), f]);
  }
  const hechos = await enTandas([...porDia.values()].filter((d) => d.length > 1), async (delDia) => {
    const { obraId, fecha, obra, cerradoEn } = delDia[0];
    const { catalogos } = await catalogosDeLaObra(obraId, [fecha]);
    const reportes = delDia.flatMap((f) => {
      const guardado = reporteCorregido.safeParse(f.propuesta);
      if (!guardado.success) return [];
      const { reporte } = resolverPropuesta(f.propuestaIa as PropuestaLeible, catalogos, {
        diaDelMensaje: fechaDeJornada(f.enviadoEn.getTime()),
        destino: destinoDeCategoria(f.categoria),
      });
      return [{ id: f.id, categoria: f.categoria, leido: reporte, guardado: guardado.data as ReporteDelDia }];
    });
    return reemplazosDelDia(reportes).map((r): ReemplazoHecho => {
      const segundo = delDia.find((f) => f.id === r.segundo)!;
      const { fecha_evento } = segundo.propuestaIa as PropuestaLeible;
      return { ...r, obra, fecha, fechaEscrita: fecha_evento ?? null, enviadoEn: segundo.enviadoEn, cerrada: !!cerradoEn };
    });
  });
  return hechos.flat().sort((a, b) => a.obra.localeCompare(b.obra, 'es') || a.fecha.localeCompare(b.fecha));
}
