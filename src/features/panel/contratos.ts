/**
 * Lo que el panel puede pedirle al servidor, escrito una sola vez.
 *
 * Cada alta y cada edición tiene aquí su esquema de Zod, y de él salen a la vez
 * la validación del endpoint y el tipo que usa el formulario. Escribir las dos
 * mitades por separado es la manera clásica de que un campo obligatorio deje de
 * serlo en un lado y no en el otro, y de que el error se descubra cuando ya hay
 * datos malos guardados.
 *
 * **El servidor valida igual.** Que el formulario compruebe lo mismo es
 * comodidad para quien escribe, no una defensa: el endpoint no confía en el
 * navegador y vuelve a pasar todo por estos esquemas.
 *
 * Módulo puro —solo Zod— para que lo importen las dos mitades sin arrastrar nada
 * de una a la otra.
 */
import {
  imputacionPedida,
  proveedorDelRenglon,
  valorEstimadoDelRenglon,
  type PlanificacionDelRenglon,
  type RequisicionEnElDetalle,
} from '@/features/panel/requisiciones';
import { z } from 'zod';

import type { PestanaDeReporte, ReporteDe } from '@/features/reportes/servidor/reportes';
import type { CatalogoDeActividades } from '@/shared/rules/actividades-de-obra';
import type { EstadoDelCorreo } from '@/shared/rules/correo';
import type { EstadoDeSolicitud, PasoDeSolicitud } from '@/shared/rules/compras';
import type { EstadoDePago, PasoDePago } from '@/shared/rules/pagos';
import type { FilaEnTesoreria, ResumenDeAprobadas } from '@/shared/rules/tesoreria';
import { cambiaDeClaseAlCorregir, NO_CAMBIA_DE_CLASE } from '@/shared/rules/requisiciones';
import type { ValoresDelCorte } from '@/shared/rules/cortes';
import type { AvisoDeVencimiento } from '@/shared/rules/documentos';
import type { AvisoDePersona, DatosDeLaFicha, ResumenDelPersonal } from '@/shared/rules/ficha';
import type { EmpresaId } from '@/shared/rules/empresas';
import type { OrigenDeCarpeta } from '@/shared/rules/drive';
import {
  CAMBIOS_DE_ESTADO,
  ESTADOS_DE_EQUIPO,
  TIPOS_DE_TRABAJO,
  type ActividadDeMantenimiento,
  type EstadoDelDiaDeEmpresa,
  type EstadoDelEquipo,
  type ListaReemplazada,
  type PendienteDelDia,
  type TrabajoDeMantenimiento,
} from '@/shared/rules/bitacora-occ';
import type { RenglonDelDiaSinConfirmar } from '@/shared/rules/por-confirmar';
import type { AccionDeLaVista, DecisionDePersona, SegundoDelDia } from '@/shared/rules/segundo-reporte';
import type { RenglonSinConfirmar } from '@/shared/rules/reportes-sin-confirmar';
import type { TipoDeDocumento } from '@/shared/rules/almacen-importacion';
import type { EnsayoDeObra } from '@/shared/rules/ensayos-de-obra';
import { CLASES_CON_INTERVALO, CLASES_DE_MANTENIMIENTO } from '@/shared/rules/mantenimiento';
import {
  BASES_DE_IMPUESTO,
  IDS_CLASE_DE_DOCUMENTO,
  TIPOS_DE_CONTRATO,
  type ClaseDeDocumento,
  type TipoDeContrato,
} from '@/shared/rules/contrato';
import { AMPAROS, type Amparo } from '@/shared/rules/polizas';
import { normalizarPlaca } from '@/shared/rules/vehiculos';
import type {
  EstadoDePresupuesto,
  EstructuraDePresupuesto,
  ResumenDelPresupuesto,
} from '@/shared/rules/presupuesto';
import type { LecturaAnterior, Periodo } from '@/shared/rules/jornada';
import type { TipoDePeriodo } from '@/shared/rules/periodos';
import { IDS_UNIDAD, type UnidadAlmacen } from '@/shared/catalogos/almacen';
import { IDS_CARGO, type Cargo } from '@/shared/catalogos/cargos';
import type { FranjaGranulometrica } from '@/shared/catalogos/franjas-granulometricas';
import { SERIE_DE_TAMICES, type IdTamiz } from '@/shared/catalogos/tamices';
import {
  aCentesimas,
  MENSAJES_DE_MOVIMIENTO,
  type TipoMovimiento,
} from '@/shared/rules/almacen';
import {
  faltasDelDestino,
  MENSAJES_DE_VIAJE,
  OPCIONES_DE_PR,
  valeLimpio,
  type CanteraDelParte,
} from '@/shared/rules/cantera';
import {
  CLAVE_OTRA_ACTIVIDAD,
  IDS_UNIDAD_DE_ACTIVIDAD,
  type UnidadDeActividad,
} from '@/shared/catalogos/presupuesto';
import {
  faltaObservacionDelEnsayo,
  faltasDeActividad,
  LARGO_DEL_MOTIVO_SIN_REGISTRO,
  MENSAJES_DE_ENSAYO,
  METROS_MAXIMOS_DEL_ENSAYO,
  type SeccionesSinRegistro,
} from '@/shared/rules/parte';
import { tieneDecimalesDeLectura } from '@/shared/rules/lecturas';
import { IDS_DE_NOVEDAD, type NovedadDePersonal } from '@/shared/catalogos/bitacora';
import type { OrigenWhatsapp, UbicacionDelEnsayo, ViajeDelParte } from '@/features/bitacoras/tipos';
import type { EventoDelEnsayo, GranulometriaDelParte } from '@/features/laboratorio/tipos';
import type {
  EstadoVisibleEnsayo,
  MasasDelEnsayo,
  ResultadoGranulometria,
  RetenidosDelEnsayo,
} from '@/shared/rules/granulometria';
import {
  HORARIO_PROPUESTO,
  minutosDeHora,
  mensajeDeHorarioDeObra,
  validarHorarioDeObra,
  type HorarioDeObra,
} from '@/shared/rules/horas';
import { ETIQUETA_ROL, ROLES, type ModulosDeObra, type Rol } from '@/shared/rules/permisos';
import {
  TIPOS_DE_REPORTE_DE_EMPRESA,
  TIPOS_DE_REPORTE_DE_OBRA,
  type EstadoDelDia,
  type TipoCreado,
  type TipoDeReporte,
} from '@/shared/rules/whatsapp-automatico';
import {
  CAMINOS_DEL_CONDUCTOR,
  LARGO_MAXIMO_DE_NOMBRE_EN_WHATSAPP,
  limpiarNombresEnWhatsapp,
  MAXIMO_DE_NOMBRES_EN_WHATSAPP,
  type CaminoDelConductor,
  type DestinoDeWhatsapp,
  type EstadoMensajeWhatsapp,
  type ReporteDelDia,
} from '@/shared/rules/whatsapp';

/** Texto opcional de formulario: lo vacío es ausencia, no cadena vacía. */
const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null));

const textoObligatorio = (max: number, campo: string) =>
  z.string().trim().min(1, `Falta ${campo}.`).max(max);

/** Lectura de medidor de un vehículo: no negativa, opcional y con hasta dos decimales (039/RF-16). */
const medidorOpcional = z
  .number()
  .min(0, 'El medidor no puede ser negativo.')
  .refine(tieneDecimalesDeLectura, 'La lectura va con hasta dos decimales.')
  .nullish()
  .transform((v) => v ?? null);

const idOpcional = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v && v.length > 0 ? v : null));

/*
 * Campos de una edición parcial.
 *
 * Se distinguen de los de arriba en una cosa que parece un detalle y no lo es:
 * **ausente y vacío significan cosas distintas.** Un `PATCH` que solo manda el
 * horómetro final no está pidiendo borrar el inicial, y con los ayudantes de
 * arriba —que convierten lo ausente en `null`— eso es exactamente lo que
 * pasaba: guardar un campo vaciaba los demás.
 *
 * Aquí, ausente es `undefined` y el endpoint no toca la columna; `null`
 * explícito sí la vacía.
 */
const medidorParcial = z
  .number()
  .int('El medidor va en números enteros.')
  .min(0, 'El medidor no puede ser negativo.')
  .nullable()
  .optional();

/**
 * Lectura de horómetro u odómetro de la bitácora, parcial como `medidorParcial`, pero
 * con hasta dos decimales (spec 039, RF-16): «4250.32 km», «812.5 h».
 */
const lecturaParcial = z
  .number()
  .min(0, 'La lectura no puede ser negativa.')
  .refine(tieneDecimalesDeLectura, 'La lectura va con hasta dos decimales.')
  .nullable()
  .optional();

const idParcial = z.string().trim().min(1).nullable().optional();

/**
 * Texto de una edición parcial: ausente es `undefined` y no toca la columna;
 * vacío o `null` la vacía.
 *
 * Existe porque `textoOpcional` convierte lo ausente en `null`, y en un `PATCH`
 * eso borra lo que había sin que nadie lo pidiera.
 */
const textoParcial = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null));

/* ------------------------------------------------------------------------ */
/* Obras                                                                     */
/* ------------------------------------------------------------------------ */

const tramo = z.object({ desde: z.string().trim(), hasta: z.string().trim() });

/**
 * El horario de la obra (spec 016). La forma la da zod; si el horario tiene
 * sentido lo decide `validarHorarioDeObra`, la misma regla que usa la pantalla,
 * y su mensaje es el que se devuelve: el contrato no escribe su propio texto.
 */
export const horarioDeObra = z
  .object({ semana: z.array(tramo), sabado: z.array(tramo) })
  .superRefine((horario, contexto) => {
    const error = validarHorarioDeObra(horario);
    if (error) contexto.addIssue({ code: 'custom', message: mensajeDeHorarioDeObra(error), path: [error.dia] });
  });

const camposDeObra = {
  codigo: textoObligatorio(32, 'el código'),
  nombre: textoObligatorio(160, 'el nombre'),
  municipio: textoOpcional(120),
  activa: z.boolean(),
  horario: horarioDeObra,
  /**
   * Qué módulos lleva la obra (spec 017, RF-1). Apagar uno no borra nada: lo
   * registrado se conserva y vuelve al encender (RF-14, RF-15).
   */
  almacenActivo: z.boolean(),
  canteraActivo: z.boolean(),
  /** Laboratorio (spec 018, RF-11). */
  laboratorioActivo: z.boolean(),
};

export const obraNueva = z.object({
  ...camposDeObra,
  activa: camposDeObra.activa.default(true),
  // Registrar sin horario pone el propuesto (RF-3): la pantalla siempre lo manda,
  // pero una llamada directa no deja una obra sin contra qué contar las extras.
  horario: camposDeObra.horario.default(HORARIO_PROPUESTO),
  // Una obra nace con los dos módulos, como las que ya existían (RF-2, RF-3).
  almacenActivo: camposDeObra.almacenActivo.default(true),
  canteraActivo: camposDeObra.canteraActivo.default(true),
  // Y con laboratorio propuesto encendido (spec 018, RF-13). Las obras que ya
  // existían quedaron apagadas por el default de la base (RF-12), que es otra cosa.
  laboratorioActivo: camposDeObra.laboratorioActivo.default(true),
});

/**
 * Escrita a mano y no `obraNueva.partial()`: con los defaults dentro, corregir
 * solo el nombre reponía `activa` y el horario propuesto encima de los reales.
 * Ausente es «no se toca» (ver `AGENTS.md`).
 */
export const obraEditada = z.object(camposDeObra).partial();

export type ObraNueva = z.input<typeof obraNueva>;

export interface ObraFila {
  id: string;
  codigo: string;
  nombre: string;
  municipio: string | null;
  activa: boolean;
  horario: HorarioDeObra;
  almacenActivo: boolean;
  canteraActivo: boolean;
  laboratorioActivo: boolean;
  /** El consorcio, si su contrato lo dice (spec 033, RF-16). Solo en el listado. */
  consorcio?: string | null;
  /** Spec 041, RF-44: los Directores de Obra vigentes. Cero es «Sin Director de Obra». */
  directoresDeObra?: number;
}

/* ------------------------------------------------------------------------ */
/* Personas                                                                  */
/* ------------------------------------------------------------------------ */

/**
 * Los cargos reales de OCC se mapean sobre estos roles: gerencia es `admin`.
 * Almacenista y Encargado de Planta tienen el suyo desde la spec 008, y desde la
 * 041 el residente, el director de obra y el director de proyectos tienen cada uno
 * el suyo (antes los dos primeros eran `supervisor`).
 *
 * La lista vive con la tabla de permisos, no aquí: quien decide qué puede hacer
 * cada rol es quien debe decir cuáles hay.
 */
export { ETIQUETA_ROL, ROLES, type Rol };

/** Una de las cuatro empresas del grupo (spec 033, RF-45). */
const empresaDeLaPersonaZod = z.enum(['elemental', 'occ', 'geolab', 'proyectos'], {
  error: 'Esa empresa no existe.',
});

/**
 * Las obras de un Director de Obra (041/RF-17). Una lista y no una columna: es el único acceso
 * que lleva varias. Los demás siguen con `obraId`. Sin repetidos: la misma obra dos veces sería
 * una fila vigente de más, y el índice parcial la rechazaría con un error que nadie entiende.
 */
const obrasDeLaPersona = z
  .array(z.string().trim().min(1).max(64), { error: 'Las obras van en una lista.' })
  .max(50, 'Son demasiadas obras.')
  .transform((obras) => [...new Set(obras)]);

export const personaNueva = z.object({
  /**
   * Con lo que se identifica al ingresar, en el celular y en la web. Se guarda
   * en minúsculas y sin espacios porque nadie va a recordar si lo escribió con
   * mayúscula, y un usuario duplicado que solo difiere en eso es un ingreso
   * ambiguo.
   */
  usuario: textoObligatorio(40, 'el usuario')
    .toLowerCase()
    .regex(/^[a-z0-9._-]+$/, 'El usuario solo admite letras, números, punto, guion y guion bajo.'),
  nombreCompleto: textoObligatorio(160, 'el nombre completo'),
  documento: textoOpcional(32),
  /** El acceso al sistema. El oficio va en `cargo`, que es otra cosa. */
  rol: z.enum(ROLES, { error: 'Ese nivel de acceso no existe.' }).default('operador'),
  /**
   * El oficio en la obra. Opcional porque las personas registradas antes de la
   * spec 002 no lo tienen, y quedarse sin cargo es un estado real.
   */
  cargo: z
    .enum(IDS_CARGO as [Cargo, ...Cargo[]], { error: 'Ese cargo no existe.' })
    .nullish()
    .transform((v) => v ?? null),
  obraId: idOpcional,
  activo: z.boolean().default(true),
  /**
   * La empresa del grupo (spec 033, RF-45). Sin ella vale la de su rol (RF-46): la
   * pantalla la pide siempre, pero las altas de otros caminos (WhatsApp) no la traen.
   */
  empresa: empresaDeLaPersonaZod.nullish().transform((v) => v ?? null),
  /** Solo para el Director de Obra (041/RF-17). Los demás accesos dicen su obra en `obraId`. */
  obras: obrasDeLaPersona.optional(),
});

/**
 * Corregir una persona: **ausente es «no se toca»**.
 *
 * Escrita a mano y no `personaNueva.partial()`, igual que `obraEditada` y por el
 * mismo defecto (encontrado el 2026-09-22): con los defaults dentro, un `PATCH` que
 * solo mandaba el nombre reponía `rol: 'operador'` y `activo: true` encima de los
 * reales. Corregirle el nombre a un residente le quitaba el acceso, y reactivaba a
 * quien estuviera de baja.
 *
 * Los campos de texto usan los ayudantes parciales: `null` vacía, ausente no toca.
 */
export const personaEditada = z.object({
  usuario: personaNueva.shape.usuario.optional(),
  nombreCompleto: personaNueva.shape.nombreCompleto.optional(),
  documento: textoParcial(32),
  rol: z.enum(ROLES, { error: 'Ese nivel de acceso no existe.' }).optional(),
  cargo: z
    .enum(IDS_CARGO as [Cargo, ...Cargo[]], { error: 'Ese cargo no existe.' })
    .nullable()
    .optional(),
  obraId: idParcial,
  activo: z.boolean().optional(),
  empresa: empresaDeLaPersonaZod.nullable().optional(),
  /** Las obras de un Director de Obra, enteras: las que no vengan se le retiran (041/RF-13). */
  obras: obrasDeLaPersona.optional(),
  /** Al pasar a un Director de Obra a un acceso de una sola obra, cuál conserva (041/RF-70). */
  obraConservada: z.string().trim().min(1).max(64).optional(),
});

/**
 * Asignar y retirar obras a un Director de Obra (041/RF-13). `POST /personas/:id/obras`.
 * Las dos listas son por diferencia y no la lista entera: dos personas que asignan a la vez
 * obras distintas no se pisan.
 */
export const obrasDelDirector = z
  .object({
    asignar: obrasDeLaPersona.default([]),
    retirar: obrasDeLaPersona.default([]),
  })
  .refine((c) => c.asignar.length + c.retirar.length > 0, 'Diga qué obras asignar o retirar.')
  .refine((c) => !c.asignar.some((o) => c.retirar.includes(o)), 'La misma obra no se asigna y se retira a la vez.');

export type PersonaNueva = z.input<typeof personaNueva>;
export type PersonaEditada = z.input<typeof personaEditada>;

export interface PersonaFila {
  /** Spec 024, RF-32: lo registró el sistema desde un mensaje de WhatsApp. */
  desdeWhatsapp?: boolean;
  id: string;
  usuario: string;
  nombreCompleto: string;
  documento: string | null;
  rol: Rol;
  cargo: Cargo | null;
  obraId: string | null;
  obraNombre: string | null;
  activo: boolean;
  /** Tiene al menos un celular activado. Darla de baja lo desactiva (spec 015). */
  celularActivo: boolean;
  /** La suya o, si no tiene, la de su rol (spec 033, RF-46). */
  empresa: EmpresaId;
  /** Spec 035, RF-21: su ficha está retirada. Lo trae el listado; los selectores no la ofrecen. */
  retirado?: boolean;
  /**
   * Spec 041: las obras de la persona. Las del Director de Obra (vigentes en su historia de
   * obras); para los demás, la suya o ninguna. Lo trae el listado.
   */
  obras?: string[];
  /** Spec 041, RF-51: pasó a Residente con la migración y falta que alguien lo revise. */
  revisar?: boolean;
}

/** Un celular activado de una persona (spec 062, RF-66, RF-67). Fechas en ISO. */
export interface CelularFila {
  id: string;
  /** El nombre que dio el teléfono al activarse; los más viejos no lo tienen. */
  etiqueta: string | null;
  activadoEn: string;
  /** Solo se anota al renovar el acceso: puede ir hasta una hora atrasada. */
  ultimaVezEn: string | null;
}

/* ------------------------------------------------------------------------ */
/* Vehículos                                                                 */
/* ------------------------------------------------------------------------ */

export const ESTADOS_VEHICULO = [
  'operativo',
  'en_mantenimiento',
  'fuera_servicio',
  'no_apto',
] as const;
export type EstadoVehiculo = (typeof ESTADOS_VEHICULO)[number];

export const ETIQUETA_ESTADO_VEHICULO: Record<EstadoVehiculo, string> = {
  operativo: 'Operativo',
  en_mantenimiento: 'En mantenimiento',
  fuera_servicio: 'Fuera de servicio',
  no_apto: 'No apto',
};

/**
 * La placa o, en la maquinaria sin placa, su serie (spec 032, RF-9, RF-11). Ya no se
 * pide código interno: el servidor lo iguala a la placa.
 */
const placaObligatoria = z
  .string({ error: 'Falta la placa / identificación.' })
  .max(32, 'La placa / identificación tiene más de 32 caracteres.')
  .transform((v) => normalizarPlaca(v))
  .refine((v): v is string => v !== null, 'Falta la placa / identificación.');

const estadoDeVehiculo = z.enum(ESTADOS_VEHICULO, { error: 'Ese estado de vehículo no existe.' });

export const vehiculoNuevo = z.object({
  placa: placaObligatoria,
  tipoVehiculoId: textoObligatorio(40, 'el tipo de equipo'),
  marca: textoOpcional(80),
  modelo: textoOpcional(80),
  obraId: idOpcional,
  odometroKm: medidorOpcional,
  horometroH: medidorOpcional,
  estado: estadoDeVehiculo.default('operativo'),
  /**
   * Spec 038 (RF-12, D11): como lo nombran en el grupo de OCC. Opcional: sin él, el
   * equipo se crea sin nombres y al editar no se tocan.
   */
  nombresWhatsapp: z
    .array(
      z
        .string({ error: 'Cada nombre en WhatsApp es un texto.' })
        .max(LARGO_MAXIMO_DE_NOMBRE_EN_WHATSAPP, `Cada nombre en WhatsApp va hasta ${LARGO_MAXIMO_DE_NOMBRE_EN_WHATSAPP} caracteres.`),
    )
    .max(MAXIMO_DE_NOMBRES_EN_WHATSAPP, `Son ${MAXIMO_DE_NOMBRES_EN_WHATSAPP} nombres en WhatsApp como mucho.`)
    .transform(limpiarNombresEnWhatsapp)
    .optional(),
});

/**
 * El estado va sin su valor por defecto, como en `obraEditada`: con él, corregir la marca de un
 * equipo fuera de servicio lo devolvía a «operativo» sin que nadie lo pidiera.
 */
export const vehiculoEditado = vehiculoNuevo.extend({ estado: estadoDeVehiculo }).partial();

export type VehiculoNuevo = z.input<typeof vehiculoNuevo>;

export interface VehiculoFila {
  /** Spec 024, RF-32: lo registró el sistema desde un mensaje de WhatsApp. */
  desdeWhatsapp?: boolean;
  id: string;
  codigoInterno: string;
  placa: string | null;
  tipoVehiculoId: string;
  tipoNombre: string;
  claseMedidor: 'odometro' | 'horometro' | 'ambos';
  marca: string | null;
  modelo: string | null;
  obraId: string | null;
  obraNombre: string | null;
  odometroKm: number | null;
  horometroH: number | null;
  /** ISO 8601, o `null` si nunca se registró una lectura (spec 026, RF-21). */
  medidorActualizadoEn?: string | null;
  /** Spec 038 (D11): como lo nombran en el grupo de WhatsApp de OCC. */
  nombresWhatsapp: string[];
  estado: EstadoVehiculo;
  /** Llantas puestas a las que les queda 30% de vida o menos. Ver spec 003. */
  llantasPorCambiar: number;
}

export interface TipoVehiculoFila {
  id: string;
  nombre: string;
  claseMedidor: 'odometro' | 'horometro' | 'ambos';
}

/* ------------------------------------------------------------------------ */
/* Asignaciones                                                              */
/* ------------------------------------------------------------------------ */

export const asignacionNueva = z.object({
  vehiculoId: textoObligatorio(64, 'el vehículo'),
  usuarioId: textoObligatorio(64, 'el operador'),
});

export type AsignacionNueva = z.input<typeof asignacionNueva>;

/**
 * Lo que se le puede hacer a una asignación existente: cerrarla. No la borra.
 *
 * Hubo una segunda acción, `confirmar`, para aceptar la máquina que un operador
 * se había tomado en obra por su cuenta. Desde la spec 012 el celular ya no
 * puede tomar ninguna, así que no queda nada que aceptar. Se mantiene el campo
 * `accion` con un solo valor —en vez de un cuerpo vacío— porque un panel viejo
 * abierto en otra pestaña sigue mandando `confirmar`, y aquí es donde se le
 * responde 400 en vez de dejarlo pasar como si no hubiera pedido nada.
 */
