/**
 * El resumen de la Bitácora de OCC, como lo lee el asistente (spec 060, RF-28 a RF-33, RF-35,
 * RF-55). **Puro.**
 *
 * Son las cifras de `resumenDeOcc`, las mismas de Reportes, en listas con nombre: la IA las lee y
 * un archivo las toma tal cual. Los estados y las secciones van con el nombre que tienen en el
 * panel, para que la respuesta diga «Por revisar» y no `por_revisar`.
 *
 * Los nombres `totales`, `fueraDeLosTotales` y `renglonesSinConfirmar` los conoce
 * `archivos-del-asistente.ts`: son las tablas que un archivo lleva siempre (RF-34).
 */
import { loQueQuedoFuera, marcasDelRenglon, MEDIDAS, SUMA_EN } from '@/features/reportes/exportar-occ';
import { NOMBRE_DE_SECCION_DE_EMPRESA, NOMBRE_DE_TIPO_DE_TRABAJO } from '@/shared/rules/bitacora-occ';
import type { Cuenta, ResumenDeOcc } from '@/shared/rules/resumen-occ';

const partes = (c: Cuenta) => ({
  confirmados: c.confirmado,
  sinConfirmar: c.sinConfirmar,
  despuesDelCierre: c.delAnexo,
  reportados: c.reportado,
});

/** Lo que se puede leer siempre, por largo que sea el periodo: los totales, sin las listas. */
export function cifrasDeOcc(r: ResumenDeOcc) {
  return {
    desde: r.desde,
    hasta: r.hasta,
    totales: MEDIDAS.map((m) => ({ queSeCuenta: m.titulo, ...partes(r[m.clave]) })),
    fueraDeLosTotales: loQueQuedoFuera(r.fuera),
    porEquipo: r.porEquipo.map((e) => ({
      equipo: e.nombre,
      identificado: !e.sinIdentificar,
      trabajosConfirmados: e.trabajos.confirmado,
      trabajosReportados: e.trabajos.reportado,
      diasOperativoConfirmados: e.diasOperativo.confirmado,
      diasOperativoReportados: e.diasOperativo.reportado,
      diasInoperativoConfirmados: e.diasInoperativo.confirmado,
      diasInoperativoReportados: e.diasInoperativo.reportado,
    })),
    porTipoDeTrabajo: r.porTipo.map((t) => ({ tipo: t.nombre, ...partes(t) })),
  };
}

export function occParaElAsistente(r: ResumenDeOcc) {
  return {
    ...cifrasDeOcc(r),
    dias: r.dias.map((d) => ({
      fecha: d.fecha,
      bitacora: d.cerrada ? 'Cerrada' : 'Abierta',
      sinConfirmar: d.sinConfirmar,
      despuesDelCierre: d.anexo,
    })),
    trabajosEnLaBitacora: r.listaDeTrabajos.map((t) => ({
      fecha: t.fecha,
      hora: t.hora,
      equipo: t.equipo,
      identificado: !t.sinIdentificar,
      tipo: NOMBRE_DE_TIPO_DE_TRABAJO[t.tipo],
      descripcion: t.descripcion,
      reportadoPor: t.reportadoPor,
    })),
    renglonesSinConfirmar: r.listaSinConfirmar.map((s) => ({
      fecha: s.fecha,
      estado: marcasDelRenglon(s).join(' · '),
      queEs: NOMBRE_DE_SECCION_DE_EMPRESA[s.seccion] ?? s.seccion,
      equipoOPersona: s.titulo,
      queDice: s.detalle,
      motivo: s.motivo,
      reportadoPor: s.reportadoPor,
      entraEnElReportado: SUMA_EN[s.suma ?? 'no'],
    })),
  };
}
