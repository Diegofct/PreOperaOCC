/**
 * Identificar un nombre una sola vez (spec 060, RF-39 a RF-41, RF-44, D3). **Solo servidor.**
 *
 *  1. `recordarNombre`: el nombre que alguien identificó pasa a los nombres en WhatsApp del
 *     equipo (038/D11), y el mensaje siguiente que lo traiga llega reconocido (RF-40).
 *  2. `reevaluarDeEmpresa`: vuelve a leer lo que está sin confirmar en las bitácoras abiertas,
 *     y confirma lo que con los equipos de ahora sí se reconoce.
 *  3. `reevaluarTodo`: eso mismo en OCC y en las obras (`reevaluar-obras.ts`). Un nombre vale para
 *     todas, lo enseñe quien lo enseñe (D9).
 *
 * ── Qué no toca ──
 *
 *  · Un día cerrado (RF-51), y por eso parte de las bitácoras abiertas y no de los renglones.
 *  · Lo que está «por revisar» o alguien marcó repetido: saber qué equipo es no lo arregla.
 *  · El estado de un equipo que ya tiene el suyo ese día. Confirmarlo solo cambiaría lo que dijo
 *    la lista, así que queda «posible repetido» y lo decide una persona (RF-16).
 *  · Los de un mensaje que espera al pulso: se va a leer entero con los equipos de ahora.
 *
 * ── Si se corta ──
 *
 * Cada renglón se escribe y después se marca, con ids fijos, así que repetirlo no duplica. Lo
 * que falte lo recoge la siguiente vez que se llame, porque mira todo lo pendiente y no solo el
 * nombre recién aprendido. Un renglón que falla no detiene a los demás.
 */
import { and, eq, isNull, sql } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { bitacorasEmpresa, vehiculos } from '@/db/servidor/esquema';
import { nombresEnWhatsappOcupados } from '@/features/servidor/placas';
import { equipoQueAhoraSeReconoce, seIdentifica } from '@/shared/rules/bitacora-occ';
import type { EmpresaId } from '@/shared/rules/empresas';
import { nombreRecordable, type RenglonDelDiaSinConfirmar } from '@/shared/rules/por-confirmar';
import { EMPRESAS_CON_BITACORA_PROPIA, MAXIMO_DE_NOMBRES_EN_WHATSAPP, type VehiculoConocido } from '@/shared/rules/whatsapp';

import type { Actor } from './actor';
import { dejarSinConfirmar, resolverApartado } from './apartados';
import { completarRenglonDeEmpresa, equiposConocidos } from './empresa';
import { enProceso } from './obra';
import { sinConfirmarDeEmpresa } from './por-confirmar';
import { reevaluarDeObras } from './reevaluar-obras';

/** Cuántos días se corrigen a la vez. Los de un mismo día van uno tras otro: escriben la misma fila. */
const DIAS_A_LA_VEZ = 5;

/**
 * Guarda en el equipo el nombre con que lo escribieron, si solo puede ser de él (RF-39, RF-41).
 * Devuelve el nombre, o `null` si esa identificación vale solo para su renglón.
 *
 * Quien llama comprobó que esa persona puede escribir Vehículos: el nombre queda en su ficha y
 * vale para todas las obras (RF-65).
 */
export async function recordarNombre(datos: {
  escrito: string;
  vehiculoId: string;
  /** Los equipos que podía ser el renglón antes de que lo identificaran. */
  candidatos: readonly string[];
}): Promise<string | null> {
  const nombre = nombreRecordable(datos.escrito, datos.vehiculoId, await equiposConocidos(), datos.candidatos);
  if (!nombre || (await nombresEnWhatsappOcupados([nombre], datos.vehiculoId))) return null;
  // Se agrega en la misma sentencia: otra persona puede estar editando los nombres de la ficha.
  const [guardado] = await baseServidor()
    .update(vehiculos)
    .set({ nombresWhatsapp: sql`array_append(${vehiculos.nombresWhatsapp}, ${nombre})` })
    .where(
      and(
        eq(vehiculos.id, datos.vehiculoId),
        isNull(vehiculos.eliminadoEn),
        sql`cardinality(${vehiculos.nombresWhatsapp}) < ${MAXIMO_DE_NOMBRES_EN_WHATSAPP}`,
        sql`not (${nombre} = any(${vehiculos.nombresWhatsapp}))`,
      ),
    )
    .returning({ id: vehiculos.id });
  return guardado ? nombre : null;
}