export const asignacionEditada = z.object({
  accion: z.enum(['cerrar'], { error: 'La acción solo puede ser cerrar.' }),
});

export interface AsignacionFila {
  id: string;
  vehiculoId: string;
  vehiculoCodigo: string;
  usuarioId: string;
  usuarioNombre: string;
  obraId: string | null;
  obraNombre: string | null;
  desde: string;
  hasta: string | null;
  /** `autoasignada`: se la puso el operador cuando eso se podía, antes de la spec 012. */
  origen: 'supervisor' | 'autoasignada';
  confirmadaEn: string | null;
}

/* ------------------------------------------------------------------------ */
/* Ingreso                                                                   */
/* ------------------------------------------------------------------------ */

export const credencialesIngreso = z.object({
  usuario: z.string().trim().toLowerCase().min(1, 'Escriba su usuario.'),
  clave: z.string().min(1, 'Escriba su contraseña.'),
});

export type CredencialesIngreso = z.input<typeof credencialesIngreso>;

/**
 * Mínimo de longitud, y nada más.
 *
 * Nada de exigir mayúscula, número y símbolo: esas reglas empujan a la gente a
 * `Obra2024!` y a apuntarla en un papel pegado al monitor. Una contraseña larga
 * que su dueño recuerda protege más que una corta llena de símbolos.
 */
export const LONGITUD_MINIMA_CLAVE = 10;

export const claveNueva = z
  .object({
    actual: z.string().min(1, 'Escriba su contraseña actual.'),
    nueva: z
      .string()
      .min(LONGITUD_MINIMA_CLAVE, `La contraseña nueva necesita al menos ${LONGITUD_MINIMA_CLAVE} caracteres.`)
      .max(200),
  })
  .strict();

export type ClaveNueva = z.input<typeof claveNueva>;

export interface PersonaEnSesionFila {
  id: string;
  usuario: string;
  nombreCompleto: string;
  rol: Rol;
  /**
   * La obra en uso **al cargar**, sin pestaña: la única si tiene una, `null` si tiene varias o
   * ninguna. Desde la 041 la obra en uso de una pantalla la decide la dirección: ver
   * `useObraEnUso` (`features/empresas/contexto-empresa`).
   */
  obraId: string | null;
  /** Spec 041: todas sus obras (las asignadas del Director de Obra, o la suya). */
  obras: string[];
  /** Las mismas, con nombre y módulos: la lista, el menú y el nombre de la obra en uso. */
  obrasConNombre: ObraDeLaSesionFila[];
  /** El nombre de su obra, para la cabecera del menú (spec 033, RF-10). */
  obraNombre: string | null;
  /** Los módulos que lleva su obra (spec 017); los dos, si no tiene obra. */
  modulosDeObra: ModulosDeObra;
  debeCambiarClave: boolean;
}

/** Una obra de la persona en sesión (spec 041). */
export interface ObraDeLaSesionFila {
  id: string;
  nombre: string;
  modulos: ModulosDeObra;
}

export interface ClaveTemporalFila {
  usuario: string;
  nombreCompleto: string;
  claveTemporal: string;
}

/**
 * Los dos códigos de un operador, devueltos **una sola vez**.
 *
 * El de activación se dicta por teléfono y enrola el equipo. El de respaldo se
 * imprime y se guarda en la carpeta de la obra: es la salida el día que el
 * operador olvide su PIN en un frente sin señal.
 */
export interface CodigosFila {
  usuario: string;
  nombreCompleto: string;
  codigoActivacion: string;
  codigoRespaldo: string;
  horasDeVigencia: number;
}

/* ------------------------------------------------------------------------ */
/* Bitácoras                                                                 */
/* ------------------------------------------------------------------------ */

/**
 * El día de trabajo, `YYYY-MM-DD`.
 *
 * Texto y no fecha, de punta a punta. La jornada del 3 de marzo es el 3 de marzo
 * en obra: convertirla a un instante la correría de día en la frontera de la
 * medianoche, y quien mira el panel puede estar en otra parte.
 */
export const fechaDeJornadaZod = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha va en formato AAAA-MM-DD.');

export const bitacoraNueva = z.object({
  vehiculoId: textoObligatorio(64, 'el vehículo'),
  fecha: fechaDeJornadaZod,
});

export type BitacoraNueva = z.input<typeof bitacoraNueva>;

export const actividadNuevaZod = z.object({
  clave: textoObligatorio(40, 'la actividad'),
  /** Solo cuando la clave es 'otra': el nombre que escribió quien la registró. */
  texto: z.string().trim().max(120).optional(),
  descripcion: z.string().trim().max(500).default(''),
  observaciones: z.string().trim().max(500).default(''),
});

/**
 * Lo editable mientras la bitácora sigue abierta.
 *
 * Las actividades llegan enteras y sustituyen a las que hubiera, en vez de ir
 * una por una. Es lo que hace que dos pestañas abiertas sobre la misma bitácora
 * no acaben produciendo una lista con actividades repetidas o perdidas: gana la
 * última que guarda, que es lo que quien la está llenando espera.
 */
export const bitacoraEditada = z.object({
  operadorId: idParcial,
  horometroInicial: medidorParcial,
  horometroFinal: medidorParcial,
  actividades: z.array(actividadNuevaZod).max(20).optional(),
});

export type BitacoraEditada = z.input<typeof bitacoraEditada>;

export const anulacion = z.object({
  motivo: textoObligatorio(300, 'el motivo de la anulación'),
});

export interface ActividadFila {
  id: string;
  clave: string;
  nombre: string;
  descripcion: string;
  observaciones: string;
}

export interface BitacoraFila {
  id: string;
  vehiculoId: string;
  vehiculoCodigo: string;
  tipoNombre: string;
  /** El slug estable, que es la llave del catálogo de actividades. */
  tipoVehiculoId: string;
  obraId: string | null;
  obraNombre: string | null;
  fecha: string;
  operadorId: string | null;
  operadorNombre: string | null;
  horometroInicial: number | null;
  horometroFinal: number | null;
  actividades: ActividadFila[];
  cerradaEn: string | null;
  anuladoEn: string | null;
  motivoAnulacion: string | null;
  /** Quién la está llevando. Puede ser distinto del operador. */
  usuarioNombre: string | null;
}

/** Una máquina de la obra que ese día todavía no tiene bitácora. */
export interface MaquinaPendienteFila {
  vehiculoId: string;
  codigoInterno: string;
  tipoNombre: string;
  tipoVehiculoId: string;
  obraNombre: string | null;
  horometroH: number | null;
}

export interface JornadaFila {
  fecha: string;
  bitacoras: BitacoraFila[];
  pendientes: MaquinaPendienteFila[];
}

/* ------------------------------------------------------------------------ */
/* Preoperacionales                                                          */
/* ------------------------------------------------------------------------ */

export const RESULTADOS = ['apto', 'apto_con_observaciones', 'no_apto'] as const;
export type Resultado = (typeof RESULTADOS)[number];

export const ETIQUETA_RESULTADO: Record<Resultado, string> = {
  apto: 'APTO',
  apto_con_observaciones: 'APTO con observaciones',
  no_apto: 'NO APTO',
};

export interface PreoperacionalFila {
  id: string;
  vehiculoId: string;
  vehiculoCodigo: string;
  tipoNombre: string;
  obraNombre: string | null;
  operadorNombre: string;
  iniciadoEn: string;
  enviadoEn: string | null;
  /**
   * Cuándo lo recibió el servidor. Puede estar a días del inicio: el celular
   * sube cuando agarra señal, y eso es el diseño y no un fallo (spec 006/RF-21).
   */
  recibidoEn: string;
  odometroKm: number | null;
  horometroH: number | null;
  resultado: Resultado | null;
  cantidadInmovilizantes: number;
  anuladoEn: string | null;
}

/** Una máquina que hoy todavía no tiene preoperacional. */
export interface MaquinaSinFormatoFila {
  vehiculoId: string;
  codigoInterno: string;
  tipoNombre: string;
}

/** Por qué un listado vino vacío. `sin_obra` no es lo mismo que `sin_datos`. */
export type MotivoVacio = 'sin_obra' | 'sin_datos';

export interface JornadaDePreoperacionales {
  /** El día pedido, o hoy si se consultó un periodo. */
  fecha: string;
  /** `null` cuando se pidió un día concreto en vez de un periodo. */
  periodo: Periodo | null;
  /** Los extremos de la ventana consultada, en día de obra. */
  desde: string;
  hasta: string;
  preoperacionales: PreoperacionalFila[];
  /** Siempre de **hoy**, sea cual sea el periodo consultado (spec 006/RF-23). */
  pendientes: MaquinaSinFormatoFila[];
  motivoVacio: MotivoVacio | null;
}

/** Una respuesta tal como se guardó: se auto-describe, con su etiqueta dentro. */
export interface RespuestaFila {
  itemKey: string;
  seccionKey: string;
  label: string;
  sistema?: string | null;
  tipo: string;
  inmoviliza: boolean;
  valor: string;
  observacion?: string | null;
  respondidoEn?: number | null;
}

export interface PreoperacionalDetalle extends PreoperacionalFila {
  placa: string | null;
  operadorUsuario: string;
  plantillaTipoVehiculo: string;
  plantillaVersion: number;
  periodicidades: string[];
  recibidoEn: string;
  respuestas: RespuestaFila[];
  observaciones: string | null;
  /** Cuánto iba corrido el reloj del equipo al firmar, en milisegundos. */
  desfaseRelojMs: number;
  motivoAnulacion: string | null;
  anuladoPorNombre: string | null;
  /** La plantilla con la que se firmó, para poder leerlo como se vio ese día. */
  plantilla: {
    /** «Preoperacional Camión (formato Camioneta)» si el formato es prestado (spec 020). */
    tituloFormato: string;
    secciones: { key: string; titulo: string }[];
  } | null;
  imagenes: ImagenDelRegistro[];
}

/**
 * Una firma o una foto de evidencia.
 *
 * Se listan también las que **todavía no han subido**. La fila existe desde que
 * el operador la capturó, aunque el archivo siga en su teléfono esperando una
 * WiFi; decirlo es más honesto que mostrar un acta que parece no tener firma.
 */
export interface ImagenDelRegistro {
  id: string;
  proposito: 'hallazgo' | 'firma_operador' | 'foto_horometro' | 'evidencia';
  /** El ítem del checklist al que pertenece la foto, si es de un hallazgo. */
  itemKey: string | null;
  mime: string;
  bytes: number | null;
  subidoEn: string | null;
  /** `false` mientras el archivo siga en el celular. */
  disponible: boolean;
}

/* ------------------------------------------------------------------------ */
/* Llantas                                                                   */
/* ------------------------------------------------------------------------ */

/**
 * El porcentaje de desgaste. De 0 a 100 y entero: medir décimas de desgaste con
 * la vista, que es como se hace en obra, es precisión inventada.
 */
const desgaste = z
  .number()
  .int('El desgaste va en números enteros.')
  .min(0, 'El desgaste no puede ser negativo.')
  .max(100, 'El desgaste no pasa de 100.')
  .nullish()
  .transform((v) => v ?? null);

/** Medida en milímetros o pulgadas, siempre entera y positiva. */
const medida = (campo: string) =>
  z
    .number()
    .int(`${campo} va en números enteros.`)
    .positive(`${campo} tiene que ser mayor que cero.`)
    .nullish()
    .transform((v) => v ?? null);

export const llantaNueva = z.object({
  /** Slug del catálogo; se valida contra el tipo del vehículo en el servidor. */
  posicion: textoObligatorio(40, 'la posición'),
  marca: textoOpcional(60),
  rin: medida('El rin'),
  ancho: medida('El ancho'),
  alto: medida('El alto'),
  porcentajeDesgaste: desgaste,
});

export const llantaEditada = llantaNueva.partial();

export type LlantaNueva = z.input<typeof llantaNueva>;

export interface LlantaFila {
  id: string;
  vehiculoId: string;
  posicion: string;
  marca: string | null;
  rin: number | null;
  ancho: number | null;
  alto: number | null;
  porcentajeDesgaste: number | null;
  retiradaEn: string | null;
  motivoRetiro: string | null;
}

/* ------------------------------------------------------------------------ */
/* El parte diario de obra (spec 004)                                        */
/* ------------------------------------------------------------------------ */

/**
 * Cada sección llega entera y se reemplaza entera.
 *
 * No se mandan altas y bajas por separado: el parte se edita como un formulario,
 * no como una lista viva, y reemplazar la sección completa evita tener que
 * resolver en el servidor qué fila se borró. El servidor **reconstruye** cada
 * fila con el nombre del vehículo, de la persona y del material que tengan ese
 * día, así que lo que mande el navegador en esos campos se ignora.
 */
const numeroOpcional = (campo: string) =>
  z
    .number()
    .min(0, `${campo} no puede ser negativo.`)
    .nullish()
    .transform((v) => v ?? null);

/** "HH:MM". Es lo que teclea quien llena el parte. */
const horaDelDia = z
  .string()
  .trim()
  .regex(/^\d{1,2}:\d{2}$/, 'La hora va como HH:MM.');

export const maquinaDelParte = z.object({
  vehiculoId: textoObligatorio(64, 'el equipo'),
  /** Horas u odómetro según el equipo: lo decide el servidor por su tipo. Con decimales (039/RF-16). */
  medidorInicial: lecturaParcial,
  medidorFinal: lecturaParcial,
  /**
   * Lo que pasó con la máquina ese día (spec 004, RF-45). Mil caracteres dan
   * para un párrafo largo; más ya es un informe y va en las notas del día.
   */
  observaciones: textoOpcional(1000).transform((v) => v ?? ''),
  /**
   * Quién la operó (spec 021, RF-73). Opcional (RF-91). El formulario lo devuelve
   * tal como lo recibió: la sección se reemplaza entera al guardar, y sin esto
   * guardar la maquinaria a mano borraría el operador que puso una aprobación.
   */
  operadorId: idOpcional,
});

/** Unas horas del parte: un número, o nada. Si valen lo decide la regla (spec 025, RF-4). */
const horasDelParte = z.number().finite().nullish();

/**
 * Una persona del parte. Desde la spec 025 basta con las horas laboradas, la entrada
 * y la salida, o la novedad (RF-6, RF-7, RF-19): qué combinación vale lo decide
 * `validarPersonaDelParte` en el servidor, la misma regla que el cierre.
 */
export const personaDelParte = z.object({
  usuarioId: textoObligatorio(64, 'la persona'),
  // Vacía es «no se escribió»: la pantalla manda "" cuando la casilla está en blanco.
  entrada: z.union([horaDelDia, z.literal('')]).nullish().transform((v) => v || null),
  salida: z.union([horaDelDia, z.literal('')]).nullish().transform((v) => v || null),
  /** Lo que explica sus horas: llegó tarde, salió a cita médica (spec 016, RF-26). Opcional. */
  observaciones: textoOpcional(1000).transform((v) => v ?? ''),
  horasLaboradas: horasDelParte,
  extraDiurnas: horasDelParte,
  extraNocturnas: horasDelParte,
  novedad: z.enum(IDS_DE_NOVEDAD).nullish(),
});

export const actividadDelParte = z.object({
  /**
   * El id de la fila, cuando ya existía.
   *
   * Es lo que permite colgarle una fotografía: sin esto el servidor generaba un
   * id nuevo en cada guardado y la foto quedaba apuntando a una actividad que
   * ya no existía. Las demás secciones no lo necesitan porque no llevan
   * adjuntos.
   *
   * Desde el 2026-09-15 lo crea el navegador al añadir la actividad, para que
   * la foto se pueda subir antes de guardar (RF-47). El tope es el largo de un
   * UUID con holgura: es texto que viaja y se guarda, y sin tope sería una
   * puerta para meter lo que sea en el parte.
   */
  id: z.string().trim().min(1).max(64).nullable().optional(),
  /**
   * El ítem del presupuesto, u «otra». Admite vacío para que el rechazo lo dé la
   * regla, con el mismo «Elija la actividad.» que la pantalla (RF-83), y no el
   * «Falta la actividad.» genérico de `textoObligatorio`.
   */
  clave: z.string().trim().max(60),
  /** El capítulo del presupuesto vigente (spec 031, RF-59). */
  capituloId: z.string().trim().max(64).nullish().transform((v) => v || null),
  /** Solo cuando la actividad es «otra»: qué fue. */
  texto: textoOpcional(120),
  descripcion: textoOpcional(400).transform((v) => v ?? ''),
  observaciones: textoOpcional(400).transform((v) => v ?? ''),
  longitud: numeroOpcional('La longitud'),
  ancho: numeroOpcional('El ancho'),
  alto: numeroOpcional('El alto'),
  area: numeroOpcional('El área'),
  volumen: numeroOpcional('El volumen'),
  /**
   * La clave de la unidad. Solo la usa «otra»: en una actividad del presupuesto
   * la pone el catálogo y lo que llegue aquí se ignora (spec 004, RF-66, RF-70).
   */
  unidad: z
    .enum(IDS_UNIDAD_DE_ACTIVIDAD as [UnidadDeActividad, ...UnidadDeActividad[]], {
      error: 'Elija una unidad de la lista.',
    })
    .nullish()
    .transform((v) => v ?? null),
  /** La escrita a mano; el servidor decide si cuenta (RF-67 a RF-69). No es obligatoria (RF-74). */
  cantidad: numeroOpcional('La cantidad'),
}).superRefine((actividad, contexto) => {
  // La misma regla que la pantalla, para que el error diga lo mismo y bajo el
  // mismo campo en los dos sitios.
  const faltas = faltasDeActividad({
    elegida: actividad.clave !== '',
    otra: actividad.clave === CLAVE_OTRA_ACTIVIDAD,
    texto: actividad.texto,
    unidad: actividad.unidad,
  });
  for (const falta of faltas) {
    contexto.addIssue({ code: 'custom', path: [falta.campo], message: falta.mensaje });
  }
});

/**
 * Una actividad guardada antes del 2026-09-16, que viaja **solo con su id** para que
 * el servidor la conserve tal cual (spec 004, RF-71).
 *
 * Estricta a propósito: con cualquier otro campo deja de serlo y la fila tiene que
 * pasar como actividad completa. Si no lo fuera, una «otra» sin unidad se colaría
 * por aquí y el error perdería su campo.
 */
export const actividadConservada = z.object({ id: z.string().trim().min(1).max(64) }).strict();

export const franjaDeClima = z.object({
  condicion: textoObligatorio(40, 'la condición del clima'),
  desde: horaDelDia,
  hasta: horaDelDia,
});

/**
 * Una fila de Control Calidad de Obra (spec 004, RF-61, RF-72, RF-73).
 *
 * O trae un ensayo con su observación —una fila nueva o un ensayo ya guardado—, o
 * trae **solo el id** de un material guardado antes del 2026-09-16, que el servidor
 * conserva tal cual (RF-63). Lo que decide si ese id es de verdad una fila
 * heredada de ese parte es el servidor, no el contrato.
 */
/** Una hora de un ensayo: «HH:MM», o nada. Que falte lo decide el servidor (RF-89). */
const horaDelEnsayo = z
  .string()
  .trim()
  .refine((v) => v === '' || minutosDeHora(v) !== null, 'La hora va como HH:MM.')
  .nullish();

/**
 * Dónde se hizo el ensayo (RF-87): el PR y los metros de las listas de cantera, o
 * un lugar escrito. Estrictas las dos: una ubicación con PR **y** lugar no es
 * ninguna de las dos formas y se rechaza, en vez de guardar una y perder la otra.
 */
const abscisaDelEnsayo = z
  .object({
    pr: z.number().refine((v) => OPCIONES_DE_PR.includes(v), MENSAJES_DE_VIAJE.prFueraDeRango),
    // Cualquiera de 0 a 999, no de 25 en 25 (spec 025, RF-32).
    metros: z
      .number()
      .int(MENSAJES_DE_ENSAYO.metrosDelEnsayo)
      .min(0, MENSAJES_DE_ENSAYO.metrosDelEnsayo)
      .max(METROS_MAXIMOS_DEL_ENSAYO, MENSAJES_DE_ENSAYO.metrosDelEnsayo),
  })
  .strict();

const ubicacionDelEnsayo = z.union([
  abscisaDelEnsayo,
  // Un tramo, en el orden en que se escribió (spec 025, RF-31, RF-33).
  z.object({ desde: abscisaDelEnsayo, hasta: abscisaDelEnsayo }).strict(),
  z.object({ lugar: z.string().trim().max(160) }).strict(),
]);

/**
 * Una fila de Control Calidad de Obra.
 *
 * Desde el 2026-09-22 lleva sus horas, su responsable y su ubicación. Aquí se
 * valida **su forma**; **si faltan** lo decide el servidor al construirla
 * (`construirEnsayo`), porque solo él sabe si el id es de un ensayo guardado antes
 * del cambio, al que no se le exigen (RF-89). La pantalla aplica la misma regla,
 * `faltasDelEnsayo`, antes de mandar.
 */
export const ensayoDelParte = z
  .object({
    id: z.string().trim().min(1).max(64).nullable().optional(),
    ensayo: z.string().trim().min(1).max(60).nullable().optional(),
    observacion: z.string().max(2000).nullable().optional(),
    horaInicio: horaDelEnsayo,
    horaFin: horaDelEnsayo,
    responsable: z.string().trim().max(120).nullish(),
    ubicacion: ubicacionDelEnsayo.nullish(),
    // Spec 025, RF-34 a RF-36.
    edadDias: z.number().int().min(0).max(3650).nullish(),
    resultado: z.number().finite().nullish(),
    unidad: z.string().trim().max(20).nullish(),
    cumple: z.enum(['si', 'no']).nullish(),
  })
  .superRefine((fila, contexto) => {
    if (!fila.ensayo) {
      if (!fila.id) {
        contexto.addIssue({ code: 'custom', path: ['ensayo'], message: 'Elija el ensayo.' });
      }
      return;
    }
    // Con resultado o «cumple», la observación no hace falta (spec 025, RF-38).
    const conResultado = typeof fila.resultado === 'number' || Boolean(fila.cumple);
    const falta = conResultado ? null : faltaObservacionDelEnsayo(fila.observacion);
    if (falta) contexto.addIssue({ code: 'custom', path: ['observacion'], message: falta });
  });

/** Una marca «no aplica» de la 039 en un guardado parcial. */
const marcaParcial = z
  .object({ marcada: z.boolean().optional(), motivo: textoParcial(LARGO_DEL_MOTIVO_SIN_REGISTRO) })
  .optional();

export const parteEditado = z.object({
  maquinaria: z.array(maquinaDelParte).max(40).optional(),
  personal: z.array(personaDelParte).max(80).optional(),
  actividades: z.array(z.union([actividadDelParte, actividadConservada])).max(40).optional(),
  clima: z.array(franjaDeClima).max(12).optional(),
  laboratorio: z.array(ensayoDelParte).max(40).optional(),
  /**
   * Parcial y no `textoOpcional`: con aquel, guardar cualquier otra sección
   * llegaba con `notas: null` y borraba las notas del día (encontrado en
   * 004/T15, corregido en T16).
   */
  notas: textoParcial(4000),
  /** Día sin trabajo (spec 004, RF-53 a RF-55). Ausente no toca la marca. */
  sinTrabajo: z.boolean().optional(),
  motivoSinTrabajo: textoParcial(500),
  /**
   * «Hoy no se realizaron actividades / ensayos» y su motivo de un renglón (spec 032,
   * RF-22, RF-30). Ausente no toca la marca.
   */
  sinActividades: z.boolean().optional(),
  motivoSinActividades: textoParcial(LARGO_DEL_MOTIVO_SIN_REGISTRO),
  sinEnsayos: z.boolean().optional(),
  motivoSinEnsayos: textoParcial(LARGO_DEL_MOTIVO_SIN_REGISTRO),
  /**
   * «No aplica» en Maquinaria, Personal, Notas y Fotografía (spec 039, RF-11 a RF-14).
   * Solo las secciones que vienen se tocan; en cada una, ausente no toca la marca ni
   * el motivo, como en las dos de arriba.
   */
  seccionesSinRegistro: z
    .object({
      maquinaria: marcaParcial,
      personal: marcaParcial,
      notas: marcaParcial,
      fotografia: marcaParcial,
    })
    .optional(),
});

