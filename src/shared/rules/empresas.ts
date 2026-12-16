/**
 * El grupo empresarial (spec 033): las cuatro empresas, el menú de cada una y quién
 * entra a cuál.
 *
 * El panel deja de tener un solo menú: gerencia elige una empresa en las tarjetas del
 * Inicio y ve solo lo de esa empresa. Las pantallas son las mismas de antes; lo que
 * cambia es cómo se reparten. Qué puede hacer cada rol lo sigue decidiendo
 * `rules/permisos.ts` (RF-21): aquí solo se dice qué entrada va en qué menú.
 *
 * Puro y sin I/O, como toda regla, para poder comprobarlo desde Node.
 */

import {
  alcanza,
  moduloApagado,
  rolVeTodasLasObras,
  TODOS_LOS_MODULOS,
  type ModuloConPermiso,
  type ModulosDeObra,
  type Rol,
} from './permisos';
import type { CategoriaDeWhatsapp } from './whatsapp';

/** Las cuatro, fijas (RF-1; crear o quitar empresas está fuera de alcance). */
export const EMPRESAS = [
  {
    id: 'elemental',
    nombre: 'Elemental Ingeniería y Arquitectura',
    funcion: 'La parte administrativa del grupo.',
  },
  { id: 'occ', nombre: 'OCC', funcion: 'Los vehículos y la maquinaria de las obras.' },
  { id: 'geolab', nombre: 'Geolab', funcion: 'El laboratorio de las obras.' },
  { id: 'proyectos', nombre: 'Proyectos', funcion: 'Las obras, cada una por consorcio.' },
] as const;

export type EmpresaId = (typeof EMPRESAS)[number]['id'];

export const IDS_DE_EMPRESA: readonly EmpresaId[] = EMPRESAS.map((e) => e.id);

/**
 * Las que llevan corte financiero propio (RF-34, cambio del 2026-10-27). Proyectos no:
 * sus cortes son los de sus obras, y con uno propio el total del Consolidado contaría
 * dos veces.
 */
export const EMPRESAS_CON_CORTE: readonly EmpresaId[] = ['elemental', 'occ', 'geolab'];

export function esEmpresa(texto: string | null | undefined): texto is EmpresaId {
  return (IDS_DE_EMPRESA as readonly string[]).includes(texto ?? '');
}

export function nombreDeEmpresa(id: EmpresaId): string {
  return EMPRESAS.find((e) => e.id === id)!.nombre;
}

/**
 * Una entrada del menú de una empresa o de una obra.
 *
 * `pagina` es el último tramo de la ruta (`/panel/occ/<pagina>`,
 * `/panel/proyectos/<obra>/<pagina>`). `permiso` es la fila de la tabla de permisos que
 * decide si el rol la ve: el menú reparte, no da permisos (RF-21).
 */
export interface EntradaDelMenu {
  pagina: string;
  titulo: string;
  permiso: ModuloConPermiso;
  /** Otra aplicación, que se abre en una pestaña nueva en vez de una página del panel. */
  externa?: string;
  /**
   * La sección del menú donde va (spec 050, RF-1 a RF-7). `null` solo para el Asistente,
   * que va primero y sin título (RF-8).
   */
  seccion: SeccionDelMenu | null;
}

/**
 * Los títulos de sección del menú lateral (spec 050, RF-4 a RF-7). Fijos, para que una obra
 * y otra se lean igual: con dieciséis entradas en una lista plana nadie encontraba nada.
 */
export type SeccionDelMenu =
  | 'Día a día'
  | 'Planeación y contrato'
  | 'Materiales y calidad'
  | 'Personal y archivo'
  | 'Flota'
  | 'Administración'
  | 'Laboratorio'
  | 'Gestión';

const e = (
  pagina: string,
  titulo: string,
  permiso: ModuloConPermiso,
  seccion: SeccionDelMenu | null,
): EntradaDelMenu => ({ pagina, titulo, permiso, seccion });

/**
 * Spec 050, RF-8 y RF-84 (D9): el Asistente va primero en todos los menús, sin sección, y es
 * la portada de cada empresa y obra. Hasta la 050 iba al final.
 */
const ASISTENTE = e('asistente', 'Asistente', 'asistente', null);

/** LicitApp, en el mismo VPS (RF-49). */
export const DIRECCION_DE_LICITAPP = 'https://licitapp-elementaling.cloud/';

/**
 * Spec 046, RF-1: en cada obra y en GeoLab, compras y pagos se piden en un solo módulo. El
 * permiso es el mismo de las solicitudes, que lo tienen quienes piden y quienes aprueban.
 */
const requisiciones = (seccion: SeccionDelMenu) => e('requisiciones', 'Requisiciones', 'solicitudes', seccion);

/**
 * RF-13 a RF-15 (menús definitivos, cambio del 2026-10-27). Desde la spec 050 van en el orden de
 * sus secciones, con el Asistente primero: la lista se lee igual plana o agrupada.
 * Proyectos no tiene menú propio: tiene obras.
 *
 * Elemental presta los servicios administrativos del grupo: Personas y Obras van dentro
 * de su Recursos Humanos, y la información financiera, dentro de Tesorería (spec 037).
 */
