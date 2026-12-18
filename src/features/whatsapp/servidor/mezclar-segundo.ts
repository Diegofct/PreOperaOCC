/**
 * Un segundo reporte con lo que su día ya tiene (spec 061, RF-15 a RF-19, RF-67 a RF-73). **Solo servidor.**
 *
 * `prepararDecision` dice qué pasa con cada renglón y `mezclarSegundo` lo escribe. La vista previa usa la
 * primera con `crear` en falso, y la escritura la vuelve a correr antes de escribir: así se hace lo que se
 * mostró, y si el día cambió en medio, vale lo que hay ahora.
 *
 * ── Repetirlo no duplica ──
 *
 * No hay transacciones: la bitácora se escribe de una vez, y después Control Cantera, el almacén y
 * Mantenimientos. Si se corta, el pulso repite todo. Lo que este mensaje ya escribió se reconoce
 * (`propias`) y se omite; lo que falta, entra.
 */
import { and, eq, inArray, isNull } from 'drizzle-orm';

import { baseServidor } from '@/db/servidor/cliente';
import { almacenMovimientos, canteraViajes, mantenimientos, partesDeObra, whatsappMensajes } from '@/db/servidor/esquema';
import { lecturasAnteriores } from '@/features/bitacoras/servidor/lecturas';
import { esEnsayo } from '@/features/bitacoras/tipos';
import { CLAVE_OTRA_ACTIVIDAD } from '@/shared/catalogos/presupuesto';
import { aCentesimas } from '@/shared/rules/almacen';
import { DESTINO_OBRA } from '@/shared/rules/cantera';
import { MOTIVO_SIN_MODULO } from '@/shared/rules/completar-de-obra';
import { fechaDeJornada } from '@/shared/rules/jornada';
import { claseMasGrave, type ClaseSinConfirmar } from '@/shared/rules/por-confirmar';
import {
  cuantosDeCada,
  decidirComoPrimero,
  decidirRenglones,
  motivoDelChoque,
  type DecisionDeMezcla,
  type DecisionDePersona,
  type LoQueHay,
  type RenglonDecidido,
} from '@/shared/rules/segundo-reporte';
import { destinoDeCategoria, resolverPropuesta, type PropuestaLeible, type ReporteDelDia } from '@/shared/rules/whatsapp';
import {
  completarIniciales,
  conCandidatosDeMaquina,
  tipoDeReporte,
  type FaltaDeRenglon,
  type RenglonApartado,
} from '@/shared/rules/whatsapp-automatico';

import type { Actor } from './actor';
import { faltasDelAlmacen } from './almacen';
import { apartar, retirarLosReconocidos } from './apartados';
import { abrirBitacora, guardarEnBitacora, guardarViajes, marcarMensaje } from './aprobacion';
import type { ResultadoGuardado } from './automatico';
import type { catalogosDeLaObra } from './catalogos';
import { bitacoraDelDia, conLoQueFalta, faltasDeLaBitacora, SECCIONES_DE_LA_BITACORA, sinLoNoCreado } from './dias';
import { sincronizarFotosDelDia } from './fotos-del-dia';
import { idDeterminista } from './ids';
import { conSuRegistro, guardarMantenimientos } from './mantenimientos';
import { conMaterialesDeAlmacen, escribirEnElAlmacen, revisarLosViajes, viajesParaGuardar } from './modulos';

type Catalogos = Awaited<ReturnType<typeof catalogosDeLaObra>>;

/** Lo que hace falta del mensaje de un segundo reporte. */
export interface SegundoLeido {
  id: string;
  version: number;
  categoria: string | null;
  enviadoEn: Date;
  autorNombre: string | null;
  propuestaIa: unknown;
  obraId: string;
  canteraActiva: boolean;
  almacenActivo: boolean;
}