export type ParteEditado = z.input<typeof parteEditado>;

export interface MaquinaDelParteFila {
  id: string;
  vehiculoId: string;
  codigo: string;
  claseMedidor: 'horometro' | 'odometro';
  medidorInicial: number | null;
  medidorFinal: number | null;
  /** Ausente en los partes anteriores al 2026-09-14. */
  observaciones?: string;
  /** Spec 021. Ausentes en los partes anteriores al 2026-10-05 (RF-77). */
  operadorId?: string | null;
  operadorNombre?: string | null;
  origen?: OrigenWhatsapp;
}

export interface PersonaDelParteFila {
  /** De qué mensaje de WhatsApp salió (spec 021, RF-47). */
  origen?: OrigenWhatsapp;
  id: string;
  usuarioId: string;
  nombre: string;
  cargo: string | null;
  entrada: string | null;
  salida: string | null;
  /** Ausente en los partes anteriores a la spec 016 (RF-29). */
  observaciones?: string;
  /** Spec 025, RF-1 a RF-3 y RF-18. Ausentes en lo anterior y en lo que trae entrada y salida. */
  horasLaboradas?: number | null;
  extraDiurnas?: number | null;
  extraNocturnas?: number | null;
  novedad?: NovedadDePersonal | null;
}

export interface ActividadDelParteFila {
  /** De qué mensaje de WhatsApp salió (spec 021, RF-47). */
  origen?: OrigenWhatsapp;
  id: string;
  clave: string;
  nombre: string;
  descripcion: string;
  observaciones: string;
  longitud: number | null;
  ancho: number | null;
  alto: number | null;
  area: number | null;
  volumen: number | null;
  /** Ausentes en las actividades guardadas antes del 2026-09-16 (RF-71). */
  item?: string | null;
  /** La etiqueta: «m³». */
  unidad?: string;
  cantidad?: number | null;
  /** Spec 031, RF-60: el capítulo y la vía del presupuesto vigente, congelados. */
  capituloId?: string | null;
  capitulo?: string | null;
  grupo?: string | null;
}

export interface FranjaDeClimaFila {
  /** De qué mensaje de WhatsApp salió (spec 021, RF-47). */
  origen?: OrigenWhatsapp;
  id: string;
  condicion: string;
  nombre: string;
  desde: string;
  hasta: string;
}

export interface MaterialDelParteFila {
  id: string;
  material: string;
  nombre: string;
  cantidad: number;
  unidad: string;
}

export interface EnsayoDelParteFila {
  /** De qué mensaje de WhatsApp salió (spec 021, RF-47). */
  origen?: OrigenWhatsapp;
  id: string;
  ensayo: string;
  nombre: string;
  observacion: string;
  /** Ausentes en los ensayos guardados antes del 2026-09-22 (RF-89). */
  horaInicio?: string;
  horaFin?: string;
  responsable?: string;
  ubicacion?: UbicacionDelEnsayo;
  /** Spec 025, RF-34 a RF-36. Ausentes en los ensayos anteriores (RF-44). */
  edadDias?: number | null;
  resultado?: number | null;
  unidad?: string | null;
  cumple?: 'si' | 'no' | null;
}

/**
 * Lo que devuelve la sección Control Calidad de Obra: ensayos, y en los partes
 * anteriores al 2026-09-16, los materiales que ya tenían (RF-61, RF-63).
 */
export type FilaDeControlDeCalidadFila = MaterialDelParteFila | EnsayoDelParteFila;

export interface ParteFila {
  id: string;
  obraId: string;
  obraNombre: string | null;
  fecha: string;
  usuarioNombre: string | null;
  maquinaria: MaquinaDelParteFila[];
  personal: PersonaDelParteFila[];
  actividades: ActividadDelParteFila[];
  clima: FranjaDeClimaFila[];
  laboratorio: FilaDeControlDeCalidadFila[];
  notas: string | null;
  sinTrabajo: boolean;
  motivoSinTrabajo: string | null;
  /** Spec 032: la sección vacía a propósito, con su motivo. */
  sinActividades: boolean;
  motivoSinActividades: string | null;
  sinEnsayos: boolean;
  motivoSinEnsayos: string | null;
  /** Spec 039: «no aplica» en Maquinaria, Personal, Notas y Fotografía, con su motivo. */
  seccionesSinRegistro: SeccionesSinRegistro;
  cerradoEn: string | null;
  anuladoEn: string | null;
  motivoAnulacion: string | null;
  /** Spec 041, RF-42: quién la anuló, con el acceso que tenía ese día. Lo trae el listado del día. */
  anuladoPorNombre?: string | null;
  /**
   * La lectura con la que empieza el día cada máquina, por id de vehículo (spec 029,
   * RF-1 a RF-3, RF-9). Vacío en un parte cerrado o anulado.
   */
  lecturasAnteriores: Record<string, LecturaAnterior>;
  /** Spec 060: lo de WhatsApp sin confirmar, y lo que llegó con la bitácora cerrada. Como
   * `lecturasAnteriores`, lo trae el listado del día. */
  sinConfirmar: RenglonDelDiaSinConfirmar[];
  anexo: RenglonDelDiaSinConfirmar[];
  /** Spec 061: los segundos reportes del día que esperan una decisión. Sus renglones van arriba. */
  segundos: SegundoDelDia[];
}

/** Lo que devuelve la consulta de un día: el parte y con qué llenarlo. */
export interface DiaDeObra {
  fecha: string;
  partes: ParteFila[];
}

/* ------------------------------------------------------------------------ */
/* El resumen del inicio (spec 005)                                          */
/* ------------------------------------------------------------------------ */

export type PeriodoResumen = 'hoy' | 'semana' | 'mes';

export const ETIQUETA_PERIODO: Record<PeriodoResumen, string> = {
  hoy: 'Hoy',
  semana: 'Última semana',
  mes: 'Último mes',
};

export interface ResumenFila {
  periodo: PeriodoResumen;
  desde: string;
  hasta: string;
  obras: number;
  equipos: number;
  /** Los equipos cuyo tipo tiene formato: el denominador del cumplimiento (spec 019). */
  equiposInspeccionables: number;
  /**
   * De 0 a 100, o `null` si no hay equipos inspeccionables: sin flota —o solo
   * con equipos sin formato— no se incumple nada.
   */
  cumplimiento: number | null;
  inspeccionadosHoy: number;
  sinInspeccionar: number;
  noAptos: number;
  /** Horas de motor. **No se suman con los kilómetros**: son dos unidades. */
  horasMaquina: number;
  kilometros: number;
  partes: number;
  partesCerrados: number;
  minutosPersonal: number;
  minutosExtra: number;
  personasContadas: number;
  /** Spec 031, RF-25: vacía para quien no ve el contrato. */
  polizas: {
    id: string;
    obraId: string;
    obra: string;
    amparo: Amparo;
    aseguradora: string;
    numero: string;
    hasta: string;
    vigencia: 'por_vencer' | 'vencida';
    texto: string;
  }[];
}

/* ------------------------------------------------------------------------ */
/* Almacén de obra (spec 009)                                                */
/* ------------------------------------------------------------------------ */

/**
 * Las cantidades viajan **en centésimas enteras** en las respuestas —70 bultos es
 * `7000`—, igual que las usan las reglas de `shared/rules/almacen`. Así ni el
 * servidor ni la pantalla convierten de decimal a entero más de una vez, que es
 * donde aparecen los 69,99999999 bultos. Para mostrarlas, `formatearCantidad`.
 *
 * En la **petición**, en cambio, la cantidad llega tal como se escribió («2,5»),
 * y el contrato la convierte con `aCentesimas`: así «1.000» se rechaza igual en
 * el formulario que en una petición hecha por fuera.
 */
const unidadAlmacen = z.enum(IDS_UNIDAD as [UnidadAlmacen, ...UnidadAlmacen[]], {
  error: 'Elija una unidad de la lista.',
});

const nombreDeMaterial = z
  .string({ error: 'Falta el nombre del material.' })
  .trim()
  .min(1, 'Falta el nombre del material.')
  .max(120, 'El nombre del material es demasiado largo.');

export const materialNuevo = z.object({
  nombre: nombreDeMaterial,
  unidad: unidadAlmacen,
  /**
   * La obra del almacén. **Solo la usa la gerencia**, que lleva todas; al
   * almacenista y al residente el servidor les pone la suya y esto se ignora
   * (009/RF-28): si no, un almacenista podría registrar en otra obra.
   */
  obraId: idOpcional,
});

export type MaterialNuevo = z.input<typeof materialNuevo>;

/** Corregir un material: ausente es «no se toca». Cambiar la unidad lo decide la regla (RF-5). */
export const materialEditado = z.object({
  nombre: nombreDeMaterial.optional(),
  unidad: unidadAlmacen.optional(),
});

export type MaterialEditado = z.input<typeof materialEditado>;

/** La cantidad escrita, convertida a centésimas; mayor que cero (RF-9). */
const cantidadDeMovimiento = z
  .union([z.string(), z.number()], { error: MENSAJES_DE_MOVIMIENTO.cantidadIlegible })
  .transform((valor, contexto) => {
    const centesimas = aCentesimas(valor);
    if (centesimas === null) {
      contexto.addIssue({ code: 'custom', message: MENSAJES_DE_MOVIMIENTO.cantidadIlegible });
      return z.NEVER;
    }
    if (centesimas <= 0) {
      contexto.addIssue({ code: 'custom', message: MENSAJES_DE_MOVIMIENTO.cantidadNoPositiva });
      return z.NEVER;
    }
    return centesimas;
  });

const fechaDeMovimiento = z
  .string({ error: MENSAJES_DE_MOVIMIENTO.fechaMalEscrita })
  .regex(/^\d{4}-\d{2}-\d{2}$/, MENSAJES_DE_MOVIMIENTO.fechaMalEscrita);

/**
 * Quién entregó o quién recibió (cambio del 2026-09-22, RF-40 a RF-42): obligatorio,
 * con el texto de la regla según el tipo, para que el formulario y el servidor lo
 * digan igual.
 */
const responsableDelMovimiento = (mensaje: string) =>
  z
    .string({ error: mensaje })
    .trim()
    .min(1, mensaje)
    .max(120, 'El nombre es demasiado largo.');

const materialDelMovimiento = z
  .string({ error: 'Elija el material.' })
  .trim()
  .min(1, 'Elija el material.')
  .max(64);

/**
 * Un ingreso o una salida. La forma depende del `tipo`, y eso es lo que hace que
 * una salida sin «para qué» no pase ni siquiera la validación (RF-13), mientras
 * que el ingreso lleva una observación opcional (RF-8).
 *
 * **No lleva quién lo registra** (RF-27, RF-30): lo pone el servidor desde la
 * sesión. Tampoco la obra: es la de su material.
 *
 * La fecha posterior a hoy (RF-10) no se mira aquí sino en la ruta, con
 * `validarMovimiento`: depende del reloj, y un contrato que cambia de veredicto
 * según la hora a la que se evalúa no se puede probar.
 */
export const movimientoNuevo = z.discriminatedUnion(
  'tipo',
  [
    z.object({
      tipo: z.literal('ingreso'),
      materialId: materialDelMovimiento,
      fecha: fechaDeMovimiento,
      cantidad: cantidadDeMovimiento,
      observacion: textoOpcional(300),
      responsable: responsableDelMovimiento(MENSAJES_DE_MOVIMIENTO.sinEntregadoPor),
    }),
    z.object({
      tipo: z.literal('salida'),
      materialId: materialDelMovimiento,
      fecha: fechaDeMovimiento,
      cantidad: cantidadDeMovimiento,
      paraQue: z
        .string({ error: MENSAJES_DE_MOVIMIENTO.sinParaQue })
        .trim()
        .min(1, MENSAJES_DE_MOVIMIENTO.sinParaQue)
        .max(300, 'El «para qué» es demasiado largo.'),
      responsable: responsableDelMovimiento(MENSAJES_DE_MOVIMIENTO.sinRecibidoPor),
    }),
  ],
  { error: 'El movimiento tiene que ser un ingreso o una salida.' },
);

export type MovimientoNuevo = z.input<typeof movimientoNuevo>;

/** Un material del almacén con sus totales. Cantidades en centésimas. */
export interface MaterialDeAlmacenFila {
  id: string;
  obraId: string;
  obraNombre: string | null;
  nombre: string;
  unidad: UnidadAlmacen;
  ingresado: number;
  salido: number;
  stock: number;
  /** Cuántos movimientos tiene, anulados incluidos: decide si la unidad se puede cambiar (RF-5). */
  movimientos: number;
}

/** Un movimiento del historial, con el stock que dejó. Cantidades en centésimas. */
export interface MovimientoDeAlmacenFila {
  id: string;
  materialId: string;
  tipo: TipoMovimiento;
  fecha: string;
  cantidad: number;
  paraQue: string | null;
  observacion: string | null;
  /**
   * Quién entregó (ingreso) o recibió (salida). `null` en los movimientos anteriores
   * al 2026-09-22, que se muestran sin él (RF-44).
   */
  responsable: string | null;
  /** ISO 8601. Es el orden del historial. */
  registradoEn: string;
  /** El nombre de quien lo registró, aunque hoy esté de baja. */
  registradoPorNombre: string | null;
  /**
   * Se aprobó desde un reporte de WhatsApp (spec 023, RF-38); `registradoPorNombre`
   * es entonces quien lo aprobó.
   */
  desdeWhatsapp: boolean;
  /**
   * Spec 042, RF-49, RF-52: lo que trae el documento de un ingreso importado. `null` en los
   * registrados a mano o por WhatsApp, y en uno importado sin ese dato (RF-82).
   */
  proveedor: string | null;
  documentoTipo: TipoDeDocumento | null;
  documentoNumero: string | null;
  /** Como lo trae el documento, con la unidad a la que corresponde (RF-29, RF-58). */
  valorUnitario: number | null;
  valorUnidad: string | null;
  /** RF-47: el id del documento original, para descargarlo por `media/[id]`; solo de una importación confirmada. */
  documentoOriginalId: string | null;
  anulado: boolean;
  anuladoEn: string | null;
  anuladoPorNombre: string | null;
  motivoAnulacion: string | null;
  /** El stock que dejó; `null` si está anulado (RF-20, RF-25). */
  saldo: number | null;
}

/** Qué movimientos pedir: los de un material, con el filtro de RF-21. */
export interface ConsultaDeMovimientos {
  materialId: string;
  desde?: string;
  hasta?: string;
  tipo?: TipoMovimiento;
}

/* ------------------------------------------------------------------------ */
/* Control Cantera (spec 010)                                                */
/* ------------------------------------------------------------------------ */

export const TIPOS_SITIO = ['cantera', 'planta', 'otro'] as const;
export type TipoSitio = (typeof TIPOS_SITIO)[number];

export const ETIQUETA_TIPO_SITIO: Record<TipoSitio, string> = {
  cantera: 'Cantera',
  planta: 'Planta',
  otro: 'Otro',
};

/** El nombre de un sitio o de un material de cantera. Mismos textos para los dos. */
const nombreDeCatalogo = (que: string) =>
  z
    .string({ error: `Falta el nombre del ${que}.` })
    .trim()
    .min(1, `Falta el nombre del ${que}.`)
    .max(120, `El nombre del ${que} es demasiado largo.`);

const tipoDeSitio = z.enum(TIPOS_SITIO, { error: 'Elija si es cantera, planta u otro.' });

/**
 * Un sitio de origen o destino (RF-1). `obraId` **solo lo usa la gerencia**; al
 * encargado de planta el servidor le pone la suya (RF-32), como en el almacén.
 */
export const sitioNuevo = z.object({
  nombre: nombreDeCatalogo('sitio'),
  tipo: tipoDeSitio,
  obraId: idOpcional,
});
export type SitioNuevo = z.input<typeof sitioNuevo>;

/** Corregir un sitio: ausente es «no se toca» (RF-4). */
export const sitioEditado = z.object({
  nombre: nombreDeCatalogo('sitio').optional(),
  tipo: tipoDeSitio.optional(),
});
export type SitioEditado = z.input<typeof sitioEditado>;

/** Un material de cantera (RF-2): solo nombre. Sin unidad ni cantidad (fuera de alcance). */
export const materialDeCanteraNuevo = z.object({
  nombre: nombreDeCatalogo('material'),
  obraId: idOpcional,
});
export type MaterialDeCanteraNuevo = z.input<typeof materialDeCanteraNuevo>;

export const materialDeCanteraEditado = z.object({
  nombre: nombreDeCatalogo('material').optional(),
});
export type MaterialDeCanteraEditado = z.input<typeof materialDeCanteraEditado>;

/** Un id elegido de una lista, con el texto de la regla si falta. */
const elegido = (mensaje: string) =>
  z.string({ error: mensaje }).trim().min(1, mensaje).max(64);

/** PR o metros: un entero o nada. Que esté en su lista lo dice la regla. */
const parteDeAbscisa = z
  .number({ error: 'La abscisa va en números enteros.' })
  .int('La abscisa va en números enteros.')
  .nullish()
  .transform((v) => v ?? null);

/**
 * Un viaje (RF-7, RF-34). `destino` es el id de un sitio o `DESTINO_OBRA`.
 *
 * La coherencia del destino con la abscisa —con la obra, PR y metros de sus listas;
 * con un sitio, ninguno y distinto del origen— la dice `faltasDelDestino`, la misma
 * función que usa la regla del viaje: el contrato no la vuelve a escribir. La
 * fecha posterior a hoy (RF-19) se mira en la ruta con `validarViaje`, porque
 * depende del reloj.
 *
 * No lleva quién registra (RF-22): lo pone el servidor desde la sesión.
 */
export const viajeNuevo = z
  .object({
    obraId: idOpcional,
    fecha: z
      .string({ error: MENSAJES_DE_VIAJE.fechaMalEscrita })
      .regex(/^\d{4}-\d{2}-\d{2}$/, MENSAJES_DE_VIAJE.fechaMalEscrita),
    hora: z
      .string({ error: MENSAJES_DE_VIAJE.horaMalEscrita })
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, MENSAJES_DE_VIAJE.horaMalEscrita),
    materialId: elegido(MENSAJES_DE_VIAJE.sinMaterial),
    vehiculoId: elegido(MENSAJES_DE_VIAJE.sinVolqueta),
    conductorId: elegido(MENSAJES_DE_VIAJE.sinConductor),
    origenId: elegido(MENSAJES_DE_VIAJE.sinOrigen),
    destino: elegido(MENSAJES_DE_VIAJE.sinDestino),
    pr: parteDeAbscisa,
    metros: parteDeAbscisa,
    /**
     * El número de vale, opcional y tal como se escribe (spec 023, RF-42 a RF-44). El
     * largo lo dice la regla (`validarViaje`), para que la falta salga en su campo; el
     * tope de aquí es solo para no recibir un texto de cualquier tamaño.
     */
    vale: z
      .string({ error: 'El número de vale va como texto.' })
      .max(200, MENSAJES_DE_VIAJE.valeLargo)
      .nullish()
      .transform((v) => valeLimpio(v)),
    /** Quien registra ya vio el aviso de vale repetido y lo guarda igual (RF-45). */
    valeRepetidoConfirmado: z.boolean().default(false),
  })
  .superRefine((viaje, contexto) => {
    for (const falta of faltasDelDestino(viaje)) {
      contexto.addIssue({ code: 'custom', path: [falta.campo], message: falta.mensaje });
    }
  });
export type ViajeNuevo = z.input<typeof viajeNuevo>;

export interface SitioDeCanteraFila {
  /** Spec 024, RF-32: lo registró el sistema desde un mensaje de WhatsApp. */
  desdeWhatsapp?: boolean;
  id: string;
  obraId: string;
  obraNombre: string | null;
  nombre: string;
  tipo: TipoSitio;
}

export interface MaterialDeCanteraFila {
  /** Spec 024, RF-32: lo registró el sistema desde un mensaje de WhatsApp. */
  desdeWhatsapp?: boolean;
  id: string;
  obraId: string;
  obraNombre: string | null;
  nombre: string;
}

/** Lo que el formulario de viaje ofrece para elegir, ya filtrado por el servidor. */
export interface OpcionesDeCantera {
  /** Sitios y materiales **vigentes** (RF-6, RF-9, RF-10). */
  sitios: SitioDeCanteraFila[];
  materiales: MaterialDeCanteraFila[];
  /** Solo las volquetas operativas de la obra (RF-8). */
  /** `nombre`: la placa, o la descripción si no tiene (spec 032, RF-13). */
  volquetas: { id: string; nombre: string; placa: string | null }[];
  /** Solo quien conduce u opera, activo y de la obra (RF-35). */
  conductores: { id: string; nombreCompleto: string; cargo: string | null }[];
}

/** Un viaje del listado, con nombres. `destino` es `null` si fue a la obra. */
export interface ViajeFila {
  id: string;
  obraId: string;
  fecha: string;
  hora: string;
  materialId: string;
  material: string;
  vehiculoId: string;
  volqueta: string;
  conductorId: string;
  conductor: string;
  origenId: string;
  origen: string;
  destinoId: string | null;
  destino: string | null;
  destinoObra: boolean;
  pr: number | null;
  metros: number | null;
  /** El número de vale, o `null` si no lo tiene (spec 023, RF-46, RF-49). */
  vale: string | null;
  /** ISO 8601. */
  registradoEn: string;
  registradoPorNombre: string | null;
  /** El mensaje de WhatsApp del que se aprobó, o `null` (spec 021, RF-47). */
  mensajeWhatsappId: string | null;
  anulado: boolean;
  anuladoEn: string | null;
  anuladoPorNombre: string | null;
  motivoAnulacion: string | null;
}

/**
 * Lo que responde registrar o anular un viaje. `aviso` no es un error: dice que la
 * bitácora de ese día ya está cerrada y no va a cambiar (RF-30).
 */
export interface ViajeRegistrado {
  viaje: ViajeFila;
  aviso: string | null;
}

/**
 * El 409 de un vale que ya está en otro viaje vigente de la obra (spec 023, RF-45):
 * no es un rechazo, es una pregunta. Se vuelve a pedir con `valeRepetidoConfirmado`.
 */
export interface ValeRepetido {
  error: string;
  aviso: 'valeRepetido';
  viajeRepetido: { id: string; fecha: string; hora: string; volqueta: string };
}

export interface ViajeAnulado {
  id: string;
  aviso: string | null;
}

/** Qué viajes pedir: los de una obra en un periodo (RF-20). */
export interface ConsultaDeViajes {
  obraId?: string | null;
  desde: string;
  hasta: string;
}

/** La sección «Control Cantera» de un parte, como la decide `canteraDelParte`. */
export type CanteraDelParteFila = CanteraDelParte<ViajeDelParte>;