const MENUS: Record<Exclude<EmpresaId, 'proyectos'>, readonly EntradaDelMenu[]> = {
  // Spec 050, RF-7: Gestión · Personal y archivo. Antes la lista empezaba por Recursos Humanos.
  elemental: [
    ASISTENTE,
    // Spec 046, RF-47, RF-89 a RF-92: las requisiciones del grupo, donde se aprueban y se compran.
    // Compras ya no es un módulo aparte (cambio del 2026-11-17): su trabajo vive aquí.
    // Con el permiso de las aprobaciones, no el de las solicitudes: en Elemental es la bandeja.
    e('requisiciones', 'Requisiciones', 'aprobaciones', 'Gestión'),
    e('tesoreria', 'Tesorería', 'tesoreria', 'Gestión'),
    { ...e('licitaciones', 'Licitaciones', 'licitaciones', 'Gestión'), externa: DIRECCION_DE_LICITAPP },
    e('recursos-humanos', 'Recursos Humanos', 'rrhh', 'Personal y archivo'),
    e('documentos', 'Documentos', 'documentos', 'Personal y archivo'),
  ],
  // Spec 050, RF-5: Día a día · Flota · Administración.
  occ: [
    ASISTENTE,
    // Spec 038: su bitácora propia y la de las obras, con el permiso de la de empresa.
    e('bitacora', 'Bitácora', 'bitacora_empresa', 'Día a día'),
    e('preoperacionales', 'Preoperacionales', 'preoperacionales', 'Día a día'),
    e('asignaciones', 'Asignaciones', 'asignaciones', 'Día a día'),
    e('whatsapp', 'Reportes de WhatsApp', 'whatsapp', 'Día a día'),
    e('vehiculos', 'Vehículos', 'vehiculos', 'Flota'),
    e('reportes', 'Reportes de vehículos y maquinaria', 'reportes', 'Flota'),
    // Spec 046, RF-86 (cambio del 2026-11-17): también OCC pide con Requisiciones.
    requisiciones('Administración'),
    // Spec 035, RF-3: el personal de OCC, de consulta.
    e('recursos-humanos', 'Recursos Humanos', 'rrhh', 'Administración'),
    e('documentos', 'Documentos', 'documentos', 'Administración'),
  ],
  // Spec 050, RF-6: Laboratorio · Administración.
  geolab: [
    ASISTENTE,
    e('laboratorio', 'Laboratorio', 'laboratorio', 'Laboratorio'),
    e('reportes', 'Reportes de laboratorio', 'reportes', 'Laboratorio'),
    // Spec 038, RF-27, RF-29: el laboratorio de las obras, que el laboratorista consulta.
    e('bitacora', 'Bitácora', 'bitacora_empresa', 'Laboratorio'),
    // Spec 038, RF-28: el grupo de Geolab, que el laboratorista consulta con el permiso de la
    // Bitácora de la empresa. No con el de WhatsApp: ese le abriría las bandejas de las obras.
    e('whatsapp', 'Reportes de WhatsApp', 'bitacora_empresa', 'Laboratorio'),
    // Spec 046, RF-1.
    requisiciones('Administración'),
    // Spec 035, RF-3: el personal de Geolab, de consulta.
    e('recursos-humanos', 'Recursos Humanos', 'rrhh', 'Administración'),
    e('documentos', 'Documentos', 'documentos', 'Administración'),
  ],
};

/**
 * RF-17, igual para todas las obras, en el orden de sus secciones desde la spec 050. Calidad
 * es el Laboratorio de la obra, con su mismo interruptor.
 *
 * Preoperacionales y Asignaciones también van aquí (cambio del 2026-10-27, decisión del
 * usuario): el residente los tenía y solo entra a su obra; sin ellos en este menú los
 * perdía, y RF-21 dice que cada rol sigue viendo lo de hoy.
 */
const MENU_DE_OBRA: readonly EntradaDelMenu[] = [
  ASISTENTE,
  // Spec 050, RF-4: Día a día · Planeación y contrato · Materiales y calidad · Personal y archivo.
  e('bitacoras', 'Bitácoras', 'bitacoras', 'Día a día'),
  e('preoperacionales', 'Preoperacionales', 'preoperacionales', 'Día a día'),
  e('asignaciones', 'Asignaciones', 'asignaciones', 'Día a día'),
  e('whatsapp', 'Reportes de WhatsApp', 'whatsapp', 'Día a día'),
  e('contrato', 'Contrato y Presupuesto', 'contrato', 'Planeación y contrato'),
  // Spec 043, RF-86, RF-88: la planificación del Excel y su cumplimiento. El Residente ve solo
  // Cumplimiento, en cantidades; la tabla decide quién ve qué.
  e('planificacion', 'Planificación', 'planificacion', 'Planeación y contrato'),
  // Spec 044, RF-78: el plan de trabajo de cada semana, junto a lo que lo mide.
  e('plan-semanal', 'Plan semanal', 'plan_semanal', 'Planeación y contrato'),
  e('cumplimiento', 'Cumplimiento', 'cumplimiento', 'Planeación y contrato'),
  // Spec 046, RF-1.
  requisiciones('Materiales y calidad'),
  e('almacen', 'Almacén', 'almacen', 'Materiales y calidad'),
  e('cantera', 'Control Cantera', 'cantera', 'Materiales y calidad'),
  // Calidad es el Laboratorio de la obra, con su mismo interruptor.
  e('calidad', 'Calidad', 'laboratorio', 'Materiales y calidad'),
  e('recursos-humanos', 'Recursos Humanos', 'rrhh', 'Personal y archivo'),
  // Spec 034, RF-2: los documentos de la obra. Desde la 050 van en «Personal y archivo» y no
  // detrás de Contrato y Presupuesto.
  e('documentos', 'Documentos', 'documentos', 'Personal y archivo'),
  // Spec 052, RF-29: los documentos del Drive de la obra, junto a los que se suben a Kontrola.
  // Desde la 059 vienen de SharePoint, y el menú lo dice; la ruta y el módulo siguen siendo `drive`.
  e('drive', 'SharePoint', 'drive', 'Personal y archivo'),
  // Spec 053, RF-33: la bandeja del correo de la obra, junto al Drive, que es de donde sale lo que responde.
  e('correo', 'Correo', 'correo', 'Personal y archivo'),
  e('reportes', 'Reportes e informes', 'reportes', 'Personal y archivo'),
];

/**
 * Spec 046, RF-2, RF-3: la Administradora de Elemental entra a las obras y a GeoLab solo por sus
 * requisiciones. Fuera de Elemental no ve lo demás que la tabla le abre en Elemental (Recursos
 * Humanos, Documentos…), que allí es de otros.
 */
const FUERA_DE_SU_EMPRESA: Partial<Record<Rol, { suya: EmpresaId; solo: readonly ModuloConPermiso[] }>> = {
  administradora_elemental: { suya: 'elemental', solo: ['solicitudes'] },
};

function entraFueraDeSuEmpresa(rol: Rol, empresa: EmpresaId, permiso: ModuloConPermiso): boolean {
  const regla = FUERA_DE_SU_EMPRESA[rol];
  return !regla || regla.suya === empresa || regla.solo.includes(permiso);
}

/** El menú de Elemental, OCC o Geolab que ve este rol (RF-13 a RF-15, RF-21, RF-29). */
export function menuDeEmpresa(empresa: Exclude<EmpresaId, 'proyectos'>, rol: Rol): EntradaDelMenu[] {
  return MENUS[empresa].filter(
    (entrada) => alcanza(rol, entrada.permiso, 'ver') && entraFueraDeSuEmpresa(rol, empresa, entrada.permiso),
  );
}