/** Lo que el día ya tiene en la bitácora, Control Cantera, el almacén y Mantenimientos. */
async function loQueHay(
  mensajeId: string,
  obraId: string,
  fecha: string,
  segundo: ReporteDelDia,
  catalogos: Catalogos,
): Promise<{
  hay: LoQueHay;
  /** Los ids de lo que escribió este mismo mensaje en un intento anterior. */
  propias: ReadonlySet<string>;
}> {
  const db = baseServidor();
  const equipos = [...new Set((segundo.mantenimientos ?? []).flatMap((m) => (m.vehiculoId ? [m.vehiculoId] : [])))];
  const [[parte], viajes, movimientos, hechos] = await Promise.all([
    db
      .select()
      .from(partesDeObra)
      .where(and(eq(partesDeObra.obraId, obraId), eq(partesDeObra.fecha, fecha), isNull(partesDeObra.anuladoEn)))
      .limit(1),
    db
      .select()
      .from(canteraViajes)
      .where(and(eq(canteraViajes.obraId, obraId), eq(canteraViajes.fecha, fecha), isNull(canteraViajes.anuladoEn))),
    db
      .select()
      .from(almacenMovimientos)
      .where(
        and(eq(almacenMovimientos.obraId, obraId), eq(almacenMovimientos.fecha, fecha), isNull(almacenMovimientos.anuladoEn)),
      ),
    equipos.length === 0
      ? []
      : db
          .select()
          .from(mantenimientos)
          .where(
            and(inArray(mantenimientos.vehiculoId, equipos), eq(mantenimientos.fecha, fecha), isNull(mantenimientos.anuladoEn)),
          ),
  ]);
  const { sitios, materiales, materialesAlmacen } = catalogos.catalogos;
  const nombreEn = (lista: readonly { id: string; nombre: string }[] | undefined, id: string | null) =>
    lista?.find((x) => x.id === id)?.nombre ?? null;

  const enLaBitacora = [
    ...(parte?.clima ?? []), ...(parte?.actividades ?? []), ...(parte?.maquinaria ?? []), ...(parte?.personal ?? []),
    ...(parte?.laboratorio ?? []),
  ] as { id: string; origen?: { mensajeId: string } }[];
  const propias = new Set([
    ...enLaBitacora.flatMap((f) => (f.origen?.mensajeId === mensajeId ? [f.id] : [])),
    ...[...viajes, ...movimientos].flatMap((f) => (f.mensajeWhatsappId === mensajeId ? [f.id] : [])),
    ...hechos.flatMap((f) => (f.mensajeId === mensajeId ? [f.id] : [])),
  ]);

  const hay: LoQueHay = {
    clima: (parte?.clima ?? []).map(({ id, condicion, desde, hasta }) => ({ id, condicion, desde, hasta })),
    actividades: (parte?.actividades ?? []).map((a) => ({
      id: a.id,
      clave: a.clave,
      itemEscrito: a.item ?? null,
      capituloId: a.capituloId ?? null,
      texto: a.clave === CLAVE_OTRA_ACTIVIDAD ? a.nombre : null,
      unidad: a.unidad ?? null,
      descripcion: a.descripcion,
      cantidad: a.cantidad ?? null,
      longitud: a.longitud,
      ancho: a.ancho,
      alto: a.alto,
    })),
    maquinaria: (parte?.maquinaria ?? []).map((m) => ({
      id: m.id,
      vehiculoId: m.vehiculoId,
      escrito: m.codigo,
      unidad: m.claseMedidor,
      operadorId: m.operadorId ?? null,
      operadorEscrito: m.operadorNombre ?? null,
      medidorInicial: m.medidorInicial,
      medidorFinal: m.medidorFinal,
      observaciones: m.observaciones ?? '',
    })),
    personal: (parte?.personal ?? []).map((p) => ({
      id: p.id,
      usuarioId: p.usuarioId,
      escrito: p.nombre,
      hoja: null,
      entrada: p.entrada,
      salida: p.salida,
      observaciones: p.observaciones ?? '',
      horasLaboradas: p.horasLaboradas ?? null,
      extraDiurnas: p.extraDiurnas ?? null,
      extraNocturnas: p.extraNocturnas ?? null,
      novedad: p.novedad ?? null,
    })),
    ensayos: (parte?.laboratorio ?? []).filter(esEnsayo).map((e) => ({
      id: e.id,
      ensayo: e.ensayo,
      escrito: e.nombre,
      horaInicio: e.horaInicio ?? null,
      horaFin: e.horaFin ?? null,
      responsable: e.responsable ?? null,
      ubicacion: e.ubicacion ?? null,
      observacion: e.observacion,
      edadDias: e.edadDias ?? null,
      resultado: e.resultado ?? null,
      unidad: e.unidad ?? null,
      cumple: e.cumple ?? null,
    })),
    viajes: viajes.map((v) => ({
      id: v.id,
      vehiculoId: v.vehiculoId,
      materialId: v.materialId,
      origenId: v.origenId,
      destino: v.destinoObra ? DESTINO_OBRA : v.destinoId,
      pr: v.pr,
      metros: v.metros,
      hora: v.hora,
      vale: v.vale,
      conductorId: v.conductorId,
      // El registrado es el que es: solo del nuevo se duda si lo dijo el reporte.
      conductorPor: 'escrito' as const,
      conductorEscrito: null,
      placaEscrita: null,
      materialEscrito: nombreEn(materiales, v.materialId),
      origenEscrito: nombreEn(sitios, v.origenId),
      destinoEscrito: nombreEn(sitios, v.destinoId),
    })),
    almacen: movimientos.map((m) => ({
      id: m.id,
      tipo: m.tipo,
      materialId: m.materialId,
      materialNuevo: null,
      escrito: nombreEn(materialesAlmacen, m.materialId) ?? '',
      cantidad: aCentesimas(m.cantidad),
      unidadEscrita: null,
      unidad: catalogos.opciones.almacen.find((x) => x.id === m.materialId)?.unidad ?? null,
      responsable: m.responsable ?? '',
      paraQue: m.paraQue ?? '',
      observacion: m.observacion ?? '',
    })),
    mantenimientos: hechos.map((m) => ({
      id: m.id,
      vehiculoId: m.vehiculoId,
      escrito: '',
      clase: m.clase,
      resuelto: m.resueltoEn !== null,
      lectura: m.lectura,
      descripcion: m.nota,
    })),
    notas: parte?.notas ?? '',
  };
  return { hay, propias };
}