/** Una foto de las «Fotos del día» de una bitácora (spec 027, RF-13 a RF-17, RF-25). */
export interface FotoDelDiaFila {
  id: string;
  /** La imagen: se pide a `/api/panel/media/:mediaId`, sin copia (RF-32). */
  mediaId: string;
  /** Por WhatsApp o subida en el panel con «Añadir fotografía» (cambio del 2026-10-14, RF-38). */
  origen: 'whatsapp' | 'panel';
  /** Quién la mandó; `null` si se subió en el panel. */
  autorNombre: string | null;
  /**
   * ISO 8601, en hora de Colombia en la pantalla: la de envío por WhatsApp (RF-15) o la de
   * subida en el panel (RF-38).
   */
  enviadoEn: string;
  /** El tipo de mensaje como lo nombra el historial: «Reporte diario», «Incidente»… (RF-16). */
  tipo: string;
  /** La descripción corta que hizo la IA del mensaje (RF-17); `null` si se subió en el panel. */
  descripcion: string | null;
  /** Quién la quitó, cuándo y por qué; `null` si sigue en la sección (RF-25). */
  quitada: { por: string | null; en: string; motivo: string } | null;
}

/** `POST /api/panel/partes/:id/fotos-del-dia/:fotoId/quitar`: quitar exige motivo (RF-24). */
export const fotoQuitada = z.object({
  motivo: z.string().trim().min(1, 'Escriba por qué la quita.').max(300),
});

export type FotoQuitada = z.input<typeof fotoQuitada>;

/** `GET /api/panel/partes/:id/fotos-del-dia`: las que se ven y, aparte, las quitadas. */
export interface FotosDelDiaFila {
  fotos: FotoDelDiaFila[];
  quitadas: FotoDelDiaFila[];
}

/* ------------------------------------------------------------------------ */
/* Laboratorio: granulometría (spec 018)                                     */
/* ------------------------------------------------------------------------ */

/**
 * Una masa en gramos: con decimales, nunca negativa (RF-33).
 *
 * El tope no es de la norma: es para que un dedo que se va sobre el cero no guarde
 * seis toneladas. La muestra más grande del formato ronda los siete kilos.
 */
const masa = z
  .number({ error: 'La masa va en números.' })
  .finite('La masa va en números.')
  .min(0, 'Una masa no puede ser negativa.')
  .max(1_000_000, 'Esa masa es demasiado grande: las masas van en gramos.');

/** En un alta, lo que no viene es «sin digitar» (`null`): el borrador nace a medias (RF-31). */
const masaNueva = masa.nullable().default(null);
/** En una corrección, ausente es «no se toca» y `null` es «se borra» (ver `AGENTS.md`). */
const masaParcial = masa.nullable().optional();

/** Texto del encabezado en un alta: lo vacío o lo ausente es `null`. */
const textoDelEnsayo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((v) => (v && v.length > 0 ? v : null));

/**
 * La masa retenida de cada tamiz, por su id. **Estricto**: un tamiz que no es de la
 * serie se rechaza en vez de guardarse en silencio, donde nadie lo leería.
 */
const retenidos = (celda: typeof masaParcial) =>
  z
    .object(
      Object.fromEntries(SERIE_DE_TAMICES.map((t) => [t.id, celda])) as Record<
        IdTamiz,
        typeof celda
      >,
    )
    .strict();

/**
 * Registrar un ensayo (RF-23 a RF-32). Todo es opcional: el borrador puede nacer
 * vacío y llenarse en varios días. Lo que exige el envío lo decide `validarEnsayo`.
 *
 * **No hay campo para porcentajes, tamaños ni veredicto**, y Zod descarta lo que no
 * está en el esquema: si llegan, se ignoran (RF-42). Los calcula el servidor.
 *
 * `obraId` solo lo usa la gerencia; a los demás el servidor les pone la suya.
 */
export const ensayoNuevo = z.object({
  obraId: idOpcional,
  material: textoDelEnsayo(160),
  fuente: textoDelEnsayo(160),
  localizacion: textoDelEnsayo(200),
  numeroInforme: textoDelEnsayo(40),
  fechaRecepcion: fechaDeJornadaZod.nullable().default(null),
  fechaEjecucion: fechaDeJornadaZod.nullable().default(null),
  franjaId: textoDelEnsayo(64),
  masas: z
    .object({ humeda: masaNueva, seca: masaNueva, tara: masaNueva, lavada: masaNueva })
    .default({ humeda: null, seca: null, tara: null, lavada: null }),
  retenidos: retenidos(masaParcial).default({}),
  observaciones: textoDelEnsayo(1000),
});

export type EnsayoNuevo = z.input<typeof ensayoNuevo>;

/**
 * Corregir un borrador o un devuelto (RF-22, RF-71). Escrito a mano, con los
 * `*Parcial`, por lo mismo que `obraEditada`: con los defaults del alta, corregir las
 * observaciones vaciaría las masas.
 *
 * Masas y retenidos llegan **solo los que cambian**, y el servidor los funde con los
 * guardados. La obra no se cambia corrigiendo.
 */
export const ensayoEditado = z.object({
  material: textoParcial(160),
  fuente: textoParcial(160),
  localizacion: textoParcial(200),
  numeroInforme: textoParcial(40),
  fechaRecepcion: fechaDeJornadaZod.nullable().optional(),
  fechaEjecucion: fechaDeJornadaZod.nullable().optional(),
  franjaId: idParcial,
  masas: z
    .object({ humeda: masaParcial, seca: masaParcial, tara: masaParcial, lavada: masaParcial })
    .strict()
    .optional(),
  retenidos: retenidos(masaParcial).optional(),
  observaciones: textoParcial(1000),
});

export type EnsayoEditado = z.input<typeof ensayoEditado>;

/** Devolver un ensayo enviado: con el comentario de qué corregir (RF-78, RF-79). */
export const devolucion = z.object({
  comentario: textoObligatorio(500, 'el comentario de la devolución'),
});

/** Quién firmó un paso del ensayo, como se imprime en el informe. */
export interface FirmaDelEnsayo {
  nombre: string;
  cargo: string | null;
  /** ISO 8601. */
  en: string;
}

/** Un renglón del listado de ensayos (RF-101). */
export interface EnsayoFila {
  id: string;
  obraId: string;
  obraCodigo: string;
  numeroInforme: string | null;
  material: string | null;
  fuente: string | null;
  franjaId: string | null;
  /** El nombre de la franja copiada al ensayo, no el del catálogo de hoy. */
  franja: string | null;
  fechaRecepcion: string | null;
  fechaEjecucion: string | null;
  veredicto: 'cumple' | 'no_cumple' | null;
  estado: EstadoVisibleEnsayo;
  /** ISO 8601. */
  registradoEn: string;
}

/** Un ensayo entero, para verlo, corregirlo o imprimirlo. */
export interface EnsayoDetalle extends EnsayoFila {
  obraNombre: string;
  localizacion: string | null;
  observaciones: string | null;
  masas: MasasDelEnsayo;
  retenidos: RetenidosDelEnsayo;
  /** La franja entera con que se juzga (RF-21). */
  franjaCopia: FranjaGranulometrica | null;
  /** Lo calculado por el servidor al guardar (RF-42). */
  resultado: ResultadoGranulometria | null;
  revisado: FirmaDelEnsayo | null;
  aprobado: FirmaDelEnsayo | null;
  /** El de la última devolución, mientras está devuelto (RF-81). */
  comentarioDevolucion: string | null;
  anulado: (FirmaDelEnsayo & { motivo: string }) | null;
  historia: EventoDelEnsayo[];
}

/** Lo que responde el listado: los ensayos y cuántos esperan aprobación (RF-105). */
export interface ConsultaDeEnsayos {
  ensayos: EnsayoFila[];
  pendientes: number;
}

/** Un ensayo de las bitácoras visto desde Laboratorio (spec 029, RF-26), con su obra. */
export type EnsayoDeObraFila = EnsayoDeObra & { obraCodigo: string };

/** Lo que responde `GET /api/panel/laboratorio/ensayos-de-obra` (spec 029). */
export interface ConsultaDeEnsayosDeObra {
  ensayos: EnsayoDeObraFila[];
}

/**
 * La parte de Control Calidad de Obra que viene del módulo (RF-106 a RF-112):
 * vigentes mientras el parte está abierto; fijados desde que se cierra;
 * `antes_del_modulo` si se cerró antes de que existiera.
 */
export interface GranulometriaDelParteFila {
  estado: 'vigentes' | 'fijados' | 'antes_del_modulo';
  ensayos: GranulometriaDelParte[];
}

/* ------------------------------------------------------------------------ */
/* Reportes de WhatsApp (spec 021)                                           */
/* ------------------------------------------------------------------------ */

/*
 * ── Lo que entrega la integración ──
 *
 * La propuesta de la IA llega en `snake_case`, como la escribe el modelo, y **se
 * guarda tal como llegó** (RF-27): por eso su forma es tolerante —todo opcional,
 * listas vacías por defecto y campos desconocidos conservados (`looseObject`)—.
 * Aquí solo se exige lo que la bandeja necesita para no romperse: la categoría y
 * que cada lista sea una lista. Leerla de verdad es trabajo de la resolución
 * contra los catálogos (T14), que no confía en la IA para los formatos.
 *
 * `esquema: 2` no es un adorno. La versión 1 —la que usaba la prueba de la fase 3—
 * no trae clima, personal ni maquinaria con operador, y aceptarla llenaría la
 * bandeja de reportes a medias que parecerían completos.
 */
const textoDeIa = z.string().nullish();
const numeroDeIa = z.number().nullish();
const numeroOTextoDeIa = z.union([z.number(), z.string()]).nullish();
const listaDeIa = <T extends z.ZodType>(fila: T) => z.array(fila).max(200).default([]);

export const propuestaDeIa = z.looseObject({
  categoria: z.string().trim().min(1, 'Falta la categoría.').max(60),
  resumen: textoDeIa,
  fecha_evento: textoDeIa,
  /** La hora de la marca de agua de la foto (spec 024, RF-16). */
  hora_foto: textoDeIa,
  complementa_a: textoDeIa,
  confianza: textoDeIa,
  requiere_revision: z.boolean().nullish(),
  motivo_revision: textoDeIa,
  clima: listaDeIa(
    z.looseObject({ condicion: textoDeIa, desde: textoDeIa, hasta: textoDeIa }),
  ),
  actividades: listaDeIa(
    z.looseObject({
      descripcion: textoDeIa,
      abscisa_inicio: textoDeIa,
      abscisa_fin: textoDeIa,
      longitud_m: numeroDeIa,
      ancho_m: numeroDeIa,
      espesor_m: numeroDeIa,
      volumen_m3: numeroDeIa,
      items_pago: listaDeIa(
        z.looseObject({
          codigo: textoDeIa,
          descripcion: textoDeIa,
          cantidad: numeroDeIa,
          unidad: textoDeIa,
          /** Spec 031, RF-64: el capítulo o la vía que dice el mensaje, si lo dice. */
          capitulo: textoDeIa,
        }),
      ),
    }),
  ),
  maquinaria: listaDeIa(
    z.looseObject({
      equipo: textoDeIa,
      operador: textoDeIa,
      // Spec 039, RF-15: con coma o con punto, también como texto.
      medidor_inicial: numeroOTextoDeIa,
      medidor_final: numeroOTextoDeIa,
      observacion: textoDeIa,
      /** Spec 026, RF-9, RF-16. */
      unidad_medidor: textoDeIa,
      tipo_equipo: textoDeIa,
      marca: textoDeIa,
    }),
  ),
  /**
   * Spec 038 (RF-9 a RF-9f): lo que la IA lee de un mensaje del grupo de una empresa —la
   * lista del día, los cambios de estado, los trabajos y el informe del personal de
   * mantenimiento—. Opcional: los grupos de obra no lo mandan. Su forma la lee
   * `PropuestaDeEmpresa` en `rules/bitacora-occ`.
   */
  occ: z
    .looseObject({
      lista: z
        .looseObject({
          fecha: textoDeIa,
          equipos: listaDeIa(
            z.looseObject({ equipo: textoDeIa, tipo: textoDeIa, marca: textoDeIa, estado: textoDeIa, motivo: textoDeIa }),
          ),
          notas: listaDeIa(z.looseObject({ texto: textoDeIa, equipo: textoDeIa })),
        })
        .nullish(),
      cambios: listaDeIa(
        z.looseObject({ equipo: textoDeIa, tipo: textoDeIa, marca: textoDeIa, estado: textoDeIa, texto: textoDeIa }),
      ),
      trabajos: listaDeIa(
        z.looseObject({
          equipo: textoDeIa,
          tipo: textoDeIa,
          marca: textoDeIa,
          tipo_trabajo: textoDeIa,
          descripcion: textoDeIa,
        }),
      ),
      informe: z
        .looseObject({
          fecha: textoDeIa,
          persona: textoDeIa,
          actividades: listaDeIa(z.looseObject({ descripcion: textoDeIa, equipo: textoDeIa })),
        })
        .nullish(),
      // RF-14: «Km final 74609 29/10/2026 LVY002».
      lecturas: listaDeIa(
        z.looseObject({ equipo: textoDeIa, tipo: textoDeIa, marca: textoDeIa, valor: numeroOTextoDeIa, unidad: textoDeIa }),
      ),
    })
    .nullish(),
  /**
   * Spec 030, RF-36 a RF-41: los mantenimientos que dice el mensaje. `clase` llega como
   * texto y se entiende al leerla: la IA puede escribir «cambio de aceite».
   */
  mantenimientos: listaDeIa(
    z.looseObject({
      equipo: textoDeIa,
      tipo_equipo: textoDeIa,
      marca: textoDeIa,
      clase: textoDeIa,
      resuelto: z.boolean().nullish(),
      // Spec 039, RF-15: también como texto («5.830 h»), y se lee con `leerLectura`.
      lectura: numeroOTextoDeIa,
      descripcion: textoDeIa,
    }),
  ),
  personal: listaDeIa(
    z.looseObject({
      nombre: textoDeIa,
      entrada: textoDeIa,
      salida: textoDeIa,
      observacion: textoDeIa,
      /** La hoja del archivo de donde salió la persona (spec 023, RF-62). */
      cargo_hoja: textoDeIa,
      /**
       * Las horas como las reporta la obra y la novedad (spec 025, RF-23, RF-24).
       * Número o texto: una entrega no se rechaza entera por un «8» entre comillas.
       */
      horas_laboradas: numeroOTextoDeIa,
      extra_diurnas: numeroOTextoDeIa,
      extra_nocturnas: numeroOTextoDeIa,
      novedad: textoDeIa,
    }),
  ),
  ensayos: listaDeIa(
    z.looseObject({
      tipo: textoDeIa,
      hora_inicio: textoDeIa,
      hora_fin: textoDeIa,
      responsable: textoDeIa,
      ubicacion: textoDeIa,
      resultado: numeroOTextoDeIa,
      unidad: textoDeIa,
      cumple: textoDeIa,
      observacion: textoDeIa,
      /** Spec 025, RF-42. */
      edad_dias: numeroOTextoDeIa,
    }),
  ),
  viajes: listaDeIa(
    z.looseObject({
      placa: textoDeIa,
      /** Cuántos viajes dice el renglón; uno si no lo dice (RF-87). */
      cantidad: numeroDeIa,
      material: textoDeIa,
      origen: textoDeIa,
      destino: textoDeIa,
      abscisa_llegada: textoDeIa,
      hora: textoDeIa,
      /** El número de vale, tal como lo leyó (spec 023, RF-50). */
      vale: textoDeIa,
      /** El conductor, como lo leyó (cambio de la 021 del 2026-10-08, RF-104). */
      conductor: textoDeIa,
    }),
  ),
  novedades: listaDeIa(z.looseObject({ tipo: textoDeIa, descripcion: textoDeIa })),
  /**
   * El reporte de almacén (spec 023, RF-19, RF-20). Entra por el mismo esquema 2: es
   * opcional, y una propuesta de antes no lo trae.
   */
  almacen: z
    .looseObject({
      ingresos: listaDeIa(
        z.looseObject({
          material: textoDeIa,
          cantidad: numeroDeIa,
          unidad: textoDeIa,
          entregado_por: textoDeIa,
          observacion: textoDeIa,
        }),
      ),
      salidas: listaDeIa(
        z.looseObject({
          material: textoDeIa,
          cantidad: numeroDeIa,
          unidad: textoDeIa,
          recibido_por: textoDeIa,
          para_que: textoDeIa,
        }),
      ),
    })
    .nullish(),
});

export type PropuestaDeIa = z.infer<typeof propuestaDeIa>;

/** Los tipos de mensaje que guarda la captura. */
export const TIPOS_DE_MENSAJE_WHATSAPP = ['texto', 'imagen', 'documento', 'audio', 'video', 'otro'] as const;

/** `POST /api/integraciones/whatsapp/mensajes` (RF-1). */
export const entregaDeWhatsapp = z.object({
  esquema: z.literal(2, { error: 'La integración tiene que mandar la propuesta con el esquema 2.' }),
  grupo: z.object({
    // El JID de un grupo de WhatsApp. Un chat privado (`…@s.whatsapp.net`) no es de
    // ninguna obra y la integración no debería mandarlo (fuera de alcance).
    id: z.string().trim().regex(/^[\w.-]+@g\.us$/, 'El grupo no es un grupo de WhatsApp.'),
    nombre: textoObligatorio(200, 'el nombre del grupo'),
  }),
  mensaje: z.object({
    id: textoObligatorio(200, 'el id del mensaje'),
    autorId: textoObligatorio(200, 'el autor'),
    autorNombre: textoOpcional(200),
    enviadoEn: z.iso.datetime({ offset: true, error: 'La fecha del mensaje va en ISO 8601.' }),
    tipo: z.enum(TIPOS_DE_MENSAJE_WHATSAPP),
    texto: textoOpcional(20000),
    tieneArchivo: z.boolean().default(false),
  }),
  propuesta: propuestaDeIa,
});

export type EntregaDeWhatsapp = z.input<typeof entregaDeWhatsapp>;

/*
 * ── El Drive de la obra (spec 052) ──
 *
 * n8n manda cada 5 minutos el listado **completo** de la carpeta, no los cambios (plan,
 * «Inventario»). Por eso aquí no hay ids de versión ni operaciones: un archivo con su
 * fecha de modificación, y el servidor decide qué pedir con `cambiosDelInventario`.
 *
 * El tope de archivos es holgado a propósito: una carpeta de obra con años de oficios
 * llega a miles. Pasado el tope, la entrega se rechaza entera antes que tomar una
 * parte y retirar el resto.
 */
const ARCHIVOS_POR_INVENTARIO = 20_000;

const archivoDelInventario = z.object({
  driveId: textoObligatorio(200, 'el id del archivo en Drive'),
  nombre: textoObligatorio(500, 'el nombre del archivo'),
  /** La subcarpeta dentro de la raíz. En la raíz puede faltar. */
  ruta: z.string().trim().max(1000).default(''),
  mime: textoObligatorio(200, 'el tipo del archivo'),
  modificadoEn: z.iso.datetime({ offset: true, error: 'La fecha de modificación va en ISO 8601.' }),
  tamano: z.number().int('El tamaño va en bytes, sin decimales.').min(0, 'El tamaño no puede ser negativo.'),
  /** La dirección del archivo en Drive, para abrir lo que no se copia (RF-41). */
  enlace: z.url({ error: 'El enlace del archivo no es una dirección.' }).max(2000).nullish().transform((v) => v ?? null),
});

/** `POST /api/integraciones/drive/inventario` (RF-1, RF-6, RF-19 a RF-21, RF-34, RF-40). */
export const inventarioDelDrive = z.object({
  carpeta: z.object({
    id: textoObligatorio(200, 'el id de la carpeta'),
    nombre: textoObligatorio(500, 'el nombre de la carpeta'),
  }),
  /**
   * Spec 059 (RF-1, RF-26): de dónde viene. Opcional en la forma para que el flujo viejo del
   * Drive, que no lo manda, reciba un 410 que lo diga, y no un 422 de forma.
   */
  origen: z.string().trim().max(20).optional(),
  /** Solo `true` si n8n listó todas las subcarpetas sin error: sin eso, no se retira nada. */
  completo: z.boolean({ error: 'Falta decir si el inventario está completo.' }),
  archivos: z.array(archivoDelInventario).max(ARCHIVOS_POR_INVENTARIO, 'El inventario trae demasiados archivos.'),
});

export type InventarioDelDriveEntregado = z.input<typeof inventarioDelDrive>;

/**
 * `PUT /api/integraciones/drive/archivos?carpeta=&archivo=&modificado=` (RF-1, RF-4, RF-17).
 * La versión va en la dirección y los bytes en el cuerpo: así un archivo de 40 MB no viaja en
 * base64 dentro de un JSON, y un reintento repite la misma dirección. `modificado` es el que
 * el inventario devolvió en `pedir`.
 */
export const subidaAlDrive = z.object({
  carpeta: textoObligatorio(200, 'la carpeta'),
  archivo: textoObligatorio(200, 'el id del archivo en Drive'),
  modificado: z.iso.datetime({ offset: true, error: 'La fecha de modificación va en ISO 8601.' }),
});

/** `PATCH /api/panel/drive/carpetas/:id` (RF-8, RF-9): la obra a la que pasa la carpeta. */
export const carpetaAsociada = z.object({
  obraId: textoObligatorio(64, 'la obra'),
});

/** Una versión de un documento en la lista del panel (RF-30, RF-32). */
export interface VersionDelDriveFila {
  id: string;
  modificadoEnDrive: string;
  estado: 'pendiente' | 'leyendo' | 'leido' | 'no_se_pudo';
  motivo: string | null;
  resumen: string | null;
  /** La copia; `null` si pasa de 50 MB y se abre en el Drive (RF-41). */
  mediaId: string | null;
  bytes: number | null;
  vigente: boolean;
}

/** Un documento del Drive de la obra (RF-29 a RF-32). */
export interface DocumentoDelDriveFila {
  id: string;
  nombre: string;
  subcarpeta: string;
  /** El tipo del archivo, para decidir si se abre en el navegador o se descarga. */
  mime: string;
  /** La dirección del archivo en Drive, para lo que no tiene copia (RF-41). */
  enlace: string | null;
  retirado: boolean;
  /** Spec 059 (RF-39): de dónde viene: SharePoint, o el Drive que ya no se actualiza. */
  origen: OrigenDeCarpeta;
  modificadoEnDrive: string;
  estado: { clave: 'leido' | 'en_espera' | 'leyendo' | 'no_se_pudo' | 'retirado'; texto: string };
  resumen: string | null;
  versiones: VersionDelDriveFila[];
}

/** Una carpeta del Drive conectada a Kontrola (RF-8 a RF-10, RF-34). */
export interface CarpetaDelDriveFila {
  id: string;
  nombre: string;
  /** Spec 059: solo las de SharePoint se asocian (RF-27). */
  origen: OrigenDeCarpeta;
  obraId: string | null;
  obraNombre: string | null;
  ultimaEntregaEn: string | null;
  archivosEnLaUltimaEntrega: number | null;
}

/** `GET /api/panel/drive/documentos`: la carpeta de la obra y sus documentos. Sin carpeta, `null`. */
export interface ListaDelDrive {
  /**
   * La carpeta de SharePoint de la obra, cuya última entrega se vigila (spec 059, RF-41). Sin
   * ella, `null`, aunque la obra tuviera la del Drive anterior (RF-49, D12).
   */
  carpeta: CarpetaDelDriveFila | null;
  documentos: DocumentoDelDriveFila[];
}

/** Lo que responde el inventario: qué versiones subir, y cuánto cambió. */
export interface RespuestaDelInventario {
  pedir: { driveId: string; modificadoEn: string }[];
  nuevos: number;
  renombrados: number;
  retirados: number;
  vuelven: number;
  demasiadoGrandes: number;
  /** Solo si hubo retiros que no se aplicaron porque el inventario no era aceptable. */
  sinRetirar?: number;
}

/*
 * ── El correo de la obra (spec 053) ──
 */

/** Correos por entrega: n8n manda los de 2 días; con más, que pagine. */
const MENSAJES_POR_ENTREGA = 500;