/**
 * El menú de una obra de Proyectos (RF-17, RF-18, RF-21): lo que el rol ve, sin los
 * módulos que la obra tiene apagados (spec 017). Dentro de una obra el apagado vale
 * también para la gerencia: es esa obra la que no los lleva.
 */
export function menuDeObra(rol: Rol, modulos: ModulosDeObra = TODOS_LOS_MODULOS): EntradaDelMenu[] {
  return MENU_DE_OBRA.filter(
    (entrada) =>
      alcanza(rol, entrada.permiso, 'ver') &&
      !moduloApagado(entrada.permiso, modulos) &&
      entraFueraDeSuEmpresa(rol, 'proyectos', entrada.permiso),
  );
}

/**
 * A qué empresas entra cada rol (RF-12). Gerencia a todas; quien trabaja en una obra, a
 * Proyectos (y ahí solo a su obra: `alcanzaLaObraDeLaRuta`); el laboratorista, a Geolab;
 * el Encargado de OCC, a OCC (spec 034, RF-14); la Auxiliar Administrativa, a Elemental (035, 040).
 */
const EMPRESAS_DEL_ROL: Record<Rol, readonly EmpresaId[]> = {
  admin: IDS_DE_EMPRESA,
  residente: ['proyectos'],
  director_proyectos: ['proyectos'],
  director_obra: ['proyectos'],
  almacenista: ['proyectos'],
  encargado_planta: ['proyectos'],
  laboratorista: ['geolab'],
  encargado_occ: ['occ'],
  auxiliar_administrativa: ['elemental'],
  // Spec 046, RF-2, RF-3, RF-87: a las obras, a GeoLab y a OCC entra por sus requisiciones
  // (`FUERA_DE_SU_EMPRESA`); OCC, desde el cambio del 17-nov.
  administradora_elemental: ['elemental', 'geolab', 'proyectos', 'occ'],
  operador: [],
};

export function alcanzaLaEmpresa(rol: Rol, empresa: EmpresaId): boolean {
  return EMPRESAS_DEL_ROL[rol].includes(empresa);
}

/**
 * ¿Puede abrir esta obra de Proyectos? (RF-12). Gerencia, cualquiera; los demás, solo la
 * suya. La API lo vuelve a comprobar con `alcance.ts`: esto decide qué se pinta.
 *
 * Spec 041: el Director de Proyectos abre cualquiera, como la gerencia (RF-5), y el Director
 * de Obra cualquiera de **las suyas**, no solo la que tiene en uso (RF-19). Por eso se mira
 * `obras`, la lista de asignadas, y no `obraId`. `obras` es opcional mientras haya quien
 * llame sin ella (la sesión la lleva desde la T6 de la 041; el panel, desde la T12): sin ella
 * vale la obra única, que es lo que había antes.
 */
export function alcanzaLaObraDeLaRuta(
  persona: { rol: Rol; obraId: string | null; obras?: readonly string[] },
  obraId: string,
): boolean {
  if (!alcanzaLaEmpresa(persona.rol, 'proyectos')) return false;
  if (rolVeTodasLasObras(persona.rol)) return true;
  const suyas = persona.obras ?? (persona.obraId ? [persona.obraId] : []);
  return suyas.includes(obraId);
}

/** Lo que se le dice a quien abre una empresa o una obra que no es suya (RF-12). */
export const SIN_ACCESO = 'No tienes acceso a esta sección';

/**
 * La empresa de una persona (RF-45, RF-46): la que se le eligió o, si no tiene, la de su
 * rol. Se calcula al leer y no se rellena en la base, porque las personas que crea
 * WhatsApp (spec 026) nacen sin ella.
 */
const EMPRESA_DEL_ROL: Record<Rol, EmpresaId> = {
  admin: 'elemental',
  operador: 'occ',
  laboratorista: 'geolab',
  encargado_occ: 'occ',
  auxiliar_administrativa: 'elemental',
  residente: 'proyectos',
  director_proyectos: 'proyectos',
  director_obra: 'proyectos',
  almacenista: 'proyectos',
  encargado_planta: 'proyectos',
  administradora_elemental: 'elemental',
};

export function empresaDeLaPersona(empresa: string | null | undefined, rol: Rol): EmpresaId {
  return esEmpresa(empresa) ? empresa : EMPRESA_DEL_ROL[rol];
}

/**
 * Los accesos que son de una empresa y no llevan obra, porque ven lo de todas: el
 * Encargado de OCC (spec 034, RF-13, RF-14) y la Auxiliar Administrativa, de
 * Elemental (spec 035, RF-8; spec 040).
 */
const ACCESOS_SIN_OBRA: Partial<Record<Rol, { empresa: EmpresaId; deEmpresa: string; quien: string; porque: string }>> = {
  encargado_occ: { empresa: 'occ', deEmpresa: 'OCC', quien: 'El Encargado de OCC', porque: 'en OCC ve las de todas' },
  auxiliar_administrativa: {
    empresa: 'elemental',
    deEmpresa: 'Elemental',
    quien: 'La Auxiliar Administrativa',
    porque: 'en Elemental lleva lo administrativo de todas',
  },
  // Spec 046, RF-57: de Elemental y sin obra, como la Auxiliar.
  administradora_elemental: {
    empresa: 'elemental',
    deEmpresa: 'Elemental',
    quien: 'La Administradora de Elemental',
    porque: 'aprueba las requisiciones de todas',
  },
  // Spec 041, RF-5 y RF-16: responde por todas las obras de Proyectos sin estar en ninguna.
  director_proyectos: {
    empresa: 'proyectos',
    deEmpresa: 'Proyectos',
    quien: 'El Director de Proyectos',
    porque: 've todas las obras',
  },
};

/** La empresa que le toca a un acceso sin obra, o `null` si el rol no es uno de ellos. */
export function empresaDelAccesoSinObra(rol: Rol): EmpresaId | null {
  return ACCESOS_SIN_OBRA[rol]?.empresa ?? null;
}

/**
 * Por qué no puede quedar así un acceso sin obra (`ACCESOS_SIN_OBRA`), o `null`: es de su
 * empresa y no lleva obra. Se mira la persona **como quedaría** —el alta, o lo que ya tenía
 * más los cambios—. Para los demás roles, nada.
 */