/** Lo que está sin confirmar en las bitácoras abiertas de una empresa y ahora sí se reconoce, por día. No escribe nada. */
export async function porCorregirEnEmpresa(empresaId: EmpresaId, equipos: readonly VehiculoConocido[]) {
  const dias = await baseServidor()
    .select({
      fecha: bitacorasEmpresa.fecha,
      cerradoEn: bitacorasEmpresa.cerradoEn,
      sinConfirmar: bitacorasEmpresa.sinConfirmar,
      estadoEquipos: bitacorasEmpresa.estadoEquipos,
      listas: bitacorasEmpresa.listas,
    })
    .from(bitacorasEmpresa)
    .where(and(eq(bitacorasEmpresa.empresaId, empresaId), isNull(bitacorasEmpresa.anuladoEn), isNull(bitacorasEmpresa.cerradoEn)));
  const apartados = await sinConfirmarDeEmpresa(empresaId, dias);
  const porDia = dias.map((dia) => ({
    fecha: dia.fecha,
    renglones: apartados.get(dia.fecha)!.sinConfirmar.flatMap((renglon) => {
      const vehiculoId = equipoQueAhoraSeReconoce(renglon, equipos);
      return vehiculoId ? [{ renglon, vehiculoId }] : [];
    }),
  }));
  const esperan = await enProceso(porDia.flatMap((dia) => dia.renglones.map((r) => r.renglon.mensajeId)));
  return porDia
    .map((dia) => ({ ...dia, renglones: dia.renglones.filter((r) => !esperan.has(r.renglon.mensajeId)) }))
    .filter((dia) => dia.renglones.length > 0);
}

/**
 * Corrige lo que está sin confirmar en las bitácoras abiertas de una empresa y ahora sí se
 * reconoce (RF-39, RF-44). Devuelve cuántos renglones quedaron confirmados. `actor` es quien
 * identificó el nombre o guardó el equipo, y queda como quien los identificó (RF-45). `entra` deja por
 * fuera los de algunos mensajes (061/RF-57).
 */
export async function reevaluarDeEmpresa(
  empresaId: EmpresaId,
  actor: Actor,
  entra: (mensajeId: string) => boolean = () => true,
): Promise<number> {
  const equipos = await equiposConocidos();
  const porDia = await porCorregirEnEmpresa(empresaId, equipos);

  const delDia = async ({ fecha, renglones }: (typeof porDia)[number]): Promise<number> => {
    let confirmados = 0;
    for (const { renglon, vehiculoId } of renglones) {
      if (!entra(renglon.mensajeId)) continue;
      try {
        const hecho = await corregir({ empresaId, fecha, renglon, vehiculoId, equipos, actor });
        if (hecho === 'cerrada') return confirmados;
        if (hecho === 'confirmado') confirmados++;
      } catch (fallo) {
        console.error(`No se pudo corregir el renglón ${renglon.id}`, fallo);
      }
    }
    return confirmados;
  };

  let total = 0;
  for (let i = 0; i < porDia.length; i += DIAS_A_LA_VEZ) {
    const hechos = await Promise.all(porDia.slice(i, i + DIAS_A_LA_VEZ).map(delDia));
    total += hechos.reduce((a, b) => a + b, 0);
  }
  return total;
}

/**
 * Lo mismo en todas las bitácoras abiertas, de OCC y de las obras (RF-39). Devuelve cuántos
 * renglones quedaron confirmados. Se llama después de guardar el equipo o el renglón, así que un
 * fallo se anota y no se responde: quien guardó creería que no quedó, y lo pendiente se corrige la
 * próxima vez. Si falla un lado, el otro se corrige igual.
 */
export async function reevaluarTodo(actor: Actor): Promise<number> {
  const partes = [
    ...EMPRESAS_CON_BITACORA_PROPIA.map((empresaId) => ({ de: empresaId, corregir: () => reevaluarDeEmpresa(empresaId, actor) })),
    { de: 'las obras', corregir: async () => reevaluarDeObras(actor, await equiposConocidos()) },
  ];
  let total = 0;
  for (const { de, corregir: corregirEsas } of partes) {
    try {
      total += await corregirEsas();
    } catch (fallo) {
      console.error(`No se pudo volver a leer lo pendiente de ${de}`, fallo);
    }
  }
  return total;
}

/** Un renglón que ahora se reconoce: confirmado, o sin confirmar con su equipo puesto. */
async function corregir(datos: {
  empresaId: EmpresaId;
  fecha: string;
  renglon: RenglonDelDiaSinConfirmar;
  vehiculoId: string;
  equipos: readonly VehiculoConocido[];
  actor: Actor;
}): Promise<'confirmado' | 'sin_confirmar' | 'cerrada' | 'ya_resuelto'> {
  const { renglon, vehiculoId, actor } = datos;
  if (!seIdentifica(renglon.seccion) || renglon.renglon === null) return 'ya_resuelto';

  const hecho = await completarRenglonDeEmpresa({
    mensajeId: renglon.mensajeId,
    empresaId: datos.empresaId,
    fecha: datos.fecha,
    seccion: renglon.seccion,
    renglon: renglon.renglon,
    guardado: renglon.datos,
    correccion: { vehiculoId },
    // Lo que hubieran decidido fue sin saber qué equipo era: si repite a otro, se pregunta.
    repetido: null,
    reportadoPor: renglon.reportadoPor,
    enviadoEn: new Date(renglon.enviadoEn),
    actor,
    equipos: datos.equipos,
  });
  if ('cerrada' in hecho) return 'cerrada';
  if ('noExiste' in hecho) return 'ya_resuelto';
  if ('falta' in hecho) return (await dejarSinConfirmar(actor, renglon.id, hecho.falta)) ? 'sin_confirmar' : 'ya_resuelto';
  return (await resolverApartado(actor, renglon.id, 'guardada')) ? 'confirmado' : 'ya_resuelto';
}