/**
 * Lo que se guarda del texto de un correo. Un hilo largo arrastra cada respuesta citada, y
 * rechazar la entrega por eso la haría fallar en cada vuelta (n8n la repite): se recorta.
 */
const CARACTERES_DEL_TEXTO = 100_000;

/** Una dirección de correo, en minúsculas: es como se comparan (`direccionDe`). */
const correoElectronico = z.email({ error: 'El buzón no es una dirección de correo.' }).max(320).transform((v) => v.toLowerCase());

const adjuntoEntregado = z.object({
  /**
   * La parte del correo donde va el adjunto (el `partId` de Gmail: «1», «2.1»…). **No** el
   * `attachmentId`: Gmail lo cambia en cada consulta, y con él cada vuelta de n8n vería un
   * adjunto nuevo y lo subiría otra vez. La parte no cambia mientras el correo exista.
   */
  id: textoObligatorio(200, 'la parte del adjunto'),
  nombre: textoObligatorio(500, 'el nombre del adjunto'),
  mime: textoObligatorio(200, 'el tipo del adjunto'),
  tamano: z.number().int('El tamaño va en bytes, sin decimales.').min(0, 'El tamaño no puede ser negativo.'),
});

const mensajeEntregado = z.object({
  gmailId: textoObligatorio(200, 'el id del correo en Gmail'),
  hiloId: textoObligatorio(200, 'el id del hilo en Gmail'),
  /** «Nombre <correo>» tal como lo trae Gmail; la dirección se saca al comparar. */
  de: textoObligatorio(1000, 'el remitente'),
  para: z.array(z.string().trim().max(1000)).max(200).default([]),
  copia: z.array(z.string().trim().max(1000)).max(200).default([]),
  asunto: z
    .string()
    .default('')
    .transform((v) => v.trim().slice(0, 1000)),
  fecha: z.iso.datetime({ offset: true, error: 'La fecha del correo va en ISO 8601.' }),
  texto: z
    .string()
    .default('')
    .transform((v) => v.slice(0, CARACTERES_DEL_TEXTO)),
  /** Los encabezados que sirven (`Message-ID`, `In-Reply-To`, `Auto-Submitted`…). */
  encabezados: z.record(z.string().max(200), z.string().max(2000)).default({}),
  /** Las etiquetas de Gmail: `INBOX`, `SENT`, `CATEGORY_PROMOTIONS`… */
  etiquetas: z.array(z.string().max(200)).max(100).default([]),
  adjuntos: z.array(adjuntoEntregado).max(100).default([]),
});

/**
 * `POST /api/integraciones/correo/mensajes` (RF-1, RF-2, RF-7, RF-10, RF-43): los correos del
 * buzón de los últimos 2 días, recibidos y enviados. Repetirlos es lo normal: Kontrola ignora
 * los que ya tiene (RF-6).
 */
export const entregaDelCorreo = z.object({
  buzon: correoElectronico,
  mensajes: z.array(mensajeEntregado).max(MENSAJES_POR_ENTREGA, 'La entrega trae demasiados correos: que n8n la parta.'),
});

export type EntregaDelCorreo = z.output<typeof entregaDelCorreo>;

/** Lo que responde la entrada del correo. */
export interface RespuestaDeLaEntregaDelCorreo {
  /** Los correos que no se tenían. */
  nuevos: number;
  /** Los que ya estaban: lo normal, porque n8n manda los de 2 días en cada vuelta. */
  repetidos: number;
  /**
   * Los adjuntos que n8n tiene que subir: los de la entrega que todavía no tienen copia, de
   * hasta 25 MB (RF-2, RF-3). Lo que ya se pidió y no ha subido se vuelve a pedir.
   */
  subir: { mensaje: string; adjunto: string }[];
  /** Los adjuntos de más de 25 MB que llegaron en esta entrega: no se copian, se abren en Gmail. */
  demasiadoGrandes: number;
  /** Los borradores que esta entrega dejó «Respondido fuera de Kontrola» (RF-54). */
  bloqueados: number;
}

/**
 * `POST /api/panel/correo/borradores/:id/aprobar` (RF-39, RF-44 a RF-48): a quién va la respuesta y
 * qué se le adjunta. El texto no viaja aquí: sale el del borrador tal como quedó (RF-37), con la
 * firma de quien aprueba (RF-49). Un «para» vacío pasa el contrato y lo rechaza la ruta (422),
 * después de quitar el propio buzón: así el mensaje dice qué falta.
 */
export const aprobacionDeBorrador = z.object({
  para: z.array(z.email({ error: 'Un destinatario no es una dirección de correo.' }).max(320)).max(50),
  copia: z.array(z.email({ error: 'Una copia no es una dirección de correo.' }).max(320)).max(50).default([]),
  /** Documentos del Drive o de Documentos de la obra, como ids de `media` (RF-48). */
  adjuntos: z.array(textoObligatorio(64, 'el archivo adjunto')).max(10, 'Se adjuntan hasta 10 archivos.').default([]),
});

/**
 * `POST /api/integraciones/correo/salida` (RF-50, RF-52): n8n avisa cómo le fue con un envío. Con
 * `gmailId` salió (es el id que Gmail le dio a la respuesta); con `error`, no salió y por qué. Uno
 * de los dos, nunca ambos.
 */
export const confirmacionDeSalida = z.union([
  z.strictObject({ id: textoObligatorio(64, 'el envío'), gmailId: textoObligatorio(200, 'el id de Gmail de la respuesta') }),
  z.strictObject({ id: textoObligatorio(64, 'el envío'), error: textoObligatorio(2000, 'el motivo del error') }),
]);

/** Una respuesta aprobada que n8n tiene que enviar (RF-45, RF-48). */
export interface EnvioPorSalir {
  id: string;
  buzon: string;
  /** El hilo de Gmail. */
  hiloId: string;
  /** El id de Gmail del correo que se responde: con él, n8n responde en el mismo hilo. */
  respondeA: string;
  /** Su `Message-ID`, por si n8n arma la respuesta a mano (`In-Reply-To`). */
  mensajeId: string | null;
  asunto: string;
  texto: string;
  para: string[];
  copia: string[];
  /** Se bajan de `GET /api/integraciones/correo/salida/:id/adjuntos/:adjunto`, con el mismo token. */
  adjuntos: { id: string; nombre: string; mime: string }[];
}

/** Una fila de la bandeja: un hilo, con su último correo recibido y el estado de su borrador vigente (RF-33 a RF-35). */
export interface FilaDeLaBandeja {
  hiloId: string;
  /** El último correo recibido del hilo. */
  mensajeId: string;
  de: string;
  asunto: string;
  fecha: string;
  estado: { clave: EstadoDelCorreo; texto: string };
  /** Por qué se clasificó así (RF-17), o que vino por la lista fija (RF-18). */
  motivoClasificacion: string | null;
  porListaFija: boolean;
  /** El borrador vigente del hilo, si tiene. */
  borradorId: string | null;
  /** Cuántos correos tiene el hilo, con los del historial y los enviados. */
  correos: number;
}

/** `GET /api/panel/correo/bandeja` (RF-33 a RF-36, RF-43). Sin buzón conectado, `buzon: null`. */
export interface BandejaDelCorreo {
  buzon: { id: string; obraId: string | null; ultimaEntregaEn: string | null } | null;
  correos: FilaDeLaBandeja[];
}

export interface AdjuntoDelHiloFila {
  id: string;
  nombre: string;
  mime: string;
  bytes: number | null;
  /** La copia, que se abre por `/api/panel/media/:id`; `null` si pasa de 25 MB y se abre en Gmail. */
  mediaId: string | null;
  estado: 'pendiente' | 'leyendo' | 'leido' | 'no_se_pudo';
  motivo: string | null;
}

export interface MensajeDelHiloFila {
  id: string;
  de: string;
  para: string[];
  copia: string[];
  asunto: string;
  fecha: string;
  texto: string;
  /** Lo escribió el buzón: desde Kontrola o desde Gmail (RF-10, RF-56). */
  saliente: boolean;
  /** Un saliente que no salió por Kontrola: se respondió desde Gmail (RF-56). */
  desdeGmail: boolean;
  historial: boolean;
  clasificacion: 'pendiente' | 'responder' | 'sin_respuesta';
  motivoClasificacion: string | null;
  adjuntos: AdjuntoDelHiloFila[];
}

export interface EnvioDelBorradorFila {
  id: string;
  estado: 'por_enviar' | 'enviando' | 'enviado' | 'no_se_envio';
  texto: string;
  para: string[];
  copia: string[];
  /** Los documentos que salieron con la respuesta, con su nombre del Drive o de Documentos (RF-50). */
  adjuntos: { mediaId: string; nombre: string }[];
  aprobadoPor: string;
  aprobadoEn: string;
  enviadoEn: string | null;
  motivo: string | null;
}

export interface BorradorDelHiloFila {
  id: string;
  respondeA: string;
  estado: 'redactando' | 'listo' | 'no_se_pudo' | 'reemplazado' | 'descartado' | 'fuera_de_kontrola' | 'aprobado';
  /** El vigente del hilo: el último que no fue reemplazado (RF-65). */
  vigente: boolean;
  textoPropuesto: string | null;
  texto: string | null;
  fuentes: { tipo: 'consulta' | 'drive' | 'mensaje' | 'adjunto'; etiqueta: string; ruta: string | null; mediaId?: string | null }[];
  faltantes: string[];
  advertencias: string[];
  motivo: string | null;
  corregidoPor: string | null;
  corregidoEn: string | null;
  descartadoPor: string | null;
  descartadoEn: string | null;
  motivoDescarte: string | null;
  creadoEn: string;
  envio: EnvioDelBorradorFila | null;
}

/** `GET /api/panel/correo/hilos/:id` (RF-7, RF-24, RF-25, RF-50, RF-56, RF-65). */
export interface HiloDelCorreo {
  id: string;
  asunto: string;
  buzon: string;
  obraId: string | null;
  mensajes: MensajeDelHiloFila[];
  /** Del más nuevo al más viejo; el primero que tenga `vigente` es el que se revisa. */
  borradores: BorradorDelHiloFila[];
  /** A quién se propone responder el borrador vigente (RF-46). */
  destinatariosPropuestos: { para: string[]; copia: string[] } | null;
  /**
   * D9: la firma que llevaría la respuesta si quien mira la aprueba, para verla antes de enviar.
   * `null` si no puede aprobar o el buzón no tiene obra.
   */
  firma: string | null;
}

/** `PATCH /api/panel/correo/borradores/:id` (RF-37, RF-38): el texto corregido del borrador. */
export const correccionDeBorrador = z.object({
  texto: z.string().trim().min(1, 'El borrador no puede quedar vacío.').max(20_000, 'El borrador pasa de 20 000 caracteres.'),
});

/**
 * `POST /api/panel/correo/borradores/:id/descartar` (RF-40): por qué se descarta. Vacío pasa el
 * contrato y lo rechaza la ruta (422), para decir qué falta.
 */
export const descarteDeBorrador = z.object({
  motivo: z.string().max(1000).default(''),
});

/** `PATCH /api/panel/correo/buzones/:id` (RF-11, RF-12): la obra a la que pasa el buzón. */
export const buzonAsociado = z.object({
  obraId: textoObligatorio(64, 'la obra'),
});

/** `POST /api/panel/correo/lista-fija` (RF-19): un remitente o un dominio para la lista de una obra. */
export const remitenteDeListaFija = z.object({
  obraId: textoObligatorio(64, 'la obra'),
  patron: textoObligatorio(320, 'la dirección o el dominio'),
});

/** Un buzón que todavía no tiene obra, para que la gerencia lo conecte (RF-11, RF-13). */
export interface BuzonSinObraFila {
  id: string;
  ultimaEntregaEn: string | null;
  correos: number;
}

/** Un remitente de la lista fija de una obra (RF-19). */
export interface RemitenteDeListaFijaFila {
  id: string;
  patron: string;
  agregadoPor: string;
  agregadoEn: string;
}

/** Lo que responde la aprobación: la respuesta ya quedó por enviar (D7). */
export interface EnvioAprobado {
  envioId: string;
  estado: 'por_enviar';
  texto: string;
  para: string[];
  copia: string[];
  adjuntos: string[];
  aprobadoEn: string;
}

/**
 * `PUT /api/integraciones/correo/adjuntos?buzon=&mensaje=&adjunto=` (RF-2, RF-3, RF-6): los bytes
 * de un adjunto que la entrega pidió en `subir`. Van en la dirección para que un reintento repita
 * la misma, y los bytes en el cuerpo, no en base64 dentro de un JSON.
 */
export const subidaDeAdjunto = z.object({
  buzon: correoElectronico,
  mensaje: textoObligatorio(200, 'el id del correo en Gmail'),
  adjunto: textoObligatorio(200, 'la parte del adjunto'),
});

/*
 * ── Lo que corrige y aprueba el residente ──
 *
 * La propuesta corregida tiene la forma de `ReporteDelDia` (`rules/whatsapp`), la
 * misma para todas las categorías: un incidente es un reporte con solo notas, y un
 * resultado de laboratorio, uno con solo ensayos. Así hay una sola pantalla de
 * corrección y una sola regla de faltas.
 *
 * Es **tolerante a propósito**: guardar una corrección a medias es válido (RF-26);
 * lo que falta se exige al aprobar, con `faltasDelReporte` (RF-64), no aquí.
 */
const idDeElegido = z.string().trim().max(64).nullable();
const textoDeCorreccion = (max: number) => z.string().max(max).nullable();
const numeroDeCorreccion = z.number().finite().nullable();

const abscisaCorregida = z.object({ pr: z.number().int().nullable(), metros: z.number().int().nullable() });
const ubicacionCorregida = z.union([
  // Spec 025, RF-31: un tramo. Primero: un objeto con «desde» no es una abscisa.
  z.object({ desde: abscisaCorregida, hasta: abscisaCorregida }),
  abscisaCorregida,
  z.object({ lugar: textoDeCorreccion(200) }),
]);

export const reporteCorregido = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha va como AAAA-MM-DD.').nullable(),
  clima: z
    .array(
      z.object({
        condicion: textoDeCorreccion(40),
        desde: textoDeCorreccion(5),
        hasta: textoDeCorreccion(5),
      }),
    )
    .max(12),
  actividades: z
    .array(
      z.object({
        clave: textoDeCorreccion(20),
        itemEscrito: textoDeCorreccion(40),
        /** Spec 031: el capítulo del presupuesto vigente, reconocido o elegido al atender. */
        capituloId: z.string().trim().max(64).nullable().optional(),
        capituloEscrito: textoDeCorreccion(200).optional(),
        texto: textoDeCorreccion(500).optional(),
        unidad: textoDeCorreccion(20).optional(),
        descripcion: z.string().max(1000).optional(),
        longitud: numeroDeCorreccion.optional(),
        ancho: numeroDeCorreccion.optional(),
        alto: numeroDeCorreccion.optional(),
        cantidad: numeroDeCorreccion.optional(),
      }),
    )
    .max(40),
  maquinaria: z
    .array(
      z.object({
        vehiculoId: idDeElegido,
        escrito: z.string().max(200),
        operadorId: idDeElegido,
        operadorEscrito: textoDeCorreccion(200),
        medidorInicial: numeroDeCorreccion,
        medidorFinal: numeroDeCorreccion,
        observaciones: z.string().max(1000),
        // Spec 026: opcionales, lo de antes no los trae.
        unidad: z.enum(['odometro', 'horometro']).nullish(),
        conflicto: z.boolean().optional(),
        tipoId: textoDeCorreccion(60).optional(),
        marcaEscrita: textoDeCorreccion(100).optional(),
      }),
    )
    .max(40),
  personal: z
    .array(
      z.object({
        usuarioId: idDeElegido,
        escrito: z.string().max(200),
        entrada: textoDeCorreccion(5),
        salida: textoDeCorreccion(5),
        observaciones: z.string().max(1000),
        // Con valor por defecto: las propuestas corregidas antes de la spec 023 no lo traen.
        hoja: textoDeCorreccion(100).default(null),
        // Spec 025, RF-23 a RF-27: opcionales, lo de antes no los trae.
        horasLaboradas: numeroDeCorreccion.optional(),
        extraDiurnas: numeroDeCorreccion.optional(),
        extraNocturnas: numeroDeCorreccion.optional(),
        novedad: z.enum(IDS_DE_NOVEDAD).nullish(),
      }),
    )
    .max(80),
  ensayos: z
    .array(
      z.object({
        ensayo: textoDeCorreccion(60),
        escrito: z.string().max(200),
        horaInicio: textoDeCorreccion(5),
        horaFin: textoDeCorreccion(5),
        responsable: textoDeCorreccion(200),
        ubicacion: ubicacionCorregida.nullable(),
        observacion: textoDeCorreccion(1000),
        // Spec 025, RF-42: opcionales, lo de antes no los trae.
        edadDias: numeroDeCorreccion.optional(),
        resultado: numeroDeCorreccion.optional(),
        unidad: textoDeCorreccion(20).optional(),
        cumple: z.enum(['si', 'no']).nullish(),
      }),
    )
    .max(40),
  viajes: z
    .array(
      z.object({
        vehiculoId: idDeElegido,
        materialId: idDeElegido,
        origenId: idDeElegido,
        destino: idDeElegido,
        pr: z.number().int().nullable(),
        metros: z.number().int().nullable(),
        hora: textoDeCorreccion(5),
        conductorId: idDeElegido,
        // Spec 023: el largo lo dice la regla del viaje al aprobar (`validarViaje`).
        vale: textoDeCorreccion(200).default(null),
        // Cambio de la 021 del 2026-10-08: lo corregido antes no los trae.
        conductorEscrito: textoDeCorreccion(200).default(null),
        conductorPor: z.enum(CAMINOS_DEL_CONDUCTOR as [CaminoDelConductor, ...CaminoDelConductor[]]).nullable().default(null),
        // Spec 024: lo escrito en el reporte; lo corregido antes no lo trae.
        placaEscrita: textoDeCorreccion(200).default(null),
        materialEscrito: textoDeCorreccion(200).default(null),
        origenEscrito: textoDeCorreccion(200).default(null),
        destinoEscrito: textoDeCorreccion(200).default(null),
      }),
    )
    .max(200),
  notas: z.string().max(4000),
  /** Spec 023. Vacío por defecto: lo corregido antes no lo trae. */
  almacen: z
    .array(
      z.object({
        tipo: z.enum(['ingreso', 'salida']),
        materialId: idDeElegido,
        materialNuevo: z
          .object({
            nombre: z.string().max(200),
            unidad: z.enum(IDS_UNIDAD as [UnidadAlmacen, ...UnidadAlmacen[]]).nullable(),
          })
          .nullable(),
        escrito: z.string().max(200),
        cantidad: z.number().int().nullable(),
        unidadEscrita: textoDeCorreccion(40),
        unidad: z.enum(IDS_UNIDAD as [UnidadAlmacen, ...UnidadAlmacen[]]).nullable(),
        responsable: z.string().max(200),
        paraQue: z.string().max(500),
        observacion: z.string().max(500),
      }),
    )
    .max(60)
    .default([]),
  // Spec 030, RF-36 a RF-41: opcional, lo de antes no lo trae.
  mantenimientos: z
    .array(
      z.object({
        vehiculoId: idDeElegido,
        escrito: z.string().max(200),
        clase: z.enum(CLASES_DE_MANTENIMIENTO).nullable(),
        resuelto: z.boolean(),
        lectura: numeroDeCorreccion,
        descripcion: z.string().max(1000),
        conflicto: z.boolean().optional(),
      }),
    )
    .max(40)
    .optional(),
}) satisfies z.ZodType<ReporteDelDia>;

/** La versión que leyó quien corrige o decide (RF-29). */
const versionLeida = z.number({ error: 'Falta la versión de la propuesta que se leyó.' }).int().min(0);

/** `PATCH /api/panel/whatsapp/propuestas/:id` (RF-26). */
export const propuestaCorregida = z.object({
  version: versionLeida,
  propuesta: reporteCorregido,
});

/**
 * `POST /api/panel/whatsapp/propuestas/:id/personas` (spec 023, RF-57 a RF-68).
 *
 * Lleva la propuesta tal como se ve en pantalla, como una corrección: el servidor
 * registra a las personas y la guarda con su `usuarioId` en cada renglón.
 */
export const personasDesdeLaBandeja = z.object({
  version: versionLeida,
  propuesta: reporteCorregido,
  personas: z
    .array(
      z.object({
        seccion: z.enum(['personal', 'maquinaria'], { error: 'Esa sección no tiene personas.' }),
        renglon: z.number().int().min(0),
        nombre: textoObligatorio(160, 'el nombre completo'),
        // RF-61: de la lista cerrada, o «sin definir».
        cargo: z
          .enum(IDS_CARGO as [Cargo, ...Cargo[]], { error: 'Ese cargo no existe.' })
          .nullable(),
      }),
    )
    .min(1, 'No hay personas para registrar.')
    .max(80),
});
export type PersonasDesdeLaBandeja = z.input<typeof personasDesdeLaBandeja>;

/**
 * `POST /api/panel/whatsapp/propuestas/:id/aprobar` (RF-30 a RF-51, RF-96).
 *
 * Las fotos se eligen al aprobar y van todas a «Fotografía del día» (spec 039, RF-4):
 * ya no se piden por actividad. `soloViajes` es lo que se ofrece con la bitácora del
 * día cerrada.
 */
export const aprobacion = z.object({
  version: versionLeida,
  propuesta: reporteCorregido,
  fotos: z
    .object({
      delDia: z.array(z.string().trim().min(1).max(64)).max(50).default([]),
    })
    .default({ delDia: [] }),
  soloViajes: z.boolean().default(false),
});

export type Aprobacion = z.input<typeof aprobacion>;

/** `POST …/descartar` (RF-54, RF-55). */
export const descarte = z.object({
  version: versionLeida,
  motivo: textoObligatorio(500, 'el motivo del descarte'),
});

/** `POST …/devolver`: un ignorado vuelve a pendiente (RF-25). */
export const devolucionAPendiente = z.object({ version: versionLeida });

/** Un grupo de WhatsApp en la lista de la gerencia (RF-8 a RF-10). */
export interface GrupoFila {
  id: string;
  nombre: string;
  obraId: string | null;
  obraNombre: string | null;
  /** Spec 038 (RF-3): la empresa del grupo, si es de OCC o de Geolab y no de una obra. */
  empresaId: EmpresaId | null;
  empresaNombre: string | null;
  asociadoEn: string | null;
  pendientes: number;
  ultimoMensajeEn: string | null;
}

/** Un mensaje en la lista de la bandeja (RF-16 a RF-19). */
export interface PropuestaFila {
  id: string;
  enviadoEn: string;
  autorNombre: string | null;
  grupoNombre: string;
  /** Nula si es del grupo de una empresa (spec 038, RF-25): entonces `obraNombre` es la empresa. */
  obraId: string | null;
  obraNombre: string;
  /** La empresa, si es del grupo de una empresa (spec 038, RF-25). */
  empresaId?: EmpresaId | null;
  categoria: string | null;
  resumen: string | null;
  motivoRevision: string | null;
  estado: EstadoMensajeWhatsapp;
  /** Fotos y documentos, los suyos y los de los mensajes que lo complementan. */
  archivos: number;
  complementos: number;
  viajesAprobados: boolean;
  /** Spec 024: el día al que fue, y qué se guardó y dónde (RF-58, RF-59). */
  fechaHecho: string | null;
  resultado: ResultadoDelMensaje | null;
}