export function reparoDelAccesoSinObra(persona: {
  rol: Rol;
  obraId: string | null;
  empresa: string | null;
}): { campo: 'obraId' | 'empresa'; mensaje: string } | null {
  const acceso = ACCESOS_SIN_OBRA[persona.rol];
  if (!acceso) return null;
  if (persona.obraId) return { campo: 'obraId', mensaje: `${acceso.quien} no lleva obra: ${acceso.porque}.` };
  if (persona.empresa && persona.empresa !== acceso.empresa) {
    return { campo: 'empresa', mensaje: `${acceso.quien} es de ${acceso.deEmpresa}.` };
  }
  return null;
}

/**
 * Por qué no puede quedar con esas obras, o `null` (spec 041, RF-16, RF-18, RF-32).
 *
 * Es la regla de **cuántas** obras lleva cada cargo de obra, aparte de `reparoDelAccesoSinObra`
 * porque aquí el Director de Obra lleva una lista: el Director de Obra, una o varias; el
 * Residente, exactamente una; el Director de Proyectos, ninguna, y su mensaje es el de los
 * accesos sin obra, para que las dos reglas digan lo mismo. Los demás accesos no se miran aquí.
 * Se evalúa la persona **como quedaría**, en el alta y en la corrección.
 */
export function reparoDeObrasDelAcceso(
  rol: Rol,
  obras: readonly string[],
): { campo: 'obras'; mensaje: string } | null {
  if (rol === 'director_obra' && obras.length === 0) {
    return { campo: 'obras', mensaje: 'El Director de Obra necesita al menos una obra: escoja una.' };
  }
  if (rol === 'residente' && obras.length === 0) {
    return { campo: 'obras', mensaje: 'El Residente necesita su obra: escoja una.' };
  }
  if (rol === 'residente' && obras.length > 1) {
    return { campo: 'obras', mensaje: 'El Residente está en una sola obra.' };
  }
  const sinObra = rol === 'director_proyectos' ? ACCESOS_SIN_OBRA[rol] : undefined;
  if (sinObra && obras.length > 0) {
    return { campo: 'obras', mensaje: `${sinObra.quien} no lleva obra: ${sinObra.porque}.` };
  }
  return null;
}

/* ── Rutas ─────────────────────────────────────────────────────────────── */

/** `/panel/<empresa>/<pagina>`, o la portada de la empresa sin página. */
export function rutaDeEmpresa(empresa: EmpresaId, pagina?: string): string {
  return pagina ? `/panel/${empresa}/${pagina}` : `/panel/${empresa}`;
}

/** `/panel/proyectos/<obra>/<pagina>`, o la portada de la obra sin página. */
export function rutaDeObra(obraId: string, pagina?: string): string {
  const base = `/panel/proyectos/${encodeURIComponent(obraId)}`;
  return pagina ? `${base}/${pagina}` : base;
}

/** La lista de obras de Proyectos; con `ir`, la página a la que se va al elegir una. */
export function rutaDeProyectos(ir?: string): string {
  return ir ? `/panel/proyectos?ir=${encodeURIComponent(ir)}` : '/panel/proyectos';
}

/**
 * A dónde entra cada rol al iniciar sesión (RF-6 a RF-9).
 *
 * `obras` son las obras de la persona: una o ninguna para casi todos (`usuarios.obra_id`),
 * y una o varias para el Director de Obra desde la spec 041 (RF-24, RF-25). Con varias se le
 * muestra la lista (RF-7), y sin ninguna también: allí se le dice «No tienes obras asignadas;
 * pide acceso a gerencia». `null` es que no entra al panel (el operador).
 */
export function destinoAlEntrar(persona: { rol: Rol; obras: readonly string[] }): string | null {
  const unaObra = persona.obras.length === 1 ? persona.obras[0] : null;
  // Spec 050, RF-84, RF-89, RF-90 (D9, D12): todos entran al Asistente de donde trabajan, también
  // los cargos que hasta entonces entraban directo a su módulo (008, 034, 035, 046). Su módulo
  // queda a un toque, en el menú.
  switch (persona.rol) {
    case 'admin':
      // RF-88 (D11): la gerencia sigue escogiendo la empresa en las tarjetas.
      return '/panel';
    case 'laboratorista':
      return rutaDeEmpresa('geolab', 'asistente');
    case 'encargado_occ':
      // Spec 034, RF-14: sin tarjetas; su lugar es OCC.
      return rutaDeEmpresa('occ', 'asistente');
    case 'auxiliar_administrativa':
    case 'administradora_elemental':
      // Spec 035, RF-9 y 046, RF-47: sin tarjetas; su lugar es Elemental.
      return rutaDeEmpresa('elemental', 'asistente');
    case 'director_proyectos':
      // Spec 041, RF-5: ve todas las obras; entra a la lista, como la gerencia a Proyectos.
      return rutaDeProyectos();
    case 'residente':
    case 'director_obra':
    case 'almacenista':
    case 'encargado_planta':
      // Con una sola obra, a su Asistente; con varias o ninguna, a la lista (041/RF-24).
      return unaObra ? rutaDeObra(unaObra, 'asistente') : rutaDeProyectos();
    case 'operador':
      return null;
  }
}

/**
 * Recursos Humanos de un lugar al que la persona entra: su empresa, si el menú se la da
 * (el Encargado en OCC, el laboratorista en Geolab), o su obra (el residente). `null` si no
 * la ve en ninguno.
 */
function recursosHumanosDe(persona: { rol: Rol; obraId: string | null }): string | null {
  for (const empresa of EMPRESAS_DEL_ROL[persona.rol]) {
    if (empresa !== 'proyectos' && menuDeEmpresa(empresa, persona.rol).some((e) => e.pagina === 'recursos-humanos')) {
      return rutaDeEmpresa(empresa, 'recursos-humanos');
    }
  }
  const enObra = persona.obraId && alcanzaLaEmpresa(persona.rol, 'proyectos');
  if (enObra && menuDeObra(persona.rol, TODOS_LOS_MODULOS).some((e) => e.pagina === 'recursos-humanos')) {
    return rutaDeObra(persona.obraId as string, 'recursos-humanos');
  }
  return null;
}

/**
 * Dónde quedó cada pantalla de antes (RF-47). `obra` es que vive dentro de una obra de
 * Proyectos; si no, la empresa y la página. Las que dependen del rol se resuelven en
 * `rutaNueva`.
 */
