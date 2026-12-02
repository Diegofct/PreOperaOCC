/**
 * Qué pantalla abre cada página de cada empresa y de cada obra (spec 033, RF-13 a
 * RF-17), y la comprobación de acceso antes de abrirla (RF-12, RF-21).
 *
 * Las pantallas son las de siempre, montadas en su ruta nueva, más las que nacen con esta
 * spec. Con los menús definitivos (cambio del 2026-10-27) los módulos nuevos de Elemental
 * y las solicitudes muestran «en construcción» hasta que llegue su spec (034 a 038), y
 * las páginas que cambiaron de nombre llevan a la nueva (RF-52).
 */

import { Redirect, useLocalSearchParams, usePathname, type Href } from 'expo-router';
import type { ComponentType } from 'react';

import PantallaAsistente from '@/features/asistente/pantalla-asistente';
import PantallaContrato from '@/features/contratos/pantalla-contrato';
import PantallaDocumentos from '@/features/documentos/pantalla-documentos';
import PantallaCorreo from '@/features/correo/pantalla-correo';
import PantallaDrive from '@/features/drive/pantalla-drive';
import PantallaLaboratorio from '@/features/laboratorio/pantalla-laboratorio';
import PantallaAlmacen from '@/features/panel/pantalla-almacen';
import PantallaAsignaciones from '@/features/panel/pantalla-asignaciones';
import PantallaCantera from '@/features/panel/pantalla-cantera';
import PantallaPartes from '@/features/panel/pantalla-partes';
import PantallaPreoperacionales from '@/features/panel/pantalla-preoperacionales';
import PantallaVehiculos from '@/features/panel/pantalla-vehiculos';
import PantallaBandeja from '@/features/panel/whatsapp/pantalla-bandeja';
import { usePersona } from '@/features/panel/sesion';
import PantallaPlanSemanal from '@/features/plan-semanal/pantalla-plan-semanal';
import PantallaCumplimiento from '@/features/planificacion/pantalla-cumplimiento';
import PantallaPlanificacion from '@/features/planificacion/pantalla-planificacion';
import PantallaReportes from '@/features/reportes/pantalla-reportes';
import PantallaRequisiciones from '@/features/requisiciones/pantalla-requisiciones';
import PantallaPersonal from '@/features/rrhh/pantalla-personal';
import PantallaTesoreria from '@/features/tesoreria/pantalla-tesoreria';
import {
  alcanzaLaEmpresa,
  alcanzaLaObraDeLaRuta,
  lugarDeLaRuta,
  menuDeEmpresa,
  menuDeObra,
  portadaDelLugar,
  rutaRenombradaPara,
  type EmpresaId,
} from '@/shared/rules/empresas';
import { TODOS_LOS_MODULOS } from '@/shared/rules/permisos';

import { useObraDelLugar } from './contexto-empresa';
import { PantallaBitacoraDeOcc } from './pantalla-bitacora-occ';
import { PantallaLaboratorioDeLasObras } from './pantalla-laboratorio-de-obras';
import { PantallaRecursosHumanos, PantallaRecursosHumanosDeObra } from './pantalla-recursos-humanos';
import { PantallaQueNoExiste, PantallaSinAcceso } from './pantallas-de-aviso';

type EmpresaConMenu = Exclude<EmpresaId, 'proyectos'>;

const PANTALLAS_DE_EMPRESA: Record<EmpresaConMenu, Record<string, ComponentType>> = {
  elemental: {
    'recursos-humanos': PantallaRecursosHumanos,
    // Spec 037, RF-3.
    tesoreria: PantallaTesoreria,
    // Spec 046, RF-47, RF-89 a RF-92: las requisiciones del grupo, donde se aprueban y se compran.
    // Compras ya no es una página (cambio del 2026-11-17): su dirección lleva aquí.
    requisiciones: PantallaRequisiciones,
    documentos: PantallaDocumentos,
    asistente: PantallaAsistente,
  },
  occ: {
    whatsapp: PantallaBandeja,
    // Spec 038 (RF-22): su bitácora propia, desde su grupo de WhatsApp, y en otra pestaña
    // la maquinaria de las bitácoras de todas las obras (033/RF-22).
    bitacora: PantallaBitacoraDeOcc,
    documentos: PantallaDocumentos,
    // Spec 035, RF-3: el personal de OCC, de consulta.
    'recursos-humanos': PantallaPersonal,
    reportes: PantallaReportes,
    vehiculos: PantallaVehiculos,
    preoperacionales: PantallaPreoperacionales,
    asignaciones: PantallaAsignaciones,
    // Spec 046, RF-86 (cambio del 2026-11-17): también OCC pide con Requisiciones.
    requisiciones: PantallaRequisiciones,
    asistente: PantallaAsistente,
  },
  geolab: {
    // Spec 038 (RF-27): el laboratorio de las bitácoras de todas las obras.
    bitacora: PantallaLaboratorioDeLasObras,
    whatsapp: PantallaBandeja,
    laboratorio: PantallaLaboratorio,
    reportes: PantallaReportes,
    documentos: PantallaDocumentos,
    'recursos-humanos': PantallaPersonal,
    // Spec 046, RF-1: las solicitudes de compra y de pago pasaron a Requisiciones.
    requisiciones: PantallaRequisiciones,
    asistente: PantallaAsistente,
  },
};