/** Lo que el sistema guardó de un mensaje, para el historial (spec 024, RF-58, RF-59). */
export interface ResultadoDelMensaje {
  /** `bitacora_empresa`: la bitácora de OCC (spec 038). */
  modulo?: 'cantera' | 'almacen' | 'bitacora' | 'bitacora_empresa';
  /** Los ids de los viajes o movimientos guardados; en una empresa, el de su bitácora. */
  guardados?: string[];
  repetidos?: number;
  apartados?: number;
  /** Spec 060: los que quedaron sin confirmar en la bitácora del día. */
  sinConfirmar?: number;
  /** Spec 060: llegó con el día cerrado, y lo suyo está en el anexo de esa bitácora. */
  anexo?: boolean;
  /** Spec 061: dice lo mismo que otro reporte de ese día, y no se guardó nada de él. */
  identico?: boolean;
  creados?: number;
  /** La bitácora a la que fue, si fue a una. */
  parteId?: string | null;
  /** Spec 038: el día de la bitácora de la empresa, y si la lista decía un día dudoso. */
  fecha?: string;
  fechaDudosa?: boolean;
  /** Spec 038 (RF-9h): lo que fue a Mantenimientos. */
  mantenimientos?: { guardados?: string[]; resueltos?: number };
}

/** Un archivo del mensaje o de sus complementos, servido por `/api/panel/media/:id`. */
export interface ArchivoDeLaPropuesta {
  id: string;
  mensajeId: string;
  mime: string;
}

/** Cómo está la bitácora del día del hecho, para avisar antes de aprobar (RF-40 a RF-43). */
export type EstadoDeLaBitacoraDelDia = 'no_existe' | 'abierta' | 'cerrada';

/** `GET /api/panel/whatsapp/propuestas/:id` (RF-17 a RF-22, RF-60 a RF-62, RF-89). */
export interface DetalleDePropuesta extends PropuestaFila {
  texto: string | null;
  version: number;
  /**
   * Spec 024: el sistema guarda solo lo que llega, y la propuesta ya no se corrige, se
   * aprueba ni se descarta aquí (RF-70). Con el guardado automático apagado —la vuelta
   * atrás— la bandeja vuelve a funcionar como en la 021.
   */
  guardadoAutomatico: boolean;
  /** El autor, con su nombre y cargo del sistema si se le reconoce (RF-21, RF-22). */
  autor: { usuarioId: string | null; nombre: string; cargo: string | null };
  /** El destino de su categoría (`destinoDeCategoria`). */
  destino: DestinoDeWhatsapp;
  /** La corregida si alguien corrigió; si no, la de la IA leída contra los catálogos. */
  reporte: ReporteDelDia;
  corregida: boolean;
  /** La fecha salió del mensaje porque el reporte no la traía (RF-62). */
  fechaSupuesta: boolean;
  /** Lo que todavía impide aprobar (RF-64). */
  faltas: { seccion: string; renglon: number | null; mensaje: string }[];
  complementosDelMensaje: { id: string; enviadoEn: string; texto: string | null }[];
  archivosDelMensaje: ArchivoDeLaPropuesta[];
  bitacoraDelDia: EstadoDeLaBitacoraDelDia;
  canteraActiva: boolean;
  /** Si la obra lleva Almacén: sin él no se aprueba un reporte de almacén (spec 023, RF-25). */
  almacenActivo: boolean;
  /**
   * Por renglón, las personas registradas **de la obra** que podrían ser la que el
   * reporte no reconoció, para mirarlas antes de registrar una nueva (spec 023,
   * RF-65). Solo los renglones sin persona elegida; la clave es el número de renglón.
   */
  coincidencias: {
    personal: Record<string, { id: string; nombreCompleto: string; cargo: string | null }[]>;
    maquinaria: Record<string, { id: string; nombreCompleto: string; cargo: string | null }[]>;
  };
  /**
   * Los viajes del reporte cuyo vale ya está en otro viaje vigente de la obra o en
   * otro renglón del mismo reporte (spec 023, RF-45). Avisa; no impide aprobar.
   */
  avisosDeVale: { renglon: number; mensaje: string }[];
  /** Lo que la aprobación reemplazaría en la bitácora abierta del día (RF-89). */
  reemplaza: { maquinas: string[]; personas: string[]; clima: boolean };
  /** La propuesta de la IA tal como llegó, para comparar (RF-27). */
  propuestaIa: Record<string, unknown>;
  /**
   * Lo que se puede elegir en esta obra para completar lo que no se reconoció
   * (RF-71, RF-75, RF-79, RF-83, RF-95): los mismos catálogos contra los que se
   * leyó la propuesta, para que la pantalla no ofrezca algo que el servidor
   * rechazaría al aprobar.
   */
  opciones: {
    /** `nombre`: la placa, o la descripción si no tiene (spec 032, RF-13). */
    equipos: { id: string; nombre: string; placa: string | null }[];
    personas: { id: string; nombreCompleto: string; cargo: string | null }[];
    cantera: OpcionesDeCantera;
    /**
     * Los materiales vigentes del almacén de la obra, con su unidad y su stock de hoy
     * en centésimas (spec 023, RF-26, RF-33). Vacío si la obra no lleva almacén.
     */
    almacen: { id: string; nombre: string; unidad: UnidadAlmacen; stock: number }[];
    /**
     * Las actividades de la obra (spec 031, RF-66): con presupuesto vigente, cada ítem en
     * su capítulo, para elegir el capítulo de una actividad apartada.
     */
    actividades: CatalogoDeActividades;
  };
}

/*
 * ── El guardado automático (spec 024) ──
 */

/** Un reporte que la bitácora de una obra espera cada día (RF-37 a RF-39). */
export interface ReporteEsperadoFila {
  tipoReporte: TipoDeReporte;
  /** El `lid` de WhatsApp de quien lo manda, o `null` si vale cualquiera (RF-39). */
  autorId: string | null;
  autorNombre: string | null;
}

/** `GET /api/panel/whatsapp/esperados?obraId=` (RF-37, RF-42). */
export interface ReportesEsperadosDeLaObra {
  obraId: string;
  esperados: ReporteEsperadoFila[];
  /** Quiénes han escrito en los grupos de la obra, para elegir el autor (RF-39). */
  autores: { autorId: string; autorNombre: string | null }[];
}

/** `PUT /api/panel/whatsapp/esperados`: la lista entera de la obra, que reemplaza a la anterior. */
export const reportesEsperadosPedido = z.object({
  obraId: z.string({ error: 'Elija la obra.' }).trim().min(1, 'Elija la obra.').max(64),
  esperados: z
    .array(
      z.object({
        // Spec 038: una obra espera solo los suyos; los de empresa van con su propio pedido (T12).
        tipoReporte: z.enum(TIPOS_DE_REPORTE_DE_OBRA, { error: 'Ese reporte no se puede esperar.' }),
        autorId: z.string().trim().max(200).nullable().default(null),
        autorNombre: z.string().trim().max(200).nullable().default(null),
      }),
    )
    .max(20, 'Son demasiados reportes para un día.'),
});

/** Un reporte esperado de un día: recibido o pendiente, de quién y a qué hora (RF-55). */
export interface ReporteDelDiaFila extends ReporteEsperadoFila {
  recibido: boolean;
  recibidoDe: string | null;
  /** ISO; `null` si no ha llegado. */
  recibidoEn: string | null;
}

/** El estado de la bitácora de un día armada desde WhatsApp (RF-55 a RF-57). */
export interface DiaDeWhatsapp {
  obraId: string;
  obraNombre: string;
  fecha: string;
  /** `cerrada` sale de la bitácora; lo demás, del armado (RF-56). */
  estado: EstadoDelDia | 'cerrada';
  parteId: string | null;
  reportes: ReporteDelDiaFila[];
  /** Los mensajes que todavía esperan a la bitácora. */
  enEspera: number;
}

/**
 * El estado de un día de la bitácora de una empresa (spec 038, RF-16, RF-17): qué reportes
 * esperados llegaron y si se armó completa. `cerrada` sale de la bitácora.
 */
export interface DiaDeEmpresa {
  empresaId: EmpresaId;
  fecha: string;
  estado: EstadoDelDia | 'cerrada';
  bitacoraEmpresaId: string | null;
  reportes: ReporteDelDiaFila[];
  /** Los esperados que no llegaron, si se armó incompleta (RF-17, como 024/RF-47). */
  faltaron: { tipoReporte: string; autorNombre: string | null }[];
}

/** `GET /api/panel/whatsapp/esperados?empresa=` (spec 038, RF-16). */
export interface ReportesEsperadosDeLaEmpresa {
  empresaId: EmpresaId;
  esperados: ReporteEsperadoFila[];
  /** Quiénes han escrito en el grupo de la empresa, para elegir el autor. */
  autores: { autorId: string; autorNombre: string | null }[];
}

/** `PUT /api/panel/whatsapp/esperados` con `empresaId`: la lista entera de la empresa. */
export const reportesEsperadosDeEmpresaPedido = z.object({
  empresaId: z.enum(['occ', 'geolab'], { error: 'Elija OCC o Geolab.' }),
  esperados: z
    .array(
      z.object({
        tipoReporte: z.enum(TIPOS_DE_REPORTE_DE_EMPRESA, { error: 'Ese reporte no se puede esperar en una empresa.' }),
        autorId: z.string().trim().max(200).nullable().default(null),
        autorNombre: z.string().trim().max(200).nullable().default(null),
      }),
    )
    .max(20, 'Son demasiados reportes para un día.'),
});

/** Un renglón de «No se pudo guardar», con su mensaje (spec 024, RF-60). */
export interface ExcepcionFila {
  id: string;
  mensajeId: string;
  /** Nula si es del grupo de una empresa (spec 038, RF-26): entonces `obraNombre` es la empresa. */
  obraId: string | null;
  obraNombre: string;
  /** La empresa, si el mensaje es del grupo de una empresa (spec 038, RF-26). */
  empresaId?: EmpresaId | null;
  autorNombre: string | null;
  enviadoEn: string;
  categoria: string | null;
  resumen: string | null;
  /** El día al que iba, si se supo. */
  fecha: string | null;
  seccion: string;
  /** `null`: la sección o el mensaje entero. */
  renglon: number | null;
  motivo: string;
  datos: unknown;
  estado: 'pendiente' | 'guardada' | 'descartada';
}

/**
 * `POST /api/panel/whatsapp/excepciones/:id/guardar` (RF-61): el renglón completado,
 * como quedó en pantalla, y el día si hay que decirlo. Lo del mensaje entero va sin
 * `datos`: es reintentar.
 */
export const excepcionGuardada = z.object({
  datos: z.unknown().optional(),
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha va como AAAA-MM-DD.')
    .optional(),
});

/** `POST /api/panel/whatsapp/excepciones/:id/descartar` (RF-63): con motivo. */
export const excepcionDescartada = z.object({
  motivo: textoObligatorio(500, 'el motivo'),
});

/** `POST /api/panel/whatsapp/excepciones/:id/repetido` (060/RF-19, RF-21): lo es, o no. */
export const excepcionRepetida = z.object({
  repetido: z.boolean({ error: 'Diga si el renglón es repetido o no.' }),
});

/** Un renglón en la vista previa de un segundo reporte, con lo que se haría con él (061/RF-22). */
export interface RenglonDeLaVista {
  seccion: string;
  /** Su posición en el reporte. */
  renglon: number;
  titulo: string;
  detalle: string;
  accion: AccionDeLaVista;
  /** Lo que ya está en el día y coincide con él, si es uno solo. */
  sobre: { titulo: string; detalle: string } | null;
  /** Por qué queda por revisar. */
  motivo: string | null;
}

/** `GET /api/panel/whatsapp/segundos/:id?decision=&dia=` (061/RF-22). */
export interface VistaDeSegundo {
  decision: DecisionDePersona;
  /** El día en el que quedaría. */
  dia: string;
  /** La que hay que mandar al decidir. */
  version: number;
  renglones: RenglonDeLaVista[];
}

/**
 * `POST /api/panel/whatsapp/segundos/:id` (061/RF-9 a RF-25). `version` es la de la vista previa. El día lo
 * revisa el servidor, que sabe en cuál está.
 */
export const segundoDecidido = z
  .object({
    decision: z.enum(['otro_dia', 'corrige', 'complementa', 'descarta'], { error: 'Elija qué hacer con el reporte.' }),
    version: z.number().int(),
    dia: z.string().nullish(),
    motivo: z.string().trim().max(500, 'El motivo es demasiado largo.').nullish(),
  })
  .refine((d) => d.decision !== 'descarta' || !!d.motivo, { path: ['motivo'], message: 'Escriba por qué lo descarta.' });

/** Lo que se hizo con un segundo reporte. */
export interface SegundoResuelto {
  decision: DecisionDePersona;
  dia: string;
  /** Cuántos renglones de cada acción. */
  renglones: Partial<Record<AccionDeLaVista, number>>;
  /** Quedó decidido pero no se pudo leer ahora: entra solo en unos 15 minutos. */
  enProceso: boolean;
}

/** Un registro creado automáticamente, para la lista (RF-33). */
export interface CreadoFila {
  tipo: TipoCreado;
  registroId: string;
  obraId: string;
  obraNombre: string;
  /** Cómo se llama: el nombre, o el código y la placa. */
  nombre: string;
  detalle: string | null;
  mensajeId: string;
  autorDelMensaje: string | null;
  creadoEn: string;
  revisadoEn: string | null;
  unidoA: string | null;
}

/** `POST /api/panel/whatsapp/creados/:tipo/:id/unir` (RF-36): con qué registro es el mismo. */
export const creadoUnido = z.object({
  conRegistroId: textoObligatorio(64, 'el registro con el que se une'),
});

/** `PATCH /api/panel/whatsapp/grupos/:id` (RF-8, RF-9, RF-13). */
export const grupoAsociado = z.object({
  // Spec 038 (RF-1): una obra **o** una empresa. Cuál vale lo decide `duenoDelGrupo`,
  // para que el panel y el servidor digan lo mismo.
  obraId: z.string().trim().max(64).nullish(),
  empresaId: z.string().trim().max(32).nullish(),
});

/* ------------------------------------------------------------------------ */
/* Mantenimiento de las máquinas (spec 030)                                  */
/* ------------------------------------------------------------------------ */

const notaDeMantenimiento = z.string().trim().max(500, 'La nota no puede pasar de 500 caracteres.');

/** Lo que pide «Registrar mantenimiento» (RF-32). La lectura nula toma la registrada. */
export const mantenimientoNuevo = z.object({
  vehiculoId: z.string().trim().min(1, 'Elija la máquina.').max(64),
  clase: z.enum(CLASES_DE_MANTENIMIENTO, { error: 'Elija la clase de mantenimiento.' }),
  fecha: fechaDeJornadaZod,
  lectura: z.number().finite().min(0, 'La lectura no puede ser negativa.').nullable().default(null),
  nota: notaDeMantenimiento.default(''),
});

export type MantenimientoNuevo = z.input<typeof mantenimientoNuevo>;

/** Anular exige motivo (RF-35). */
export const anulacionDeMantenimiento = z.object({
  motivo: z.string().trim().min(1, 'Escriba por qué lo anula.').max(500),
});

/** Marcar resuelto un correctivo (RF-29). */
export const resolucionDeCorrectivo = z.object({
  fecha: fechaDeJornadaZod,
  nota: notaDeMantenimiento.default(''),
});

/**
 * Un intervalo de un tipo de equipo o de una máquina (RF-24, RF-25). `cada` nulo lo
 * quita: el tipo vuelve al de arranque y la máquina al de su tipo.
 */
export const intervaloEditado = z
  .object({
    tipoVehiculoId: z.string().trim().min(1).max(64).optional(),
    vehiculoId: z.string().trim().min(1).max(64).optional(),
    clase: z.enum(CLASES_CON_INTERVALO, { error: 'Elija aceite o preventivo.' }),
    cada: z.number().finite().positive('El intervalo tiene que ser mayor que cero.').nullable(),
    avisoPorcentaje: z.number().int().min(50, 'El aviso va de 50 a 99 %.').max(99, 'El aviso va de 50 a 99 %.').default(90),
  })
  .refine((v) => Boolean(v.tipoVehiculoId) !== Boolean(v.vehiculoId), {
    message: 'Diga si es el intervalo de un tipo de equipo o de una máquina.',
  });

export type IntervaloEditado = z.input<typeof intervaloEditado>;

/** El intervalo que vale para cada clase de un tipo de equipo, y de dónde sale (RF-23, RF-24). */
export interface IntervalosDeTipoFila {
  tipoVehiculoId: string;
  nombre: string;
  claseMedidor: 'horometro' | 'odometro';
  clases: Record<'aceite' | 'preventivo', { cada: number; avisoPorcentaje: number; origen: 'vehiculo' | 'tipo' | 'arranque' }>;
}

/* ------------------------------------------------------------------------ */
/* Reportes (spec 030)                                                       */
/* ------------------------------------------------------------------------ */

/** Lo que pasa al cruzar el JSON: las fechas llegan como texto. */
type EnJson<T> = T extends Date
  ? string
  : T extends readonly (infer U)[]
    ? EnJson<U>[]
    : T extends object
      ? { [K in keyof T]: EnJson<T[K]> }
      : T;

export type { PestanaDeReporte };

/** Lo que responde `GET /api/panel/reportes/:pestana`, tal como llega al panel. */
export type ReporteFila<P extends PestanaDeReporte> = EnJson<ReporteDe<P>>;

/** Qué reporte se pide: la obra (solo cuenta para la gerencia), el periodo y su fecha. */
export interface ConsultaDeReporte {
  obraId: string | null;
  tipo: TipoDePeriodo;
  fecha: string;
}


/* ------------------------------------------------------------------------ */
/* Contrato de la obra (spec 031)                                            */
/* ------------------------------------------------------------------------ */

const textoDelContrato = (max: number) => z.string().trim().max(max).default('');
const porcentajeDelContrato = z.number().finite().nullable().default(null);

/**
 * Guardar el contrato de una obra (RF-7 a RF-22). `version` es la que se leyó: 0 si la
 * obra todavía no tiene contrato. Se guarda a medias; lo imposible (fechas al revés,
 * porcentajes fuera de 0–100) lo rechaza `faltasParaGuardarContrato` con su mensaje.
 */
export const contratoEditado = z.object({
  obraId: textoObligatorio(64, 'la obra'),
  version: z.number().int().min(0),
  contratanteNombre: textoDelContrato(200),
  contratanteNit: textoDelContrato(40),
  contratanteDireccion: textoDelContrato(200),
  contratanteCiudad: textoDelContrato(100),
  contratanteCorreo: textoDelContrato(200),
  contratanteTelefono: textoDelContrato(40),
  representanteNombre: textoDelContrato(200),
  representanteIdentificacion: textoDelContrato(40),
  esConsorcio: z.boolean().default(false),
  nombreConsorcio: textoDelContrato(200),
  integrantes: z
    .array(z.object({ nombre: textoDelContrato(200), nit: textoDelContrato(40), porcentaje: porcentajeDelContrato }))
    .max(10, 'Un consorcio de más de diez integrantes no cabe aquí.')
    .default([]),
  tipo: z.enum(TIPOS_DE_CONTRATO as [TipoDeContrato, ...TipoDeContrato[]]).nullable().default(null),
  numero: textoDelContrato(60),
  objeto: textoDelContrato(2000),
  fechaInicio: fechaDeJornadaZod.nullable().default(null),
  fechaFin: fechaDeJornadaZod.nullable().default(null),
  valor: z.number().int('El valor va en pesos, sin decimales.').nullable().default(null),
  anticipoPorcentaje: porcentajeDelContrato,
  retencionPorcentaje: porcentajeDelContrato,
  impuestos: z
    .array(
      z.object({
        id: textoObligatorio(64, 'el impuesto'),
        nombre: textoDelContrato(120),
        porcentaje: porcentajeDelContrato,
        base: z.enum(BASES_DE_IMPUESTO),
      }),
    )
    .max(20)
    .default([]),
});

export type ContratoEditado = z.input<typeof contratoEditado>;

/** Aprobar el contrato (RF-17), con la versión que se leyó. */
export const aprobacionDeContrato = z.object({
  obraId: textoObligatorio(64, 'la obra'),
  version: z.number().int().min(1),
});

/** Volver a borrador un contrato aprobado exige motivo (RF-19). */
export const contratoABorrador = aprobacionDeContrato.extend({
  motivo: z.string().trim().min(1, 'Escriba por qué vuelve a borrador.').max(500),
});

/** Lo que responde `GET /api/panel/contrato`: el contrato (o nada) y lo que se calcula de él. */
export interface ContratoDeObra {
  obraId: string;
  contrato: (Omit<ContratoEditado, 'obraId'> & {
    id: string;
    version: number;
    estado: 'borrador' | 'aprobado';
    plazoDias: number | null;
    aprobadoEn: string | null;
    aprobadoPor: string | null;
  }) | null;
  /** El valor del presupuesto vigente de la obra, o `null` si no tiene (RF-15). */
  valorDelPresupuesto: number | null;
  /** RF-16: solo aviso. */
  diferencia: { diferencia: number; texto: string } | null;
  /** Lo que todavía impide aprobar (RF-11, RF-17). */
  faltasParaAprobar: string[];
  eventos: { accion: 'guardado' | 'aprobado' | 'a_borrador'; motivo: string | null; quien: string; en: string }[];
  /** De la que vence antes a la que vence después; las reemplazadas y anuladas al final (RF-23 a RF-26). */
  polizas: PolizaDelContrato[];
  /** Del más reciente al más antiguo, con los anulados marcados (RF-28, RF-29). */
  documentos: DocumentoDelContrato[];
}

/** Una póliza nueva, o la que reemplaza a otra (RF-23, RF-26). */
export const polizaNueva = z.object({
  obraId: textoObligatorio(64, 'la obra'),
  amparo: z.enum(AMPAROS.map((a) => a.id) as [Amparo, ...Amparo[]], { error: 'Elija el amparo.' }),
  aseguradora: textoObligatorio(120, 'la aseguradora'),
  numero: textoObligatorio(60, 'el número de la póliza'),
  valor: z.number().int('El valor va en pesos, sin decimales.').min(0).nullable().default(null),
  desde: fechaDeJornadaZod,
  hasta: fechaDeJornadaZod,
  /** El archivo ya subido a `contrato/archivos`, si lo hay. */
  mediaId: z.string().trim().max(64).nullable().default(null),
});

export type PolizaNueva = z.input<typeof polizaNueva>;

/** Un documento del contrato (RF-27), con su archivo ya subido. */
export const documentoNuevo = z.object({
  obraId: textoObligatorio(64, 'la obra'),
  clase: z.enum(IDS_CLASE_DE_DOCUMENTO as [ClaseDeDocumento, ...ClaseDeDocumento[]], { error: 'Elija la clase de documento.' }),
  fecha: fechaDeJornadaZod,
  descripcion: z.string().trim().max(500).default(''),
  mediaId: textoObligatorio(64, 'el archivo'),
});

export type DocumentoNuevo = z.input<typeof documentoNuevo>;

/** Anular una póliza o un documento exige motivo (RF-26, RF-29). */
export const anulacionEnContrato = z.object({
  motivo: z.string().trim().min(1, 'Escriba por qué lo anula.').max(500),
});

export interface PolizaDelContrato {
  id: string;
  amparo: Amparo;
  aseguradora: string;
  numero: string;
  valor: number | null;
  desde: string;
  hasta: string;
  mediaId: string | null;
  estado: 'activa' | 'reemplazada' | 'anulada';
  /** Solo de las activas (RF-24). */
  vigencia: 'vigente' | 'por_vencer' | 'vencida' | null;
  texto: string | null;
  reemplazadaPor: string | null;
  motivoAnulacion: string | null;
}