const PANTALLAS_DE_ANTES: Record<
  string,
  { obra: string } | { empresa: EmpresaId; pagina: string; pestana?: string }
> = {
  // Las dos, en Recursos Humanos de Elemental (cambio del 2026-10-27).
  obras: { empresa: 'elemental', pagina: 'recursos-humanos', pestana: 'obras' },
  // Spec 035: Recursos Humanos abre en «Personal»; Personas de antes, en su pestaña.
  personas: { empresa: 'elemental', pagina: 'recursos-humanos', pestana: 'personas' },
  vehiculos: { empresa: 'occ', pagina: 'vehiculos' },
  // Gerencia, a OCC (todas las obras); los demás, a su obra (ver `rutaNueva`).
  asignaciones: { obra: 'asignaciones' },
  preoperacionales: { obra: 'preoperacionales' },
  bitacoras: { obra: 'bitacoras' },
  almacen: { obra: 'almacen' },
  cantera: { obra: 'cantera' },
  whatsapp: { obra: 'whatsapp' },
  reportes: { obra: 'reportes' },
  contrato: { obra: 'contrato' },
  // En la obra se llama Calidad (cambio del 2026-10-27).
  laboratorio: { obra: 'calidad' },
  asistente: { obra: 'asistente' },
};

/** Los nombres con que las pantallas de antes llevaban la obra en la dirección. */
const PARAMETROS_DE_OBRA = ['obraId', 'obra'];

/**
 * La dirección nueva de una dirección del panel de antes del cambio (RF-47), con sus
 * demás parámetros. `null` si no es una de antes: la portada, las rutas nuevas y el
 * ensayo de laboratorio (`/panel/laboratorio/<id>`), que siguen igual.
 *
 * Lo de una obra va a esa obra: la que diga la dirección si es gerencia, o la suya si
 * no (otra no la puede ver). Gerencia sin obra en la dirección va a la lista de obras,
 * que la lleva a esa pantalla al elegir una. Laboratorio y Asistente, sin obra, van a
 * la empresa de quien los abre: Geolab para el laboratorista; Geolab o Elemental para
 * gerencia.
 */
export function rutaNueva(
  direccion: string,
  persona: { rol: Rol; obraId: string | null; obras?: readonly string[] },
): string | null {
  const [camino, consulta = ''] = direccion.split('?');
  const partes = camino.replace(/\/+$/, '').split('/');
  // '', 'panel', '<pantalla>' y nada más: el ensayo (`/panel/laboratorio/<id>`) sigue igual.
  if (partes.length !== 3 || partes[0] !== '' || partes[1] !== 'panel') return null;
  const destino = PANTALLAS_DE_ANTES[partes[2]];
  if (!destino) return null;

  const parametros = new URLSearchParams(consulta);
  const pedida = PARAMETROS_DE_OBRA.map((p) => parametros.get(p)).find((v) => v) ?? null;
  for (const p of PARAMETROS_DE_OBRA) parametros.delete(p);
  const conParametros = (ruta: string) => {
    const resto = parametros.toString();
    if (!resto) return ruta;
    return `${ruta}${ruta.includes('?') ? '&' : '?'}${resto}`;
  };

  if ('empresa' in destino) {
    if (alcanzaLaEmpresa(persona.rol, destino.empresa)) {
      if (destino.pestana) parametros.set('pestana', destino.pestana);
      return conParametros(rutaDeEmpresa(destino.empresa, destino.pagina));
    }
    // Quien no entra a esa empresa (visto en la demo de la T22: Personas de antes llevaba a
    // la residente a Recursos Humanos de Elemental): la misma pantalla en un lugar suyo, y
    // si no la tiene en ninguno, su Inicio.
    const propia = recursosHumanosDe(persona);
    // Obras de antes (la pestaña Obras) no tiene equivalente fuera de Elemental.
    if (destino.pagina === 'recursos-humanos' && destino.pestana !== 'obras' && propia) return conParametros(propia);
    return destinoAlEntrar({ rol: persona.rol, obras: persona.obraId ? [persona.obraId] : [] }) ?? '/panel';
  }

  const pagina = destino.obra;
  if (persona.rol === 'laboratorista' && (pagina === 'calidad' || pagina === 'asistente')) {
    return conParametros(rutaDeEmpresa('geolab', pagina === 'calidad' ? 'laboratorio' : pagina));
  }
  // El Encargado de OCC no entra a las obras: lo de antes que era de una obra lo lleva a
  // OCC, a la misma página si OCC la tiene.
  // La Auxiliar Administrativa tampoco entra a las obras: lo de antes la lleva a su entrada, que
  // desde la spec 050 (RF-90, D12) es el Asistente de Elemental (antes, Requisiciones: 040; 046, RF-92).
  if (persona.rol === 'auxiliar_administrativa') {
    return conParametros(rutaDeEmpresa('elemental', 'asistente'));
  }
  if (persona.rol === 'encargado_occ') {
    const enOcc = pagina === 'preoperacionales' || pagina === 'asignaciones';
    return conParametros(rutaDeEmpresa('occ', enOcc ? pagina : undefined));
  }
  if (persona.rol === 'admin') {
    if (pedida) return conParametros(rutaDeObra(pedida, pagina));
    if (pagina === 'preoperacionales' || pagina === 'asignaciones') return conParametros(rutaDeEmpresa('occ', pagina));
    if (pagina === 'calidad') return conParametros(rutaDeEmpresa('geolab', 'laboratorio'));
    if (pagina === 'asistente') return conParametros(rutaDeEmpresa('elemental', 'asistente'));
    return conParametros(rutaDeProyectos(pagina));
  }
  // Spec 041: el Director de Proyectos va a la obra del enlace, como la gerencia, y sin ella a la
  // lista, que lo lleva a esa página al escoger (RF-5). Los demás, a la del enlace solo si es
  // suya —el Director de Obra tiene varias (RF-19)—; con una sola, a esa; con varias, a la
  // lista de las suyas (RF-24). Una ajena se ignora, como al pedirla por la dirección (RF-20).
  if (persona.rol === 'director_proyectos') {
    return conParametros(pedida ? rutaDeObra(pedida, pagina) : rutaDeProyectos(pagina));
  }
  const suyas = persona.obras ?? (persona.obraId ? [persona.obraId] : []);
  if (pedida && suyas.includes(pedida)) return conParametros(rutaDeObra(pedida, pagina));
  if (suyas.length === 1) return conParametros(rutaDeObra(suyas[0], pagina));
  return conParametros(suyas.length > 1 ? rutaDeProyectos(pagina) : rutaDeProyectos());
}