/** Un renglón con lo que se hará con él, ya validado. */
export interface RenglonPreparado extends RenglonDecidido {
  /** Por qué queda por revisar. */
  motivo: string | null;
  /** La marca con que queda en la bitácora; `null` si no le falta nada. */
  clase: ClaseSinConfirmar | null;
}

/** El reporte leído otra vez de la IA: desde que llegó pudieron registrar equipos o enseñar nombres. */
export function leerDeLaIa(mensaje: SegundoLeido, fecha: string, catalogos: Catalogos): ReporteDelDia {
  const { reporte } = resolverPropuesta(mensaje.propuestaIa as PropuestaLeible, catalogos.catalogos, {
    diaDelMensaje: fechaDeJornada(mensaje.enviadoEn.getTime()),
    destino: destinoDeCategoria(mensaje.categoria),
  });
  return { ...reporte, fecha };
}

/**
 * Qué pasa con cada renglón al aplicar esa decisión en ese día. Con `otro_dia` el día no tiene otro
 * reporte: eso lo mira antes quien llama. Con `crear` registra a las personas, los equipos y los sitios
 * nuevos que nombra; sin él no escribe nada.
 */
export async function prepararDecision(
  mensaje: SegundoLeido,
  fecha: string,
  decision: Exclude<DecisionDePersona, 'descarta'>,
  catalogos: Catalogos,
  crear: boolean,
): Promise<{
  reporte: ReporteDelDia;
  /** El reporte con las lecturas de máquina que se completan: el que se escribe. */
  completo: ReporteDelDia;
  hay: LoQueHay;
  renglones: RenglonPreparado[];
}> {
  const { id: mensajeId, obraId } = mensaje;
  const conNombres = await conLoQueFalta(leerDeLaIa(mensaje, fecha, catalogos), { obraId, mensajeId, catalogos, crear });
  const enCantera = await revisarLosViajes({
    mensajeId,
    obraId,
    canteraActiva: mensaje.canteraActiva,
    reporte: conNombres,
    horaFoto: (mensaje.propuestaIa as { hora_foto?: string | null }).hora_foto ?? null,
    enviadoEn: mensaje.enviadoEn,
    catalogos,
    crear,
  });
  const reporte = await conMaterialesDeAlmacen(enCantera.reporte, obraId);
  const { hay, propias } = await loQueHay(mensajeId, obraId, fecha, reporte, catalogos);
  const decididos = (decision === 'otro_dia' ? decidirComoPrimero(reporte, hay) : decidirRenglones(decision, reporte, hay)).map(
    (d): RenglonDecidido => (d.sobre !== null && propias.has(d.sobre) ? { ...d, accion: 'omite' } : d),
  );

  // De la máquina corregida se conserva lo que la corrección no dice (RF-17): se revisa ya completa.
  const reemplazada = new Map(
    decididos.flatMap((d) => (d.seccion === 'maquinaria' && d.accion === 'reemplaza' ? [[d.renglon, d.sobre] as const] : [])),
  );
  const completo = completarIniciales(
    {
      ...reporte,
      maquinaria: reporte.maquinaria.map((m, i) => {
        const antes = decision === 'corrige' ? hay.maquinaria.find((h) => h.id === reemplazada.get(i)) : undefined;
        return antes
          ? { ...m, medidorInicial: m.medidorInicial ?? antes.medidorInicial, medidorFinal: m.medidorFinal ?? antes.medidorFinal }
          : m;
      }),
    },
    await lecturasAnteriores(obraId, fecha),
  );

  // Del almacén solo se revisa lo que entraría: lo que ya está registrado ya se descontó.
  const alAlmacen = decididos.flatMap((d) => (d.seccion === 'almacen' && d.accion === 'entra' ? [d.renglon] : []));
  const delAlmacen: FaltaDeRenglon[] = !mensaje.almacenActivo
    ? alAlmacen.map((renglon) => ({ seccion: 'almacen', renglon, clase: 'por_completar', mensaje: MOTIVO_SIN_MODULO.almacen! }))
    : alAlmacen.length === 0
      ? []
      : (await faltasDelAlmacen({ ...reporte, almacen: alAlmacen.map((i) => reporte.almacen[i]) }, obraId)).map((f) => ({
          ...f,
          renglon: f.renglon === null ? null : alAlmacen[f.renglon],
        }));
  const faltas: FaltaDeRenglon[] = [
    ...(await faltasDeLaBitacora(completo, obraId, catalogos, [...SECCIONES_DE_LA_BITACORA, 'mantenimientos'])),
    ...enCantera.faltas,
    ...delAlmacen,
  ];
  const revisados = decididos.map((d): RenglonPreparado => {
    if (d.accion === 'por_revisar') return { ...d, motivo: motivoDelChoque(d), clase: 'por_revisar' };
    if (d.accion === 'omite') return { ...d, motivo: null, clase: null };
    const suyas = faltas.filter((f) => f.seccion === d.seccion && (f.renglon === null || f.renglon === d.renglon));
    return suyas.length === 0
      ? { ...d, motivo: null, clase: null }
      : {
          ...d,
          accion: 'por_revisar',
          motivo: [...new Set(suyas.map((f) => f.mensaje))].join(' '),
          clase: claseMasGrave(suyas.flatMap((f) => (f.clase ? [f.clase] : []))) ?? 'por_revisar',
        };
  });

  // Los que su módulo ya tiene, o que vienen dos veces en el mismo reporte.
  const deEsos = (seccion: string) => revisados.flatMap((r) => (r.seccion === seccion && r.accion === 'entra' ? [r.renglon] : []));
  const guardados = hay.viajes.map((v) => ({ id: v.id, vale: v.vale, vehiculoId: v.vehiculoId!, hora: v.hora! }));
  const viajan = new Set(
    viajesParaGuardar(reporte.viajes, deEsos('viajes'), decision === 'otro_dia' ? guardados : []).renglones,
  );
  const porRegistrar = deEsos('mantenimientos').flatMap((renglon) => {
    const m = reporte.mantenimientos![renglon];
    return m.vehiculoId && m.clase && !m.resuelto
      ? [{ renglon, vehiculoId: m.vehiculoId, clase: m.clase, fecha, descripcion: m.descripcion }]
      : [];
  });
  const vistos = new Set<string>();
  const registrados = new Set<number>();
  for (const m of await conSuRegistro(porRegistrar)) {
    if (m.registrado || vistos.has(m.id)) registrados.add(m.renglon);
    vistos.add(m.id);
  }
  const renglones = revisados.map((r): RenglonPreparado => {
    const yaEsta =
      r.accion === 'entra' &&
      ((r.seccion === 'viajes' && !viajan.has(r.renglon)) || (r.seccion === 'mantenimientos' && registrados.has(r.renglon)));
    return yaEsta ? { ...r, accion: 'omite' } : r;
  });
  return { reporte, completo, hay, renglones };
}