export interface DocumentoDelContrato {
  id: string;
  clase: ClaseDeDocumento;
  fecha: string;
  descripcion: string;
  mediaId: string;
  mime: string;
  subidoPor: string;
  subidoEn: string;
  anulado: { en: string; por: string; motivo: string } | null;
}

/* ------------------------------------------------------------------------ */
/* Presupuesto de la obra (spec 031)                                         */
/* ------------------------------------------------------------------------ */

const idDelPresupuesto = z.string().trim().min(1).max(64);
const numeroDelPresupuesto = z.number().finite().nullable().default(null);

/**
 * La estructura entera del presupuesto, como la arma el editor (RF-31 a RF-40). Los
 * totales que lleguen no cuentan: el servidor los recalcula (`normalizarEstructura`).
 */
export const estructuraDePresupuestoZod = z.object({
  aiu: z.object({
    administracion: z.number().finite().default(0),
    imprevistos: z.number().finite().default(0),
    utilidad: z.number().finite().default(0),
  }),
  grupos: z
    .array(
      z.object({
        id: idDelPresupuesto,
        nombre: z.string().trim().max(200).default(''),
        /** RF-88: la frase completa del Excel, solo para mostrar. */
        nombreCompleto: z.string().trim().max(500).optional(),
        capitulos: z
          .array(
            z.object({
              id: idDelPresupuesto,
              codigo: z.string().trim().max(20).default(''),
              nombre: z.string().trim().max(200).default(''),
              items: z
                .array(
                  z.object({
                    id: idDelPresupuesto,
                    renglon: z.number().int().positive().nullable().default(null),
                    item: z.string().trim().max(30).default(''),
                    icociv: z.string().trim().max(40).default(''),
                    especificaciones: z.string().trim().max(200).default(''),
                    descripcion: z.string().trim().max(1000).default(''),
                    unidad: z.enum(IDS_UNIDAD_DE_ACTIVIDAD as [UnidadDeActividad, ...UnidadDeActividad[]]).nullable().default(null),
                    unidadEscrita: z.string().trim().max(30).default(''),
                    cantidad: numeroDelPresupuesto,
                    valorUnitario: numeroDelPresupuesto,
                    valorTotal: z.number().finite().default(0),
                    totalDelExcel: z.number().finite().nullable().optional(),
                  }),
                )
                .max(500),
            }),
          )
          .max(200),
      }),
    )
    .max(50),
  rubros: z
    .array(
      z.object({
        id: idDelPresupuesto,
        grupoId: z.string().trim().max(64).nullable().default(null),
        nombre: z.string().trim().min(1, 'Falta el nombre del rubro.').max(300),
        unidad: z.string().trim().max(30).default(''),
        cantidad: numeroDelPresupuesto,
        valorUnitario: numeroDelPresupuesto,
        valor: z.number().finite().default(0),
      }),
    )
    .max(100),
});

/** Un presupuesto en blanco (RF-48). */
export const presupuestoNuevo = z.object({
  obraId: textoObligatorio(64, 'la obra'),
  nombre: z.string().trim().min(1).max(120).default('Presupuesto'),
});

/** Guardar un borrador con la versión que se leyó (RF-47). */
export const presupuestoEditado = z.object({
  version: z.number().int().min(0),
  nombre: textoObligatorio(120, 'el nombre del presupuesto'),
  notaVersion: z.string().trim().max(300).default(''),
  estructura: estructuraDePresupuestoZod,
});

export type PresupuestoEditado = z.input<typeof presupuestoEditado>;

/** Descartar un borrador exige motivo (RF-56). */
export const descarteDePresupuesto = z.object({
  motivo: z.string().trim().min(1, 'Escriba por qué lo descarta.').max(500),
});

/** Una fila de la lista de presupuestos de la obra (RF-31), sin la estructura. */
export interface PresupuestoFila {
  id: string;
  nombre: string;
  numeroVersion: number;
  notaVersion: string;
  estado: EstadoDePresupuesto;
  valor: number;
  valorExcel: number | null;
  revisar: boolean;
  origen: 'excel' | 'blanco' | 'copia' | 'excel_ia';
  creadoEn: string;
  aprobadoEn: string | null;
}

/** Un presupuesto con su estructura, su resumen y lo que falta para aprobarlo. */
export interface PresupuestoDetalle extends PresupuestoFila {
  obraId: string;
  version: number;
  estructura: EstructuraDePresupuesto;
  resumen: ResumenDelPresupuesto;
  /** Solo de un borrador (RF-50). */
  faltasParaAprobar: string[];
  motivoDescarte: string | null;
}

/** Aprobar un borrador (RF-49 a RF-54). `confirmar` acepta quitar ítems con cantidades reportadas. */
export const aprobacionDePresupuesto = z.object({
  version: z.number().int().min(0),
  confirmar: z.boolean().default(false),
});

/** Una nueva versión del vigente, con el motivo (RF-52): «Otrosí 1». */
export const nuevaVersionDePresupuesto = z.object({
  nota: z.string().trim().min(1, 'Escriba el motivo de la nueva versión (p. ej. «Otrosí 1»).').max(300),
});

/** Lo que responde la vista previa de la importación (RF-43 a RF-45). */
export interface VistaPreviaDelPresupuesto {
  conteo: { grupos: number; capitulos: number; items: number; rubros: number };
  valor: number;
  valorDelExcel: number;
  cuadra: boolean;
  diferencias: { renglon: number; item: string; capitulo: string; calculado: number; delExcel: number }[];
  resumen: ResumenDelPresupuesto;
  /** RF-82: si lo leyó el lector del formulario o la IA. */
  leidoPor: 'lector' | 'ia';
  /** RF-81: lo que la IA leyó y no está en la fila que citó. */
  rechazados: { hoja: number; fila: number; que: string; motivo: string }[];
  /** RF-89: los rubros, para mostrarlos bajo su grupo o en todo el contrato. */
  rubros: { id: string; grupoId: string | null; nombre: string; valor: number }[];
}

/* ------------------------------------------------------------------------ */
/* Spec 028: el asistente                                                    */
/* ------------------------------------------------------------------------ */

/** RF-51: lo que le queda hoy a la persona. */
export interface CupoDelAsistente {
  limite: number;
  hechas: number;
  quedan: number;
}

/** Una fila de la lista de conversaciones (RF-39, RF-49). */
export interface ConversacionDelAsistente {
  id: string;
  titulo: string;
  archivada: boolean;
  /** ISO 8601. */
  actualizadaEn: string;
  /** `false`: ya no alcanza lo que consultó; se ve solo el título y la fecha. */
  visible: boolean;
}

/** Un archivo generado por el asistente (spec 040), como lo ve la pantalla. */
export interface ArchivoDelAsistenteEnPantalla {
  mediaId: string;
  nombre: string;
  formato: 'pdf' | 'xlsx' | 'docx';
  filas: number;
  /** ISO 8601: de aquí salen los 30 días (D7). */
  creadoEn: string;
}

export interface MensajeDelAsistente {
  id: string;
  rol: 'persona' | 'asistente';
  texto: string;
  /** Spec 059 (RF-48b): `ruta` nula en la cita de una copia del Drive que ya se borró; se pinta sin enlace. */
  fuentes: { modulo: string; etiqueta: string; fecha: string | null; ruta: string | null; obra?: string; desde?: string; hasta?: string }[];
  adjuntos: { mediaId: string; nombre: string; clase: 'imagen' | 'pdf' | 'excel' | 'word'; bytes: number }[];
  /** Spec 040, RF-19, RF-24: los archivos que generó la respuesta. */
  archivos: ArchivoDelAsistenteEnPantalla[];
  /** Spec 040, RF-27: la pregunta con opciones para tocar, si la respuesta fue una aclaración. */
  aclaracion: { pregunta: string; opciones: string[] } | null;
  estado: 'respondido' | 'fallido';
  /** ISO 8601. */
  creadoEn: string;
}

/**
 * Los eventos de `POST /api/panel/asistente/preguntar` (`text/event-stream`), en orden:
 * `conversacion`, luego `texto`/`borrar`/`consultando`/`fuente` mientras se redacta, y al
 * final `fin` o `error`.
 */
export type EventoDelAsistente =
  | { evento: 'conversacion'; id: string; titulo: string }
  | { evento: 'texto'; texto: string }
  /** Lo que llegó era el camino de la IA antes de consultar, no la respuesta: se borra. */
  | { evento: 'borrar' }
  /** Spec 040, RF-29: `descripcion`, lo que se muestra mientras trabaja («Leyendo …»). */
  | { evento: 'consultando'; consulta: string; descripcion: string }
  | { evento: 'fuente'; fuente: MensajeDelAsistente['fuentes'][number] }
  /** Spec 040, RF-19: un archivo listo para descargar. */
  | { evento: 'archivo'; archivo: ArchivoDelAsistenteEnPantalla }
  /** Spec 040, RF-27: le falta un dato; la respuesta es esta pregunta con sus opciones. */
  | { evento: 'aclaracion'; aclaracion: NonNullable<MensajeDelAsistente['aclaracion']> }
  | { evento: 'fin'; mensajeId: string; cupo: CupoDelAsistente }
  | { evento: 'error'; mensaje: string; cupo: CupoDelAsistente };

/** RF-45. */
export const archivoDeConversacion = z.object({ archivada: z.boolean() });

/** RF-59: el límite de todos (`usuarioId` nulo) o de una persona; `limite` nulo lo quita. */
export const limiteDelAsistente = z.object({
  usuarioId: z.string().min(1).nullable(),
  limite: z.number().int('El límite es un número entero.').min(0).max(500, 'El límite va de 0 a 500.').nullable(),
});

export interface UsoDelAsistente {
  filas: { usuarioId: string; persona: string; obraId: string | null; obra: string | null; preguntas: number; costo: number }[];
  limites: { todos: number | null; porPersona: { usuarioId: string; persona: string; limite: number }[] };
}

/* ------------------------------------------------------------------------ */
/* Grupo empresarial (spec 033)                                              */
/* ------------------------------------------------------------------------ */

/**
 * Los datos de una empresa (RF-31). Todos son texto y pueden quedar vacíos: los digita
 * gerencia cuando los tenga (duda abierta de la spec, no bloquea). Ausente no toca el
 * campo; vacío lo borra. Sin validar el formato del NIT ni del correo, como los del
 * contratante en el contrato (spec 031): se escriben como vienen en los papeles.
 */
const datoDeEmpresa = (max: number) => z.string().trim().max(max).optional();

export const empresaEditada = z.object({
  razonSocial: datoDeEmpresa(200),
  nit: datoDeEmpresa(40),
  direccion: datoDeEmpresa(200),
  ciudad: datoDeEmpresa(80),
  telefono: datoDeEmpresa(60),
  correo: datoDeEmpresa(200),
  representanteLegal: datoDeEmpresa(200),
});

export type EmpresaEditada = z.input<typeof empresaEditada>;

export interface DatosDeEmpresa {
  razonSocial: string;
  nit: string;
  direccion: string;
  ciudad: string;
  telefono: string;
  correo: string;
  representanteLegal: string;
}

/** El último corte de lo que muestra una tarjeta (RF-2), o `null`: «Sin información financiera». */
export interface ResumenFinanciero {
  fechaCorte: string;
  saldo: number;
}

/** `GET /api/panel/empresas`: una por tarjeta, en el orden de las tarjetas (RF-1 a RF-4). */
export interface EmpresaFila {
  id: EmpresaId;
  nombre: string;
  funcion: string;
  datos: DatosDeEmpresa;
  /**
   * El último corte vigente. En Proyectos, la suma del saldo del último corte de cada
   * obra activa, a la fecha del más antiguo (RF-2, cambio del 2026-10-27).
   */
  financiero: ResumenFinanciero | null;
  /** Solo en Proyectos (RF-4). */
  obrasActivas: number | null;
  actualizadoEn: string;
}

/** Un valor del corte: pesos enteros; que no sean negativos lo dice la regla (RF-34). */
const pesosDelCorte = (campo: string) =>
  z.number({ error: `Falta ${campo}.` }).int(`${campo[0].toUpperCase()}${campo.slice(1)} va en pesos, sin decimales.`);

/**
 * Registrar un corte (RF-34): de Elemental, OCC o Geolab (`empresaId`) **o** de una obra
 * (`obraId`), nunca de los dos. Que la fecha no sea futura ni repetida lo decide
 * `validarCorte` en el servidor, con la fecha de la jornada.
 */
export const corteNuevo = z
  .object({
    empresaId: z.enum(['elemental', 'occ', 'geolab'], { error: 'Esa empresa no lleva corte propio.' }).optional(),
    obraId: z.string().trim().min(1).max(64).optional(),
    fechaCorte: fechaDeJornadaZod,
    saldo: pesosDelCorte('el saldo'),
    cuentasPorPagar: pesosDelCorte('las cuentas por pagar'),
    cuentasPorCobrar: pesosDelCorte('las cuentas por cobrar'),
    notas: z.string().trim().max(2000).default(''),
  })
  .refine((c) => Boolean(c.empresaId) !== Boolean(c.obraId), {
    message: 'El corte es de una empresa o de una obra.',
    path: ['empresaId'],
  });

export type CorteNuevo = z.input<typeof corteNuevo>;

/** Anular un corte (RF-39): con motivo, siempre. */
export const corteAnulado = z.object({ motivo: textoObligatorio(500, 'el motivo') });

/** Un corte, para el historial (RF-37, RF-39). */
export interface CorteFila extends ValoresDelCorte {
  id: string;
  empresaId: EmpresaId | null;
  obraId: string | null;
  fechaCorte: string;
  notas: string;
  registradoPor: string;
  registradoEn: string;
  anuladoEn: string | null;
  anuladoPor: string | null;
  motivoAnulacion: string | null;
}

/** `GET /api/panel/cortes`: del más reciente al más antiguo, y la diferencia del último (RF-37, RF-38). */
export interface CortesDe {
  cortes: CorteFila[];
  diferencia: ValoresDelCorte | null;
}

/** `GET /api/panel/cortes/consolidado` (RF-41 a RF-43). */
export interface ConsolidadoDelGrupo {
  hoy: string;
  filas: {
    tipo: 'empresa' | 'obra';
    id: string;
    nombre: string;
    corte: (ValoresDelCorte & { fechaCorte: string }) | null;
    desactualizado: boolean;
  }[];
  total: ValoresDelCorte;
  conCorte: number;
}

/**
 * Una máquina de una bitácora, en la Bitácora de maquinaria de OCC (spec 033, RF-22):
 * la sección Maquinaria de las bitácoras de todas las obras, una fila por máquina y día.
 */
export interface MaquinaDeLasObrasFila {
  /** La bitácora (para abrirla) y la fila dentro de ella. */
  parteId: string;
  id: string;
  fecha: string;
  obraId: string;
  obraNombre: string;
  /** La bitácora abierta todavía se puede corregir; cerrada, es evidencia. */
  cerrada: boolean;
  vehiculoId: string;
  /** Como quedó en la bitácora: la placa, o el código si se cerró antes de la spec 032 (RF-17). */
  equipo: string;
  claseMedidor: 'horometro' | 'odometro';
  medidorInicial: number | null;
  medidorFinal: number | null;
  avance: number | null;
  operador: string | null;
  observaciones: string;
}

/** `GET /api/panel/partes/maquinaria`: lo confirmado, y lo de WhatsApp que no (spec 060, RF-28). */
export interface MaquinariaDeLasObras {
  maquinas: MaquinaDeLasObrasFila[];
  sinConfirmar: RenglonDeLasObrasFila[];
}

/* ------------------------------------------------------------------------ */
/* Documentos de Elemental, OCC, Geolab y cada obra (spec 034)               */
/* ------------------------------------------------------------------------ */

/**
 * Los datos de un documento nuevo, como llegan en el formulario junto al archivo
 * (RF-24). Las reglas del lugar —que la clase sea suya, que el vencimiento no sea antes
 * de la fecha— las aplica `faltasDelDocumento`; aquí solo la forma y los largos.
 */
export const documentoDelGrupoNuevo = z.object({
  clase: z.string().trim().max(64).default(''),
  // Spec 051, RF-72: el nombre de una carpeta creada al subir. Con una clase de siempre no se usa.
  claseNombre: z.string().trim().max(60, 'El nombre de la carpeta no puede pasar de 60 caracteres.').default(''),
  nombre: z.string().trim().max(200, 'El nombre no puede pasar de 200 caracteres.').default(''),
  proveedor: z.string().trim().max(200, 'El proveedor no puede pasar de 200 caracteres.').default(''),
  descripcion: z.string().trim().max(1000, 'La descripción no puede pasar de 1000 caracteres.').default(''),
  fecha: z.string().trim().max(10).default(''),
  // Vacío es «no vence».
  vence: z
    .string()
    .trim()
    .max(10)
    .nullish()
    .transform((v) => v || null),
});

export type DocumentoDelGrupoNuevo = z.input<typeof documentoDelGrupoNuevo>;

/** Anular un documento exige motivo (RF-43). */
export const anulacionDeDocumento = z.object({
  motivo: z.string().trim().min(1, 'Escriba por qué lo anula.').max(500),
});

export interface DocumentoDelLugar {
  id: string;
  clase: string;
  /** Como se llamaba la clase el día que se subió (RF-23). */
  claseNombre: string;
  nombre: string;
  proveedor: string;
  descripcion: string;
  fecha: string;
  vence: string | null;
  /** «Vence en N días» o «Vencido» de hoy; `null` si no avisa (RF-38 a RF-42). */
  aviso: AvisoDeVencimiento | null;
  mediaId: string;
  mime: string;
  bytes: number | null;
  nombreArchivo: string;
  subidoPor: string;
  subidoEn: string;
  anulado: { en: string; por: string; motivo: string } | null;
}

export interface DocumentosDelLugar {
  documentos: DocumentoDelLugar[];
  /** Los vigentes vencidos y por vencer (RF-41). */
  resumen: { vencidos: number; porVencer: number };
}

/**
 * Una persona en el listado de Recursos Humanos (spec 035, RF-1 a RF-5, RF-27 a RF-31).
 * `salario` solo existe para quien lo ve (`veElSalario`, RF-13): a los demás el servidor
 * no lo manda, ni en `null`.
 */
export interface PersonaDelPersonal {
  id: string;
  usuario: string;
  nombreCompleto: string;
  documento: string | null;
  rol: Rol;
  cargo: Cargo | null;
  obraId: string | null;
  obraNombre: string | null;
  empresa: EmpresaId;
  /** La cuenta: `false` es desactivada o retirada. */
  activo: boolean;
  /** El estado laboral de la ficha; sin ficha, `activo`. */
  estado: string;
  tieneFicha: boolean;
  tipoContrato: string | null;
  fechaIngreso: string | null;
  finContrato: string | null;
  avisos: AvisoDePersona[];
  salario?: number | null;
}

export interface PersonalDelLugar {
  personas: PersonaDelPersonal[];
  /** Cuántas personas tienen cada aviso (RF-27). */
  resumen: ResumenDelPersonal;
}

/**
 * Guardar la ficha (spec 035, RF-12 a RF-17). Se manda entera, con la `version` que se
 * leyó (0 si no tenía). Aquí solo la forma: fechas, salario, tipos y estado los revisa
 * `faltasDeLaFicha` en el servidor, que responde 422 con lo que está mal. Por eso las
 * fechas llegan como texto: una fecha mal escrita es un dato que corregir, no una
 * petición rota.
 */
export const fichaEditada = z.object({
  version: z.number().int().min(0),
  tipoDocumento: textoOpcional(20),
  fechaNacimiento: textoOpcional(20),
  telefono: textoOpcional(40),
  correo: textoOpcional(160),
  direccion: textoOpcional(200),
  ciudad: textoOpcional(80),
  emergenciaNombre: textoOpcional(160),
  emergenciaParentesco: textoOpcional(60),
  emergenciaTelefono: textoOpcional(40),
  fechaIngreso: textoOpcional(20),
  tipoContrato: textoOpcional(40),
  finContrato: textoOpcional(20),
  /** Solo cuenta si quien guarda ve el salario (RF-13); de los demás se ignora. */
  salario: z
    .number({ error: 'El salario va en pesos, sin decimales y mayor que cero.' })
    .nullish()
    .transform((v) => v ?? null),
  eps: textoOpcional(120),
  arl: textoOpcional(120),
  pension: textoOpcional(120),
  caja: textoOpcional(120),
  notas: textoOpcional(2000),
  estado: z.string().trim().default('activo'),
});

export type FichaEditada = z.input<typeof fichaEditada>;
/** La ficha ya leída: cada campo presente, vacío en `null`. */
export type FichaPedida = z.output<typeof fichaEditada>;

/**
 * La ficha de una persona (RF-12, RF-13). `salario` solo existe para quien lo ve. Sin
 * ficha todavía, los datos van vacíos, el estado es `activo` y la versión 0.
 */
export interface FichaDeLaPersona {
  persona: {
    id: string;
    usuario: string;
    nombreCompleto: string;
    documento: string | null;
    rol: Rol;
    cargo: Cargo | null;
    obraId: string | null;
    obraNombre: string | null;
    empresa: EmpresaId;
    activo: boolean;
  };
  ficha: Omit<DatosDeLaFicha, 'salario'> & {
    salario?: number | null;
    estado: string;
    retiroFecha: string | null;
    retiroMotivo: string | null;
    version: number;
    actualizadoPor: string | null;
    actualizadoEn: string | null;
  };
}

/** Una entrada del historial de la ficha (RF-15): quién, cuándo y qué campos, sin valores. */
export interface EventoDeLaFicha {
  id: string;
  accion: 'guardado' | 'retirado';
  campos: string[];
  por: string;
  en: string;
}

/**
 * Retirar a una persona (spec 035, RF-19, RF-20): con la `version` de la ficha que se leyó
 * (0 si no tenía), la fecha y el motivo. Las revisa `faltasDelRetiro` en el servidor (422).
 */
export const retiroDeLaPersona = z.object({
  version: z.number().int().min(0),
  fecha: z.string().trim().max(20),
  motivo: z.string().trim().max(500),
});

/* ── Compras (spec 036) ─────────────────────────────────────────────────── */

/**
 * Una solicitud de compra al pedirla o corregirla (RF-7). Aquí solo la forma: lo que la
 * impide (renglones, cantidades, fecha, valor) lo dice `faltasDeLaSolicitud` con un 422 y
 * su mensaje, para que la pantalla lo muestre junto a su campo.
 */
export const solicitudPedida = z.object({
  renglones: z
    .array(
      z.object({
        descripcion: z.string().trim().max(300),
        cantidad: z.number({ error: 'La cantidad va en números.' }),
        unidad: z.string().trim().max(40),
        materialId: z
          .string()
          .trim()
          .max(64)
          .nullish()
          .transform((v) => (v ? v : null)),
        // Spec 046, RF-10: en una requisición, la fecha y el para qué de cada renglón. Opcionales
        // aquí porque una SC de antes no los lleva; los exige la regla para una RQ.
        necesitaEl: z
          .string()
          .trim()
          .max(20)
          .nullish()
          .transform((v) => (v ? v : null)),
        paraQue: z
          .string()
          .trim()
          .max(500)
          .nullish()
          .transform((v) => (v ? v : null)),
        // Spec 048: al corregir una requisición de obra, el valor estimado y la imputación de cada renglón.
        valorEstimado: valorEstimadoDelRenglon,
        imputacion: imputacionPedida,
        // Spec 056, RF-81: al corregir, el proveedor o «por cotizar» y la nota de cada renglón.
        ...proveedorDelRenglon,
      }),
    )
    .max(100),
  // En una RQ es la fecha más cercana de los renglones; la pone el servidor.
  paraCuando: z.string().trim().max(20).default(''),
  urgente: z.boolean().default(false),
  paraQue: z.string().trim().max(1000).default(''),
  proveedorSugerido: z.string().trim().max(200).default(''),
  valorEstimado: z
    .number({ error: 'El valor estimado va en pesos, sin decimales y mayor que cero.' })
    .nullish()
    .transform((v) => v ?? null),
});