/* ── Reportes de WhatsApp por empresa ──────────────────────────────────── */

/**
 * Qué reportes de WhatsApp ve cada empresa (RF-23, decisión del usuario del
 * 2026-10-27): OCC, los de vehículos y maquinaria y los de suministro o cantera, que son
 * los viajes de sus volquetas. `null` es «todos»: dentro de una obra se ven todos los de
 * esa obra (RF-24).
 */
export function categoriasDeWhatsappDe(empresa: EmpresaId | null): readonly CategoriaDeWhatsapp[] | null {
  return empresa === 'occ' ? ['vehiculo_maquinaria', 'suministro_cantera'] : null;
}

/* ── Dónde se está ─────────────────────────────────────────────────────── */

/**
 * En qué empresa, obra y página está una dirección del panel (RF-10, RF-19). El menú y
 * las pantallas lo leen de la dirección y no de un estado aparte: un enlace copiado o
 * recargado abre lo mismo. `null` es fuera de una empresa (la portada de tarjetas y las
 * direcciones de antes).
 */
export type LugarDelPanel =
  | { tipo: 'empresa'; empresa: Exclude<EmpresaId, 'proyectos'>; pagina: string | null }
  | { tipo: 'proyectos' }
  | { tipo: 'obra'; obraId: string; pagina: string | null };

export function lugarDeLaRuta(ruta: string): LugarDelPanel | null {
  const partes = ruta.split('?')[0].replace(/\/+$/, '').split('/').slice(1);
  if (partes[0] !== 'panel') return null;
  const [, empresa, segundo, tercero] = partes;
  if (empresa === 'proyectos') {
    if (!segundo) return { tipo: 'proyectos' };
    return { tipo: 'obra', obraId: decodeURIComponent(segundo), pagina: tercero ?? null };
  }
  if (empresa === 'elemental' || empresa === 'occ' || empresa === 'geolab') {
    return { tipo: 'empresa', empresa, pagina: segundo ?? null };
  }
  return null;
}

/** La empresa del lugar, para el título de la pestaña y la cabecera del menú (RF-10, RF-48). */
export function empresaDelLugar(lugar: LugarDelPanel | null): EmpresaId | null {
  if (!lugar) return null;
  return lugar.tipo === 'empresa' ? lugar.empresa : 'proyectos';
}

/* ── El menú del lugar y el título de la pestaña ───────────────────────── */

/** Un enlace del menú lateral. `pagina` identifica cuál está activo. */
export interface EnlaceDelMenu {
  clave: string;
  titulo: string;
  ruta: string;
  /** La ruta es de otra aplicación: se abre en una pestaña nueva (RF-49). */
  externa?: true;
  /** La sección del menú (spec 050). Sin ella, el enlace no es de un menú de empresa u obra. */
  seccion?: SeccionDelMenu | null;
}

/**
 * El menú lateral de un lugar del panel (RF-10, RF-11, RF-13 a RF-18, RF-20):
 *  · `navegacion`: «← Empresas» dentro de una empresa, solo para gerencia, que es la que va
 *    y viene entre empresas; y «Cambiar de obra» dentro de una obra, para quien tiene más de
 *    una: la gerencia, el Director de Proyectos y el Director de Obra con varias (041/RF-67).
 *    Lleva a la lista con la página de ahora, para abrir la misma en la otra obra;
 *  · `entradas`: las páginas del menú de la empresa o de la obra; en la portada de
 *    tarjetas, las cuatro empresas.
 * `modulosDeObra` son los de la obra del lugar (spec 017), para esconder los apagados.
 */
export function menuDelLugar(
  lugar: LugarDelPanel | null,
  quien: Rol | { rol: Rol; obraId: string | null; obras?: readonly string[] },
  modulosDeObra: ModulosDeObra = TODOS_LOS_MODULOS,
): { navegacion: EnlaceDelMenu[]; entradas: EnlaceDelMenu[] } {
  // Con la persona (y no solo el rol), el menú de un lugar al que no entra sale vacío: la
  // página dice «Sin acceso» (RF-12) y el menú no ofrece entradas que llevan a otro igual
  // (visto en la demo de la T22).
  const rol = typeof quien === 'string' ? quien : quien.rol;
  const persona = typeof quien === 'string' ? null : quien;
  const gerencia = rol === 'admin';
  const aEmpresas: EnlaceDelMenu = { clave: 'empresas', titulo: '← Empresas', ruta: '/panel' };
  if (!lugar) {
    return {
      navegacion: [],
      entradas: gerencia ? EMPRESAS.map((e) => ({ clave: e.id, titulo: e.nombre, ruta: rutaDeEmpresa(e.id) })) : [],
    };
  }
  if (lugar.tipo === 'empresa') {
    const entra = !persona || alcanzaLaEmpresa(rol, lugar.empresa);
    return {
      navegacion: gerencia ? [aEmpresas] : [],
      entradas: (entra ? menuDeEmpresa(lugar.empresa, rol) : []).map((m) =>
        m.externa
          ? { clave: m.pagina, titulo: m.titulo, ruta: m.externa, externa: true as const, seccion: m.seccion }
          : { clave: m.pagina, titulo: m.titulo, ruta: rutaDeEmpresa(lugar.empresa, m.pagina), seccion: m.seccion },
      ),
    };
  }
  if (lugar.tipo === 'proyectos') return { navegacion: gerencia ? [aEmpresas] : [], entradas: [] };
  const cambiaDeObra = gerencia || rol === 'director_proyectos' || (persona?.obras?.length ?? 0) > 1;
  const cambiarDeObra: EnlaceDelMenu = {
    clave: 'cambiar-obra',
    titulo: 'Cambiar de obra',
    ruta: rutaDeProyectos(lugar.pagina ?? undefined),
  };
  return {
    navegacion: [...(gerencia ? [aEmpresas] : []), ...(cambiaDeObra ? [cambiarDeObra] : [])],
    entradas: (!persona || alcanzaLaObraDeLaRuta(persona, lugar.obraId) ? menuDeObra(rol, modulosDeObra) : []).map((m) => ({
      clave: m.pagina,
      titulo: m.titulo,
      ruta: rutaDeObra(lugar.obraId, m.pagina),
      seccion: m.seccion,
    })),
  };
}