/**
 * Escribe un segundo reporte según la decisión, y marca su mensaje (RF-15 a RF-19, RF-23). `actor` es quien
 * decidió, y queda como autor de lo que entra. La bitácora de ese día tiene que estar abierta.
 *
 * Los renglones por revisar quedan sueltos en el día, ya sin el freno de los segundos: cada uno se
 * identifica o se descarta como cualquiera.
 */
export async function mezclarSegundo(
  mensaje: SegundoLeido,
  fecha: string,
  decision: DecisionDeMezcla,
  actor: Actor,
  catalogos: Catalogos,
): Promise<ResultadoGuardado | null> {
  const { id: mensajeId, obraId } = mensaje;
  const { reporte, completo, renglones } = await prepararDecision(mensaje, fecha, decision, catalogos, true);
  const entran = (seccion: RenglonDecidido['seccion']) =>
    renglones.flatMap((r) => (r.seccion === seccion && (r.accion === 'entra' || r.accion === 'reemplaza') ? [r.renglon] : []));
  const solo = <T>(filas: readonly T[] | undefined, seccion: RenglonDecidido['seccion']): T[] =>
    entran(seccion).map((i) => filas![i]);

  const porRevisar = conCandidatosDeMaquina(
    renglones.flatMap((r): RenglonApartado[] =>
      r.accion === 'por_revisar'
        ? [{
            seccion: r.seccion,
            renglon: r.renglon,
            motivo: r.motivo ?? '',
            datos: r.seccion === 'notas' ? { notas: reporte.notas } : sinLoNoCreado((reporte[r.seccion] ?? [])[r.renglon]),
            clase: r.clase ?? 'por_revisar',
          }]
        : [],
    ),
    catalogos.catalogos.vehiculos,
    obraId,
  );
  await apartar(mensajeId, porRevisar);

  let parteId: string;
  if (SECCIONES_DE_LA_BITACORA.some((s) => entran(s).length > 0)) {
    const escrita = await guardarEnBitacora({
      mensajeId,
      reporte: {
        ...completo,
        clima: solo(completo.clima, 'clima'),
        actividades: solo(completo.actividades, 'actividades'),
        maquinaria: solo(completo.maquinaria, 'maquinaria'),
        personal: solo(completo.personal, 'personal'),
        ensayos: solo(completo.ensayos, 'ensayos'),
        notas: entran('notas').length > 0 ? completo.notas : '',
      },
      obraId,
      actor,
      autorNombre: mensaje.autorNombre,
      enviadoEn: mensaje.enviadoEn,
      fotos: new Map(),
      viajesPendientes: false,
      renglonesOriginales: { actividades: entran('actividades'), ensayos: entran('ensayos') },
      reemplazadas: new Set(renglones.flatMap((r) => (r.accion === 'reemplaza' && r.sobre ? [r.sobre] : []))),
    });
    // El día cambió entre leerlo y escribirlo: se vuelve a preparar en el próximo intento.
    if (escrita instanceof Response) {
      throw new Error(((await escrita.json()) as { error?: string }).error ?? 'No se pudo escribir la bitácora.');
    }
    parteId = escrita.parteId;
  } else {
    await abrirBitacora(obraId, fecha, actor);
    parteId = (await bitacoraDelDia(obraId, fecha))!.id;
  }

  const viajes = entran('viajes');
  await guardarViajes(mensajeId, { ...reporte, viajes: solo(reporte.viajes, 'viajes') }, obraId, actor, viajes);
  const creados = await escribirEnElAlmacen({ mensajeId, obraId, actor, reporte, renglones: entran('almacen') });
  const enMantenimiento = await guardarMantenimientos({
    mensajeId,
    obraId,
    reporte: { ...reporte, mantenimientos: solo(reporte.mantenimientos, 'mantenimientos') },
    actor,
  });
  await retirarLosReconocidos(mensajeId, porRevisar);

  const resultado: ResultadoGuardado = {
    modulo: 'bitacora',
    guardados: await Promise.all([
      ...viajes.map((i) => idDeterminista(mensajeId, 'viajes', i)),
      ...entran('almacen').map((i) => idDeterminista(mensajeId, 'almacen', i)),
    ]),
    repetidos: renglones.filter((r) => r.accion === 'omite').length,
    apartados: 0,
    sinConfirmar: porRevisar.length,
    creados,
    ...(enMantenimiento.guardados.length + enMantenimiento.resueltos > 0 ? { mantenimientos: enMantenimiento } : {}),
    renglones: cuantosDeCada(renglones),
  };
  const marcado = await marcarMensaje({
    mensajeId,
    reporte,
    parteId,
    obraId,
    actor,
    estado: 'guardado',
    desde: { estado: 'pendiente', version: mensaje.version },
  });
  if (!marcado) return null;
  await baseServidor()
    .update(whatsappMensajes)
    .set({
      procesadoEn: new Date(),
      fechaHecho: fecha,
      tipoReporte: tipoDeReporte(mensaje.categoria, reporte),
      resultado: { ...resultado, parteId } as unknown as Record<string, unknown>,
      errorProceso: null,
    })
    .where(eq(whatsappMensajes.id, mensajeId));
  await sincronizarFotosDelDia(obraId, fecha);
  return resultado;
}