export type SolicitudPedida = z.input<typeof solicitudPedida>;

/**
 * Una solicitud en la lista de su lugar (RF-24 a RF-26). `valorEstimado` no existe para
 * quien no `veLosValores` (RF-31): ni en `null`.
 */
export interface SolicitudEnElLugar {
  id: string;
  numero: number;
  /** `SC-0001`. */
  codigo: string;
  /** De qué obra o empresa es: en la bandeja de Compras se mezclan todas (RF-3). */
  lugar: { tipo: 'empresa' | 'obra'; id: string; nombre: string };
  estado: EstadoDeSolicitud;
  urgente: boolean;
  paraCuando: string;
  paraQue: string;
  proveedorSugerido: string;
  valorEstimado?: number | null;
  pedidaPor: { id: string; nombre: string };
  pedidaEn: string;
  /** El día en que se pidió, en Colombia (`YYYY-MM-DD`), para filtrar por fechas (RF-3). */
  pedidaEl: string;
  /** Lo que se pidió, para leerlo en la lista y buscar (RF-26). */
  renglones: { descripcion: string; cantidad: number; unidad: string }[];
  /** Los proveedores de sus compras vigentes, para buscar (RF-26). */
  proveedores: string[];
  /** «Devuelta: corrígela», «Vencida» (RF-25). */
  marcas: string[];
  version: number;
}

export interface SolicitudesDelLugar {
  /** En el orden de RF-24: abiertas y después cerradas. */
  solicitudes: SolicitudEnElLugar[];
  /** ¿Puede pedir aquí? No, en una obra inactiva (caso límite). */
  sePuedePedir: boolean;
}

/** Corregir una solicitud enviada o devuelta (RF-11): la misma forma, con su versión. */
const solicitudDeCompraCorregida = solicitudPedida.extend({ version: z.number().int().min(1) });

/** Spec 046 (RF-78): primero, que la corrección sea de compra; si no, lo dice antes que cualquier otra falta. */
export const solicitudCorregida = z
  .custom<unknown>((cuerpo) => !cambiaDeClaseAlCorregir('compra', cuerpo), { error: NO_CAMBIA_DE_CLASE })
  .pipe(solicitudDeCompraCorregida);

export type SolicitudCorregida = z.input<typeof solicitudDeCompraCorregida>;

/**
 * Un paso sobre la solicitud (RF-11, RF-13 a RF-15). `cantidades`, solo al aprobar: las que
 * se bajan o se quitan con 0; las demás se aprueban enteras.
 */
export const pasoPedido = z.object({
  paso: z.enum(['cancelar', 'aprobar', 'rechazar', 'devolver']),
  version: z.number().int().min(1),
  motivo: z.string().trim().max(1000).default(''),
  cantidades: z
    .array(z.object({ renglonId: z.string().max(64), cantidad: z.number() }))
    .max(100)
    .default([]),
});

export type PasoPedido = z.input<typeof pasoPedido>;

/**
 * Una solicitud con todo lo que le pasó (RF-23). Los valores (`valorEstimado` y el `valor`
 * de cada compra) no existen para quien no `veLosValores` (RF-31). `pasos`: los que puede
 * dar quien la mira, para pintar solo esos botones.
 */
export interface SolicitudDetallada extends Omit<SolicitudEnElLugar, 'renglones' | 'proveedores' | 'marcas' | 'pedidaEl'> {
  marcas: string[];
  renglones: {
    id: string;
    orden: number;
    descripcion: string;
    materialId: string | null;
    cantidad: number;
    /** `null` hasta aprobar; 0 si la gerencia lo quitó. */
    cantidadAprobada: number | null;
    unidad: string;
    /** La suma de lo recibido (RF-20). */
    recibido: number;
    /** Spec 046, RF-10: en una requisición, para cuándo y para qué. */
    necesitaEl: string | null;
    paraQue: string | null;
    /** Spec 048, RF-11: solo para quien ve valores (RF-9). */
    valorEstimado?: number | null;
    /** Spec 048: a qué parte de la planificación va, con sus cifras y su aviso. */
    planificacion?: PlanificacionDelRenglon;
    /**
     * Spec 056, RF-38, RF-74 a RF-76, RF-80: el proveedor que se ve (`proveedorQueSeVe`), si sigue por
     * cotizar (`estaPorCotizar`), si lo estuvo, y su nota (nula si no tiene).
     */
    proveedor: string;
    porCotizar: boolean;
    estuvoPorCotizar: boolean;
    nota: string | null;
    /**
     * Spec 056, RF-80: si el renglón lleva su propio proveedor o la marca «por cotizar». Los de antes
     * no: se ven con el proveedor sugerido de la cabecera, como siempre.
     */
    conProveedorPropio: boolean;
  }[];
  compras: {
    id: string;
    proveedor: string;
    valor?: number;
    /** Spec 037, RF-19: lo pagado sin anular. Como `valor`, solo para quien ve los valores. */
    pagado?: number;
    fecha: string;
    factura: string;
    renglonIds: string[];
    /** Spec 048, RF-47: el valor de cada renglón, si la compra lo lleva; solo para quien ve valores. */
    valores?: { renglonId: string; valor: number }[];
    registradaPor: string;
    registradaEn: string;
    anulada: { en: string; por: string; motivo: string } | null;
  }[];
  /** Spec 058 (RF-18a): los pagos de sus compras, con a cuál corresponde; solo para quien ve los valores. */
  pagos?: (PagoRegistrado & { compraId: string })[];
  recepciones: {
    id: string;
    renglonId: string;
    cantidad: number;
    fecha: string;
    nota: string;
    documentoId: string | null;
    por: string;
    en: string;
  }[];
  historia: { paso: string; motivo: string | null; cambios: unknown[]; por: string; en: string }[];
  pasos: PasoDeSolicitud[];
  /** Spec 046: si es una requisición, su número RQ, su estado y su cadena. */
  requisicion?: RequisicionEnElDetalle;
  /**
   * Spec 056, RF-41, RF-77, RF-83: la planilla de la que se importó. `mediaId` es nulo para el
   * Almacenista, que no abre el archivo; ausente si la requisición se tecleó.
   */
  importada?: { nombreArchivo: string; mediaId: string | null };
}

/**
 * Registrar una compra de una solicitud aprobada (RF-16, RF-19). `version` es la de la
 * solicitud. Lo que la impide lo dice `faltasDeLaCompra` con un 422.
 */
export const compraPedida = z.object({
  version: z.number().int().min(1),
  proveedor: z.string().trim().max(200),
  valor: z.number({ error: 'El valor de la compra va en pesos, sin decimales y mayor que cero.' }),
  fecha: z.string().trim().max(20),
  factura: z.string().trim().max(100).default(''),
  renglonIds: z.array(z.string().max(64)).max(100),
  /** Spec 048, RF-47: cuánto es de cada renglón, cuando van a partes distintas de la planificación. */
  valores: z
    .array(
      z.object({
        renglonId: z.string().max(64),
        valor: z
          .number({ error: 'El valor de cada renglón va en pesos, sin decimales.' })
          .int({ error: 'El valor de cada renglón va en pesos, sin decimales.' }),
      }),
    )
    .max(100)
    .nullish()
    .transform((v) => v ?? null),
});

export type CompraPedida = z.input<typeof compraPedida>;

/** Anular una compra (RF-30), con la versión de su solicitud y el motivo. */
export const compraAnulada = z.object({
  version: z.number().int().min(1),
  motivo: z.string().trim().max(1000).default(''),
});

/**
 * Lo que llegó de una solicitud (RF-20): por renglón, todo o una parte, con fecha, nota y,
 * si se quiere, el soporte (remisión o foto) ya subido a la solicitud.
 */
export const reciboPedido = z.object({
  version: z.number().int().min(1),
  fecha: z.string().trim().max(20),
  nota: z.string().trim().max(1000).default(''),
  documentoId: z
    .string()
    .max(64)
    .nullish()
    .transform((v) => v || null),
  recibos: z.array(z.object({ renglonId: z.string().max(64), cantidad: z.number() })).max(100),
});

export type ReciboDeLaSolicitud = z.input<typeof reciboPedido>;

/** Compras de Elemental (RF-3, RF-12): lo filtrado, en el orden de la bandeja, y el resumen de todo el grupo. */
export interface BandejaDeCompras {
  solicitudes: SolicitudEnElLugar[];
  resumen: { porAprobar: number; urgentes: number; vencidas: number };
  /** Cuántas hay en el grupo, sin filtros. */
  total: number;
}

/** Lo comprado por lugar entre dos fechas de compra, sin las anuladas (RF-27). */
export interface GastoDeCompras {
  desde: string;
  hasta: string;
  lugares: { lugar: { tipo: 'empresa' | 'obra'; id: string; nombre: string }; total: number; compras: number }[];
  total: number;
}

/* ── Tesorería (spec 037) ───────────────────────────────────────────────── */

/**
 * Una solicitud de pago al pedirla o corregirla (RF-6). Aquí solo la forma: lo que la impide
 * lo dice `faltasDeLaSolicitudDePago` con un 422.
 */
export const solicitudDePagoPedida = z.object({
  beneficiario: z.string().trim().max(200),
  beneficiarioDocumento: z.string().trim().max(40).default(''),
  concepto: z.string().trim().max(40),
  paraQue: z.string().trim().max(1000),
  valor: z.number({ error: 'El valor va en pesos, sin decimales y mayor que cero.' }),
  paraCuando: z.string().trim().max(20),
  urgente: z.boolean().default(false),
  /** Spec 048, RF-3: al corregir una requisición de pago de obra. */
  imputacion: imputacionPedida,
});

export type SolicitudDePagoPedida = z.input<typeof solicitudDePagoPedida>;

/**
 * Una solicitud de pago en una lista (RF-21, RF-22). `valor`, `valorAprobado` y `pagado` no
 * existen para quien no `veElValorDelPago` (RF-5a): ni en `null`.
 */
export interface SolicitudDePagoEnElLugar {
  id: string;
  numero: number;
  /** `SP-0001`. */
  codigo: string;
  lugar: { tipo: 'empresa' | 'obra'; id: string; nombre: string };
  estado: EstadoDePago;
  beneficiario: string;
  beneficiarioDocumento: string;
  concepto: string;
  paraQue: string;
  valor?: number;
  valorAprobado?: number | null;
  /** Lo pagado sin anular. */
  pagado?: number;
  paraCuando: string;
  urgente: boolean;
  pedidaPor: { id: string; nombre: string };
  pedidaEn: string;
  pedidaEl: string;
  /** «Devuelta: corrígela», «Vencida» (RF-21). */
  marcas: string[];
  version: number;
}

export interface SolicitudesDePagoDelLugar {
  /** En el orden de RF-21: abiertas y después cerradas. */
  solicitudes: SolicitudDePagoEnElLugar[];
  /** ¿Puede pedir aquí? No, en una obra inactiva. */
  sePuedePedir: boolean;
}

/** Corregir una solicitud de pago enviada o devuelta (RF-9): la misma forma, con su versión. */
const solicitudDePagoDeSuClase = solicitudDePagoPedida.extend({ version: z.number().int().min(1) });

/** Spec 046 (RF-78): primero, que la corrección sea de pago; si no, lo dice antes que cualquier otra falta. */
export const solicitudDePagoCorregida = z
  .custom<unknown>((cuerpo) => !cambiaDeClaseAlCorregir('pago', cuerpo), { error: NO_CAMBIA_DE_CLASE })
  .pipe(solicitudDePagoDeSuClase);

export type SolicitudDePagoCorregida = z.input<typeof solicitudDePagoDeSuClase>;

/** Un paso sobre la solicitud de pago (RF-9, RF-11, RF-12). `valorAprobado`, solo al aprobar por menos. */
export const pasoDePagoPedido = z.object({
  paso: z.enum(['cancelar', 'aprobar', 'rechazar', 'devolver']),
  version: z.number().int().min(1),
  motivo: z.string().trim().max(1000).default(''),
  valorAprobado: z
    .number()
    .nullish()
    .transform((v) => v ?? null),
});

export type PasoDePagoPedido = z.input<typeof pasoDePagoPedido>;

/** Un pago registrado (RF-13, RF-16). */
export interface PagoRegistrado {
  id: string;
  fecha: string;
  valor: number;
  medio: string;
  referencia: string;
  documentoId: string | null;
  /** Spec 047: el comprobante del pago de una línea de OCC, como archivo de su requisición. */
  comprobanteMediaId?: string | null;
  registradoPor: string;
  registradoEn: string;
  anulado: { en: string; por: string; motivo: string } | null;
}

/**
 * Una solicitud de pago con todo lo que le pasó (RF-20). Los valores y los pagos no existen
 * para el almacenista en las que no pidió (RF-5a), y la historia le llega sin cambios.
 * `pasos`: los que puede dar quien la mira.
 */
export interface SolicitudDePagoDetallada extends Omit<SolicitudDePagoEnElLugar, 'pedidaEl'> {
  pagos?: PagoRegistrado[];
  historia: { paso: string; motivo: string | null; cambios: unknown[]; por: string; en: string }[];
  pasos: PasoDePago[];
  /** Spec 046: si es una requisición, su número RQ, su estado y su cadena. */
  requisicion?: RequisicionEnElDetalle;
  /** Spec 048: a qué parte de la planificación va, con sus cifras y su aviso. */
  planificacion?: PlanificacionDelRenglon;
}

/**
 * Registrar un pago (RF-13): de una solicitud, con su `version`; de una compra, sin ella (el
 * servidor revisa lo pagado en la misma sentencia). Lo que lo impide lo dice `faltasDelPago`.
 */
export const pagoPedido = z.object({
  version: z.number().int().min(1).optional(),
  fecha: z.string().trim().max(20),
  valor: z.number({ error: 'El valor del pago va en pesos, sin decimales y mayor que cero.' }),
  medio: z.string().trim().max(40),
  referencia: z.string().trim().max(100).default(''),
  documentoId: z
    .string()
    .max(64)
    .nullish()
    .transform((v) => v || null),
});

export type PagoPedido = z.input<typeof pagoPedido>;

/** Anular un pago (RF-16): el motivo y, si es de una solicitud, su versión. */
export const pagoAnulado = z.object({
  version: z.number().int().min(1).optional(),
  motivo: z.string().trim().max(1000).default(''),
});

/**
 * Spec 058 (RF-2 a RF-7, RF-15a, RF-15b): una requisición aprobada en Tesorería, de cualquier clase.
 * `id` es el de su solicitud de compra, de pago o requisición de OCC, según `clase`, para abrir su
 * detalle. `queSePide`: lo que se lee en la fila (el primer renglón y cuántos más, o a quién se
 * paga); `pagado`: lo pagado sin anular.
 */
export interface RequisicionEnTesoreria extends FilaEnTesoreria {
  id: string;
  lugar: { tipo: 'empresa' | 'obra'; id: string; nombre: string };
  queSePide: string;
  pagado: number;
}

/** Spec 058: Aprobadas y Pagadas sin filtrar (se filtran en la pantalla), el resumen y el día de hoy. */
export interface TesoreriaAprobadas {
  aprobadas: RequisicionEnTesoreria[];
  pagadas: RequisicionEnTesoreria[];
  resumen: ResumenDeAprobadas;
  /** `YYYY-MM-DD`, el día de la jornada en el servidor: con él se marca lo vencido. */
  hoy: string;
}

/** Tesorería de Elemental (RF-3, RF-10): lo filtrado, en el orden de la bandeja, y el resumen de todo el grupo. */
export interface BandejaDeTesoreria {
  solicitudes: SolicitudDePagoEnElLugar[];
  resumen: { porAprobar: number; porPagar: number; valorPorPagar: number; vencidas: number };
  total: number;
}

/** Los pagos vigentes entre dos fechas, de solicitudes y de compras, con el total por lugar (RF-23). */
export interface PagosDelRango {
  desde: string;
  hasta: string;
  pagos: {
    id: string;
    fecha: string;
    valor: number;
    medio: string;
    referencia: string;
    lugar: { tipo: 'empresa' | 'obra'; id: string; nombre: string };
    /**
     * `SP-…` con el beneficiario, o `SC-…` con el proveedor; `id` es el de la solicitud (de pago
     * o de compra); `compraAnulada` marca el caso límite. Spec 047: `occ` es una línea de una
     * requisición de pagos de OCC, con su `RQ-…`, el beneficiario y el id de la requisición.
     */
    origen: { tipo: 'solicitud' | 'compra' | 'occ'; id: string; codigo: string; quien: string; compraAnulada: boolean };
  }[];
  lugares: { lugar: { tipo: 'empresa' | 'obra'; id: string; nombre: string }; total: number; pagos: number }[];
  total: number;
}

/* ------------------------------------------------------------------------ */
/* La Bitácora de una empresa (spec 038, RF-18 a RF-24)                      */
/* ------------------------------------------------------------------------ */

/** Un renglón sin confirmar, con su obra: «En las obras» de OCC y la Bitácora de Geolab (060/RF-28). */
export interface RenglonDeLasObrasFila extends RenglonSinConfirmar {
  obraId: string;
  obraNombre: string;
}

/** `GET /api/panel/empresas/geolab/laboratorio`: lo confirmado, y lo que no. */
export interface LaboratorioDeLasObras {
  ensayos: EnsayoDeLasObrasFila[];
  sinConfirmar: RenglonDeLasObrasFila[];
}

/** Un ensayo del laboratorio de las obras, en la Bitácora de Geolab (spec 038, RF-27). */
export interface EnsayoDeLasObrasFila extends EnsayoDeObra {
  obraNombre: string;
}

/** Un día en la lista de la Bitácora de OCC (RF-23). */
export interface DiaDeBitacoraDeEmpresaFila {
  id: string;
  fecha: string;
  estado: EstadoDelDiaDeEmpresa;
  operativos: number;
  inoperativos: number;
  trabajos: number;
  actividades: number;
  pendientes: number;
  fechaDudosa: boolean;
  motivoAnulacion: string | null;
  /** Cuántos renglones tiene sin confirmar, y cuántos llegaron después de cerrarla (spec 060). */
  sinConfirmar: number;
  anexo: number;
}

/** Una foto de las «Fotos del día» de la bitácora de la empresa (RF-8). */
export interface FotoDeBitacoraDeEmpresa {
  id: string;
  mediaId: string;
  mensajeId: string | null;
  quitada: boolean;
}

/** `GET /api/panel/empresas/:id/bitacora/:fecha`: el día abierto (RF-23, RF-24). */
export interface BitacoraDeEmpresaDelDia {
  id: string;
  empresaId: EmpresaId;
  fecha: string;
  version: number;
  estado: EstadoDelDiaDeEmpresa;
  cerradoEn: string | null;
  fechaDudosa: boolean;
  estadoEquipos: EstadoDelEquipo[];
  trabajos: TrabajoDeMantenimiento[];
  actividades: ActividadDeMantenimiento[];
  pendientes: PendienteDelDia[];
  listas: ListaReemplazada[];
  fotos: FotoDeBitacoraDeEmpresa[];
  /**
   * Lo que llegó por WhatsApp y no se pudo confirmar (060/RF-1), y lo que llegó después de
   * cerrar el día (060/RF-52). Van enteros aunque se filtre por equipo o por estado: aún no
   * se sabe de qué equipo son.
   */
  sinConfirmar: RenglonDelDiaSinConfirmar[];
  anexo: RenglonDelDiaSinConfirmar[];
  /** El nombre de cada equipo ligado o candidato, por id, para mostrarlo con su placa. */
  equipos: Record<string, string>;
  operativos: number;
  inoperativos: number;
  /** Las bitácoras anuladas de ese mismo día, para el historial (RF-20, RF-30). */
  anuladas: { id: string; anuladoEn: string; motivo: string }[];
}

const versionDeLaBitacora = z.number({ error: 'Falta la versión de la bitácora que se leyó.' }).int().min(0);
const textoDelRenglon = (max: number, campo: string) =>
  z.string({ error: `Falta ${campo}.` }).trim().min(1, `Falta ${campo}.`).max(max, `${campo} es muy largo.`);
const equipoDelRenglon = {
  vehiculoId: z.string().max(64).nullable(),
  escrito: z.string().trim().max(200),
  posiblePlaca: z.object({ vehiculoId: z.string().max(64), placa: z.string().max(16) }).nullable(),
};
const origenDelRenglon = {
  mensajeId: z.string().max(240),
  reportadoPor: z.string().trim().max(200),
  hora: z.string().regex(/^\d{2}:\d{2}$/, 'La hora va en HH:MM.'),
};
const equipoOpcional = z.object(equipoDelRenglon).nullable();

/**
 * `PATCH /api/panel/empresas/:id/bitacora/:fecha` (RF-18): las secciones corregidas, cada
 * una entera. La que no viene no se toca. Con la versión que se leyó: si otra persona o un
 * mensaje escribió en medio, 409.
 */
export const correccionDeBitacoraDeEmpresa = z.object({
  version: versionDeLaBitacora,
  estadoEquipos: z
    .array(
      z.object({
        ...equipoDelRenglon,
        id: z.string().min(1).max(260),
        estado: z.enum(ESTADOS_DE_EQUIPO, { error: 'El estado es operativo o inoperativo.' }).nullable(),
        motivo: z.string().trim().max(1000),
        origen: z.object(origenDelRenglon).nullable(),
        cambios: z
          .array(
            z.object({
              ...origenDelRenglon,
              estado: z.enum(CAMBIOS_DE_ESTADO, { error: 'Ese cambio de estado no existe.' }),
              texto: z.string().trim().max(1000),
            }),
          )
          .max(50),
      }),
    )
    .max(300)
    .optional(),
  trabajos: z
    .array(
      z.object({
        ...equipoDelRenglon,
        ...origenDelRenglon,
        id: z.string().min(1).max(260),
        tipo: z.enum(TIPOS_DE_TRABAJO, { error: 'Ese tipo de trabajo no existe.' }),
        descripcion: textoDelRenglon(2000, 'qué se hizo'),
      }),
    )
    .max(300)
    .optional(),
  actividades: z
    .array(
      z.object({
        ...origenDelRenglon,
        id: z.string().min(1).max(260),
        persona: textoDelRenglon(200, 'quién la hizo'),
        descripcion: textoDelRenglon(2000, 'la actividad'),
        equipo: equipoOpcional,
      }),
    )
    .max(300)
    .optional(),
  pendientes: z
    .array(
      z.object({
        ...origenDelRenglon,
        id: z.string().min(1).max(260),
        texto: textoDelRenglon(2000, 'el pendiente'),
        equipo: equipoOpcional,
      }),
    )
    .max(300)
    .optional(),
});

/** Cuántos renglones sin confirmar vio quien cierra: si ya son otros, se le vuelve a avisar (060/RF-49). */
const sinConfirmarVistos = z.number({ error: 'Falta cuántos renglones sin confirmar vio. Recargue la página.' }).int().min(0);

/** `POST …/:fecha/cerrar` (RF-18). */
export const cierreDeBitacoraDeEmpresa = z.object({
  version: versionDeLaBitacora,
  sinConfirmar: sinConfirmarVistos,
});

/** `POST /api/panel/partes/:id/cerrar`. */
export const cierreDeParte = z.object({ sinConfirmar: sinConfirmarVistos });

/** `POST …/:fecha/anular` (RF-20): con motivo escrito, como toda evidencia. */
export const anulacionDeBitacoraDeEmpresa = z.object({
  version: versionDeLaBitacora,
  motivo: textoDelRenglon(500, 'el motivo de la anulación'),
});