/**
 * La portada de un menú (spec 050, RF-84, RF-85): el Asistente; si no lo tiene, la primera
 * entrada de su primera sección que sea del panel —Licitaciones abre otra aplicación y no puede
 * ser la portada—. `null` si no queda ninguna: la pantalla dice «Sin acceso».
 */
export function portadaDelMenu(menu: {
  asistente: EnlaceDelMenu | null;
  secciones: readonly SeccionConEnlaces[];
}): string | null {
  if (menu.asistente) return menu.asistente.ruta;
  for (const seccion of menu.secciones) {
    const primera = seccion.enlaces.find((enlace) => !enlace.externa);
    if (primera) return primera.ruta;
  }
  return null;
}

/**
 * La portada de una empresa o de una obra (spec 050, RF-84, RF-85, RF-87): la página que se abre al
 * entrar a `/panel/<empresa>` o a `/panel/proyectos/<obra>`. Sale del mismo menú que se ve, así que
 * nunca lleva a una página que el menú no ofrece. Fuera de una empresa u obra no hay portada.
 */
export function portadaDelLugar(
  lugar: LugarDelPanel | null,
  quien: Rol | { rol: Rol; obraId: string | null; obras?: readonly string[] },
  modulosDeObra: ModulosDeObra = TODOS_LOS_MODULOS,
): string | null {
  if (!lugar || lugar.tipo === 'proyectos') return null;
  return portadaDelMenu(menuPorSecciones(lugar, quien, modulosDeObra));
}

/** Una sección del menú lateral, con su título y sus enlaces (spec 050, RF-1). */
export interface SeccionConEnlaces {
  titulo: SeccionDelMenu;
  enlaces: EnlaceDelMenu[];
}

/**
 * El menú de un lugar por secciones (spec 050, RF-1 a RF-10): el Asistente aparte, para ir
 * primero y sin título (RF-8), y luego las secciones en su orden fijo, cada una con lo que
 * este cargo ve. Parte de `menuDelLugar`, así que el permiso, los módulos apagados y la regla
 * de la Administradora fuera de Elemental se deciden en un solo sitio, y una sección que se
 * queda sin entradas no aparece (RF-9, RF-10). Fuera de una empresa u obra (las tarjetas de
 * la gerencia) no hay secciones: esos enlaces siguen en `entradas`.
 */
export function menuPorSecciones(
  lugar: LugarDelPanel | null,
  quien: Rol | { rol: Rol; obraId: string | null; obras?: readonly string[] },
  modulosDeObra: ModulosDeObra = TODOS_LOS_MODULOS,
): { navegacion: EnlaceDelMenu[]; asistente: EnlaceDelMenu | null; secciones: SeccionConEnlaces[] } {
  const { navegacion, entradas } = menuDelLugar(lugar, quien, modulosDeObra);
  const secciones: SeccionConEnlaces[] = [];
  for (const enlace of entradas) {
    if (!enlace.seccion) continue;
    const ultima = secciones[secciones.length - 1];
    if (ultima?.titulo === enlace.seccion) ultima.enlaces.push(enlace);
    else secciones.push({ titulo: enlace.seccion, enlaces: [enlace] });
  }
  return {
    navegacion,
    asistente: entradas.find((enlace) => enlace.clave === 'asistente') ?? null,
    secciones,
  };
}

/**
 * Las páginas que cambiaron de nombre o de lugar con los menús definitivos (RF-52,
 * cambio del 2026-10-27), con la ruta a la que se va ahora; `null` si la página sigue
 * igual. La información de la empresa, la financiera y el consolidado se quitaron: lo
 * financiero vive en Tesorería de Elemental.
 */
export function rutaRenombrada(lugar: LugarDelPanel): string | null {
  if (lugar.tipo === 'proyectos' || lugar.pagina === null) return null;
  const tesoreria = rutaDeEmpresa('elemental', 'tesoreria');
  if (lugar.tipo === 'empresa') {
    const { empresa, pagina } = lugar;
    if (pagina === 'empresa' || pagina === 'finanzas' || pagina === 'consolidado') return tesoreria;
    if (pagina === 'personas') return `${rutaDeEmpresa('elemental', 'recursos-humanos')}?pestana=personas`;
    if (pagina === 'obras') return `${rutaDeEmpresa('elemental', 'recursos-humanos')}?pestana=obras`;
    if (empresa === 'occ' && pagina === 'maquinaria') return rutaDeEmpresa('occ', 'bitacora');
    // Spec 046, RF-86: en GeoLab y en OCC las solicitudes pasaron a Requisiciones.
    if ((empresa === 'geolab' || empresa === 'occ') && (pagina === 'solicitudes-compra' || pagina === 'solicitudes-pago')) {
      return rutaDeEmpresa(empresa, 'requisiciones');
    }
    // RF-90: Compras de Elemental se juntó con Requisiciones.
    if (empresa === 'elemental' && pagina === 'compras') return rutaDeEmpresa('elemental', 'requisiciones');
    return null;
  }
  if (lugar.pagina === 'obra' || lugar.pagina === 'finanzas') return tesoreria;
  if (lugar.pagina === 'laboratorio') return rutaDeObra(lugar.obraId, 'calidad');
  if (lugar.pagina === 'personas') return rutaDeObra(lugar.obraId, 'recursos-humanos');
  // Spec 046, RF-1: en las obras las solicitudes pasaron a Requisiciones.
  if (lugar.pagina === 'solicitudes-compra' || lugar.pagina === 'solicitudes-pago') return rutaDeObra(lugar.obraId, 'requisiciones');
  return null;
}

/**
 * `rutaRenombrada`, para quien entra (RF-52): si la página nueva es de una empresa a la que
 * su rol no entra —Tesorería o Recursos Humanos de Elemental para un residente—, al Inicio
 * de su rol y no a un «Sin acceso». Gerencia llega siempre a la nueva.
 */