const PANTALLAS_DE_OBRA: Record<string, ComponentType> = {
  bitacoras: PantallaPartes,
  whatsapp: PantallaBandeja,
  reportes: PantallaReportes,
  // Spec 035, RF-5: el personal de la obra, de consulta para el residente. Desde la 041, con la
  // pestaña Accesos para quien los da.
  'recursos-humanos': PantallaRecursosHumanosDeObra,
  calidad: PantallaLaboratorio,
  almacen: PantallaAlmacen,
  preoperacionales: PantallaPreoperacionales,
  asignaciones: PantallaAsignaciones,
  cantera: PantallaCantera,
  contrato: PantallaContrato,
  documentos: PantallaDocumentos,
  // Spec 052, RF-29.
  drive: PantallaDrive,
  // Spec 053, RF-33.
  correo: PantallaCorreo,
  // Spec 043, RF-86, RF-88.
  planificacion: PantallaPlanificacion,
  cumplimiento: PantallaCumplimiento,
  // Spec 044, RF-78.
  'plan-semanal': PantallaPlanSemanal,
  // Spec 046, RF-1: las solicitudes de compra y de pago pasaron a Requisiciones.
  requisiciones: PantallaRequisiciones,
  asistente: PantallaAsistente,
};

/** RF-52: si la página de la dirección cambió de nombre, a dónde va ahora quien entra. */
function useRutaRenombrada(): string | null {
  const persona = usePersona();
  const lugar = lugarDeLaRuta(usePathname());
  return lugar ? rutaRenombradaPara(lugar, persona) : null;
}

/** `/panel/<empresa>/<pagina>`: la pantalla, si la empresa y la página son de quien entra. */
export function PaginaDeEmpresa({ empresa }: { empresa: EmpresaConMenu }) {
  const persona = usePersona();
  const { pagina } = useLocalSearchParams<{ pagina: string }>();
  const renombrada = useRutaRenombrada();
  if (renombrada) return <Redirect href={renombrada as Href} />;
  const Pantalla = PANTALLAS_DE_EMPRESA[empresa][pagina];
  if (!Pantalla) return <PantallaQueNoExiste />;
  if (!alcanzaLaEmpresa(persona.rol, empresa)) return <PantallaSinAcceso />;
  // La página existe, pero su menú no se la da a este rol: tampoco es suya (RF-21).
  if (!menuDeEmpresa(empresa, persona.rol).some((e) => e.pagina === pagina)) return <PantallaSinAcceso />;
  return <Pantalla />;
}

/** `/panel/<empresa>`: su portada, que desde la spec 050 es el Asistente (RF-5; 050/RF-84). */
export function PortadaDeEmpresa({ empresa }: { empresa: EmpresaConMenu }) {
  const persona = usePersona();
  // Spec 050, RF-84, RF-85: su Asistente, o la primera entrada del menú si el cargo no lo ve.
  const portada = portadaDelLugar({ tipo: 'empresa', empresa, pagina: null }, persona);
  if (!portada) return <PantallaSinAcceso />;
  return <Redirect href={portada as Href} />;
}

/**
 * `/panel/proyectos/<obra>/<pagina>`: la pantalla, si la obra es de quien entra y la
 * obra lleva ese módulo (RF-17, RF-18). Mientras se leen los módulos de la obra se
 * suponen encendidos: la pantalla igual filtra sus datos por obra.
 */
export function PaginaDeObra() {
  const persona = usePersona();
  const { obra, pagina } = useLocalSearchParams<{ obra: string; pagina: string }>();
  const obraDelLugar = useObraDelLugar();
  const renombrada = useRutaRenombrada();
  if (renombrada) return <Redirect href={renombrada as Href} />;
  const Pantalla = PANTALLAS_DE_OBRA[pagina];
  if (!Pantalla) return <PantallaQueNoExiste />;
  if (!alcanzaLaObraDeLaRuta(persona, obra)) return <PantallaSinAcceso />;
  const modulos = obraDelLugar?.modulos ?? TODOS_LOS_MODULOS;
  if (!menuDeObra(persona.rol, modulos).some((e) => e.pagina === pagina)) return <PantallaSinAcceso />;
  return <Pantalla />;
}