export function rutaRenombradaPara(
  lugar: LugarDelPanel,
  persona: { rol: Rol; obraId: string | null },
): string | null {
  const nueva = rutaRenombrada(lugar);
  if (!nueva) return null;
  const destino = lugarDeLaRuta(nueva.split('?')[0]);
  const entra =
    destino?.tipo !== 'empresa' ||
    (alcanzaLaEmpresa(persona.rol, destino.empresa) &&
      (destino.pagina === null || menuDeEmpresa(destino.empresa, persona.rol).some((e) => e.pagina === destino.pagina)));
  if (entra) return nueva;
  return destinoAlEntrar({ rol: persona.rol, obras: persona.obraId ? [persona.obraId] : [] }) ?? '/panel';
}

/**
 * El título de la pestaña dentro de una empresa (RF-48): «<Módulo> · <Empresa>». `null`
 * fuera de una empresa, donde vale el título de siempre.
 */
export function tituloDelLugar(lugar: LugarDelPanel | null): string | null {
  if (!lugar) return null;
  if (lugar.tipo === 'proyectos') return 'Proyectos';
  if (lugar.tipo === 'empresa') {
    const nombre = nombreDeEmpresa(lugar.empresa);
    const pagina = MENUS[lugar.empresa].find((m) => m.pagina === lugar.pagina);
    return pagina ? `${pagina.titulo} · ${nombre}` : nombre;
  }
  const pagina = MENU_DE_OBRA.find((m) => m.pagina === lugar.pagina);
  // Spec 050, RF-86: sin el Resumen del día, la portada de la obra no tiene título propio; se va
  // al Asistente y ese ya trae el suyo.
  return pagina ? `${pagina.titulo} · Proyectos` : 'Proyectos';
}

/** Un paso de la ruta de arriba de una pantalla (spec 050, RF-27). Sin `ruta`, es donde se está. */
export interface Miga {
  titulo: string;
  ruta: string | null;
}

/**
 * La ruta de arriba de una pantalla (spec 050, RF-27, RF-28): empresa u obra › módulo › registro.
 * Todo paso lleva a su pantalla menos el último, que es donde se está (D4). El primero lleva a la
 * portada del lugar, que desde la 050 es su Asistente.
 *
 * `nombres.obra` es el nombre de la obra, que la regla no conoce: lo trae quien la pinta. Mientras
 * llega, «Obra», para que la ruta no se quede sin su primer paso. Una página que no está en el menú
 * (una dirección vieja) no inventa un paso con un nombre que nadie le dio.
 */
export function migasDelLugar(
  lugar: LugarDelPanel | null,
  nombres: { obra?: string | null },
  registro?: string,
): Miga[] {
  if (!lugar || lugar.tipo === 'proyectos') return [];
  const raiz =
    lugar.tipo === 'empresa'
      ? { titulo: nombreDeEmpresa(lugar.empresa), ruta: rutaDeEmpresa(lugar.empresa) }
      : { titulo: nombres.obra || 'Obra', ruta: rutaDeObra(lugar.obraId) };
  const menu = lugar.tipo === 'empresa' ? MENUS[lugar.empresa] : MENU_DE_OBRA;
  const pagina = lugar.pagina ? menu.find((m) => m.pagina === lugar.pagina && !m.externa) : undefined;
  const pasos: Miga[] = [raiz];
  if (pagina) {
    pasos.push({
      titulo: pagina.titulo,
      ruta: lugar.tipo === 'empresa' ? rutaDeEmpresa(lugar.empresa, pagina.pagina) : rutaDeObra(lugar.obraId, pagina.pagina),
    });
    if (registro) pasos.push({ titulo: registro, ruta: null });
  }
  // El último paso es donde se está: sin enlace.
  return pasos.map((paso, i) => (i === pasos.length - 1 ? { ...paso, ruta: null } : paso));
}

/**
 * La cabecera del bloque de páginas del menú (spec 049, RF-21 a RF-26, RF-44): la marca de
 * la empresa donde se está y un título.
 *
 * - En la portada de las empresas (Gerencia), «Empresas» y sin marca (RF-26).
 * - Dentro de Elemental, OCC o Geolab, su marca y sin título: el logo, o el nombre como
 *   logotipo si aún no hay logo, ya dice cuál es (RF-21, RF-22).
 * - En la lista de obras, el ícono de Proyectos y «Proyectos» (RF-44).
 * - Dentro de una obra, el ícono de Proyectos y el nombre de la obra (RF-23, RF-24); mientras
 *   ese nombre llega, «…».
 */
export function cabeceraDelMenu(
  lugar: LugarDelPanel | null,
  nombreDeObra: string | null,
): { marca: EmpresaId | null; titulo: string | null } {
  if (!lugar) return { marca: null, titulo: 'Empresas' };
  if (lugar.tipo === 'empresa') return { marca: lugar.empresa, titulo: null };
  if (lugar.tipo === 'proyectos') return { marca: 'proyectos', titulo: nombreDeEmpresa('proyectos') };
  return { marca: 'proyectos', titulo: nombreDeObra ?? '…' };
}

/* ── Lo que muestra cada empresa en pantallas compartidas ──────────────── */

/**
 * Las pestañas de la Bitácora de cada empresa (spec 038, RF-22, RF-27). OCC: su bitácora
 * diaria, armada desde su grupo, y «En las obras», la sección Maquinaria de las bitácoras
 * de las obras, para compararlas (H4, D3). Geolab, una sola vista: el laboratorio de las
 * obras, hasta que tenga grupo y bitácora propios (D6). Quién entra lo decide el menú,
 * con los permisos de siempre (RF-29).
 */
export function pestanasDeBitacora(
  empresa: EmpresaId,
): readonly { clave: 'propia' | 'obras'; titulo: string }[] {
  if (empresa === 'occ') {
    return [
      { clave: 'propia', titulo: 'Bitácora de OCC' },
      { clave: 'obras', titulo: 'En las obras' },
    ];
  }
  return [];
}

/**
 * Las pestañas de Reportes en cada empresa (RF-25, RF-27; decisión del usuario del
 * 2026-10-27: las mismas pestañas de siempre, con el selector de obra). OCC, las de los
 * equipos; Geolab, la de los ensayos. `null` es «todas»: dentro de una obra.
 */
export function pestanasDeReportes(
  empresa: EmpresaId | null,
): readonly ('maquinas' | 'mantenimiento' | 'bitacora_occ' | 'calidad')[] | null {
  // Spec 060, RF-35: la bitácora propia de OCC, que no es de ninguna obra.
  if (empresa === 'occ') return ['maquinas', 'mantenimiento', 'bitacora_occ'];
  if (empresa === 'geolab') return ['calidad'];
  return null;
}
