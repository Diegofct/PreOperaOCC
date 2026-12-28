/**
 * Base del servidor (Postgres).
 *
 * Es el espejo de `src/db/local/schema.ts`, y esa correspondencia es deliberada:
 * los nombres de tabla y de columna son los mismos para que leer las dos bases
 * en paralelo no exija traducir nada. Donde se apartan, se apartan a propósito y
 * queda dicho aquí mismo.
 *
 * Las tres diferencias estructurales frente al teléfono:
 *
 *  1. **`actualizado_en` en todas las réplicas.** Es el `server_updated_at` que
 *     ya prescribe el cursor de sincronización (`schema.ts:312`). Lo mantiene un
 *     disparador —ver `disparadores.ts`— y no la aplicación, porque un pull que
 *     se pierda un cambio por un `UPDATE` hecho a mano en la consola de Neon es
 *     un fallo silencioso: el celular se queda con datos viejos sin que nadie se
 *     entere.
 *
 *  2. **Lápidas en todas las réplicas.** `usuarios`, `asignaciones` y
 *     `tipos_vehiculo` no tenían `eliminado_en` en local. Sin lápida no hay
 *     manera de propagar una baja: la fila simplemente deja de venir en el
 *     snapshot y el teléfono no puede distinguir "la borraron" de "no me toca".
 *
 *  3. **Las capturas no llevan `estado_sync` ni `ultimo_error`.** Esos dos son
 *     conceptos del dispositivo —dónde va *mi* copia— y aquí no significan nada.
 *     En su lugar van `recibido_en` y el trío de anulación: un preoperacional
 *     firmado es evidencia y se corrige anulándolo, nunca sobrescribiéndolo.
 *
 * Nada de este archivo puede entrar al bundle del cliente: lo importan solo las
 * rutas `+api.ts` y los scripts de Node.
 */
import { sql } from 'drizzle-orm';
import {
  bigint,
  doublePrecision,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

// Rutas relativas y no el alias `@/`: drizzle-kit empaqueta este archivo con
// esbuild por su cuenta y no lee los `paths` del tsconfig, igual que en
// `src/db/local/schema.ts`.
import type {
  ActividadBitacora,
  ActividadDelParte,
  FilaDeControlDeCalidad,
  FranjaDeClima,
  MaquinaDelParte,
  PersonaDelParte,
  ViajeDelParte,
} from '../../features/bitacoras/tipos';
import type { EventoDelEnsayo, GranulometriaDelParte } from '../../features/laboratorio/tipos';
import type { UnidadAlmacen } from '../../shared/catalogos/almacen';
import {
  ESTADOS_DE_IMPORTACION,
  TIPOS_DE_DOCUMENTO,
  type PropuestaDeImportacion,
  type TipoDeDocumento,
} from '../../shared/rules/almacen-importacion';
import type { Cargo } from '../../shared/catalogos/cargos';
import { ESTADOS_ENSAYO } from '../../shared/catalogos/estados-ensayo';
import type { FranjaGranulometrica } from '../../shared/catalogos/franjas-granulometricas';
import { HORARIO_PROPUESTO, type HorarioDeObra } from '../../shared/rules/horas';
import type { SeccionesSinRegistro } from '../../shared/rules/parte';
import { CLASES_CON_INTERVALO, CLASES_DE_MANTENIMIENTO } from '../../shared/rules/mantenimiento';
import { ESTADOS_DE_LECTURA_DEL_DRIVE, ORIGENES_DE_CARPETA } from '../../shared/rules/drive';
import { CLASIFICACIONES_DEL_CORREO, ESTADOS_DE_BORRADOR, ESTADOS_DE_ENVIO } from '../../shared/rules/correo';
import type { ImpuestoDelContrato, IntegranteDelConsorcio } from '../../shared/rules/contrato';
import { ESTADOS_DE_REGISTRO_DE_POLIZA } from '../../shared/rules/polizas';
import { IDS_DE_ESTADOS_DE_SOLICITUD } from '../../shared/rules/compras';
import { IDS_DE_ESTADOS_DE_PAGO } from '../../shared/rules/pagos';
import { PASOS_DE_LA_CADENA } from '../../shared/rules/requisiciones';
import { ESTADOS_CERRADOS_OCC, IDS_DE_ESTADOS_DE_REQUISICION_OCC } from '../../shared/rules/requisicion-occ';
import type { PropuestaDeRequisicionOcc } from '../../shared/rules/requisicion-occ-ia';
import type { DecisionDeSegundo } from '../../shared/rules/segundo-reporte';
import type {
  AclaracionDelAsistente,
  AdjuntoGuardado,
  ArchivoDelAsistente,
  FuenteDeRespuesta,
  ModuloConsultable,
} from '../../shared/rules/asistente';
import type { LecturaDeIa, RechazadoPorIa } from '../../shared/rules/formulario-presupuesto-ia';
import { ESTADOS_DE_PRESUPUESTO, type EstructuraDePresupuesto } from '../../shared/rules/presupuesto';
import {
  ESTADOS_DE_LECTURA_DE_PLANIFICACION,
  ESTADOS_DE_PLANIFICACION,
  ORIGENES_DE_PLANIFICACION,
  TIPOS_DE_LECTURA_DE_PLANIFICACION,
  type EstructuraDePlanificacion,
  type FrenteSinGrupo,
  type HallazgoDelBorrador,
  type PedidoDePropuesta,
  type ResumenDeLaPlanificacion,
} from '../../shared/rules/planificacion';
import type { LecturaDeIndirectos, LecturaDePlanificacion, SeleccionDeHojas } from '../../shared/rules/planificacion-ia';
import type { ImputacionDelRenglon } from '../../shared/rules/requisicion-planificacion';
import {
  ESTADOS_DE_LECTURA_DE_PLAN,
  ESTADOS_DE_PLAN_SEMANAL,
  ORIGENES_DE_PLAN_SEMANAL,
  TIPOS_DE_LECTURA_DE_PLAN,
  type DiferenciaConElExcelDelPlan,
  type EstructuraDelPlan,
} from '../../shared/rules/plan-semanal';
import type { EmpresaId } from '../../shared/rules/empresas';
import type {
  ActividadDeMantenimiento,
  EstadoDelEquipo,
  ListaReemplazada,
  OrigenDeLista,
  PendienteDelDia,
  TrabajoDeMantenimiento,
} from '../../shared/rules/bitacora-occ';
import type { ClaseSinConfirmar, RenglonDelDiaSinConfirmar } from '../../shared/rules/por-confirmar';
import type {
  MasasDelEnsayo,
  ResultadoGranulometria,
  RetenidosDelEnsayo,
} from '../../shared/rules/granulometria';
import { ROLES } from '../../shared/rules/permisos';
import { ESTADOS_MENSAJE_WHATSAPP } from '../../shared/rules/whatsapp';
import {
  ESTADOS_DE_EXCEPCION,
  ESTADOS_DEL_DIA,
  TIPOS_CREADOS,
  TIPOS_DE_REPORTE,
} from '../../shared/rules/whatsapp-automatico';
import type {
  PlantillaChecklist,
  RespuestaItem,
  ResultadoPreoperacional,
} from '../../features/checklists/types';

/* ------------------------------------------------------------------------ */
/* Enumeraciones                                                             */
/* ------------------------------------------------------------------------ */

/**
 * Los mismos conjuntos cerrados que declara el esquema local, pero como tipos
 * de Postgres: aquí escriben varios clientes a la vez y la integridad no puede
 * depender de que todos se porten bien.
 *
 * Los roles salen de `shared/rules/permisos`, que es quien decide qué puede cada
 * uno: una lista escrita aquí y otra allá acabarían diciendo cosas distintas. Los
 * cargos reales de OCC se mapean —gerencia es `admin`— y el oficio va en su propia
 * columna. La spec 008 añadió `almacenista` y `encargado_planta`; ver el porqué en
 * `permisos.ts`. La spec 041 renombró `supervisor` a `residente` y añadió
 * `director_proyectos` y `director_obra` (migración 0040, escrita a mano).
 */
export const rolUsuario = pgEnum('rol_usuario', ROLES);
export const claseMedidor = pgEnum('clase_medidor', ['odometro', 'horometro', 'ambos']);
export const estadoVehiculo = pgEnum('estado_vehiculo', [
  'operativo',
  'en_mantenimiento',
  'fuera_servicio',
  'no_apto',
]);
export const origenAsignacion = pgEnum('origen_asignacion', ['supervisor', 'autoasignada']);
/**
 * De quién es un archivo. `whatsapp` (spec 021): la foto o el documento de un
 * mensaje, con `dueno_id` = el id del mensaje. Al aprobar, la foto elegida gana
 * otra fila con dueño `bitacora` que apunta **al mismo objeto** de R2 (RF-50).
 */
export const duenoMedia = pgEnum('dueno_media', [
  'preoperacional',
  'bitacora',
  'documento',
  'whatsapp',
  // Spec 031: las pólizas y los documentos del contrato de una obra.
  'contrato',
  // Spec 028, RF-71: los archivos adjuntos a una pregunta al asistente.
  'asistente',
  // Spec 034: los documentos de Elemental, OCC, Geolab y cada obra (`documentos_del_grupo`).
  'repositorio',
  // Spec 043: el Excel original de una planificación.
  'planificacion',
  // Spec 042: el documento original de una importación al Almacén, con `dueno_id` = la importación.
  'almacen',
  // Spec 047: la planilla importada de una requisición de pagos de OCC y el RUT y la cuenta de cada línea.
  'requisicion_occ',
  // Spec 052: la copia de una versión de un archivo del Drive de la obra, con `dueno_id` = la versión.
  'drive',
  // Spec 053: la copia de un adjunto de un correo de la obra, con `dueno_id` = el adjunto.
  'correo',
  // Spec 056: la planilla importada a una requisición de obra, con `dueno_id` = la importación.
  'requisicion_obra',
]);
export const propositoMedia = pgEnum('proposito_media', [
  'hallazgo',
  'firma_operador',
  'foto_horometro',
  'evidencia',
  // Spec 040, RF-18 a RF-24: un PDF, Excel o Word que generó el asistente. Va aparte de los
  // adjuntos (`evidencia`) porque vence a los 30 días (D7) y solo se entrega mientras la
  // conversación siga al alcance de quien lo pidió.
  'archivo_generado',
  // Spec 043, RF-8: va aparte porque solo lo bajan la Gerencia y los directores (RF-50).
  'planificacion_excel',
]);
export const operacionSync = pgEnum('operacion_sync', ['upsert', 'delete']);

/**
 * Los dos códigos que se le entregan a un operador, emitidos juntos.
 *
 *  · `activacion` — un solo uso, caduca. Enrola el equipo, y es el único momento
 *    en que la app necesita señal.
 *  · `respaldo` — la salida cuando el operador olvida su PIN **sin señal**. Se
 *    imprime y se guarda en la carpeta de la obra; el teléfono guarda su
 *    verificador al activarse, y por eso se puede comprobar en modo avión.
 */
export const tipoCodigo = pgEnum('tipo_codigo', ['activacion', 'respaldo']);

/**
 * Lo que le pasa a un material del almacén (spec 009): entra o sale. Como enum de
 * la base y no como catálogo, a diferencia de las unidades: son dos, no van a
 * crecer sin una spec, y el stock es una suma con signo que depende de este valor.
 */
export const tipoMovimientoAlmacen = pgEnum('tipo_movimiento_almacen', ['ingreso', 'salida']);

/** Qué es un sitio de origen o destino de un viaje de cantera (spec 010, RF-1). */
export const tipoSitioCantera = pgEnum('tipo_sitio_cantera', ['cantera', 'planta', 'otro']);

/**
 * En qué punto del flujo está un ensayo de laboratorio (spec 018). Anulado y
 * descartado son marcas de tiempo aparte: ver `shared/catalogos/estados-ensayo`.
 */
export const estadoEnsayo = pgEnum('estado_ensayo', ESTADOS_ENSAYO);

/** Dónde está un mensaje en la bandeja de WhatsApp (spec 021). Ver `rules/whatsapp`. */
export const estadoMensajeWhatsapp = pgEnum('estado_mensaje_whatsapp', ESTADOS_MENSAJE_WHATSAPP);

/** Spec 024: las listas cerradas del guardado automático. Ver `rules/whatsapp-automatico`. */
export const tipoReporteWhatsapp = pgEnum('tipo_reporte_whatsapp', TIPOS_DE_REPORTE);
export const estadoDiaWhatsapp = pgEnum('estado_dia_whatsapp', ESTADOS_DEL_DIA);
export const estadoExcepcionWhatsapp = pgEnum('estado_excepcion_whatsapp', ESTADOS_DE_EXCEPCION);
export const tipoCreadoWhatsapp = pgEnum('tipo_creado_whatsapp', TIPOS_CREADOS);

/** Spec 030: las clases de mantenimiento, y las que tienen intervalo. Ver `rules/mantenimiento`. */
export const claseMantenimiento = pgEnum('clase_mantenimiento', CLASES_DE_MANTENIMIENTO);
export const claseConIntervalo = pgEnum('clase_con_intervalo', CLASES_CON_INTERVALO);
export const origenMantenimiento = pgEnum('origen_mantenimiento', ['panel', 'whatsapp']);

/** Spec 031: los estados del contrato, del presupuesto y del registro de una póliza. */
export const estadoContrato = pgEnum('estado_contrato', ['borrador', 'aprobado']);
export const estadoPresupuesto = pgEnum('estado_presupuesto', ESTADOS_DE_PRESUPUESTO);
export const estadoPolizaRegistro = pgEnum('estado_poliza_registro', ESTADOS_DE_REGISTRO_DE_POLIZA);
export const accionContrato = pgEnum('accion_contrato', ['guardado', 'aprobado', 'a_borrador']);
/** `excel_ia`: el Excel lo leyó la IA porque el lector no lo entendió (031/RF-83). */
export const origenPresupuesto = pgEnum('origen_presupuesto', ['excel', 'blanco', 'copia', 'excel_ia']);

/** Columna de reloj del servidor, presente en toda tabla que el celular replica. */
const actualizadoEn = () =>
  timestamp('actualizado_en', { withTimezone: true, mode: 'date' })
    .notNull()
    .default(sql`now()`);

const creadoEn = () =>
  timestamp('creado_en', { withTimezone: true, mode: 'date' })
    .notNull()
    .default(sql`now()`);

/** Lápida. El pull la traduce a baja lógica en el teléfono; nunca a un DELETE. */
const eliminadoEn = () => timestamp('eliminado_en', { withTimezone: true, mode: 'date' });

/* ------------------------------------------------------------------------ */
/* Réplicas (nacen aquí, el celular las recibe)                              */
/* ------------------------------------------------------------------------ */

export const obras = pgTable(
  'obras',
  {
    id: text('id').primaryKey(),
    codigo: text('codigo').notNull(),
    nombre: text('nombre').notNull(),
    municipio: text('municipio'),
    activa: boolean('activa').notNull().default(true),
    /**
     * El horario acordado en la obra (spec 016): contra él se cuentan las horas
     * extra de su gente. Not null con el propuesto por defecto, y no nulo con el
     * propuesto «en el código»: cada lectura tendría que acordarse del respaldo, y
     * la que se olvide calcula con otro horario sin que se note. El default es
     * además lo que les dio horario a las obras que ya existían (RF-9).
     */
    horario: jsonb('horario').$type<HorarioDeObra>().notNull().default(HORARIO_PROPUESTO),
    /**
     * Qué módulos lleva esta obra (spec 017): hay obras sin almacén propio y obras
     * que no mueven material de cantera, y para ellas esos dos módulos son ruido.
     *
     * Not null con default `true`, y ese default **es** RF-2: deja encendidas las
     * obras que ya existían sin tocar ninguna fila. Apagar no borra nada —lo
     * registrado sigue en su tabla y vuelve a verse al encender (RF-14, RF-15)—:
     * esto solo decide quién ve el módulo y dónde se puede registrar.
     */
    almacenActivo: boolean('almacen_activo').notNull().default(true),
    canteraActivo: boolean('cantera_activo').notNull().default(true),
    /**
     * Laboratorio (spec 018). **Default `false`, al revés que los dos de arriba**, y
     * ese default es RF-12: el módulo es nuevo, y encenderlo en todas las obras que ya
     * existían le pondría a cada residente un módulo vacío en el menú. La gerencia lo
     * enciende donde hay laboratorio. El «propuesto encendido» de una obra nueva
     * (RF-13) lo pone el alta, no la base.
     */
    laboratorioActivo: boolean('laboratorio_activo').notNull().default(false),
    eliminadoEn: eliminadoEn(),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    // Parcial: un código puede reutilizarse después de dar la obra de baja, pero
    // no puede haber dos obras vivas con el mismo.
    uniqueIndex('ux_obras_codigo')
      .on(t.codigo)
      .where(sql`eliminado_en is null`),
  ],
);

export const usuarios = pgTable(
  'usuarios',
  {
    id: text('id').primaryKey(),
    usuario: text('usuario').notNull(),
    nombreCompleto: text('nombre_completo').notNull(),
    documento: text('documento'),
    rol: rolUsuario('rol').notNull().default('operador'),
    /**
     * Qué hace en la obra: topógrafo, cadenero, maestro… El `rol` de arriba es
     * el acceso al sistema, y solo se amplía cuando cambia lo que alguien puede
     * hacer (spec 008: almacenista y encargado de planta); esto es el oficio, y
     * son dos cosas distintas. Los valores viven en `shared/catalogos/cargos`,
     * no en un enum de la base: son la llave que une a una persona con su cargo
     * en las dos bases, y un enum aquí obligaría a una migración de tipo por
     * cada cargo nuevo.
     *
     * Nullable porque las personas registradas antes de la spec 002 no tienen
     * cargo, y eso es un estado real, no un dato que falte por descuido.
     */
    cargo: text('cargo').$type<Cargo>(),
    /**
     * La obra a la que pertenece. Solo importa para quien lleva las bitácoras:
     * un jefe de operadores no tiene vehículo asignado, así que sin esto no hay
     * forma de saber qué máquinas le tocan.
     */
    obraId: text('obra_id').references(() => obras.id),
    /**
     * La empresa del grupo a la que pertenece (spec 033, RF-45). Nula es «la de su rol»
     * (RF-46, `empresaDeLaPersona`): las personas de antes y las que crea WhatsApp
     * (spec 026) nacen sin ella, y la regla decide igual en todos lados.
     */
    empresa: text('empresa').$type<EmpresaId>(),
    activo: boolean('activo').notNull().default(true),
    /**
     * Quién la registró y desde qué mensaje, cuando se registró desde la bandeja de
     * WhatsApp (spec 023, RF-68). Nulos en las registradas en Personas: ahí no se
     * llevaba y no se inventa.
     */
    registradoPor: text('registrado_por').references((): AnyPgColumn => usuarios.id),
    mensajeWhatsappId: text('mensaje_whatsapp_id').references(
      (): AnyPgColumn => whatsappMensajes.id,
    ),
    eliminadoEn: eliminadoEn(),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    // El índice que `src/features/auth/servicio.ts` da por hecho desde la Fase 1
    // y que no existe en ninguna de las dos bases. Sin él, dos personas pueden
    // acabar compartiendo nombre de usuario y el ingreso se vuelve ambiguo.
    check(
      'ck_usuarios_empresa',
      sql`${t.empresa} is null or ${t.empresa} in ('elemental', 'occ', 'geolab', 'proyectos')`,
    ),
    uniqueIndex('ux_usuarios_usuario')
      .on(t.usuario)
      .where(sql`eliminado_en is null`),
    index('ix_usuarios_obra').on(t.obraId),
  ],
);

/**
 * Las obras de un Director de Obra (spec 041, RF-17, RF-31).
 *
 * Aparte de `usuarios.obra_id` porque el Director de Obra lleva **varias**, y una columna lleva
 * una. Para él, esta tabla es la única fuente de sus obras y su `obra_id` va vacío: si las dos
 * dijeran algo, alguna vez dirían cosas distintas. El Residente y los demás cargos de obra
 * siguen con `obra_id`.
 *
 * Nada se borra (principio 4): retirar una obra escribe `hasta` y quién la retiró, y la fila
 * queda como el registro de desde cuándo y hasta cuándo respondió por esa obra. El índice
 * único es **parcial** sobre las vigentes, por lo mismo que el del parte del día: sin ese
 * predicado, retirar una obra impediría volver a asignarla.
 *
 * `asignado_por` es nulo en las filas que creó la migración 0040: venían de `obra_id`, y nadie
 * las asignó en este sistema.
 */
export const usuariosObras = pgTable(
  'usuarios_obras',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    desde: timestamp('desde', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    hasta: timestamp('hasta', { withTimezone: true, mode: 'date' }),
    asignadoPor: text('asignado_por').references(() => usuarios.id),
    retiradoPor: text('retirado_por').references(() => usuarios.id),
  },
  (t) => [
    uniqueIndex('ux_usuarios_obras_vigente')
      .on(t.usuarioId, t.obraId)
      .where(sql`hasta is null`),
    // Para contar los Directores de Obra vigentes de cada obra (RF-44).
    index('ix_usuarios_obras_obra')
      .on(t.obraId)
      .where(sql`hasta is null`),
  ],
);

/**
 * El acceso que tuvo cada persona y desde cuándo (spec 041, RF-42, RF-52).
 *
 * Las historias del panel guardan **quién** aprobó o anuló (`aprobado_por`, `anulado_por`, en
 * una quincena de tablas), no con qué acceso. Esta tabla responde lo segundo para cualquier
 * fecha, sin tocar esas tablas: el acceso vigente en ese momento es la fila con `desde <= fecha`
 * y `hasta` nulo o posterior. Añadir una columna de cargo a cada historia obligaría a tocar cada
 * escritura, y bastaría una olvidada para que una historia saliera sin cargo.
 *
 * `rol` es **texto** y no el enum: guarda `supervisor` para lo de antes de la 041, que en el enum
 * ya no existe, y una historia no se reescribe. `revisar` marca a quien la migración pasó a
 * Residente sin ser residente (RF-48, RF-51); se apaga cuando la gerencia o el Director de
 * Proyectos lo revisan.
 */
export const usuariosAccesos = pgTable(
  'usuarios_accesos',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    rol: text('rol').notNull(),
    cargo: text('cargo'),
    desde: timestamp('desde', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    hasta: timestamp('hasta', { withTimezone: true, mode: 'date' }),
    cambiadoPor: text('cambiado_por').references(() => usuarios.id),
    revisar: boolean('revisar').notNull().default(false),
  },
  (t) => [
    // Una sola fila vigente por persona: es la que dice su acceso de hoy.
    uniqueIndex('ux_usuarios_accesos_vigente')
      .on(t.usuarioId)
      .where(sql`hasta is null`),
    index('ix_usuarios_accesos_usuario').on(t.usuarioId, t.desde),
  ],
);

export const tiposVehiculo = pgTable('tipos_vehiculo', {
  /** Slug estable: 'camioneta', 'volqueta', 'retroexcavadora'… Ver `@/shared/catalogos/tipos-vehiculo`. */
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  claseMedidor: claseMedidor('clase_medidor').notNull(),
  eliminadoEn: eliminadoEn(),
  actualizadoEn: actualizadoEn(),
});

export const vehiculos = pgTable(
  'vehiculos',
  {
    id: text('id').primaryKey(),
    codigoInterno: text('codigo_interno').notNull(),
    placa: text('placa'),
    /**
     * El código que tenía antes de la spec 032, cuando `codigo_interno` pasó a ser la
     * placa normalizada. Solo para que un reporte de WhatsApp que todavía diga
     * «VOL-MAG-04» lo reconozca (RF-19); no se muestra en ninguna pantalla. Nulo en
     * lo creado después del cambio.
     */
    codigoAnterior: text('codigo_anterior'),
    tipoVehiculoId: text('tipo_vehiculo_id')
      .notNull()
      .references(() => tiposVehiculo.id),
    marca: text('marca'),
    modelo: text('modelo'),
    obraId: text('obra_id').references(() => obras.id),
    /**
     * Últimas lecturas conocidas. En el teléfono las adelanta la captura del
     * día; aquí llegarán con el push y siempre por el mayor valor, nunca hacia
     * atrás: un medidor que retrocede es un error de digitación, no un hecho.
     *
     * Con decimal desde la spec 026 (RF-20): el horómetro se lee «5828.4 h», y con
     * entero cada día se perdían décimas que al mes son horas.
     */
    odometroKm: doublePrecision('odometro_km'),
    horometroH: doublePrecision('horometro_h'),
    medidorActualizadoEn: timestamp('medidor_actualizado_en', {
      withTimezone: true,
      mode: 'date',
    }),
    /**
     * El día de la obra del que es la última lectura (spec 026, RF-42): el del reporte,
     * el de la bitácora o el del preoperacional, no el de cuando se procesó. Un reporte
     * de un día anterior no la cambia (RF-43). Nulo en lo de antes del cambio.
     */
    medidorDia: date('medidor_dia', { mode: 'string' }),
    /**
     * Como lo nombran en el grupo de WhatsApp de OCC, que no usa placas para la
     * maquinaria amarilla: «Pajarita Case cantera» (spec 038, RF-12, D11). Lista y no
     * tabla aparte: son pocos por equipo y se editan con la ficha.
     */
    nombresWhatsapp: text('nombres_whatsapp').array().notNull().default(sql`'{}'::text[]`),
    estado: estadoVehiculo('estado').notNull().default('operativo'),
    eliminadoEn: eliminadoEn(),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    index('ix_vehiculos_tipo').on(t.tipoVehiculoId),
    index('ix_vehiculos_obra').on(t.obraId),
    uniqueIndex('ux_vehiculos_codigo')
      .on(t.codigoInterno)
      .where(sql`eliminado_en is null`),
  ],
);

/**
 * Las llantas de cada equipo, una fila por rueda. Spec 003.
 *
 * Por llanta y no por vehículo porque el desgaste es de cada rueda: en una
 * volqueta de diez, saber que «las llantas están al 40%» no dice cuál hay que
 * cambiar, que es justo el dato por el que existe este registro.
 *
 * **Solo en el servidor.** El celular no las necesita: el operador no las
 * registra ni las consulta, y replicar una tabla que nadie lee al teléfono es
 * peso muerto en la bajada. El día que el preoperacional mida el desgaste, esto
 * se replica.
 *
 * La posición sale de `shared/catalogos/llantas` y es una lista fija por tipo de
 * equipo. Se guarda el slug, no el rótulo.
 */
export const llantas = pgTable(
  'llantas',
  {
    id: text('id').primaryKey(),
    vehiculoId: text('vehiculo_id')
      .notNull()
      .references(() => vehiculos.id),
    /** Slug de `posicionesDe(tipoVehiculo)`: 'delantera_izquierda', 'eje2_derecha_externa'… */
    posicion: text('posicion').notNull(),
    marca: text('marca'),
    /** Diámetro del rin en pulgadas. Entero: no existen rines de 17,5 y medio. */
    rin: integer('rin'),
    /** Medidas de la llanta en milímetros, como vienen en el flanco. */
    ancho: integer('ancho'),
    alto: integer('alto'),
    /** De 0 a 100. Lo actualiza la gerencia en una revisión. */
    porcentajeDesgaste: integer('porcentaje_desgaste'),
    /**
     * Cuándo se retiró. Una llanta retirada no se borra: es el histórico de lo
     * que rodó en esa posición, y es lo que permite ver más adelante cada cuánto
     * hay que cambiarla.
     */
    retiradaEn: timestamp('retirada_en', { withTimezone: true, mode: 'date' }),
    motivoRetiro: text('motivo_retiro'),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    index('ix_llantas_vehiculo').on(t.vehiculoId),
    // Parcial: una posición puede volver a ocuparse cuando se retira la llanta
    // que estaba ahí, pero no puede haber dos puestas a la vez en el mismo sitio.
    uniqueIndex('ux_llantas_posicion')
      .on(t.vehiculoId, t.posicion)
      .where(sql`retirada_en is null`),
  ],
);

export const asignaciones = pgTable(
  'asignaciones',
  {
    id: text('id').primaryKey(),
    vehiculoId: text('vehiculo_id')
      .notNull()
      .references(() => vehiculos.id),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    obraId: text('obra_id').references(() => obras.id),
    desde: timestamp('desde', { withTimezone: true, mode: 'date' }).notNull(),
    hasta: timestamp('hasta', { withTimezone: true, mode: 'date' }),
    /**
     * Quién decidió esta asignación. Hoy siempre `supervisor`: desde la spec 012
     * solo la administración asigna, y el endpoint del celular responde 422.
     *
     * `autoasignada` se conserva para las filas de antes del cambio, que el
     * panel sigue mostrando con su etiqueta. El valor **no se retira del enum**:
     * describe cómo se operó esa máquina y quitarlo sería reescribir la
     * historia.
     */
    origen: origenAsignacion('origen').notNull().default('supervisor'),
    /**
     * Rastro de la confirmación, que el teléfono no necesita y por eso no
     * replica. Confirmar pasa `origen` a 'supervisor' —es lo que apaga el aviso
     * en el celular— y eso, por sí solo, borraría el hecho de que la máquina se
     * tomó sin asignación previa. Estas dos columnas lo conservan.
     */
    confirmadaEn: timestamp('confirmada_en', { withTimezone: true, mode: 'date' }),
    confirmadaPor: text('confirmada_por').references(() => usuarios.id),
    eliminadoEn: eliminadoEn(),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    index('ix_asignaciones_usuario').on(t.usuarioId, t.hasta),
    index('ix_asignaciones_vehiculo').on(t.vehiculoId, t.hasta),
  ],
);

export const plantillas = pgTable(
  'plantillas',
  {
    id: text('id').primaryKey(),
    tipoVehiculoId: text('tipo_vehiculo_id')
      .notNull()
      .references(() => tiposVehiculo.id),
    version: integer('version').notNull(),
    /** SHA-256 de `cadenaCanonicaDePlantilla`: detecta que el formato fue alterado. */
    hash: text('hash').notNull(),
    esquema: jsonb('esquema').notNull().$type<PlantillaChecklist>(),
    publicadaEn: timestamp('publicada_en', { withTimezone: true, mode: 'date' }),
    eliminadoEn: eliminadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [uniqueIndex('ux_plantilla_tipo_version').on(t.tipoVehiculoId, t.version)],
);

/* ------------------------------------------------------------------------ */
/* Capturas (nacen en el teléfono, aquí se reciben)                          */
/* ------------------------------------------------------------------------ */

/**
 * Nadie escribe en estas tablas todavía: la subida es el entregable siguiente.
 * Se crean ya para no volver a migrar con datos de producción dentro, que es
 * cuando una migración pasa de trámite a riesgo.
 */

export const preoperacionales = pgTable(
  'preoperacionales',
  {
    /** UUID v7 generado en el dispositivo: el registro llega con su ID final. */
    id: text('id').primaryKey(),
    vehiculoId: text('vehiculo_id')
      .notNull()
      .references(() => vehiculos.id),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    obraId: text('obra_id').references(() => obras.id),

    plantillaTipoVehiculo: text('plantilla_tipo_vehiculo').notNull(),
    plantillaVersion: integer('plantilla_version').notNull(),
    plantillaHash: text('plantilla_hash').notNull(),
    periodicidades: jsonb('periodicidades').notNull().$type<string[]>(),

    iniciadoEn: timestamp('iniciado_en', { withTimezone: true, mode: 'date' }).notNull(),
    enviadoEn: timestamp('enviado_en', { withTimezone: true, mode: 'date' }),

    odometroKm: integer('odometro_km'),
    horometroH: integer('horometro_h'),

    /**
     * JSONB tal cual, sin normalizar. Cada respuesta se auto-describe a
     * propósito: guarda el nombre del ítem además de su clave, para que un
     * registro de 2026 se siga pudiendo imprimir aunque el formato de OCC haya
     * cambiado tres veces. Repartirlo en tablas rompería justamente eso.
     */
    respuestas: jsonb('respuestas').notNull().$type<RespuestaItem[]>(),
    resultado: text('resultado').$type<ResultadoPreoperacional>(),
    cantidadInmovilizantes: integer('cantidad_inmovilizantes').notNull().default(0),
    observaciones: text('observaciones'),

    firmaOperadorMediaId: text('firma_operador_media_id'),
    fotoHorometroMediaId: text('foto_horometro_media_id'),

    /** Desfase del reloj del equipo contra el servidor, en ms, tal como lo reportó. */
    desfaseRelojMs: bigint('desfase_reloj_ms', { mode: 'number' }).notNull().default(0),

    recibidoEn: timestamp('recibido_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),

    /**
     * Anulación. Un preoperacional firmado es evidencia: se corrige anulándolo
     * desde el panel, con quién y por qué, nunca sobrescribiendo las respuestas.
     */
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),

    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    index('ix_preop_vehiculo').on(t.vehiculoId, t.iniciadoEn),
    index('ix_preop_obra').on(t.obraId, t.iniciadoEn),
    index('ix_preop_usuario').on(t.usuarioId, t.iniciadoEn),
  ],
);

export const bitacoras = pgTable(
  'bitacoras',
  {
    id: text('id').primaryKey(),
    vehiculoId: text('vehiculo_id')
      .notNull()
      .references(() => vehiculos.id),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    obraId: text('obra_id').references(() => obras.id),
    /**
     * Quién operó la máquina ese día, distinto de `usuarioId`: la bitácora la
     * lleva el jefe de operadores, pero lo que documenta es el trabajo del
     * operador. "Cuál equipo, con cuál operador" es literalmente lo que OCC
     * quiere saber.
     */
    operadorId: text('operador_id').references(() => usuarios.id),
    preoperacionalId: text('preoperacional_id').references(() => preoperacionales.id),
    /**
     * Día de trabajo, `YYYY-MM-DD` en hora local de Colombia. Se guarda como
     * `date` en modo texto, no como instante: la jornada del 3 de marzo es el 3
     * de marzo en obra, y convertirla a UTC la correría de día en la frontera de
     * la medianoche.
     */
    fecha: date('fecha', { mode: 'string' }).notNull(),
    horometroInicial: integer('horometro_inicial'),
    horometroFinal: integer('horometro_final'),
    actividades: jsonb('actividades').notNull().$type<ActividadBitacora[]>().default([]),
    cerradaEn: timestamp('cerrada_en', { withTimezone: true, mode: 'date' }),

    recibidoEn: timestamp('recibido_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),

    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    /**
     * Una bitácora **viva** por máquina y día.
     *
     * Parcial, igual que los demás índices únicos de este esquema. Sin el
     * `where`, anular una bitácora dejaría ese día bloqueado para siempre: la
     * fila anulada seguiría ocupando el par (máquina, día) y no habría forma de
     * volver a levantarla bien — que es justamente para lo que se anula.
     *
     * Sigue siendo la idempotencia natural de la entidad: un envío repetido
     * desde el celular encuentra la que ya existe en vez de duplicarla.
     */
    uniqueIndex('ux_bitacora_vehiculo_fecha')
      .on(t.vehiculoId, t.fecha)
      .where(sql`anulado_en is null`),
    index('ix_bitacora_obra_fecha').on(t.obraId, t.fecha),
  ],
);

/**
 * El parte diario de obra. Spec 004.
 *
 * Reemplaza a `bitacoras` como documento vivo. La tabla de arriba **no se
 * borra**: guarda los partes por máquina que se registraron antes de este
 * cambio, y siguen consultándose de solo lectura.
 *
 * Uno por obra y día, con sus siete secciones dentro. Las secciones van como
 * listas JSON en la misma fila y no en tablas hijas porque el driver de Postgres
 * habla por HTTP y no da transacciones interactivas: guardar el parte en cinco
 * tablas serían cinco sentencias que pueden quedarse a medias, y en una sola
 * fila es un UPDATE que ocurre entero o no ocurre. Ver `bitacoras/tipos.ts`.
 *
 * **Solo en el servidor.** El parte se llena desde el panel web, no desde el
 * celular: siete secciones con fotografías funcionando sin conexión cuestan
 * varias veces más que la versión web, y quien lo llena —el residente— trabaja
 * con computador.
 */
export const partesDeObra = pgTable(
  'partes_de_obra',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    /** Quién lo lleva. El trabajo que documenta es el de toda la obra. */
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    /** `YYYY-MM-DD` en hora de Colombia. Es un día del calendario, no un instante. */
    fecha: date('fecha', { mode: 'string' }).notNull(),

    maquinaria: jsonb('maquinaria').$type<MaquinaDelParte[]>().notNull().default([]),
    personal: jsonb('personal').$type<PersonaDelParte[]>().notNull().default([]),
    actividades: jsonb('actividades').$type<ActividadDelParte[]>().notNull().default([]),
    clima: jsonb('clima').$type<FranjaDeClima[]>().notNull().default([]),
    laboratorio: jsonb('laboratorio').$type<FilaDeControlDeCalidad[]>().notNull().default([]),
    /**
     * Los viajes de cantera fijados al cerrar (spec 010, RF-29 y RF-37). **Nula y
     * sin valor por defecto, a diferencia de las demás secciones**: `null` es «nunca
     * se fijó» —el parte sigue abierto, o se cerró antes de esta spec— y `[]` es «se
     * cerró y ese día no hubo viajes». Con `default []`, los partes cerrados antes
     * afirmarían que no hubo viajes un día que nadie contó.
     */
    cantera: jsonb('cantera').$type<ViajeDelParte[]>(),
    /**
     * Los ensayos de granulometría fijados al cerrar (spec 018, RF-111). Nula y sin
     * default por lo mismo que `cantera`: `null` es «nunca se fijó» —abierto, o
     * cerrado antes de esta spec— y `[]` es «se cerró sin ensayos ese día».
     */
    granulometrias: jsonb('granulometrias').$type<GranulometriaDelParte[]>(),
    /**
     * El horario de la obra con que se calcularon las horas del personal, fijado
     * al cerrar o anular el parte (spec 016, RF-23 y RF-24). Nulo y sin default por
     * lo mismo que `cantera`: `null` es «todavía abierto» —manda el horario vigente
     * de la obra— o «cerrado antes de esta spec» —manda `HORARIO_ANTERIOR`—, y
     * `cerrado_en` distingue los dos. Un parte cerrado es evidencia: sus horas no
     * pueden cambiar porque después se corrija el horario de la obra.
     */
    horario: jsonb('horario').$type<HorarioDeObra>(),
    /**
     * Lo de WhatsApp que estaba sin confirmar al cerrar o anular (spec 060, RF-51). Nula y
     * sin default por lo mismo que `cantera`.
     */
    sinConfirmar: jsonb('sin_confirmar').$type<RenglonDelDiaSinConfirmar[]>(),
    notas: text('notas'),
    /**
     * Un domingo o un paro por lluvia: el día se cierra sin máquinas ni
     * actividades, con clima, notas y foto (spec 004, RF-53 a RF-55). Columna
     * propia y no una frase en las notas, porque el cierre tiene que saber qué
     * exigir sin interpretar lo escrito.
     */
    sinTrabajo: boolean('sin_trabajo').notNull().default(false),
    motivoSinTrabajo: text('motivo_sin_trabajo'),
    /**
     * Un día con trabajo en que no se ejecutó ninguna actividad o no se hizo ningún
     * ensayo (spec 032, RF-21 a RF-35): con la marca y su motivo la sección cuenta
     * como llena al cerrar. Columnas y no una fila especial dentro de la lista,
     * porque esas listas se cuentan, se fusionan con WhatsApp y se exportan. El
     * default `false` deja como estaban las bitácoras anteriores (RF-38).
     */
    sinActividades: boolean('sin_actividades').notNull().default(false),
    motivoSinActividades: text('motivo_sin_actividades'),
    sinEnsayos: boolean('sin_ensayos').notNull().default(false),
    motivoSinEnsayos: text('motivo_sin_ensayos'),
    /**
     * «No aplica» en Maquinaria, Personal, Notas y Fotografía (spec 039, RF-11 a
     * RF-14): que la clave exista es que la sección está marcada, con su motivo.
     * Actividades y ensayos siguen en sus columnas de arriba. `{}` deja como
     * estaban las bitácoras anteriores.
     */
    seccionesSinRegistro: jsonb('secciones_sin_registro')
      .$type<SeccionesSinRegistro>()
      .notNull()
      .default({}),

    cerradoEn: timestamp('cerrado_en', { withTimezone: true, mode: 'date' }),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    // Parcial sobre la anulación, por lo mismo que el de la bitácora por
    // máquina: sin el predicado, anular un parte dejaría ese día bloqueado para
    // siempre y la obra se quedaría sin poder registrar lo que hizo.
    uniqueIndex('ux_parte_obra_fecha')
      .on(t.obraId, t.fecha)
      .where(sql`anulado_en is null`),
    index('ix_parte_fecha').on(t.fecha),
  ],
);

export const media = pgTable(
  'media',
  {
    id: text('id').primaryKey(),
    duenoTipo: duenoMedia('dueno_tipo').notNull(),
    duenoId: text('dueno_id').notNull(),
    proposito: propositoMedia('proposito').notNull(),
    /** Ítem del checklist al que pertenece la foto, si aplica. */
    itemKey: text('item_key'),
    mime: text('mime').notNull().default('image/jpeg'),
    bytes: integer('bytes'),
    /** Lo calcula el dispositivo antes de subir; el servidor lo reverifica. */
    sha256: text('sha256'),
    /** Ruta del objeto en R2. El archivo no vive en Postgres. */
    claveR2: text('clave_r2'),
    subidoEn: timestamp('subido_en', { withTimezone: true, mode: 'date' }),
    recibidoEn: timestamp('recibido_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [index('ix_media_dueno').on(t.duenoTipo, t.duenoId)],
);

/**
 * El registro de lo ya procesado.
 *
 * La clave llega del dispositivo con formato `entidad:uuid:operacion` y es
 * estable entre reintentos (`src/features/sync/outbox.ts`). Con ella, un envío
 * repetido —porque se cayó la red justo después de que el servidor grabara—
 * responde `duplicate` en vez de duplicar el registro.
 */
export const operacionesIdempotentes = pgTable('operaciones_idempotentes', {
  clave: text('clave').primaryKey(),
  entidad: text('entidad').notNull(),
  entidadId: text('entidad_id').notNull(),
  operacion: operacionSync('operacion').notNull().default('upsert'),
  respuesta: jsonb('respuesta'),
  procesadoEn: timestamp('procesado_en', { withTimezone: true, mode: 'date' })
    .notNull()
    .default(sql`now()`),
});

/* ------------------------------------------------------------------------ */
/* Almacén de obra (solo del servidor, spec 009)                             */
/* ------------------------------------------------------------------------ */

/**
 * Los materiales del almacén de cada obra.
 *
 * **No hay columna de stock.** El stock se calcula siempre sumando los
 * movimientos vigentes (RF-18): una columna que se actualiza en cada movimiento es
 * una cifra que un día deja de cuadrar con su historial, y en un inventario lo que
 * vale es el historial. Ver la decisión en `specs/009-almacen/plan.md`.
 *
 * `nombre_normalizado` lo escribe el servidor con `normalizar` (sin tildes, en
 * minúsculas) y es lo que lleva el índice único: «Cemento» y «cemento» chocan
 * aunque lleguen a la vez (RF-3). El índice es **parcial** sobre la baja, así que
 * un material dado de baja puede volver a registrarse con el mismo nombre.
 */
export const almacenMateriales = pgTable(
  'almacen_materiales',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    nombre: text('nombre').notNull(),
    nombreNormalizado: text('nombre_normalizado').notNull(),
    /** Slug de `shared/catalogos/almacen`. Texto y no enum, como el cargo (RF-31). */
    unidad: text('unidad').$type<UnidadAlmacen>().notNull(),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
    eliminadoEn: eliminadoEn(),
  },
  (t) => [
    uniqueIndex('ux_almacen_material_nombre')
      .on(t.obraId, t.nombreNormalizado)
      .where(sql`eliminado_en is null`),
  ],
);

/** Spec 042: por dónde pasa una importación (ver `ESTADOS_DE_IMPORTACION`). */
export const estadoImportacionAlmacen = pgEnum('estado_importacion_almacen', ESTADOS_DE_IMPORTACION);

/**
 * Cada documento que alguien sube al Almacén para que la IA proponga sus ingresos (spec 042).
 *
 * La lectura corre por detrás, como la del plan semanal, porque el proxy del VPS corta a los 120 s: la
 * fila nace `en_curso`, y `vence_lectura_en` la libera si el servidor se reinicia a mitad de camino.
 * Lista, la propuesta espera un día a quien la subió (`vence_propuesta_en`, RF-66) y nadie más la ve.
 * Una persona puede tener varias a la vez (D32): por eso no hay índice único por obra.
 *
 * `propuesta` es un borrador que nunca se consulta por renglón: lo que vale como evidencia son los
 * ingresos que salen de ella al confirmar, que apuntan aquí por `importacion_id`. El archivo es
 * `media_id`, con dueño `almacen`; se guarda desde la subida y no se borra al descartar (RF-94, RF-48).
 * `version` sube con cada cambio de estado, para que dos confirmaciones no entren dos veces (RF-88).
 */
export const almacenImportaciones = pgTable(
  'almacen_importaciones',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    mediaId: text('media_id')
      .notNull()
      .references(() => media.id),
    nombreArchivo: text('nombre_archivo').notNull(),
    estado: estadoImportacionAlmacen('estado').notNull().default('en_curso'),
    error: text('error'),
    propuesta: jsonb('propuesta').$type<PropuestaDeImportacion>(),
    version: integer('version').notNull().default(1),
    venceLecturaEn: timestamp('vence_lectura_en', { withTimezone: true, mode: 'date' }).notNull(),
    vencePropuestaEn: timestamp('vence_propuesta_en', { withTimezone: true, mode: 'date' }),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
    confirmadaEn: timestamp('confirmada_en', { withTimezone: true, mode: 'date' }),
    confirmadaPor: text('confirmada_por').references(() => usuarios.id),
    descartadaEn: timestamp('descartada_en', { withTimezone: true, mode: 'date' }),
  },
  (t) => [
    // RF-65, RF-98: las pendientes de quien pregunta en esa obra.
    index('ix_almacen_importacion_pendientes').on(t.obraId, t.creadoPor, t.estado),
    check('ck_almacen_importacion_confirmada', sql`(${t.estado} = 'confirmada') = (${t.confirmadaEn} is not null)`),
    check('ck_almacen_importacion_descartada', sql`(${t.estado} = 'descartada') = (${t.descartadaEn} is not null)`),
  ],
);

/**
 * Cada ingreso y cada salida. **Evidencia: no se edita ni se borra** (RF-23), por
 * eso no lleva `actualizado_en`. Un movimiento equivocado se anula con motivo, y
 * desde ese momento deja de contar en el stock sin desaparecer (RF-24, RF-25).
 *
 * `obra_id` repite la del material a propósito: el filtro por obra de
 * `alcance.ts` recibe una columna, y sin ella cada consulta de movimientos tendría
 * que unirse a los materiales solo para saber de quién son.
 *
 * La cantidad es `numeric(14,2)`: exacta, con dos decimales. El `check` repite en la
 * base lo que ya exigen el contrato y la regla (RF-9), para que ni una petición
 * hecha por fuera ni una sentencia a mano en la consola dejen una cantidad cero.
 *
 * `registrado_por` sale siempre de la sesión: en una salida es el almacenista que
 * responde por ella (RF-27, RF-30).
 */
export const almacenMovimientos = pgTable(
  'almacen_movimientos',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    materialId: text('material_id')
      .notNull()
      .references(() => almacenMateriales.id),
    tipo: tipoMovimientoAlmacen('tipo').notNull(),
    /** `YYYY-MM-DD`, el día en la obra. Un día del calendario, no un instante. */
    fecha: date('fecha', { mode: 'string' }).notNull(),
    cantidad: numeric('cantidad', { precision: 14, scale: 2 }).notNull(),
    /** Para qué se usará lo que sale. Solo en salidas, y en ellas obligatorio (RF-13). */
    paraQue: text('para_que'),
    /** Nota libre de un ingreso (RF-8). */
    observacion: text('observacion'),
    /**
     * Quién entregó lo que ingresa o quién recibió lo que sale, escrito a mano
     * (cambio del 2026-09-22, RF-40 y RF-41). El rótulo cambia con el tipo; el dato es
     * el mismo: la persona del otro lado del mostrador, que no siempre tiene cuenta.
     *
     * **Nula a propósito**: los movimientos anteriores no lo tienen y no se inventa
     * (RF-44). Que sea obligatorio en los nuevos lo exigen la regla y el contrato; un
     * `NOT NULL` obligaría a escribir en la evidencia un nombre que nadie dijo.
     */
    responsable: text('responsable'),
    /**
     * El reporte de WhatsApp del que salió, si se aprobó desde la bandeja (spec 023,
     * RF-37 y RF-38). Nulo en lo registrado en el módulo; `registrado_por` es
     * entonces quien aprobó.
     */
    mensajeWhatsappId: text('mensaje_whatsapp_id').references(
      (): AnyPgColumn => whatsappMensajes.id,
    ),
    /**
     * Spec 042: lo que trae el documento de un ingreso importado (RF-38). **Nulas a propósito**:
     * los movimientos registrados a mano, por WhatsApp o antes de la 042 no las tienen (RF-52,
     * RF-57), y en uno importado el proveedor, el número y el valor son opcionales (RF-82).
     *
     * Se repiten en cada ingreso del documento en vez de leerse de la importación: el historial, el
     * Excel y el aviso de repetido las leen por movimiento, y cada ingreso se anula por separado
     * (RF-96). `documento_clave` es el proveedor y el número normalizados (`claveDelDocumento`,
     * RF-45), con índice para el aviso de repetido (RF-43).
     *
     * `valor_unitario` va como lo trae el documento, y `valor_unidad` dice por qué unidad del
     * documento es («bulto», «viaje»): texto y no la lista cerrada, porque esa unidad puede no estar
     * en ella (RF-29, RF-58, D8).
     */
    proveedor: text('proveedor'),
    documentoTipo: text('documento_tipo').$type<TipoDeDocumento>(),
    documentoNumero: text('documento_numero'),
    documentoClave: text('documento_clave'),
    valorUnitario: numeric('valor_unitario', { precision: 16, scale: 2 }),
    valorUnidad: text('valor_unidad'),
    importacionId: text('importacion_id').references(() => almacenImportaciones.id),
    registradoPor: text('registrado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
  },
  (t) => [
    // Lo lee cada salida y cada anulación para calcular el stock, dentro de un
    // lote serializable: sin índice, Postgres vigilaría la tabla entera para
    // detectar choques y abortaría salidas de materiales que no tienen nada que
    // ver entre sí.
    index('ix_almacen_movimiento_material').on(t.materialId),
    index('ix_almacen_movimiento_obra_fecha').on(t.obraId, t.fecha),
    // Spec 042, RF-43: ¿este documento ya entró a la obra?
    index('ix_almacen_movimiento_documento').on(t.obraId, t.documentoClave),
    check('ck_almacen_movimiento_cantidad', sql`${t.cantidad} > 0`),
    // Spec 042: el tipo de documento es uno de los de la regla; nulo en lo que no se importó.
    check(
      'ck_almacen_movimiento_documento_tipo',
      sql`${t.documentoTipo} is null or ${t.documentoTipo} in (${sql.raw(TIPOS_DE_DOCUMENTO.map((x) => `'${x}'`).join(', '))})`,
    ),
  ],
);

/* ------------------------------------------------------------------------ */
/* Control Cantera (solo del servidor, spec 010)                             */
/* ------------------------------------------------------------------------ */

/**
 * Canteras, plantas y otros sitios de donde sale o a donde llega material.
 *
 * **La obra no es un sitio**: como destino es una marca del viaje (`destino_obra`)
 * y como origen no existe (fuera de alcance). Un sitio «Obra» se podría renombrar,
 * dar de baja o elegir como origen, y la abscisa no tendría de qué colgarse.
 *
 * Mismo esquema de nombres que el almacén: índice único parcial sobre el nombre
 * normalizado, para que «La Esperanza» y «la esperanza» choquen (RF-3) y un sitio
 * dado de baja pueda volver a registrarse.
 */
export const canteraSitios = pgTable(
  'cantera_sitios',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    nombre: text('nombre').notNull(),
    nombreNormalizado: text('nombre_normalizado').notNull(),
    tipo: tipoSitioCantera('tipo').notNull(),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
    eliminadoEn: eliminadoEn(),
  },
  (t) => [
    uniqueIndex('ux_cantera_sitio_nombre')
      .on(t.obraId, t.nombreNormalizado)
      .where(sql`eliminado_en is null`),
  ],
);

/**
 * Los materiales de cantera de una obra: afirmado, subbase, arena, triturado.
 *
 * Aparte de los del almacén a propósito: estos no tienen stock ni unidad (la
 * cantidad por viaje está fuera de alcance), y mezclarlos ofrecería «Cemento» en un
 * viaje de volqueta y «Afirmado» en una salida de bodega.
 */
export const canteraMateriales = pgTable(
  'cantera_materiales',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    nombre: text('nombre').notNull(),
    nombreNormalizado: text('nombre_normalizado').notNull(),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
    eliminadoEn: eliminadoEn(),
  },
  (t) => [
    uniqueIndex('ux_cantera_material_nombre')
      .on(t.obraId, t.nombreNormalizado)
      .where(sql`eliminado_en is null`),
  ],
);

/**
 * Cada viaje de volqueta. **Evidencia: no se edita ni se borra** (RF-23), por eso
 * no lleva `actualizado_en`; se anula con motivo y sigue a la vista (RF-24, RF-25).
 *
 * `fecha` y `hora` van separadas y como la obra las escribe, no como un instante:
 * el viaje cuenta en el día que se escribe (caso límite de la spec), y un instante
 * con zona horaria se correría de día en la frontera de la medianoche.
 *
 * Los `check` repiten en la base lo que exige la regla, para que ni una petición
 * hecha por fuera ni una sentencia a mano dejen un viaje imposible:
 *  · destino obra ⇒ sin sitio de destino y con una abscisa de las listas (RF-11,
 *    RF-16); destino sitio ⇒ con sitio y sin abscisa (RF-15);
 *  · origen distinto del destino (RF-18).
 */
export const canteraViajes = pgTable(
  'cantera_viajes',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    /** `YYYY-MM-DD`, el día en la obra. */
    fecha: date('fecha', { mode: 'string' }).notNull(),
    /** "HH:MM", en la obra. */
    hora: text('hora').notNull(),
    materialId: text('material_id')
      .notNull()
      .references(() => canteraMateriales.id),
    vehiculoId: text('vehiculo_id')
      .notNull()
      .references(() => vehiculos.id),
    /** Quien condujo (RF-34). No es quien registra: eso es `registrado_por`. */
    conductorId: text('conductor_id')
      .notNull()
      .references(() => usuarios.id),
    origenId: text('origen_id')
      .notNull()
      .references(() => canteraSitios.id),
    destinoId: text('destino_id').references(() => canteraSitios.id),
    destinoObra: boolean('destino_obra').notNull(),
    pr: integer('pr'),
    metros: integer('metros'),
    /**
     * El número del vale de despacho de la cantera (spec 023, RF-41 a RF-45). Opcional,
     * y **tal como se escribe** —«F-0458», «0458 A»—, solo sin espacios en los
     * extremos. No es único: uno repetido se avisa y se deja guardar (RF-45); el
     * índice de abajo es para encontrar el repetido, sin distinguir mayúsculas (RF-56).
     */
    vale: text('vale'),
    /**
     * El mensaje de WhatsApp del que salió, si se aprobó desde la bandeja (spec
     * 021, RF-46 y RF-47). Nulo en lo registrado en el módulo. `registrado_por` es
     * entonces quien aprobó.
     */
    mensajeWhatsappId: text('mensaje_whatsapp_id').references(() => whatsappMensajes.id),
    registradoPor: text('registrado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
  },
  (t) => [
    // Lo lee el listado por periodo, la sección de la bitácora de un día y el
    // cierre del parte, que fija los viajes de su obra y su fecha.
    index('ix_cantera_viaje_obra_fecha').on(t.obraId, t.fecha),
    index('ix_cantera_viaje_vale')
      .on(t.obraId, sql`lower(${t.vale})`)
      .where(sql`${t.vale} is not null`),
    // RF-44 y RF-55: ni vacío ni de más de 30. La regla ya lo exige; esto es para
    // lo que llegue por fuera de ella.
    check(
      'ck_cantera_viaje_vale',
      sql`${t.vale} is null or char_length(${t.vale}) between 1 and 30`,
    ),
    check(
      'ck_cantera_viaje_destino',
      // `is not null` explícito: un `check` que da desconocido (por un nulo) se
      // acepta, y sin esto un viaje a la obra sin PR pasaría la restricción.
      // Los metros, cualquier entero de 0 a 999 (spec 026, RF-52; antes de 25 en 25).
      sql`(${t.destinoObra} and ${t.destinoId} is null
            and ${t.pr} is not null and ${t.metros} is not null
            and ${t.pr} between 0 and 25
            and ${t.metros} between 0 and 999)
       or (not ${t.destinoObra} and ${t.destinoId} is not null
            and ${t.pr} is null and ${t.metros} is null)`,
    ),
    check(
      'ck_cantera_viaje_origen_destino',
      sql`${t.destinoId} is null or ${t.destinoId} <> ${t.origenId}`,
    ),
    check('ck_cantera_viaje_hora', sql`${t.hora} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
  ],
);

/* ------------------------------------------------------------------------ */
/* Laboratorio (spec 018, solo del servidor)                                 */
/* ------------------------------------------------------------------------ */

/**
 * Un ensayo de granulometría (formato LAB-FR-01-2025, INV E-123-13).
 *
 * ── Qué va en columna y qué en `jsonb` ──
 *
 * En columna, lo que se filtra o se ordena: obra, fechas, franja, estado, veredicto.
 * En `jsonb`, las masas por id de tamiz: dieciséis columnas obligarían a una
 * migración si cambia la serie, y una tabla hija de renglones serían dos escrituras
 * por guardado sin transacción (Neon por HTTP no la da).
 *
 * ── Lo que calcula el servidor ──
 *
 * `resultado` y `veredicto` salen de `calcularGranulometria` al guardar, con la
 * misma función que usa la pantalla; nunca se aceptan hechos (RF-42). El veredicto
 * va además en columna para que el listado filtre por él sin abrir el `jsonb`.
 *
 * ── Borrador a medias ──
 *
 * El encabezado es nulo mientras el ensayo es borrador (RF-31): la muestra se recibe
 * un día y se tamiza otro. Lo que exige el envío lo decide la regla, no la base.
 *
 * Los `check` repiten en la base lo que el flujo garantiza, para que ni una petición
 * hecha por fuera ni una sentencia a mano dejen un ensayo imposible.
 */
export const ensayosGranulometria = pgTable(
  'ensayos_granulometria',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),

    material: text('material'),
    fuente: text('fuente'),
    localizacion: text('localizacion'),
    numeroInforme: text('numero_informe'),
    /** `claveDeInforme(numero_informe)`: con esta se compara la unicidad (RF-40). */
    claveInforme: text('clave_informe'),
    /** `YYYY-MM-DD`, días en la obra. */
    fechaRecepcion: date('fecha_recepcion', { mode: 'string' }),
    fechaEjecucion: date('fecha_ejecucion', { mode: 'string' }),

    /** Para filtrar. Lo que vale para juzgar es la copia de abajo. */
    franjaId: text('franja_id'),
    /**
     * La franja **entera**, copiada del catálogo al escogerla (RF-21): si el catálogo
     * se corrige, los ensayos ya hechos siguen juzgándose con la suya.
     */
    franja: jsonb('franja').$type<FranjaGranulometrica>(),

    masas: jsonb('masas')
      .$type<MasasDelEnsayo>()
      .notNull()
      .default({ humeda: null, seca: null, tara: null, lavada: null }),
    retenidos: jsonb('retenidos').$type<RetenidosDelEnsayo>().notNull().default({}),
    observaciones: text('observaciones'),

    resultado: jsonb('resultado').$type<ResultadoGranulometria>(),
    veredicto: text('veredicto').$type<'cumple' | 'no_cumple'>(),

    estado: estadoEnsayo('estado').notNull().default('borrador'),
    registradoPor: text('registrado_por')
      .notNull()
      .references(() => usuarios.id),
    /** «Revisó»: quien lo envió (RF-75). */
    revisadoPor: text('revisado_por').references(() => usuarios.id),
    revisadoEn: timestamp('revisado_en', { withTimezone: true, mode: 'date' }),
    /** «Aprobó» (RF-83). Su fecha es la de emisión del informe (RF-84). */
    aprobadoPor: text('aprobado_por').references(() => usuarios.id),
    aprobadoEn: timestamp('aprobado_en', { withTimezone: true, mode: 'date' }),
    /** El de la última devolución; la historia guarda todos. */
    comentarioDevolucion: text('comentario_devolucion'),

    descartadoEn: timestamp('descartado_en', { withTimezone: true, mode: 'date' }),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),

    /** RF-94. Se anexa en la misma sentencia que cambia el estado, nunca aparte. */
    historia: jsonb('historia').$type<EventoDelEnsayo[]>().notNull().default([]),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    // Parcial por lo mismo que el del parte: anular o descartar un ensayo deja libre
    // su número (RF-41), y sin número todavía —un borrador— no choca con nadie.
    uniqueIndex('ux_ensayo_granulometria_informe')
      .on(t.obraId, t.claveInforme)
      .where(sql`anulado_en is null and descartado_en is null and clave_informe is not null`),
    // El listado por periodo y la sección del parte de un día.
    index('ix_ensayo_granulometria_obra_fecha').on(t.obraId, t.fechaEjecucion),
    check(
      'ck_ensayo_granulometria_veredicto',
      sql`${t.veredicto} is null or ${t.veredicto} in ('cumple', 'no_cumple')`,
    ),
    // Solo se anula lo aprobado (RF-86), con motivo escrito (RF-87).
    check(
      'ck_ensayo_granulometria_anulado',
      sql`${t.anuladoEn} is null
       or (${t.estado} = 'aprobado' and ${t.anuladoPor} is not null
           and ${t.motivoAnulacion} is not null and btrim(${t.motivoAnulacion}) <> '')`,
    ),
    // Solo se descarta lo que el laboratorista todavía tiene en sus manos (RF-90).
    check(
      'ck_ensayo_granulometria_descartado',
      sql`${t.descartadoEn} is null or ${t.estado} in ('borrador', 'devuelto')`,
    ),
    // Enviado o aprobado ⇒ alguien lo revisó; aprobado ⇒ alguien lo aprobó; devuelto
    // ⇒ con el comentario de por qué (RF-75, RF-79, RF-83).
    check(
      'ck_ensayo_granulometria_firmas',
      sql`(${t.estado} not in ('enviado', 'aprobado') or ${t.revisadoPor} is not null)
       and (${t.estado} <> 'aprobado' or (${t.aprobadoPor} is not null and ${t.aprobadoEn} is not null))
       and (${t.estado} <> 'devuelto' or ${t.comentarioDevolucion} is not null)`,
    ),
  ],
);

/* ------------------------------------------------------------------------ */
/* Reportes de WhatsApp (spec 021, solo del servidor)                        */
/* ------------------------------------------------------------------------ */

/**
 * Un grupo de WhatsApp y la obra a la que pertenece (RF-8 a RF-13).
 *
 * El id es el de WhatsApp (`…@g.us`): la integración lo manda con cada mensaje y
 * así el grupo se crea solo la primera vez, sin obra, para que la gerencia lo
 * asocie (RF-10). Mientras no tenga obra, sus mensajes no salen en ninguna bandeja
 * (RF-11), porque **la obra de un mensaje sin decidir sale de su grupo** y no se
 * copia en él: cambiar la obra del grupo mueve los pendientes sin reescribir nada
 * (RF-13). Lo ya decidido se queda donde se decidió: ver `obra_decidida_id`.
 */
export const whatsappGrupos = pgTable(
  'whatsapp_grupos',
  {
    id: text('id').primaryKey(),
    nombre: text('nombre').notNull(),
    obraId: text('obra_id').references(() => obras.id),
    /**
     * Spec 038: el grupo de una empresa —OCC o Geolab— en vez de una obra (RF-1, RF-2).
     * Nunca las dos: un mensaje no puede armar a la vez la bitácora de una obra y la de
     * OCC.
     */
    empresaId: text('empresa_id')
      .$type<EmpresaId>()
      .references(() => empresas.id),
    asociadoPor: text('asociado_por').references(() => usuarios.id),
    asociadoEn: timestamp('asociado_en', { withTimezone: true, mode: 'date' }),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    index('ix_whatsapp_grupo_obra').on(t.obraId),
    index('ix_whatsapp_grupo_empresa').on(t.empresaId),
    check('ck_whatsapp_grupo_dueno', sql`${t.obraId} is null or ${t.empresaId} is null`),
    check('ck_whatsapp_grupo_empresa', sql`${t.empresaId} is null or ${t.empresaId} in ('occ', 'geolab')`),
  ],
);

/**
 * Un mensaje capturado, con lo que propuso la IA y lo que decidió una persona.
 *
 * ── El id ──
 *
 * El de WhatsApp. Es la llave de idempotencia de la integración (RF-4): una
 * entrega repetida cae sobre la misma fila, y la sentencia que la recibe decide en
 * una sola vuelta si reemplaza la propuesta o la conserva (RF-5, RF-6).
 *
 * ── Dos propuestas ──
 *
 * `propuesta_ia` es la de la IA tal como llegó y no se toca nunca (RF-27).
 * `propuesta` es la corregida por el residente, nula mientras nadie corrija. Van
 * en `jsonb` porque una propuesta es un documento que se corrige y se aprueba
 * entero; partirla en tablas serían varias escrituras sin transacción.
 *
 * ── La versión ──
 *
 * Sube en cada corrección o decisión. Quien corrige o decide manda la que leyó, y
 * si otra persona se le adelantó, su sentencia no encuentra la fila y recibe un
 * 409 (RF-29).
 *
 * ── Nada se borra ──
 *
 * Ni el mensaje, ni la propuesta, ni la decisión (RF-58): descartar es un estado,
 * con motivo, quién y cuándo (RF-56).
 */
export const whatsappMensajes = pgTable(
  'whatsapp_mensajes',
  {
    id: text('id').primaryKey(),
    grupoId: text('grupo_id')
      .notNull()
      .references(() => whatsappGrupos.id),
    /** El `lid` de WhatsApp del autor. */
    autorId: text('autor_id').notNull(),
    /** Como se llama en WhatsApp. Lo que se muestra si no está registrado (RF-22). */
    autorNombre: text('autor_nombre'),
    enviadoEn: timestamp('enviado_en', { withTimezone: true, mode: 'date' }).notNull(),
    /** texto, imagen, documento, audio o video. */
    tipo: text('tipo').notNull(),
    texto: text('texto'),
    /** La de la IA (`CATEGORIAS_DE_WHATSAPP`). Texto y no enum: la IA puede estrenar una. */
    categoria: text('categoria'),
    /** El mensaje al que esta foto o respuesta pertenece, según la IA (RF-20). */
    complementaA: text('complementa_a'),
    propuestaIa: jsonb('propuesta_ia').$type<Record<string, unknown>>().notNull(),
    propuesta: jsonb('propuesta').$type<Record<string, unknown>>(),
    estado: estadoMensajeWhatsapp('estado').notNull().default('pendiente'),
    version: integer('version').notNull().default(0),
    /** Con la bitácora cerrada, los viajes se aprueban solos (RF-96 a RF-98). */
    viajesAprobadosEn: timestamp('viajes_aprobados_en', { withTimezone: true, mode: 'date' }),
    aprobadoPor: text('aprobado_por').references(() => usuarios.id),
    aprobadoEn: timestamp('aprobado_en', { withTimezone: true, mode: 'date' }),
    descartadoPor: text('descartado_por').references(() => usuarios.id),
    descartadoEn: timestamp('descartado_en', { withTimezone: true, mode: 'date' }),
    motivoDescarte: text('motivo_descarte'),
    /** La bitácora a la que fue al aprobarse. */
    parteId: text('parte_id').references(() => partesDeObra.id),
    /**
     * La obra en la que se aprobó o descartó, escrita en la misma sentencia que la
     * decisión. Nula mientras no se decide: entonces manda la obra del grupo.
     *
     * Existe por RF-13. Si la obra saliera siempre del grupo, cambiar un grupo de
     * obra llevaría también lo ya decidido, y el historial de aprobados de la obra
     * nueva mostraría reportes que nunca fueron suyos. Añadida en la tarea T13
     * (migración 0019); el plan original no la tenía.
     */
    obraDecididaId: text('obra_decidida_id').references(() => obras.id),
    /**
     * Spec 038 (RF-4): la empresa en cuya bitácora se guardó, escrita al guardar. Gemela
     * de `obra_decidida_id`: pasar el grupo a una obra no se lleva lo ya guardado.
     */
    empresaDecididaId: text('empresa_decidida_id')
      .$type<EmpresaId>()
      .references(() => empresas.id),
    recibidoEn: timestamp('recibido_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    /*
     * Spec 024: el guardado automático. `fecha_hecho` y `tipo_reporte` dicen a qué día
     * y a qué reporte esperado cuenta el mensaje (RF-5, RF-38); `resultado`, qué se
     * guardó y dónde, para el historial (RF-58, RF-59). `intentos` y `error_proceso`
     * dejan ver un mensaje que falla una y otra vez en vez de reintentarlo para siempre.
     */
    fechaHecho: date('fecha_hecho', { mode: 'string' }),
    tipoReporte: tipoReporteWhatsapp('tipo_reporte'),
    procesadoEn: timestamp('procesado_en', { withTimezone: true, mode: 'date' }),
    intentos: integer('intentos').notNull().default(0),
    errorProceso: text('error_proceso'),
    resultado: jsonb('resultado').$type<Record<string, unknown>>(),
    /*
     * Spec 061: el segundo reporte de un día. `segundo_de` es el primero, y con valor el mensaje
     * espera una decisión; al decidir vuelve a nula. La historia guarda cada decisión, con quién y
     * cuándo (RF-24, RF-25), y la última manda si el mensaje se vuelve a leer.
     */
    segundoDe: text('segundo_de').references((): AnyPgColumn => whatsappMensajes.id),
    decisionesDeSegundo: jsonb('decisiones_de_segundo').$type<DecisionDeSegundo[]>(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    // Spec 024: los mensajes en espera de un día, y los pendientes del pulso.
    index('ix_whatsapp_mensaje_dia').on(t.fechaHecho, t.estado),
    // La bandeja: los de un grupo, en un estado, por fecha (RF-16, RF-24).
    index('ix_whatsapp_mensaje_bandeja').on(t.grupoId, t.estado, t.enviadoEn),
    // Las fotos y respuestas que cuelgan de un reporte (RF-20).
    index('ix_whatsapp_mensaje_complementa').on(t.complementaA),
    check(
      'ck_whatsapp_mensaje_descarte',
      // Descartar exige motivo (RF-55), y no basta con espacios.
      sql`${t.estado} <> 'descartado'
       or (${t.motivoDescarte} is not null and length(trim(${t.motivoDescarte})) > 0
           and ${t.descartadoPor} is not null and ${t.descartadoEn} is not null)`,
    ),
    check(
      'ck_whatsapp_mensaje_aprobacion',
      sql`${t.estado} <> 'aprobado'
       or (${t.aprobadoPor} is not null and ${t.aprobadoEn} is not null)`,
    ),
    check('ck_whatsapp_mensaje_version', sql`${t.version} >= 0`),
    // El historial de aprobados y descartados de una obra (RF-24, RF-13).
    index('ix_whatsapp_mensaje_obra_decidida').on(t.obraDecididaId),
  ],
);

/**
 * Los reportes que la bitácora de cada día de una obra espera (spec 024, RF-37 a
 * RF-42). Sin filas, la bitácora se arma con el primer mensaje del día (RF-41).
 * `autor_id` es el `lid` de WhatsApp de quien lo manda, o nulo si vale cualquiera
 * (RF-39). Se quita con baja lógica, como todo.
 */
export const whatsappReportesEsperados = pgTable(
  'whatsapp_reportes_esperados',
  {
    id: text('id').primaryKey(),
    /** La obra **o** la empresa que lo espera (spec 038, RF-16): nunca las dos. */
    obraId: text('obra_id').references(() => obras.id),
    empresaId: text('empresa_id')
      .$type<EmpresaId>()
      .references(() => empresas.id),
    tipoReporte: tipoReporteWhatsapp('tipo_reporte').notNull(),
    autorId: text('autor_id'),
    autorNombre: text('autor_nombre'),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    eliminadoEn: eliminadoEn(),
  },
  (t) => [
    uniqueIndex('ux_whatsapp_esperado')
      .on(sql`coalesce(${t.obraId}, ${t.empresaId})`, t.tipoReporte, sql`coalesce(${t.autorId}, '')`)
      .where(sql`eliminado_en is null`),
    check('ck_whatsapp_esperado_dueno', sql`(${t.obraId} is null) <> (${t.empresaId} is null)`),
  ],
);

/**
 * En qué va la bitácora de un día armada desde WhatsApp (spec 024, RF-43 a RF-57).
 * Una fila por obra y día con mensajes. Cerrada no se guarda aquí: se lee de la
 * bitácora, que es la que manda (RF-56).
 */
export const whatsappDias = pgTable(
  'whatsapp_dias',
  {
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    fecha: date('fecha', { mode: 'string' }).notNull(),
    estado: estadoDiaWhatsapp('estado').notNull().default('en_espera'),
    /** Los reportes esperados que no llegaron, si se armó incompleta (RF-47). */
    faltaron: jsonb('faltaron').$type<{ tipoReporte: string; autorNombre: string | null }[]>(),
    parteId: text('parte_id').references(() => partesDeObra.id),
    armadaEn: timestamp('armada_en', { withTimezone: true, mode: 'date' }),
    /** Quién pulsó «Guardar con lo que hay» (RF-48); nulo si la armó el sistema. */
    armadaPor: text('armada_por').references(() => usuarios.id),
    creadoEn: creadoEn(),
  },
  (t) => [primaryKey({ columns: [t.obraId, t.fecha] })],
);

/**
 * Un renglón de un mensaje que no se pudo guardar solo (spec 024, RF-19, RF-60 a
 * RF-63). El id es fijo —mensaje, sección y renglón—, así que procesar otra vez el
 * mensaje no lo duplica. `datos` es el renglón como quedó, para completarlo.
 *
 * Desde la spec 060 un renglón que no coincide con lo registrado se ve en la bitácora de
 * su día, con su clase, y sigue viviendo aquí: las secciones de la bitácora solo llevan lo
 * confirmado, así que ninguna suma, medidor o inventario tuvo que aprender a saltárselo.
 */
export const whatsappExcepciones = pgTable(
  'whatsapp_excepciones',
  {
    id: text('id').primaryKey(),
    mensajeId: text('mensaje_id')
      .notNull()
      .references(() => whatsappMensajes.id),
    seccion: text('seccion').notNull(),
    renglon: integer('renglon'),
    motivo: text('motivo').notNull(),
    datos: jsonb('datos').$type<Record<string, unknown>>(),
    estado: estadoExcepcionWhatsapp('estado').notNull().default('pendiente'),
    resueltaPor: text('resuelta_por').references(() => usuarios.id),
    resueltaEn: timestamp('resuelta_en', { withTimezone: true, mode: 'date' }),
    motivoDescarte: text('motivo_descarte'),
    /**
     * Es un renglón de la bitácora de su día (060/RF-1). En `false` está en «No se pudo
     * guardar»: los errores técnicos y lo apartado antes de la 060 que no se recuperó.
     */
    enBitacora: boolean('en_bitacora').notNull().default(false),
    /** Por qué no está confirmado (060/RF-4). Nula en lo de antes de la 060. */
    clase: text('clase').$type<ClaseSinConfirmar>(),
    /** Si una persona dijo que es repetido o que no (060/RF-19 a RF-22); nula, nadie. */
    repetido: boolean('repetido'),
    creadoEn: creadoEn(),
  },
  (t) => [
    index('ix_whatsapp_excepcion_mensaje').on(t.mensajeId),
    index('ix_whatsapp_excepcion_estado').on(t.estado),
    check(
      'ck_whatsapp_excepcion_descarte',
      // Descartar exige motivo (RF-63), como en la bandeja (021/RF-55).
      sql`${t.estado} <> 'descartada'
       or (${t.motivoDescarte} is not null and length(trim(${t.motivoDescarte})) > 0)`,
    ),
    // Las de `CLASES_SIN_CONFIRMAR` (`rules/por-confirmar`); que coincidan lo revisa `verificar`.
    check(
      'ck_whatsapp_excepcion_clase',
      sql`${t.clase} in ('por_revisar', 'posible_repetido', 'sin_identificar', 'por_completar')`,
    ),
  ],
);

/**
 * La marca «creado desde WhatsApp» (spec 024, RF-32 a RF-36): una fila por persona,
 * volqueta, material o sitio que el sistema registró solo. En una tabla aparte y no
 * en una columna de cada una, porque «revisado» y «unido a» harían falta en las
 * cinco (decisión del plan).
 */
export const whatsappCreados = pgTable(
  'whatsapp_creados',
  {
    tipo: tipoCreadoWhatsapp('tipo').notNull(),
    registroId: text('registro_id').notNull(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    mensajeId: text('mensaje_id')
      .notNull()
      .references(() => whatsappMensajes.id),
    creadoEn: creadoEn(),
    revisadoPor: text('revisado_por').references(() => usuarios.id),
    revisadoEn: timestamp('revisado_en', { withTimezone: true, mode: 'date' }),
    /** El registro con el que se unió (RF-36); el creado queda dado de baja. */
    unidoA: text('unido_a'),
  },
  (t) => [
    primaryKey({ columns: [t.tipo, t.registroId] }),
    index('ix_whatsapp_creado_obra').on(t.obraId, t.revisadoEn),
  ],
);

/**
 * Las «Fotos del día» de una bitácora (spec 027): cada foto de WhatsApp de la obra y el
 * día que entró a ella.
 *
 * Apunta a la foto de WhatsApp y no la copia (RF-32): el archivo es el mismo objeto de R2,
 * y quién la mandó, a qué hora, en qué tipo de mensaje y qué dijo la IA se leen del
 * mensaje. Por eso es una tabla aparte y no otra fila de `media` como la foto principal:
 * `media` no tiene dónde decir quién la quitó y por qué.
 *
 * Quitar es lógico (principio 4, RF-25): la fila se queda con quién, cuándo y por qué, y
 * su existencia es justo lo que impide que la foto vuelva a entrar al reprocesar (RF-27).
 */
export const bitacoraFotos = pgTable(
  'bitacora_fotos',
  {
    /** `idDeterminista(parteId, 'foto-del-dia', mediaId)`: reintentar no duplica. */
    id: text('id').primaryKey(),
    /** La bitácora de la obra **o** la de una empresa (spec 038, RF-8): nunca las dos. */
    parteId: text('parte_id').references(() => partesDeObra.id),
    bitacoraEmpresaId: text('bitacora_empresa_id').references((): AnyPgColumn => bitacorasEmpresa.id),
    mediaId: text('media_id')
      .notNull()
      .references(() => media.id),
    /**
     * El mensaje de WhatsApp del que salió; `null` si se subió en el panel (cambio del
     * 2026-10-14, RF-34, RF-38): su hora es entonces la de subida de la foto.
     */
    mensajeId: text('mensaje_id').references(() => whatsappMensajes.id),
    /** La huella del archivo, para no repetir la misma foto mandada dos veces (RF-8). */
    sha256: text('sha256'),
    agregadaEn: timestamp('agregada_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    quitadaEn: timestamp('quitada_en', { withTimezone: true, mode: 'date' }),
    quitadaPor: text('quitada_por').references(() => usuarios.id),
    motivoQuitada: text('motivo_quitada'),
  },
  (t) => [
    uniqueIndex('ux_bitacora_foto_media').on(sql`coalesce(${t.parteId}, ${t.bitacoraEmpresaId})`, t.mediaId),
    uniqueIndex('ux_bitacora_foto_huella')
      .on(sql`coalesce(${t.parteId}, ${t.bitacoraEmpresaId})`, t.sha256)
      .where(sql`${t.sha256} is not null`),
    check('ck_bitacora_foto_dueno', sql`(${t.parteId} is null) <> (${t.bitacoraEmpresaId} is null)`),
    check(
      'ck_bitacora_foto_quitada',
      // Quitar exige quién y por qué (RF-24, RF-25).
      sql`${t.quitadaEn} is null
       or (${t.quitadaPor} is not null and ${t.motivoQuitada} is not null and length(trim(${t.motivoQuitada})) > 0)`,
    ),
  ],
);

/* ------------------------------------------------------------------------ */
/* Bitácora diaria de una empresa (spec 038)                                 */
/* ------------------------------------------------------------------------ */

/**
 * La bitácora de un día de una empresa —hoy, OCC—, armada desde su grupo de WhatsApp
 * (spec 038, RF-7 a RF-21). Una por empresa y día, como `partes_de_obra` por obra.
 *
 * Las secciones van en `jsonb` con ids fijos por renglón, por lo mismo que las del parte:
 * llevar un mensaje es una sola sentencia que reemplaza la sección mezclada
 * (`rules/bitacora-occ`), y Neon por HTTP no da transacciones para escribir varias
 * tablas. `version` sube en cada escritura: el mensaje o la persona que llegue con una
 * vieja vuelve a leer (RF-15, casos límite).
 *
 * El índice único es parcial sobre la anulación, como el del parte: anular deja el día
 * libre para abrir otra (RF-20). Cerrada no se cambia (RF-19).
 */
export const bitacorasEmpresa = pgTable(
  'bitacoras_empresa',
  {
    id: text('id').primaryKey(),
    empresaId: text('empresa_id')
      .$type<EmpresaId>()
      .notNull()
      .references(() => empresas.id),
    /** `YYYY-MM-DD`, el día que describe (RF-9a), no el de los mensajes. */
    fecha: date('fecha', { mode: 'string' }).notNull(),
    estadoEquipos: jsonb('estado_equipos').$type<EstadoDelEquipo[]>().notNull().default([]),
    trabajos: jsonb('trabajos').$type<TrabajoDeMantenimiento[]>().notNull().default([]),
    actividades: jsonb('actividades').$type<ActividadDeMantenimiento[]>().notNull().default([]),
    pendientes: jsonb('pendientes').$type<PendienteDelDia[]>().notNull().default([]),
    /** De qué mensaje salió la lista vigente (RF-9b). */
    lista: jsonb('lista').$type<OrigenDeLista>(),
    /** Las listas reemplazadas por otra del mismo día, para el historial (RF-9b, RF-30). */
    listas: jsonb('listas').$type<ListaReemplazada[]>().notNull().default([]),
    /** La lista vigente dice un día dudoso (D12). */
    fechaDudosa: boolean('fecha_dudosa').notNull().default(false),
    /**
     * Lo que estaba sin confirmar al cerrar o anular (060/RF-51). Nula y sin default, como
     * `cantera` en el parte: `null` es «nunca se fijó» —abierta, o cerrada antes de la
     * 060— y `[]`, «se cerró sin nada pendiente».
     */
    sinConfirmar: jsonb('sin_confirmar').$type<RenglonDelDiaSinConfirmar[]>(),
    version: integer('version').notNull().default(0),
    cerradoEn: timestamp('cerrado_en', { withTimezone: true, mode: 'date' }),
    cerradoPor: text('cerrado_por').references(() => usuarios.id),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_bitacora_empresa_fecha')
      .on(t.empresaId, t.fecha)
      .where(sql`anulado_en is null`),
    index('ix_bitacora_empresa_fecha').on(t.fecha),
    check('ck_bitacora_empresa_version', sql`${t.version} >= 0`),
    check('ck_bitacora_empresa_cierre', sql`${t.cerradoEn} is null or ${t.cerradoPor} is not null`),
    check(
      'ck_bitacora_empresa_anulacion',
      // Anular exige quién y por qué (RF-20), y no basta con espacios.
      sql`${t.anuladoEn} is null
       or (${t.anuladoPor} is not null and ${t.motivoAnulacion} is not null and length(trim(${t.motivoAnulacion})) > 0)`,
    ),
  ],
);

/**
 * En qué va la bitácora de un día de una empresa (spec 038, RF-16, RF-17): la gemela de
 * `whatsapp_dias`. Aparte y no con `obra_id` nulo, porque `obra_id` es parte de la llave
 * de aquella y cambiarla en producción es más riesgo que una tabla pequeña (plan).
 */
export const whatsappDiasEmpresa = pgTable(
  'whatsapp_dias_empresa',
  {
    empresaId: text('empresa_id')
      .$type<EmpresaId>()
      .notNull()
      .references(() => empresas.id),
    fecha: date('fecha', { mode: 'string' }).notNull(),
    estado: estadoDiaWhatsapp('estado').notNull().default('en_espera'),
    faltaron: jsonb('faltaron').$type<{ tipoReporte: string; autorNombre: string | null }[]>(),
    bitacoraEmpresaId: text('bitacora_empresa_id').references(() => bitacorasEmpresa.id),
    armadaEn: timestamp('armada_en', { withTimezone: true, mode: 'date' }),
    armadaPor: text('armada_por').references(() => usuarios.id),
    creadoEn: creadoEn(),
  },
  (t) => [primaryKey({ columns: [t.empresaId, t.fecha] })],
);

/**
 * El intervalo de mantenimiento de un tipo de equipo (spec 030, RF-24). Sin fila vale
 * el de arranque de su clase de medidor, que vive en `rules/mantenimiento`: nada que
 * sembrar, y un tipo nuevo lo hereda solo.
 */
export const mantenimientoIntervalos = pgTable(
  'mantenimiento_intervalos',
  {
    tipoVehiculoId: text('tipo_vehiculo_id')
      .notNull()
      .references(() => tiposVehiculo.id),
    clase: claseConIntervalo('clase').notNull(),
    /** Cada cuántas horas o kilómetros, según el medidor del tipo. */
    cada: doublePrecision('cada').notNull(),
    avisoPorcentaje: integer('aviso_porcentaje').notNull().default(90),
    actualizadoPor: text('actualizado_por').references(() => usuarios.id),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    primaryKey({ columns: [t.tipoVehiculoId, t.clase] }),
    check('ck_mantenimiento_intervalo', sql`${t.cada} > 0 and ${t.avisoPorcentaje} between 50 and 99`),
  ],
);

/** El de una máquina concreta, que manda sobre el de su tipo (spec 030, RF-25). */
export const mantenimientoIntervalosVehiculo = pgTable(
  'mantenimiento_intervalos_vehiculo',
  {
    vehiculoId: text('vehiculo_id')
      .notNull()
      .references(() => vehiculos.id),
    clase: claseConIntervalo('clase').notNull(),
    cada: doublePrecision('cada').notNull(),
    avisoPorcentaje: integer('aviso_porcentaje').notNull().default(90),
    actualizadoPor: text('actualizado_por').references(() => usuarios.id),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    primaryKey({ columns: [t.vehiculoId, t.clase] }),
    check('ck_mantenimiento_intervalo_vehiculo', sql`${t.cada} > 0 and ${t.avisoPorcentaje} between 50 and 99`),
  ],
);

/**
 * Un mantenimiento hecho a una máquina (spec 030, RF-32 a RF-42). **Evidencia: no se
 * edita** (RF-35): se anula con motivo, y el anulado deja de contar. El correctivo
 * queda pendiente hasta que se marca resuelto (RF-29).
 *
 * Lo que llega por WhatsApp lleva un id determinista de máquina, clase y día, así que
 * el mismo mantenimiento dos veces se guarda una (RF-42).
 */
export const mantenimientos = pgTable(
  'mantenimientos',
  {
    id: text('id').primaryKey(),
    vehiculoId: text('vehiculo_id')
      .notNull()
      .references(() => vehiculos.id),
    /** La obra donde estaba la máquina al registrarlo: para el alcance del residente. */
    obraId: text('obra_id').references(() => obras.id),
    clase: claseMantenimiento('clase').notNull(),
    /** `YYYY-MM-DD`, el día en que se hizo. */
    fecha: date('fecha', { mode: 'string' }).notNull(),
    /** La lectura del medidor al hacerlo; nula solo si la máquina no tenía ninguna. */
    lectura: doublePrecision('lectura'),
    nota: text('nota').notNull().default(''),
    origen: origenMantenimiento('origen').notNull(),
    mensajeId: text('mensaje_id').references(() => whatsappMensajes.id),
    registradoPor: text('registrado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    resueltoEn: date('resuelto_en', { mode: 'string' }),
    resueltoPor: text('resuelto_por').references(() => usuarios.id),
    notaResuelto: text('nota_resuelto'),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
  },
  (t) => [
    index('ix_mantenimiento_vehiculo').on(t.vehiculoId, t.clase, t.fecha),
    index('ix_mantenimiento_obra').on(t.obraId, t.fecha),
    // Anular exige motivo (RF-35), como los viajes y las bitácoras.
    check(
      'ck_mantenimiento_anulacion',
      sql`${t.anuladoEn} is null
       or (${t.motivoAnulacion} is not null and length(trim(${t.motivoAnulacion})) > 0)`,
    ),
    // Solo un correctivo se resuelve (RF-29).
    check('ck_mantenimiento_resuelto', sql`${t.resueltoEn} is null or ${t.clase} = 'correctivo'`),
    check('ck_mantenimiento_origen', sql`(${t.origen} = 'whatsapp') = (${t.mensajeId} is not null)`),
  ],
);

/* ------------------------------------------------------------------------ */
/* Contrato y presupuesto de la obra (spec 031, solo del servidor)           */
/* ------------------------------------------------------------------------ */

/**
 * El contrato de una obra con su cliente (spec 031, RF-7 a RF-22). Uno por obra.
 *
 * Los integrantes del consorcio y los impuestos van en jsonb: se editan con el
 * formulario entero, son listas cortas y los cortes de la 032 los leen completos (plan,
 * decisiones). `version` sube en cada guardado: quien guarda con una vieja recibe un
 * 409 en vez de pisar lo que otra persona cambió.
 */
export const contratos = pgTable(
  'contratos',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    estado: estadoContrato('estado').notNull().default('borrador'),
    contratanteNombre: text('contratante_nombre').notNull().default(''),
    contratanteNit: text('contratante_nit').notNull().default(''),
    contratanteDireccion: text('contratante_direccion').notNull().default(''),
    contratanteCiudad: text('contratante_ciudad').notNull().default(''),
    contratanteCorreo: text('contratante_correo').notNull().default(''),
    contratanteTelefono: text('contratante_telefono').notNull().default(''),
    representanteNombre: text('representante_nombre').notNull().default(''),
    representanteIdentificacion: text('representante_identificacion').notNull().default(''),
    esConsorcio: boolean('es_consorcio').notNull().default(false),
    nombreConsorcio: text('nombre_consorcio').notNull().default(''),
    integrantes: jsonb('integrantes').$type<IntegranteDelConsorcio[]>().notNull().default([]),
    /** Uno de `TIPOS_DE_CONTRATO`; nulo mientras el borrador no lo dice. */
    tipo: text('tipo'),
    numero: text('numero').notNull().default(''),
    objeto: text('objeto').notNull().default(''),
    fechaInicio: date('fecha_inicio', { mode: 'string' }),
    fechaFin: date('fecha_fin', { mode: 'string' }),
    plazoDias: integer('plazo_dias'),
    /** Pesos, sin decimales. */
    valor: bigint('valor', { mode: 'number' }),
    anticipoPorcentaje: numeric('anticipo_porcentaje', { precision: 5, scale: 2, mode: 'number' }),
    retencionPorcentaje: numeric('retencion_porcentaje', { precision: 5, scale: 2, mode: 'number' }),
    impuestos: jsonb('impuestos').$type<ImpuestoDelContrato[]>().notNull().default([]),
    version: integer('version').notNull().default(0),
    aprobadoEn: timestamp('aprobado_en', { withTimezone: true, mode: 'date' }),
    aprobadoPor: text('aprobado_por').references(() => usuarios.id),
    actualizadoPor: text('actualizado_por').references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_contrato_obra').on(t.obraId),
    check(
      'ck_contrato_porcentajes',
      sql`(${t.anticipoPorcentaje} is null or ${t.anticipoPorcentaje} between 0 and 100)
       and (${t.retencionPorcentaje} is null or ${t.retencionPorcentaje} between 0 and 100)`,
    ),
    check(
      'ck_contrato_fechas',
      sql`${t.fechaInicio} is null or ${t.fechaFin} is null or ${t.fechaFin} >= ${t.fechaInicio}`,
    ),
    check('ck_contrato_aprobado', sql`${t.estado} = 'borrador' or ${t.aprobadoEn} is not null`),
  ],
);

/** Quién guardó, aprobó o devolvió a borrador el contrato, y cuándo (RF-6, RF-19). */
export const contratoEventos = pgTable(
  'contrato_eventos',
  {
    id: text('id').primaryKey(),
    contratoId: text('contrato_id')
      .notNull()
      .references(() => contratos.id),
    accion: accionContrato('accion').notNull(),
    /** Obligatorio al volver a borrador (RF-19). */
    motivo: text('motivo'),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    en: timestamp('en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    index('ix_contrato_eventos').on(t.contratoId, t.en),
    check(
      'ck_contrato_evento_motivo',
      sql`${t.accion} <> 'a_borrador' or (${t.motivo} is not null and length(trim(${t.motivo})) > 0)`,
    ),
  ],
);

/**
 * Las pólizas del contrato (RF-23 a RF-26). Nada se borra: se reemplaza por otra o se
 * anula con motivo. La vigencia (por vencer, vencida) no se guarda: la calcula
 * `vigenciaDePoliza` con la fecha de hoy.
 */
export const contratoPolizas = pgTable(
  'contrato_polizas',
  {
    id: text('id').primaryKey(),
    contratoId: text('contrato_id')
      .notNull()
      .references(() => contratos.id),
    /** Uno de `AMPAROS`. */
    amparo: text('amparo').notNull(),
    aseguradora: text('aseguradora').notNull(),
    numero: text('numero').notNull(),
    valor: bigint('valor', { mode: 'number' }),
    desde: date('desde', { mode: 'string' }).notNull(),
    hasta: date('hasta', { mode: 'string' }).notNull(),
    /** El archivo de la póliza, opcional: una fila de `media` con dueño `contrato`. */
    mediaId: text('media_id').references(() => media.id),
    estado: estadoPolizaRegistro('estado').notNull().default('activa'),
    reemplazadaPor: text('reemplazada_por').references((): AnyPgColumn => contratoPolizas.id),
    anuladaEn: timestamp('anulada_en', { withTimezone: true, mode: 'date' }),
    anuladaPor: text('anulada_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
    creadaPor: text('creada_por')
      .notNull()
      .references(() => usuarios.id),
    creadaEn: timestamp('creada_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    index('ix_contrato_polizas').on(t.contratoId, t.hasta),
    check('ck_poliza_vigencia', sql`${t.hasta} >= ${t.desde}`),
    check(
      'ck_poliza_anulada',
      sql`(${t.estado} = 'anulada') = (${t.anuladaEn} is not null)
       and (${t.anuladaEn} is null or (${t.motivoAnulacion} is not null and length(trim(${t.motivoAnulacion})) > 0))`,
    ),
    check('ck_poliza_reemplazada', sql`(${t.estado} = 'reemplazada') = (${t.reemplazadaPor} is not null)`),
  ],
);

/** Los documentos del contrato (RF-27 a RF-30): se anulan con motivo, nunca se borran. */
export const contratoDocumentos = pgTable(
  'contrato_documentos',
  {
    id: text('id').primaryKey(),
    contratoId: text('contrato_id')
      .notNull()
      .references(() => contratos.id),
    /** Contrato firmado, acta de inicio, otrosí… */
    clase: text('clase').notNull(),
    fecha: date('fecha', { mode: 'string' }).notNull(),
    descripcion: text('descripcion').notNull().default(''),
    mediaId: text('media_id')
      .notNull()
      .references(() => media.id),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
    subidoPor: text('subido_por')
      .notNull()
      .references(() => usuarios.id),
    subidoEn: timestamp('subido_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    index('ix_contrato_documentos').on(t.contratoId, t.fecha),
    check(
      'ck_documento_anulacion',
      sql`${t.anuladoEn} is null
       or (${t.motivoAnulacion} is not null and length(trim(${t.motivoAnulacion})) > 0)`,
    ),
  ],
);

/**
 * Los presupuestos de una obra, uno por versión (RF-31 a RF-57).
 *
 * La estructura entera —grupos, capítulos, ítems, rubros y AIU— va en un jsonb y se
 * reemplaza entera al guardar, con `where version = ?` (plan, decisiones): Neon por HTTP
 * no da transacciones, y un cambio del editor tocaría muchas filas. `valor` es la copia
 * del resumen, para listar sin leer la estructura.
 *
 * A lo sumo un vigente y un borrador por obra (RF-49, RF-57): lo garantizan los dos
 * índices parciales, no la pantalla.
 */
export const presupuestos = pgTable(
  'presupuestos',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    nombre: text('nombre').notNull(),
    numeroVersion: integer('numero_version').notNull(),
    /** El motivo de la versión: «Otrosí 1». */
    notaVersion: text('nota_version').notNull().default(''),
    estado: estadoPresupuesto('estado').notNull().default('borrador'),
    estructura: jsonb('estructura').$type<EstructuraDePresupuesto>().notNull(),
    /** Pesos: obras + rubros. Lo calcula el servidor al guardar. */
    valor: bigint('valor', { mode: 'number' }).notNull().default(0),
    /** El «VALOR TOTAL» del Excel importado (RF-43). */
    valorExcel: bigint('valor_excel', { mode: 'number' }),
    /** Importado con diferencias (RF-44). */
    revisar: boolean('revisar').notNull().default(false),
    origen: origenPresupuesto('origen').notNull(),
    version: integer('version').notNull().default(0),
    aprobadoEn: timestamp('aprobado_en', { withTimezone: true, mode: 'date' }),
    aprobadoPor: text('aprobado_por').references(() => usuarios.id),
    descartadoEn: timestamp('descartado_en', { withTimezone: true, mode: 'date' }),
    descartadoPor: text('descartado_por').references(() => usuarios.id),
    motivoDescarte: text('motivo_descarte'),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    actualizadoPor: text('actualizado_por').references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_presupuesto_version').on(t.obraId, t.numeroVersion),
    uniqueIndex('ux_presupuesto_vigente')
      .on(t.obraId)
      .where(sql`estado = 'vigente'`),
    uniqueIndex('ux_presupuesto_borrador')
      .on(t.obraId)
      .where(sql`estado = 'borrador'`),
    check(
      'ck_presupuesto_descarte',
      sql`(${t.estado} = 'descartado') = (${t.descartadoEn} is not null)
       and (${t.descartadoEn} is null or (${t.motivoDescarte} is not null and length(trim(${t.motivoDescarte})) > 0))`,
    ),
    check(
      'ck_presupuesto_aprobado',
      sql`${t.estado} not in ('vigente', 'reemplazado') or ${t.aprobadoEn} is not null`,
    ),
  ],
);

/**
 * Lo que leyó la IA de un Excel de presupuesto, por la huella del archivo (031/RF-84,
 * RF-85). La vista previa la guarda y al confirmar se crea el borrador con esta misma
 * lectura: no se paga dos veces y la vista previa y el borrador salen iguales. Se guarda
 * lo que devolvió la IA, no la estructura: la comprobación contra las filas se repite
 * con el archivo cada vez, y es pura.
 */
export const presupuestoLecturasIa = pgTable('presupuesto_lecturas_ia', {
  /** SHA-256 en hexadecimal del archivo tal como se subió. */
  huella: text('huella').primaryKey(),
  lectura: jsonb('lectura').$type<LecturaDeIa>().notNull(),
  modelo: text('modelo').notNull(),
  tokensEntrada: integer('tokens_entrada').notNull(),
  tokensSalida: integer('tokens_salida').notNull(),
  creadoPor: text('creado_por')
    .notNull()
    .references(() => usuarios.id),
  creadoEn: creadoEn(),
});

/* ------------------------------------------------------------------------ */
/* Spec 043: la planificación de la obra                                     */
/* ------------------------------------------------------------------------ */

export const estadoPlanificacion = pgEnum('estado_planificacion', ESTADOS_DE_PLANIFICACION);
export const estadoLecturaPlanificacion = pgEnum('estado_lectura_planificacion', ESTADOS_DE_LECTURA_DE_PLANIFICACION);
/** Spec 045, RF-147. */
export const origenPlanificacion = pgEnum('origen_planificacion', ORIGENES_DE_PLANIFICACION);
export const tipoLecturaPlanificacion = pgEnum('tipo_lectura_planificacion', TIPOS_DE_LECTURA_DE_PLANIFICACION);

/**
 * Las planificaciones de una obra, una fila por versión (RF-41 a RF-47). Como `presupuestos`, la
 * estructura va entera en un jsonb: una versión aprobada no cambia, y Neon por HTTP no da
 * transacciones interactivas.
 *
 * A lo sumo un borrador y una vigente por obra: lo garantizan los índices parciales, no la
 * pantalla. El número de versión es único entre las que no se descartaron, para que un borrador
 * sustituido devuelva su número: la primera planificación aprobada es la v1 (RF-44).
 *
 * `rige_desde` y `rige_hasta` son fechas de Colombia, resueltas al aprobar y al anular. Un rango
 * invertido es una versión reemplazada el mismo día en que se aprobó (RF-52, RF-120, RF-138).
 *
 * Spec 045: una planificación ya no nace solo de un Excel. Puede salir del presupuesto o de copiar
 * otra versión (RF-147), y entonces no tiene archivo, huella ni hojas: por eso esas tres columnas
 * son opcionales, y el check `ck_planificacion_origen` pide el Excel original exactamente cuando
 * el origen es un Excel. Las filas de la 043 quedan con `origen = 'excel'` por el valor por
 * defecto, que es lo que son.
 */
export const planificaciones = pgTable(
  'planificaciones',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    numeroVersion: integer('numero_version').notNull(),
    estado: estadoPlanificacion('estado').notNull().default('borrador'),
    estructura: jsonb('estructura').$type<EstructuraDePlanificacion>().notNull(),
    /** Spec 045: los del borrador (`hallazgosDelBorrador`), que incluyen todos los de la 043. */
    hallazgos: jsonb('hallazgos').$type<HallazgoDelBorrador[]>().notNull().default([]),
    resumen: jsonb('resumen').$type<ResumenDeLaPlanificacion>().notNull(),
    /** Las cifras que la IA leyó y no estaban en su celda (RF-21), para mostrarlas. */
    rechazados: jsonb('rechazados').$type<RechazadoPorIa[]>().notNull().default([]),
    /** SHA-256 del archivo tal como se subió; `null` si no nació de un Excel (045). */
    huella: text('huella'),
    hojas: jsonb('hojas').$type<SeleccionDeHojas>(),
    /** RF-8: el Excel original; `null` si no nació de un Excel (045, RF-149). */
    mediaId: text('media_id').references(() => media.id),
    /** Spec 045, RF-147: de dónde nació, y de cuál versión si es una copia. */
    origen: origenPlanificacion('origen').notNull().default('excel'),
    copiadaDe: text('copiada_de').references((): AnyPgColumn => planificaciones.id),
    /** RF-39: el presupuesto contra el que se cruzó, y su versión. */
    presupuestoId: text('presupuesto_id')
      .notNull()
      .references(() => presupuestos.id),
    presupuestoVersion: integer('presupuesto_version').notNull(),
    rigeDesde: date('rige_desde', { mode: 'string' }),
    rigeHasta: date('rige_hasta', { mode: 'string' }),
    /** RF-121, RF-122: los meses anteriores que se marcaron como cumplidos, y quién. */
    mesesCumplidos: jsonb('meses_cumplidos')
      .$type<{ mes: string; marcadoPor: string; marcadoEn: string }[]>()
      .notNull()
      .default([]),
    aprobadoEn: timestamp('aprobado_en', { withTimezone: true, mode: 'date' }),
    aprobadoPor: text('aprobado_por').references(() => usuarios.id),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
    /** RF-116: un borrador sustituido no se borra. */
    descartadoEn: timestamp('descartado_en', { withTimezone: true, mode: 'date' }),
    descartadoPor: text('descartado_por').references(() => usuarios.id),
    version: integer('version').notNull().default(0),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    actualizadoPor: text('actualizado_por').references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_planificacion_vigente')
      .on(t.obraId)
      .where(sql`estado = 'vigente'`),
    uniqueIndex('ux_planificacion_borrador')
      .on(t.obraId)
      .where(sql`estado = 'borrador'`),
    uniqueIndex('ux_planificacion_version')
      .on(t.obraId, t.numeroVersion)
      .where(sql`estado <> 'descartada'`),
    check(
      'ck_planificacion_anulada',
      sql`(${t.estado} = 'anulada') = (${t.anuladoEn} is not null)
       and (${t.anuladoEn} is null or (${t.motivoAnulacion} is not null and length(trim(${t.motivoAnulacion})) > 0))`,
    ),
    check('ck_planificacion_descartada', sql`(${t.estado} = 'descartada') = (${t.descartadoEn} is not null)`),
    check('ck_planificacion_origen', sql`(${t.origen} = 'excel') = (${t.mediaId} is not null)`),
    check(
      'ck_planificacion_aprobada',
      sql`${t.estado} not in ('vigente', 'reemplazada', 'anulada') or (${t.aprobadoEn} is not null and ${t.rigeDesde} is not null)`,
    ),
  ],
);

/**
 * Cada lectura de un libro (RF-117). Corre por detrás porque el proxy del VPS corta las peticiones
 * a los 120 segundos y la lectura puede tardar 3 minutos. A lo sumo una en curso por obra: lo
 * garantiza el índice parcial. `vence_en` la libera si el servidor se reinicia a mitad de camino.
 */
export const planificacionLecturas = pgTable(
  'planificacion_lecturas',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    /** La planificación que va a crear. Se reserva al empezar, porque el original cuelga de ella. */
    planificacionId: text('planificacion_id').notNull(),
    estado: estadoLecturaPlanificacion('estado').notNull().default('en_curso'),
    error: text('error'),
    /** RF-107: los frentes que hay que asociar a mano. */
    candidatos: jsonb('candidatos').$type<FrenteSinGrupo[]>(),
    /** Spec 045: la lectura de un Excel o la propuesta del calendario (RF-28, RF-29). */
    tipo: tipoLecturaPlanificacion('tipo').notNull().default('excel'),
    /** Spec 045: lo pedido al crear desde el presupuesto; `null` en una lectura de Excel. */
    pedido: jsonb('pedido').$type<PedidoDePropuesta>(),
    venceEn: timestamp('vence_en', { withTimezone: true, mode: 'date' }).notNull(),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_planificacion_lectura_en_curso')
      .on(t.obraId)
      .where(sql`estado = 'en_curso'`),
  ],
);

/**
 * Lo que leyó la IA, por archivo y hojas confirmadas (RF-10), para no pagar dos veces la misma
 * lectura. Se guarda lo que devolvió la IA y no la estructura: la comprobación contra las celdas
 * se repite con el archivo cada vez, y es pura.
 */
export const planificacionLecturasIa = pgTable('planificacion_lecturas_ia', {
  /** SHA-256 de la huella del archivo más las hojas confirmadas. */
  llave: text('llave').primaryKey(),
  /** Spec 045: también la de indirectos por renglón, con su propia llave (`indirectos|…`). */
  lectura: jsonb('lectura').$type<LecturaDePlanificacion | LecturaDeIndirectos>().notNull(),
  modelo: text('modelo').notNull(),
  tokensEntrada: integer('tokens_entrada').notNull(),
  tokensSalida: integer('tokens_salida').notNull(),
  creadoPor: text('creado_por')
    .notNull()
    .references(() => usuarios.id),
  creadoEn: creadoEn(),
});

/* ------------------------------------------------------------------------ */
/* Spec 044: el plan de trabajo semanal                                      */
/* ------------------------------------------------------------------------ */

export const estadoPlanSemanal = pgEnum('estado_plan_semanal', ESTADOS_DE_PLAN_SEMANAL);
export const origenPlanSemanal = pgEnum('origen_plan_semanal', ORIGENES_DE_PLAN_SEMANAL);
export const estadoLecturaPlanSemanal = pgEnum('estado_lectura_plan_semanal', ESTADOS_DE_LECTURA_DE_PLAN);
export const tipoLecturaPlanSemanal = pgEnum('tipo_lectura_plan_semanal', TIPOS_DE_LECTURA_DE_PLAN);

/**
 * Los planes semanales de una obra (RF-50 a RF-69). La estructura va entera en un jsonb, como la
 * planificación: un plan aprobado no cambia, y Neon por HTTP no da transacciones interactivas. Los
 * valores en pesos **no** se guardan (RF-94): se calculan al mostrar con el costo de la planificación.
 *
 * A lo sumo un borrador y un vigente por obra y semana (RF-50, RF-51): lo garantizan los índices
 * parciales, no la pantalla. Un borrador sustituido queda `descartado` (RF-53) y un plan anulado se
 * conserva con su motivo (RF-64, RF-69): nada se borra.
 *
 * `rige_desde` y `rige_hasta` son fechas de Colombia, resueltas al aprobar y al anular (RF-62,
 * RF-67). Mientras rige, `rige_hasta` va vacío: el plan rige hasta el domingo de su semana.
 * `creado_por` es el autor que decide quién aprueba (RF-55 a RF-58), y no cambia aunque otro edite.
 */
export const planesSemanales = pgTable(
  'planes_semanales',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    /** El lunes de la semana. */
    semana: date('semana', { mode: 'string' }).notNull(),
    estado: estadoPlanSemanal('estado').notNull().default('borrador'),
    origen: origenPlanSemanal('origen').notNull(),
    estructura: jsonb('estructura').$type<EstructuraDelPlan>().notNull(),
    /** RF-45: las cifras del Excel que no estaban en su fila, para mostrarlas. */
    rechazados: jsonb('rechazados').$type<RechazadoPorIa[]>().notNull().default([]),
    /** RF-48: lo que traía el Excel y no cuadraba. */
    diferenciasExcel: jsonb('diferencias_excel').$type<DiferenciaConElExcelDelPlan[]>().notNull().default([]),
    /** RF-100: la versión de la planificación con que se cruzó. */
    planificacionId: text('planificacion_id')
      .notNull()
      .references(() => planificaciones.id),
    rigeDesde: date('rige_desde', { mode: 'string' }),
    rigeHasta: date('rige_hasta', { mode: 'string' }),
    aprobadoEn: timestamp('aprobado_en', { withTimezone: true, mode: 'date' }),
    aprobadoPor: text('aprobado_por').references(() => usuarios.id),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
    descartadoEn: timestamp('descartado_en', { withTimezone: true, mode: 'date' }),
    descartadoPor: text('descartado_por').references(() => usuarios.id),
    version: integer('version').notNull().default(0),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    actualizadoPor: text('actualizado_por').references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_plan_semanal_borrador')
      .on(t.obraId, t.semana)
      .where(sql`estado = 'borrador'`),
    uniqueIndex('ux_plan_semanal_vigente')
      .on(t.obraId, t.semana)
      .where(sql`estado = 'vigente'`),
    check(
      'ck_plan_semanal_anulado',
      sql`(${t.estado} = 'anulado') = (${t.anuladoEn} is not null)
       and (${t.anuladoEn} is null or (${t.motivoAnulacion} is not null and length(trim(${t.motivoAnulacion})) > 0))`,
    ),
    check('ck_plan_semanal_descartado', sql`(${t.estado} = 'descartado') = (${t.descartadoEn} is not null)`),
    check(
      'ck_plan_semanal_aprobado',
      sql`${t.estado} not in ('vigente', 'anulado') or (${t.aprobadoEn} is not null and ${t.rigeDesde} is not null)`,
    ),
  ],
);

/**
 * Cada propuesta de la IA o lectura de un Excel (RF-34, RF-42). Corre por detrás, como la lectura de
 * la planificación, porque el proxy del VPS corta a los 120 segundos. A lo sumo una en curso por obra
 * y semana (RF-101): lo garantiza el índice parcial. `vence_en` la libera si el servidor se reinicia
 * a mitad de camino. `plan_id` se reserva al empezar: es el borrador que va a crear.
 */
export const planSemanalLecturas = pgTable(
  'plan_semanal_lecturas',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    semana: date('semana', { mode: 'string' }).notNull(),
    tipo: tipoLecturaPlanSemanal('tipo').notNull(),
    estado: estadoLecturaPlanSemanal('estado').notNull().default('en_curso'),
    planId: text('plan_id').notNull(),
    error: text('error'),
    venceEn: timestamp('vence_en', { withTimezone: true, mode: 'date' }).notNull(),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_plan_semanal_lectura_en_curso')
      .on(t.obraId, t.semana)
      .where(sql`estado = 'en_curso'`),
  ],
);

/* ------------------------------------------------------------------------ */
/* Spec 028: el asistente                                                    */
/* ------------------------------------------------------------------------ */

export const rolMensajeAsistente = pgEnum('rol_mensaje_asistente', ['persona', 'asistente']);
export const estadoMensajeAsistente = pgEnum('estado_mensaje_asistente', ['respondido', 'fallido']);

/**
 * Las conversaciones con el asistente (RF-38 a RF-49). De una sola persona, que es la
 * única que las ve (RF-40); nadie las borra (RF-48), solo se archivan (RF-45).
 *
 * `obras` y `modulos` son lo que consultó en todas sus preguntas: con eso se decide si
 * la persona todavía alcanza su contenido (RF-49, `conversacionVisible`).
 */
export const asistenteConversaciones = pgTable(
  'asistente_conversaciones',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    titulo: text('titulo').notNull(),
    obras: jsonb('obras').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    modulos: jsonb('modulos').$type<ModuloConsultable[]>().notNull().default(sql`'[]'::jsonb`),
    // Spec 040, RF-16: las empresas que consultó (Elemental, OCC, Geolab), para RF-49 como las obras.
    empresas: jsonb('empresas').$type<EmpresaId[]>().notNull().default(sql`'[]'::jsonb`),
    archivada: boolean('archivada').notNull().default(false),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [index('ix_asistente_conversaciones_usuario').on(t.usuarioId, t.archivada, t.actualizadoEn)],
);

/**
 * Las preguntas y las respuestas, en orden (RF-38, RF-42). Una respuesta se guarda como
 * se dio, con sus fuentes, y no se vuelve a calcular (RF-27, RF-42). Una que falló queda
 * `fallido` para poder reintentarla (RF-61, RF-62) y no cuenta en el día (RF-55).
 */
export const asistenteMensajes = pgTable(
  'asistente_mensajes',
  {
    id: text('id').primaryKey(),
    conversacionId: text('conversacion_id')
      .notNull()
      .references(() => asistenteConversaciones.id),
    rol: rolMensajeAsistente('rol').notNull(),
    texto: text('texto').notNull(),
    fuentes: jsonb('fuentes').$type<FuenteDeRespuesta[]>().notNull().default(sql`'[]'::jsonb`),
    adjuntos: jsonb('adjuntos').$type<AdjuntoGuardado[]>().notNull().default(sql`'[]'::jsonb`),
    // Spec 040, RF-19, RF-24: los archivos que generó esta respuesta.
    archivos: jsonb('archivos').$type<ArchivoDelAsistente[]>().notNull().default(sql`'[]'::jsonb`),
    // Spec 040, RF-27: si la respuesta fue una pregunta con opciones, cuáles.
    aclaracion: jsonb('aclaracion').$type<AclaracionDelAsistente>(),
    estado: estadoMensajeAsistente('estado').notNull().default('respondido'),
    modelo: text('modelo'),
    tokensEntrada: integer('tokens_entrada').notNull().default(0),
    tokensSalida: integer('tokens_salida').notNull().default(0),
    creadoEn: creadoEn(),
  },
  (t) => [
    index('ix_asistente_mensajes_conversacion').on(t.conversacionId, t.creadoEn),
    check('ck_asistente_mensaje_tokens', sql`${t.tokensEntrada} >= 0 and ${t.tokensSalida} >= 0`),
  ],
);

/**
 * El uso por persona, día de Colombia y obra (RF-50 a RF-57). Solo suma lo que se
 * respondió bien (RF-55). La obra es la que consultó la pregunta, o nula si consultó
 * varias o ninguna. `id` es «usuario|día|obra», porque una llave con una columna nula no
 * sirve para sumar con `on conflict`.
 */
export const asistenteUso = pgTable(
  'asistente_uso',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    dia: date('dia', { mode: 'string' }).notNull(),
    obraId: text('obra_id').references(() => obras.id),
    preguntas: integer('preguntas').notNull().default(0),
    tokensEntrada: integer('tokens_entrada').notNull().default(0),
    tokensSalida: integer('tokens_salida').notNull().default(0),
    /** RF-57, en microdólares (`costoEstimado`). */
    costo: bigint('costo', { mode: 'number' }).notNull().default(0),
  },
  (t) => [
    index('ix_asistente_uso_dia').on(t.dia),
    index('ix_asistente_uso_usuario').on(t.usuarioId, t.dia),
    check('ck_asistente_uso_positivo', sql`${t.preguntas} >= 0 and ${t.costo} >= 0`),
  ],
);

/**
 * Los límites que pone la gerencia (RF-59): `clave` es «todos» o el id de la persona.
 * Sin fila, vale `LIMITE_DEL_DIA` (30).
 */
export const asistenteLimites = pgTable(
  'asistente_limites',
  {
    clave: text('clave').primaryKey(),
    usuarioId: text('usuario_id').references(() => usuarios.id),
    limite: integer('limite').notNull(),
    actualizadoPor: text('actualizado_por')
      .notNull()
      .references(() => usuarios.id),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    check('ck_asistente_limite_rango', sql`${t.limite} between 0 and 500`),
    check(
      'ck_asistente_limite_clave',
      sql`(${t.clave} = 'todos' and ${t.usuarioId} is null) or (${t.clave} = ${t.usuarioId})`,
    ),
  ],
);

/* ------------------------------------------------------------------------ */
/* Grupo empresarial (spec 033)                                              */
/* ------------------------------------------------------------------------ */

/**
 * Las cuatro empresas del grupo (spec 033, RF-31). Son fijas —crearlas o quitarlas está
 * fuera de alcance— y las siembra la migración; aquí solo se guardan sus datos, que
 * gerencia escribe en «Información de la empresa». El nombre y la función de cada una
 * viven en `shared/rules/empresas`, no aquí: no se editan.
 */
export const empresas = pgTable(
  'empresas',
  {
    id: text('id').primaryKey().$type<EmpresaId>(),
    razonSocial: text('razon_social').notNull().default(''),
    nit: text('nit').notNull().default(''),
    direccion: text('direccion').notNull().default(''),
    ciudad: text('ciudad').notNull().default(''),
    telefono: text('telefono').notNull().default(''),
    correo: text('correo').notNull().default(''),
    representanteLegal: text('representante_legal').notNull().default(''),
    actualizadoPor: text('actualizado_por').references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [check('ck_empresas_id', sql`${t.id} in ('elemental', 'occ', 'geolab', 'proyectos')`)],
);

/**
 * Un corte financiero de una empresa o de una obra (spec 033, RF-34 a RF-40): lo que
 * gerencia digita a una fecha. No se edita (RF-40): se anula con motivo y se registra
 * otro, como toda evidencia del sistema.
 *
 * El dueño es la empresa **o** la obra, nunca las dos ni ninguna. Proyectos no tiene
 * corte propio (cambio del 2026-10-27): sus cortes son los de sus obras.
 */
export const cortesFinancieros = pgTable(
  'cortes_financieros',
  {
    id: text('id').primaryKey(),
    empresaId: text('empresa_id').references(() => empresas.id).$type<EmpresaId>(),
    obraId: text('obra_id').references(() => obras.id),
    fechaCorte: date('fecha_corte', { mode: 'string' }).notNull(),
    /** Pesos, sin decimales, como el valor del contrato (spec 031). Puede ser negativo. */
    saldo: bigint('saldo', { mode: 'number' }).notNull(),
    cuentasPorPagar: bigint('cuentas_por_pagar', { mode: 'number' }).notNull(),
    cuentasPorCobrar: bigint('cuentas_por_cobrar', { mode: 'number' }).notNull(),
    notas: text('notas').notNull().default(''),
    registradoPor: text('registrado_por')
      .notNull()
      .references(() => usuarios.id),
    registradoEn: timestamp('registrado_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
  },
  (t) => [
    check(
      'ck_corte_dueno',
      sql`(${t.empresaId} is null) <> (${t.obraId} is null) and (${t.empresaId} is null or ${t.empresaId} <> 'proyectos')`,
    ),
    check('ck_corte_cuentas', sql`${t.cuentasPorPagar} >= 0 and ${t.cuentasPorCobrar} >= 0`),
    check(
      'ck_corte_anulado',
      sql`(${t.anuladoEn} is null) = (${t.motivoAnulacion} is null)`,
    ),
    // Un vigente por dueño y fecha (RF-36): anulado, deja registrar otro ese día.
    uniqueIndex('ux_corte_dueno_fecha')
      .on(sql`coalesce(${t.empresaId}, ${t.obraId})`, t.fechaCorte)
      .where(sql`anulado_en is null`),
    index('ix_corte_empresa').on(t.empresaId, t.fechaCorte),
    index('ix_corte_obra').on(t.obraId, t.fechaCorte),
  ],
);

/**
 * Los documentos de Elemental, OCC, Geolab y cada obra (spec 034): cámara de comercio,
 * pólizas, fichas técnicas, planos, papeles de proveedores…
 *
 * Una sola tabla para empresas y obras, como `cortes_financieros`: el documento es de una
 * empresa **o** de una obra (RF-3), nunca de las dos, y Proyectos no tiene los suyos. Desde
 * la spec 035 también de una **persona**: su carpeta de Recursos Humanos (RF-23); de uno
 * solo de los tres.
 *
 * El archivo vive en `media` (dueño `repositorio`), como los documentos del contrato; el
 * nombre original va aquí porque `media` no lo guarda y la descarga lo necesita (RF-36).
 * La clase se guarda con su nombre (RF-23). Nada se edita ni se borra: se anula con
 * motivo (RF-43, RF-47).
 */
export const documentosDelGrupo = pgTable(
  'documentos_del_grupo',
  {
    id: text('id').primaryKey(),
    empresaId: text('empresa_id').references(() => empresas.id).$type<EmpresaId>(),
    obraId: text('obra_id').references(() => obras.id),
    /** Spec 035: la persona dueña, en su carpeta de Recursos Humanos. */
    personaId: text('persona_id').references(() => usuarios.id),
    /** Spec 036: la solicitud de compra dueña, con sus soportes (RF-17). */
    solicitudId: text('solicitud_id').references((): AnyPgColumn => solicitudesCompra.id),
    /** Spec 037: la solicitud de pago dueña, con sus soportes y comprobantes (RF-6, RF-13). */
    solicitudPagoId: text('solicitud_pago_id').references((): AnyPgColumn => solicitudesPago.id),
    /** El slug de `rules/documentos.ts`, y su nombre el día que se subió. */
    clase: text('clase').notNull(),
    claseNombre: text('clase_nombre').notNull(),
    nombre: text('nombre').notNull(),
    /** El proveedor o tercero del documento, para buscarlo (RF-24). Vacío si no tiene. */
    proveedor: text('proveedor').notNull().default(''),
    descripcion: text('descripcion').notNull().default(''),
    fecha: date('fecha', { mode: 'string' }).notNull(),
    vence: date('vence', { mode: 'string' }),
    mediaId: text('media_id')
      .notNull()
      .references(() => media.id),
    nombreArchivo: text('nombre_archivo').notNull(),
    subidoPor: text('subido_por')
      .notNull()
      .references(() => usuarios.id),
    subidoEn: timestamp('subido_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
  },
  (t) => [
    check(
      'ck_documento_grupo_dueno',
      sql`((${t.empresaId} is not null)::int + (${t.obraId} is not null)::int + (${t.personaId} is not null)::int
         + (${t.solicitudId} is not null)::int + (${t.solicitudPagoId} is not null)::int) = 1
       and (${t.empresaId} is null or ${t.empresaId} <> 'proyectos')`,
    ),
    check('ck_documento_grupo_vence', sql`${t.vence} is null or ${t.vence} >= ${t.fecha}`),
    check(
      'ck_documento_grupo_anulado',
      sql`(${t.anuladoEn} is null) = (${t.motivoAnulacion} is null)
       and (${t.motivoAnulacion} is null or length(trim(${t.motivoAnulacion})) > 0)`,
    ),
    check('ck_documento_grupo_nombre', sql`length(trim(${t.nombre})) > 0`),
    index('ix_documento_grupo_empresa').on(t.empresaId, t.fecha),
    index('ix_documento_grupo_obra').on(t.obraId, t.fecha),
    index('ix_documento_grupo_persona').on(t.personaId, t.fecha),
    index('ix_documento_grupo_solicitud').on(t.solicitudId, t.fecha),
    index('ix_documento_grupo_solicitud_pago').on(t.solicitudPagoId, t.fecha),
  ],
);

/**
 * La ficha laboral de una persona (spec 035, RF-12 a RF-20): una fila por persona, aparte
 * de `usuarios` a propósito. `usuarios` lo leen el ingreso, la sesión, Personas, el pull del
 * celular y el asistente; el **salario** no puede colarse en ninguno de ellos (RF-13), y
 * estando aquí solo sale de `rrhh/servidor`, que lo entrega a quien `veElSalario`.
 *
 * Sin fila es «ficha vacía»: las personas de antes de esta spec y las que crea WhatsApp. Los
 * catálogos (tipos de documento y de contrato, estados) viven en `rules/ficha.ts` y se
 * validan allí, como los cargos: un enum aquí pediría una migración por cada uno nuevo.
 */
export const fichasLaborales = pgTable(
  'fichas_laborales',
  {
    usuarioId: text('usuario_id')
      .primaryKey()
      .references(() => usuarios.id),
    tipoDocumento: text('tipo_documento'),
    fechaNacimiento: date('fecha_nacimiento', { mode: 'string' }),
    telefono: text('telefono'),
    correo: text('correo'),
    direccion: text('direccion'),
    ciudad: text('ciudad'),
    emergenciaNombre: text('emergencia_nombre'),
    emergenciaParentesco: text('emergencia_parentesco'),
    emergenciaTelefono: text('emergencia_telefono'),
    fechaIngreso: date('fecha_ingreso', { mode: 'string' }),
    tipoContrato: text('tipo_contrato'),
    finContrato: date('fin_contrato', { mode: 'string' }),
    /** Pesos al mes, sin decimales (RF-12). Lo ven solo gerencia y la auxiliar (RF-13). */
    salario: bigint('salario', { mode: 'number' }),
    eps: text('eps'),
    arl: text('arl'),
    pension: text('pension'),
    caja: text('caja'),
    notas: text('notas'),
    /** `activo`, `vacaciones`, `incapacidad`, `licencia` o `retirado` (RF-18). */
    estado: text('estado').notNull().default('activo'),
    retiroFecha: date('retiro_fecha', { mode: 'string' }),
    retiroMotivo: text('retiro_motivo'),
    /** Para que dos personas no se pisen al guardar la misma ficha (409 con una vieja). */
    version: integer('version').notNull().default(1),
    actualizadoPor: text('actualizado_por').references(() => usuarios.id),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    check(
      'ck_ficha_estado',
      sql`${t.estado} in ('activo', 'vacaciones', 'incapacidad', 'licencia', 'retirado')`,
    ),
    check('ck_ficha_fin', sql`${t.finContrato} is null or ${t.fechaIngreso} is null or ${t.finContrato} >= ${t.fechaIngreso}`),
    check('ck_ficha_salario', sql`${t.salario} is null or ${t.salario} > 0`),
    // Retirada ⇔ con fecha y motivo (RF-20).
    check(
      'ck_ficha_retiro',
      sql`(${t.estado} = 'retirado') = (${t.retiroFecha} is not null and ${t.retiroMotivo} is not null and length(trim(${t.retiroMotivo})) > 0)`,
    ),
  ],
);

/**
 * Quién cambió una ficha, cuándo y **qué campos** (RF-15), sin los valores: así el historial
 * no tiene salarios que esconder.
 */
export const fichaEventos = pgTable(
  'ficha_eventos',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    /** `guardado` o `retirado`. */
    accion: text('accion').notNull(),
    /** Los nombres de los campos que cambiaron (`salario`, `eps`…), sin sus valores. */
    campos: jsonb('campos').$type<string[]>().notNull().default([]),
    por: text('por')
      .notNull()
      .references(() => usuarios.id),
    en: timestamp('en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    check('ck_ficha_evento_accion', sql`${t.accion} in ('guardado', 'retirado')`),
    index('ix_ficha_eventos').on(t.usuarioId, t.en),
  ],
);

/* ------------------------------------------------------------------------ */
/* Compras (spec 036)                                                        */
/* ------------------------------------------------------------------------ */

/** Los estados de `rules/compras.ts` (RF-8, RF-13 a RF-16, RF-21). */
export const estadoSolicitudCompra = pgEnum('estado_solicitud_compra', IDS_DE_ESTADOS_DE_SOLICITUD);

/**
 * Spec 046: el paso de la cadena en que espera una requisición (`rules/requisiciones.ts`). Nulo
 * cuando no está en la cadena: las SC y SP anteriores, y las RQ ya aprobadas, devueltas,
 * rechazadas o canceladas. Mientras recorre la cadena el estado es `enviada`: el paso dice dónde.
 */
export const pasoRequisicion = pgEnum('paso_requisicion', PASOS_DE_LA_CADENA);

/**
 * Spec 046, RF-5: el número RQ, uno solo para las requisiciones de compra y de pago, aparte de
 * la identidad de cada tabla (`numero`, que sigue dando el SC y el SP de antes). Las columnas que
 * lo guardan no tienen `default`: el número lo pone el `insert` de una requisición con
 * `nextval`, y así añadir la columna no numera las solicitudes que ya existían (RF-53).
 */
export const requisicionNumero = pgSequence('requisicion_numero', { startWith: 1 });

/**
 * Una solicitud de compra (RF-7, RF-8). Es **de un lugar** —una obra, OCC o Geolab—, no de
 * quien la pide: el residente nuevo hereda las de su obra, y quién la ve lo deciden
 * `alcanzaLaEmpresa` y `alcanzaLaObraDeLaRuta`, como en Documentos. Elemental no pide (D1).
 *
 * `numero` es la identidad de Postgres: consecutivo del grupo sin carreras entre dos que
 * envían a la vez. Un envío que falla puede dejar un hueco, y no se rellena.
 *
 * Nada se borra (RF-30): no hay `eliminado_en`. Los motivos de devolver, rechazar o
 * cancelar viven en `solicitud_compra_eventos`, con quién y cuándo.
 */
export const solicitudesCompra = pgTable(
  'solicitudes_compra',
  {
    id: text('id').primaryKey(),
    numero: integer('numero').generatedAlwaysAsIdentity().notNull(),
    empresaId: text('empresa_id').references(() => empresas.id).$type<EmpresaId>(),
    obraId: text('obra_id').references(() => obras.id),
    estado: estadoSolicitudCompra('estado').notNull().default('enviada'),
    /** `YYYY-MM-DD`: para cuándo se necesita (RF-7, RF-10). */
    paraCuando: date('para_cuando', { mode: 'string' }).notNull(),
    urgente: boolean('urgente').notNull().default(false),
    paraQue: text('para_que').notNull().default(''),
    proveedorSugerido: text('proveedor_sugerido').notNull().default(''),
    /** Pesos, sin decimales. Al almacenista no se le manda (RF-31). */
    valorEstimado: bigint('valor_estimado', { mode: 'number' }),
    pedidaPor: text('pedida_por')
      .notNull()
      .references(() => usuarios.id),
    pedidaEn: timestamp('pedida_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    /** Para que dos pasos a la vez no se pisen (409 con una vieja), como la ficha (035). */
    version: integer('version').notNull().default(1),
    actualizadaEn: timestamp('actualizada_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    /** Spec 046: el número RQ; nulo en las SC anteriores (RF-53). Lo pone `nextval('requisicion_numero')`. */
    numeroRequisicion: integer('numero_requisicion'),
    /** Spec 046: el paso en que espera; nulo fuera de la cadena (RF-18). */
    paso: pasoRequisicion('paso'),
    /**
     * Spec 056: la importación de planilla de la que salió esta requisición; nula si se tecleó (RF-41).
     * Su índice único es lo que impide que una misma lectura cree dos requisiciones (RF-67): una
     * segunda confirmación choca aquí y su `batch` entero se revierte.
     */
    importacionId: text('importacion_id').references((): AnyPgColumn => requisicionObraImportaciones.id),
  },
  (t) => [
    uniqueIndex('ux_solicitud_compra_numero').on(t.numero),
    uniqueIndex('ux_solicitud_compra_importacion').on(t.importacionId).where(sql`${t.importacionId} is not null`),
    uniqueIndex('ux_solicitud_compra_requisicion').on(t.numeroRequisicion).where(sql`${t.numeroRequisicion} is not null`),
    // Un paso solo tiene sentido en una requisición que espera en la cadena.
    check('ck_solicitud_compra_paso', sql`${t.paso} is null or (${t.numeroRequisicion} is not null and ${t.estado} = 'enviada')`),
    check(
      'ck_solicitud_compra_lugar',
      sql`((${t.empresaId} is not null)::int + (${t.obraId} is not null)::int) = 1
       and (${t.empresaId} is null or ${t.empresaId} in ('occ', 'geolab'))`,
    ),
    check('ck_solicitud_compra_valor', sql`${t.valorEstimado} is null or ${t.valorEstimado} > 0`),
    index('ix_solicitud_compra_obra').on(t.obraId, t.estado),
    index('ix_solicitud_compra_empresa').on(t.empresaId, t.estado),
    index('ix_solicitud_compra_bandeja').on(t.estado, t.urgente, t.paraCuando),
  ],
);

/**
 * Lo que se pide, un renglón por cosa (RF-7). Si salió del catálogo del Almacén guarda el
 * material, y además copia la descripción y la unidad: un material dado de baja se sigue
 * leyendo (caso límite).
 */
export const solicitudCompraRenglones = pgTable(
  'solicitud_compra_renglones',
  {
    id: text('id').primaryKey(),
    solicitudId: text('solicitud_id')
      .notNull()
      .references(() => solicitudesCompra.id),
    /** 1, 2, 3…: el número que ve la gente. */
    orden: integer('orden').notNull(),
    descripcion: text('descripcion').notNull(),
    materialId: text('material_id').references(() => almacenMateriales.id),
    cantidad: numeric('cantidad', { precision: 14, scale: 2 }).notNull(),
    /** Nula hasta aprobar; 0 si la gerencia lo quitó al aprobar (RF-13). */
    cantidadAprobada: numeric('cantidad_aprobada', { precision: 14, scale: 2 }),
    unidad: text('unidad').notNull(),
    /**
     * Spec 046, RF-10: en una requisición, para cuándo se necesita este renglón y para qué. Nulos en
     * los renglones de las SC anteriores, que los tenían en la solicitud entera.
     */
    necesitaEl: date('necesita_el', { mode: 'string' }),
    paraQue: text('para_que'),
    /**
     * Spec 046, RF-94: al corregir una solicitud, los renglones de antes no se borran (constitución,
     * principio 4): se marcan con cuándo y con el evento `corregir` que los reemplazó. Toda lectura
     * de lo que se pide toma solo los vigentes (`reemplazado_en is null`).
     */
    reemplazadoEn: timestamp('reemplazado_en', { withTimezone: true }),
    reemplazadoPorEvento: text('reemplazado_por_evento').references(() => solicitudCompraEventos.id),
    /**
     * Spec 048, RF-11: en una requisición de obra, el valor estimado de este renglón, en pesos. Nulo
     * en las de antes, en las de GeoLab y, hasta que lo complete el primer paso, en las del
     * Almacenista (RF-14). Se conserva después de registrar la compra (RF-57).
     */
    valorEstimado: bigint('valor_estimado', { mode: 'number' }),
    /**
     * Spec 048, RF-2: a qué parte de la planificación va el renglón (`rules/requisicion-planificacion.ts`).
     * Nula en los renglones de antes de la 048, que no cuentan (RF-25). Su forma la validan el
     * contrato y la regla; aquí solo se exige que traiga su tipo.
     */
    imputacion: jsonb('imputacion').$type<ImputacionDelRenglon>(),
    /**
     * Spec 056, RF-42: en una requisición de compra de obra, el proveedor del renglón o la marca
     * «por cotizar», uno y solo uno. Nulos los dos en los renglones de antes de la 056, en los de
     * GeoLab y en las SC: así sabe la pantalla que el proveedor es el sugerido de la cabecera (RF-80).
     *
     * No se reescriben al comprar: el proveedor que se ve y si sigue por cotizar se deducen de la
     * compra vigente que cubre el renglón (RF-74 a RF-76). Anular la compra lo devuelve todo sin
     * escribir nada, y lo que el renglón decía queda en la historia (constitución, principio 4).
     */
    proveedor: text('proveedor'),
    porCotizar: boolean('por_cotizar'),
    /** Spec 056, RF-16: la nota del renglón; la importación pone aquí el beneficiario si es otro. */
    nota: text('nota'),
  },
  (t) => [
    check(
      'ck_solicitud_compra_renglon_proveedor',
      sql`(${t.porCotizar} is null and ${t.proveedor} is null)
       or (${t.porCotizar} = true and ${t.proveedor} is null)
       or (${t.porCotizar} = false and length(trim(${t.proveedor})) > 0)`,
    ),
    check('ck_solicitud_compra_renglon_valor_estimado', sql`${t.valorEstimado} is null or ${t.valorEstimado} > 0`),
    check('ck_solicitud_compra_renglon_imputacion', sql`${t.imputacion} is null or ${t.imputacion} ? 'tipo'`),
    // Parcial: los reemplazados conservan su número de orden sin chocar con los vigentes.
    uniqueIndex('ux_solicitud_compra_renglon_orden').on(t.solicitudId, t.orden).where(sql`${t.reemplazadoEn} is null`),
    check('ck_solicitud_compra_renglon_reemplazo', sql`(${t.reemplazadoEn} is null) = (${t.reemplazadoPorEvento} is null)`),
    check(
      'ck_solicitud_compra_renglon_requisicion',
      sql`(${t.necesitaEl} is null) = (${t.paraQue} is null) and (${t.paraQue} is null or length(trim(${t.paraQue})) > 0)`,
    ),
    check('ck_solicitud_compra_renglon_cantidad', sql`${t.cantidad} > 0`),
    check(
      'ck_solicitud_compra_renglon_aprobada',
      sql`${t.cantidadAprobada} is null or (${t.cantidadAprobada} >= 0 and ${t.cantidadAprobada} <= ${t.cantidad})`,
    ),
    check('ck_solicitud_compra_renglon_descripcion', sql`length(trim(${t.descripcion})) > 0`),
  ],
);

/**
 * La historia de una solicitud (RF-23): cada paso de `rules/compras.ts`, más `enviada` al
 * crearla, con su motivo y, al aprobar con cantidades bajadas, qué cambió (RF-13).
 */
export const solicitudCompraEventos = pgTable(
  'solicitud_compra_eventos',
  {
    id: text('id').primaryKey(),
    solicitudId: text('solicitud_id')
      .notNull()
      .references(() => solicitudesCompra.id),
    paso: text('paso').notNull(),
    motivo: text('motivo'),
    /** Al aprobar: `[{ renglon, antes, despues }]`; al corregir, los campos cambiados. */
    cambios: jsonb('cambios').$type<unknown[]>().notNull().default([]),
    por: text('por')
      .notNull()
      .references(() => usuarios.id),
    en: timestamp('en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [index('ix_solicitud_compra_eventos').on(t.solicitudId, t.en)],
);

/**
 * Una compra de una solicitud aprobada (RF-16, RF-19): a qué proveedor, por cuánto y
 * cuándo. Una solicitud puede quedar en varias (dos proveedores). No se edita: se anula con
 * motivo (RF-30) y sus renglones quedan libres.
 */
export const compras = pgTable(
  'compras',
  {
    id: text('id').primaryKey(),
    solicitudId: text('solicitud_id')
      .notNull()
      .references(() => solicitudesCompra.id),
    proveedor: text('proveedor').notNull(),
    /** Pesos, sin decimales (RF-18). Al almacenista no se le manda (RF-31). */
    valor: bigint('valor', { mode: 'number' }).notNull(),
    fecha: date('fecha', { mode: 'string' }).notNull(),
    /** El número de factura o de remisión, si lo hay. */
    factura: text('factura').notNull().default(''),
    registradaPor: text('registrada_por')
      .notNull()
      .references(() => usuarios.id),
    registradaEn: timestamp('registrada_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    anuladaEn: timestamp('anulada_en', { withTimezone: true, mode: 'date' }),
    anuladaPor: text('anulada_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
  },
  (t) => [
    check('ck_compra_valor', sql`${t.valor} > 0`),
    check('ck_compra_proveedor', sql`length(trim(${t.proveedor})) > 0`),
    check(
      'ck_compra_anulada',
      sql`(${t.anuladaEn} is null) = (${t.motivoAnulacion} is null)
       and (${t.motivoAnulacion} is null or length(trim(${t.motivoAnulacion})) > 0)`,
    ),
    index('ix_compras_solicitud').on(t.solicitudId),
    index('ix_compras_fecha').on(t.fecha),
  ],
);

/**
 * Qué renglones cubre cada compra (RF-19). Que un renglón no esté en dos compras vigentes lo
 * revisa el servidor al registrar (`faltasDeLaCompra`): con las anuladas en la tabla, un
 * índice único no lo puede decir.
 */
export const compraRenglones = pgTable(
  'compra_renglones',
  {
    compraId: text('compra_id')
      .notNull()
      .references(() => compras.id),
    renglonId: text('renglon_id')
      .notNull()
      .references(() => solicitudCompraRenglones.id),
    /**
     * Spec 048, RF-47: cuánto de la compra es de este renglón, cuando la compra cubre renglones de
     * partes distintas de la planificación. Nulo si van todos a la misma: entonces la compra entera
     * cuenta contra ella (RF-49).
     */
    valor: bigint('valor', { mode: 'number' }),
  },
  (t) => [
    primaryKey({ columns: [t.compraId, t.renglonId] }),
    index('ix_compra_renglones_renglon').on(t.renglonId),
    check('ck_compra_renglon_valor', sql`${t.valor} is null or ${t.valor} > 0`),
  ],
);

/**
 * Lo que llegó de un renglón (RF-20): todo o una parte, con fecha y, si se quiere, la
 * remisión o una foto. Lo recibido del renglón es la suma; puede pasar de lo aprobado
 * (caso límite). No toca el Almacén (RF-22).
 */
export const recepcionesCompra = pgTable(
  'recepciones_compra',
  {
    id: text('id').primaryKey(),
    solicitudId: text('solicitud_id')
      .notNull()
      .references(() => solicitudesCompra.id),
    renglonId: text('renglon_id')
      .notNull()
      .references(() => solicitudCompraRenglones.id),
    cantidad: numeric('cantidad', { precision: 14, scale: 2 }).notNull(),
    fecha: date('fecha', { mode: 'string' }).notNull(),
    nota: text('nota').notNull().default(''),
    documentoId: text('documento_id').references((): AnyPgColumn => documentosDelGrupo.id),
    por: text('por')
      .notNull()
      .references(() => usuarios.id),
    en: timestamp('en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    check('ck_recepcion_compra_cantidad', sql`${t.cantidad} > 0`),
    index('ix_recepciones_compra_solicitud').on(t.solicitudId),
  ],
);

/* ------------------------------------------------------------------------ */
/* Tesorería (spec 037)                                                      */
/* ------------------------------------------------------------------------ */

/** Los estados de `rules/pagos.ts` (RF-7, RF-11, RF-12, RF-14). */
export const estadoSolicitudPago = pgEnum('estado_solicitud_pago', IDS_DE_ESTADOS_DE_PAGO);

/**
 * Una solicitud de pago (RF-6, RF-7), como la de compra (spec 036): **de un lugar** —una
 * obra, OCC o Geolab; Elemental no pide—, con su número por identidad (`SP-0001`), su
 * versión para que dos pasos no se pisen, y sin borrar nada (RF-29). Los motivos viven en
 * `solicitud_pago_eventos`.
 *
 * Los conceptos son la lista de `rules/pagos.ts`, con un `check` aquí que la repite: como los
 * catálogos de la ficha (035), un enum pediría una migración por cada concepto nuevo.
 */
export const solicitudesPago = pgTable(
  'solicitudes_pago',
  {
    id: text('id').primaryKey(),
    numero: integer('numero').generatedAlwaysAsIdentity().notNull(),
    empresaId: text('empresa_id').references(() => empresas.id).$type<EmpresaId>(),
    obraId: text('obra_id').references(() => obras.id),
    estado: estadoSolicitudPago('estado').notNull().default('enviada'),
    beneficiario: text('beneficiario').notNull(),
    /** NIT o cédula, si se tiene. Vacío si no. */
    beneficiarioDocumento: text('beneficiario_documento').notNull().default(''),
    concepto: text('concepto').notNull(),
    paraQue: text('para_que').notNull(),
    /** Pesos, sin decimales: lo pedido (RF-6). */
    valor: bigint('valor', { mode: 'number' }).notNull(),
    /** Lo aprobado (RF-11): nulo hasta aprobar; puede ser menos que lo pedido. */
    valorAprobado: bigint('valor_aprobado', { mode: 'number' }),
    /** Spec 048, RF-3: a qué parte de la planificación va, en una requisición de pago de obra; nula en las de antes. */
    imputacion: jsonb('imputacion').$type<ImputacionDelRenglon>(),
    paraCuando: date('para_cuando', { mode: 'string' }).notNull(),
    urgente: boolean('urgente').notNull().default(false),
    pedidaPor: text('pedida_por')
      .notNull()
      .references(() => usuarios.id),
    pedidaEn: timestamp('pedida_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    version: integer('version').notNull().default(1),
    actualizadaEn: timestamp('actualizada_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    /** Spec 046: el número RQ (de la misma secuencia que las de compra); nulo en las SP anteriores. */
    numeroRequisicion: integer('numero_requisicion'),
    /** Spec 046: el paso en que espera; nulo fuera de la cadena. */
    paso: pasoRequisicion('paso'),
  },
  (t) => [
    uniqueIndex('ux_solicitud_pago_numero').on(t.numero),
    uniqueIndex('ux_solicitud_pago_requisicion').on(t.numeroRequisicion).where(sql`${t.numeroRequisicion} is not null`),
    check('ck_solicitud_pago_paso', sql`${t.paso} is null or (${t.numeroRequisicion} is not null and ${t.estado} = 'enviada')`),
    check(
      'ck_solicitud_pago_lugar',
      sql`((${t.empresaId} is not null)::int + (${t.obraId} is not null)::int) = 1
       and (${t.empresaId} is null or ${t.empresaId} in ('occ', 'geolab'))`,
    ),
    check(
      'ck_solicitud_pago_concepto',
      sql`${t.concepto} in ('proveedor', 'anticipo', 'alquiler', 'transporte', 'servicios', 'caja_menor', 'viaticos', 'otro')`,
    ),
    check('ck_solicitud_pago_valor', sql`${t.valor} > 0`),
    check('ck_solicitud_pago_imputacion', sql`${t.imputacion} is null or ${t.imputacion} ? 'tipo'`),
    check(
      'ck_solicitud_pago_aprobado',
      sql`${t.valorAprobado} is null or (${t.valorAprobado} > 0 and ${t.valorAprobado} <= ${t.valor})`,
    ),
    check('ck_solicitud_pago_beneficiario', sql`length(trim(${t.beneficiario})) > 0`),
    index('ix_solicitud_pago_obra').on(t.obraId, t.estado),
    index('ix_solicitud_pago_empresa').on(t.empresaId, t.estado),
    index('ix_solicitud_pago_bandeja').on(t.estado, t.urgente, t.paraCuando),
  ],
);

/** La historia de una solicitud de pago (RF-20): cada paso, con su motivo y lo que cambió. */
export const solicitudPagoEventos = pgTable(
  'solicitud_pago_eventos',
  {
    id: text('id').primaryKey(),
    solicitudPagoId: text('solicitud_pago_id')
      .notNull()
      .references(() => solicitudesPago.id),
    paso: text('paso').notNull(),
    motivo: text('motivo'),
    cambios: jsonb('cambios').$type<unknown[]>().notNull().default([]),
    por: text('por')
      .notNull()
      .references(() => usuarios.id),
    en: timestamp('en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [index('ix_solicitud_pago_eventos').on(t.solicitudPagoId, t.en)],
);

/* ------------------------------------------------------------------------ */
/* Requisición de pagos de OCC (spec 047)                                    */
/* ------------------------------------------------------------------------ */

export const estadoRequisicionOcc = pgEnum('estado_requisicion_occ', IDS_DE_ESTADOS_DE_REQUISICION_OCC);

/** Los estados cerrados, como lista SQL, para el índice de «una abierta por viernes». */
const CERRADAS_OCC = sql.raw(ESTADOS_CERRADOS_OCC.map((e) => `'${e}'`).join(', '));

/**
 * La requisición de pagos de OCC (spec 047): **una planilla por viernes de entrega**, con sus líneas
 * aparte. No va en `solicitudes_pago` porque allá una fila es un beneficiario y un valor, con
 * concepto de lista cerrada y «para qué» obligatorio (plan, «Tablas propias»).
 *
 * El número sale de la misma secuencia `requisicion_numero` de la 046, al insertar (RF-2). «Una
 * abierta por viernes» (RF-8, RF-82) la cuida el índice único parcial y no una consulta previa:
 * sin transacciones interactivas, dos creaciones a la vez pasarían las dos.
 */
export const requisicionesOcc = pgTable(
  'requisiciones_occ',
  {
    id: text('id').primaryKey(),
    numeroRequisicion: integer('numero_requisicion').notNull(),
    viernes: date('viernes', { mode: 'string' }).notNull(),
    estado: estadoRequisicionOcc('estado').notNull().default('borrador'),
    elaboradaPor: text('elaborada_por')
      .notNull()
      .references(() => usuarios.id),
    creadaEn: creadoEn(),
    enviadaEn: timestamp('enviada_en', { withTimezone: true, mode: 'date' }),
    /** Cuántas veces se envió: al devolverla y reenviarla, sube (RF-35). */
    ronda: integer('ronda').notNull().default(0),
    version: integer('version').notNull().default(1),
    actualizadaEn: timestamp('actualizada_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    uniqueIndex('ux_requisicion_occ_numero').on(t.numeroRequisicion),
    uniqueIndex('ux_requisicion_occ_viernes_abierta').on(t.viernes).where(sql`${t.estado} not in (${CERRADAS_OCC})`),
    // RF-6: la fecha de entrega es un viernes (isodow 5).
    check('ck_requisicion_occ_viernes', sql`extract(isodow from ${t.viernes}) = 5`),
    index('ix_requisicion_occ_estado').on(t.estado, t.viernes),
  ],
);

/**
 * Las líneas (RF-10). **Nada se borra ni se sobrescribe** (constitución, principio 4): quitar marca
 * `quitada_en` (RF-20) y cambiar inserta otra con el mismo `orden` y marca esta `reemplazada_en`
 * (RF-37). Las vigentes son las que no tienen ninguna de las dos.
 *
 * El RUT y la cuenta bancaria son dos archivos fijos por línea, sin clase ni vencimiento: van como
 * `media` aquí, y al reemplazar la línea se heredan.
 */
export const requisicionOccLineas = pgTable(
  'requisicion_occ_lineas',
  {
    id: text('id').primaryKey(),
    requisicionId: text('requisicion_id')
      .notNull()
      .references(() => requisicionesOcc.id),
    orden: integer('orden').notNull(),
    fechaSolicitud: date('fecha_solicitud', { mode: 'string' }).notNull(),
    beneficiario: text('beneficiario').notNull(),
    concepto: text('concepto').notNull(),
    especificaciones: text('especificaciones').notNull().default(''),
    proveedor: text('proveedor').notNull().default(''),
    /** Pesos, sin centavos (D11). */
    valor: bigint('valor', { mode: 'number' }).notNull(),
    observaciones: text('observaciones').notNull().default(''),
    rutMediaId: text('rut_media_id').references(() => media.id),
    cuentaMediaId: text('cuenta_media_id').references(() => media.id),
    /** `autorizada` o `no_autorizada`; nula mientras espera (RF-26). */
    respuesta: text('respuesta'),
    motivoRespuesta: text('motivo_respuesta'),
    respondidaPor: text('respondida_por').references(() => usuarios.id),
    respondidaEn: timestamp('respondida_en', { withTimezone: true, mode: 'date' }),
    quitadaEn: timestamp('quitada_en', { withTimezone: true, mode: 'date' }),
    quitadaPor: text('quitada_por').references(() => usuarios.id),
    reemplazadaEn: timestamp('reemplazada_en', { withTimezone: true, mode: 'date' }),
    reemplazadaPorLinea: text('reemplazada_por_linea').references((): AnyPgColumn => requisicionOccLineas.id),
    creadaPor: text('creada_por')
      .notNull()
      .references(() => usuarios.id),
    creadaEn: creadoEn(),
  },
  (t) => [
    check('ck_requisicion_occ_linea_valor', sql`${t.valor} > 0`),
    check('ck_requisicion_occ_linea_textos', sql`length(trim(${t.beneficiario})) > 0 and length(trim(${t.concepto})) > 0`),
    check(
      'ck_requisicion_occ_linea_respuesta',
      sql`(${t.respuesta} is null or ${t.respuesta} in ('autorizada', 'no_autorizada'))
       and ((${t.respuesta} is null) = (${t.respondidaEn} is null))
       and (${t.respuesta} is distinct from 'no_autorizada' or length(trim(coalesce(${t.motivoRespuesta}, ''))) > 0)`,
    ),
    check('ck_requisicion_occ_linea_baja', sql`${t.quitadaEn} is null or ${t.reemplazadaEn} is null`),
    index('ix_requisicion_occ_lineas').on(t.requisicionId, t.orden),
  ],
);

/** La historia de una requisición de pagos OCC (RF-39): cada paso, con su motivo y lo que cambió. */
export const requisicionOccEventos = pgTable(
  'requisicion_occ_eventos',
  {
    id: text('id').primaryKey(),
    requisicionId: text('requisicion_id')
      .notNull()
      .references(() => requisicionesOcc.id),
    paso: text('paso').notNull(),
    motivo: text('motivo'),
    cambios: jsonb('cambios').$type<unknown[]>().notNull().default([]),
    por: text('por')
      .notNull()
      .references(() => usuarios.id),
    en: timestamp('en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [index('ix_requisicion_occ_eventos').on(t.requisicionId, t.en)],
);

/**
 * Una planilla subida para que la IA proponga sus líneas (RF-59 a RF-70), como `almacen_importaciones`
 * de la 042 y con su mismo enum de estados: se lee por detrás, la propuesta vence a un día y nada entra
 * sin confirmar. `requisicion_id` es nula cuando la planilla crea una requisición nueva (RF-60); al
 * confirmarse queda apuntando a la requisición, y el archivo queda con ella (RF-68).
 */
export const requisicionOccImportaciones = pgTable(
  'requisicion_occ_importaciones',
  {
    id: text('id').primaryKey(),
    requisicionId: text('requisicion_id').references(() => requisicionesOcc.id),
    mediaId: text('media_id')
      .notNull()
      .references(() => media.id),
    nombreArchivo: text('nombre_archivo').notNull(),
    estado: estadoImportacionAlmacen('estado').notNull().default('en_curso'),
    error: text('error'),
    propuesta: jsonb('propuesta').$type<PropuestaDeRequisicionOcc>(),
    version: integer('version').notNull().default(1),
    venceLecturaEn: timestamp('vence_lectura_en', { withTimezone: true, mode: 'date' }).notNull(),
    vencePropuestaEn: timestamp('vence_propuesta_en', { withTimezone: true, mode: 'date' }),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
    confirmadaEn: timestamp('confirmada_en', { withTimezone: true, mode: 'date' }),
    confirmadaPor: text('confirmada_por').references(() => usuarios.id),
    descartadaEn: timestamp('descartada_en', { withTimezone: true, mode: 'date' }),
  },
  (t) => [
    index('ix_requisicion_occ_importacion_pendientes').on(t.creadoPor, t.estado),
    index('ix_requisicion_occ_importacion_requisicion').on(t.requisicionId),
    check('ck_requisicion_occ_importacion_confirmada', sql`(${t.estado} = 'confirmada') = (${t.confirmadaEn} is not null)`),
    check('ck_requisicion_occ_importacion_descartada', sql`(${t.estado} = 'descartada') = (${t.descartadaEn} is not null)`),
  ],
);

/**
 * Spec 056: la planilla de requisición que se importa en una obra, de la subida a la confirmación.
 * Misma forma y mismo enum de estados que la de OCC (047), pero aparte: aquella apunta a
 * `requisiciones_occ` y su propuesta es otra (plan, «Decisiones técnicas»).
 *
 * `solicitud_id` es nula hasta confirmar; entonces apunta a la requisición de compra creada, que a su
 * vez guarda `importacion_id` con índice único (RF-67). El archivo (`media_id`, dueño
 * `requisicion_obra`) se conserva siempre: al confirmar, al descartar y al vencer (RF-7, RF-36,
 * RF-70). Que sea el mismo archivo se sabe por el `sha256` de `media` (RF-46).
 */
export const requisicionObraImportaciones = pgTable(
  'requisicion_obra_importaciones',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    solicitudId: text('solicitud_id').references((): AnyPgColumn => solicitudesCompra.id),
    mediaId: text('media_id')
      .notNull()
      .references(() => media.id),
    nombreArchivo: text('nombre_archivo').notNull(),
    estado: estadoImportacionAlmacen('estado').notNull().default('en_curso'),
    error: text('error'),
    /**
     * La propuesta que arma la regla (`rules/requisicion-obra-ia.ts`). Su contrato lo da esa regla al
     * escribirla y al leerla; aquí no se tipa para no amarrar la base a un archivo que aún crece.
     */
    propuesta: jsonb('propuesta').$type<unknown>(),
    version: integer('version').notNull().default(1),
    venceLecturaEn: timestamp('vence_lectura_en', { withTimezone: true, mode: 'date' }).notNull(),
    vencePropuestaEn: timestamp('vence_propuesta_en', { withTimezone: true, mode: 'date' }),
    creadoPor: text('creado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
    confirmadaEn: timestamp('confirmada_en', { withTimezone: true, mode: 'date' }),
    confirmadaPor: text('confirmada_por').references(() => usuarios.id),
    descartadaEn: timestamp('descartada_en', { withTimezone: true, mode: 'date' }),
  },
  (t) => [
    index('ix_requisicion_obra_importacion_pendientes').on(t.creadoPor, t.estado),
    index('ix_requisicion_obra_importacion_obra').on(t.obraId, t.estado),
    check(
      'ck_requisicion_obra_importacion_confirmada',
      sql`(${t.estado} = 'confirmada') = (${t.confirmadaEn} is not null)
       and (${t.estado} = 'confirmada') = (${t.solicitudId} is not null)`,
    ),
    check('ck_requisicion_obra_importacion_descartada', sql`(${t.estado} = 'descartada') = (${t.descartadaEn} is not null)`),
  ],
);

/**
 * Un pago (RF-13 a RF-18): de una solicitud de pago **o** de una compra de la spec 036, uno
 * de los dos. Así «Pagos» (RF-23) suma los dos lados con una sola consulta y las compras se
 * pagan sin solicitud aparte (D4). No se edita: se anula con motivo (RF-16, RF-29).
 *
 * Que no se pague de más lo cuidan el servidor y la regla (`faltasDelPago`): en una
 * solicitud, tomando su versión; en una compra, con un `insert … select … where` que revisa
 * lo ya pagado en la misma sentencia.
 */
export const pagos = pgTable(
  'pagos',
  {
    id: text('id').primaryKey(),
    solicitudPagoId: text('solicitud_pago_id').references(() => solicitudesPago.id),
    compraId: text('compra_id').references(() => compras.id),
    /** Spec 047: una línea autorizada de una requisición de pagos de OCC (RF-44). */
    requisicionOccLineaId: text('requisicion_occ_linea_id').references(() => requisicionOccLineas.id),
    fecha: date('fecha', { mode: 'string' }).notNull(),
    /** Pesos, sin decimales. */
    valor: bigint('valor', { mode: 'number' }).notNull(),
    medio: text('medio').notNull(),
    referencia: text('referencia').notNull().default(''),
    /** El comprobante, si se adjuntó: en la solicitud de pago o en la de compra. */
    documentoId: text('documento_id').references((): AnyPgColumn => documentosDelGrupo.id),
    /**
     * Spec 047: el comprobante del pago de una línea de OCC, como archivo de su requisición (como el
     * RUT y la cuenta). No va en Documentos: quien paga, la Auxiliar, no entra a OCC.
     */
    comprobanteMediaId: text('comprobante_media_id').references(() => media.id),
    registradoPor: text('registrado_por')
      .notNull()
      .references(() => usuarios.id),
    registradoEn: timestamp('registrado_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    anuladoEn: timestamp('anulado_en', { withTimezone: true, mode: 'date' }),
    anuladoPor: text('anulado_por').references(() => usuarios.id),
    motivoAnulacion: text('motivo_anulacion'),
  },
  (t) => [
    check(
      'ck_pago_dueno',
      sql`((${t.solicitudPagoId} is not null)::int + (${t.compraId} is not null)::int
         + (${t.requisicionOccLineaId} is not null)::int) = 1`,
    ),
    check('ck_pago_valor', sql`${t.valor} > 0`),
    check('ck_pago_medio', sql`${t.medio} in ('transferencia', 'consignacion', 'cheque', 'efectivo')`),
    check(
      'ck_pago_anulado',
      sql`(${t.anuladoEn} is null) = (${t.motivoAnulacion} is null)
       and (${t.motivoAnulacion} is null or length(trim(${t.motivoAnulacion})) > 0)`,
    ),
    index('ix_pagos_solicitud').on(t.solicitudPagoId),
    index('ix_pagos_compra').on(t.compraId),
    index('ix_pagos_requisicion_occ_linea').on(t.requisicionOccLineaId),
    index('ix_pagos_fecha').on(t.fecha),
  ],
);

/* ------------------------------------------------------------------------ */
/* El Drive de la obra (solo del servidor, spec 052)                          */
/* ------------------------------------------------------------------------ */

export const estadoLecturaDrive = pgEnum('estado_lectura_drive', ESTADOS_DE_LECTURA_DEL_DRIVE);

/** Spec 059: de dónde viene la carpeta. Las de antes son del Drive; las nuevas, de SharePoint. */
export const origenDeCarpeta = pgEnum('origen_de_carpeta', ORIGENES_DE_CARPETA);

/**
 * El índice de búsqueda de Postgres. Drizzle no trae el tipo: se declara aquí y se llena al
 * insertar con `to_tsvector('spanish', …)` sobre el texto ya normalizado (sin tildes ni
 * mayúsculas), para no depender de la extensión `unaccent` (plan, «Decisiones técnicas»).
 */
const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

/**
 * Una carpeta raíz del Drive y la obra a la que pertenece (RF-8 a RF-11), como
 * `whatsapp_grupos`: el id es el de Drive, y la carpeta se crea sola en la primera entrega,
 * sin obra, para que la gerencia la asocie. **Una carpeta por obra y por origen**: el índice
 * único parcial lo hace cumplir aunque dos asociaciones lleguen a la vez.
 *
 * Spec 059: las carpetas de SharePoint viven aquí mismo, con `origen`. Lo leído del Drive se
 * conserva (RF-28), así que una obra puede tener a la vez su carpeta del Drive, que ya no recibe
 * nada, y la de SharePoint: por eso el índice es por (`obra_id`, `origen`) y no solo por obra.
 */
export const driveCarpetas = pgTable(
  'drive_carpetas',
  {
    id: text('id').primaryKey(),
    nombre: text('nombre').notNull(),
    origen: origenDeCarpeta('origen').notNull().default('drive'),
    obraId: text('obra_id').references(() => obras.id),
    asociadoPor: text('asociado_por').references(() => usuarios.id),
    asociadoEn: timestamp('asociado_en', { withTimezone: true, mode: 'date' }),
    /** La última entrega recibida, para notar si la integración dejó de mandar (RF-34). */
    ultimaEntregaEn: timestamp('ultima_entrega_en', { withTimezone: true, mode: 'date' }),
    archivosEnLaUltimaEntrega: integer('archivos_en_la_ultima_entrega'),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [uniqueIndex('ux_drive_carpeta_obra').on(t.obraId, t.origen).where(sql`obra_id is not null`)],
);

/**
 * Un archivo de la carpeta, el mismo aunque cambie de nombre o de subcarpeta (RF-21): lo
 * identifica su id de Drive dentro de la carpeta. Retirarlo es escribir `retirado_en`, y
 * volver a aparecer es dejarlo en nulo (RF-19, RF-20). La fila nunca se borra.
 *
 * Spec 059 (D12): las dos columnas con que lo del Drive se daba de baja al llegar su par de
 * SharePoint salieron con la migración 0055. Lo del Drive ya no se reemplaza: se borra entero
 * (RF-46, excepción del principio 4), y una marca de baja ya no tendría qué marcar.
 */
export const driveArchivos = pgTable(
  'drive_archivos',
  {
    id: text('id').primaryKey(),
    carpetaId: text('carpeta_id')
      .notNull()
      .references(() => driveCarpetas.id),
    driveId: text('drive_id').notNull(),
    /** La dirección del archivo en Drive, para abrir lo que no tiene copia (RF-41). */
    enlace: text('enlace'),
    nombre: text('nombre').notNull(),
    /** La ruta dentro de la raíz, «Oficios/2026»; vacía en la raíz. */
    subcarpeta: text('subcarpeta').notNull().default(''),
    mime: text('mime').notNull(),
    retiradoEn: timestamp('retirado_en', { withTimezone: true, mode: 'date' }),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [uniqueIndex('ux_drive_archivo').on(t.carpetaId, t.driveId)],
);

/**
 * Una versión de un archivo: una fecha de modificación en Drive (RF-4, RF-17). El índice
 * único es la idempotencia de la subida: la misma versión dos veces cae sobre la misma fila.
 * Sin copia (`media_id` nulo) cuando pasa de 50 MB (RF-40). Una versión leída no se borra ni
 * se sobrescribe (RF-18, principio 4); lo que se rehace al reintentar son sus fragmentos.
 */
export const driveVersiones = pgTable(
  'drive_versiones',
  {
    id: text('id').primaryKey(),
    archivoId: text('archivo_id')
      .notNull()
      .references(() => driveArchivos.id),
    modificadoEnDrive: timestamp('modificado_en_drive', { withTimezone: true, mode: 'date' }).notNull(),
    mediaId: text('media_id').references(() => media.id),
    /** `bigint`: lo que no se copia puede pasar de lo que cabe en un `integer` (un video). */
    bytes: bigint('bytes', { mode: 'number' }),
    estado: estadoLecturaDrive('estado').notNull().default('pendiente'),
    /** Por qué no se pudo leer (RF-15): «tipo no admitido», «sin texto», «demasiado grande»… */
    motivo: text('motivo'),
    intentos: integer('intentos').notNull().default(0),
    /** Cuándo empezó la lectura en curso: una de más de 10 minutos se da por cortada. */
    leyendoDesde: timestamp('leyendo_desde', { withTimezone: true, mode: 'date' }),
    resumen: text('resumen'),
    paginas: integer('paginas'),
    tokensEntrada: integer('tokens_entrada').notNull().default(0),
    tokensSalida: integer('tokens_salida').notNull().default(0),
    leidoEn: timestamp('leido_en', { withTimezone: true, mode: 'date' }),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_drive_version').on(t.archivoId, t.modificadoEnDrive),
    index('ix_drive_version_estado').on(t.estado),
    check('ck_drive_version_intentos', sql`${t.intentos} >= 0`),
    check('ck_drive_version_tokens', sql`${t.tokensEntrada} >= 0 and ${t.tokensSalida} >= 0`),
  ],
);

/**
 * Un trozo del texto leído, con su página (RF-12, RF-23). Es lo que busca el asistente: los
 * pedazos que responden, y no el documento entero. Son datos derivados de la versión, no
 * evidencia: los de un intento fallido se borran antes de reintentar.
 */
export const driveFragmentos = pgTable(
  'drive_fragmentos',
  {
    id: text('id').primaryKey(),
    versionId: text('version_id')
      .notNull()
      .references(() => driveVersiones.id),
    orden: integer('orden').notNull(),
    pagina: integer('pagina').notNull(),
    texto: text('texto').notNull(),
    buscable: tsvector('buscable').notNull(),
  },
  (t) => [
    uniqueIndex('ux_drive_fragmento').on(t.versionId, t.orden),
    index('ix_drive_fragmento_buscable').using('gin', t.buscable),
  ],
);

/* ------------------------------------------------------------------------ */
/* El correo de la obra (solo del servidor, spec 053)                         */
/* ------------------------------------------------------------------------ */

export const clasificacionCorreo = pgEnum('clasificacion_correo', CLASIFICACIONES_DEL_CORREO);
export const estadoBorradorCorreo = pgEnum('estado_borrador_correo', ESTADOS_DE_BORRADOR);
export const estadoEnvioCorreo = pgEnum('estado_envio_correo', ESTADOS_DE_ENVIO);

/**
 * Un buzón de Gmail y la obra a la que pertenece (RF-11 a RF-15), como `drive_carpetas`: el id
 * es la dirección, y el buzón se crea solo en la primera entrega, sin obra. `conectado_desde` es
 * esa primera entrega: lo anterior es historial y no lleva borrador (RF-8, RF-9). **Un buzón,
 * una obra**: el índice único parcial lo hace cumplir aunque dos asociaciones lleguen a la vez.
 */
export const correoBuzones = pgTable(
  'correo_buzones',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id').references(() => obras.id),
    asociadoPor: text('asociado_por').references(() => usuarios.id),
    asociadoEn: timestamp('asociado_en', { withTimezone: true, mode: 'date' }),
    conectadoDesde: timestamp('conectado_desde', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    /** La última entrega recibida, para notar si la integración dejó de mandar (RF-43). */
    ultimaEntregaEn: timestamp('ultima_entrega_en', { withTimezone: true, mode: 'date' }),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [uniqueIndex('ux_correo_buzon_obra').on(t.obraId).where(sql`obra_id is not null`)],
);

/**
 * Los remitentes que siempre llevan borrador (RF-18, RF-19): una dirección o `@dominio`, ya
 * normalizado. Va por obra y no por buzón: si la obra cambia de buzón, la lista se queda. La
 * baja es lógica (principio 4), y el índice único parcial deja volver a agregar lo dado de baja.
 */
export const correoListaFija = pgTable(
  'correo_lista_fija',
  {
    id: text('id').primaryKey(),
    obraId: text('obra_id')
      .notNull()
      .references(() => obras.id),
    patron: text('patron').notNull(),
    agregadoPor: text('agregado_por')
      .notNull()
      .references(() => usuarios.id),
    creadoEn: creadoEn(),
    eliminadoEn: timestamp('eliminado_en', { withTimezone: true, mode: 'date' }),
    eliminadoPor: text('eliminado_por').references(() => usuarios.id),
  },
  (t) => [
    uniqueIndex('ux_correo_lista_fija').on(t.obraId, t.patron).where(sql`eliminado_en is null`),
    check('ck_correo_lista_fija_patron', sql`length(trim(${t.patron})) > 0`),
  ],
);

/** Un hilo de Gmail (RF-7). El índice único es la idempotencia de la entrada. */
export const correoHilos = pgTable(
  'correo_hilos',
  {
    id: text('id').primaryKey(),
    buzonId: text('buzon_id')
      .notNull()
      .references(() => correoBuzones.id),
    gmailHiloId: text('gmail_hilo_id').notNull(),
    asunto: text('asunto').notNull().default(''),
    ultimoMensajeEn: timestamp('ultimo_mensaje_en', { withTimezone: true, mode: 'date' }).notNull(),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [uniqueIndex('ux_correo_hilo').on(t.buzonId, t.gmailHiloId), index('ix_correo_hilo_ultimo').on(t.ultimoMensajeEn)],
);

/**
 * Un correo del hilo, recibido o salido del buzón (RF-1, RF-10). El índice único es la
 * idempotencia: el mismo correo dos veces cae sobre la misma fila (RF-6). `saliente` es lo que
 * escribió el buzón, desde Kontrola o desde Gmail; `historial`, lo anterior a la conexión, que
 * no lleva borrador (RF-9). La clasificación solo se llena en los entrantes que no son
 * historial; `clasificando_desde` marca el que un pulso tomó, para que otro no lo tome igual.
 * Un correo no se edita ni se borra (RF-60).
 */
export const correoMensajes = pgTable(
  'correo_mensajes',
  {
    id: text('id').primaryKey(),
    hiloId: text('hilo_id')
      .notNull()
      .references(() => correoHilos.id),
    gmailId: text('gmail_id').notNull(),
    de: text('de').notNull(),
    para: text('para').array().notNull().default(sql`'{}'::text[]`),
    copia: text('copia').array().notNull().default(sql`'{}'::text[]`),
    asunto: text('asunto').notNull().default(''),
    fecha: timestamp('fecha', { withTimezone: true, mode: 'date' }).notNull(),
    texto: text('texto').notNull().default(''),
    /** Los encabezados que sirven: `Message-ID`, `In-Reply-To`, `Auto-Submitted`… */
    encabezados: jsonb('encabezados').$type<Record<string, string>>().notNull().default({}),
    etiquetas: text('etiquetas').array().notNull().default(sql`'{}'::text[]`),
    saliente: boolean('saliente').notNull().default(false),
    historial: boolean('historial').notNull().default(false),
    clasificacion: clasificacionCorreo('clasificacion').notNull().default('pendiente'),
    motivoClasificacion: text('motivo_clasificacion'),
    porListaFija: boolean('por_lista_fija').notNull().default(false),
    clasificandoDesde: timestamp('clasificando_desde', { withTimezone: true, mode: 'date' }),
    tokensEntrada: integer('tokens_entrada').notNull().default(0),
    tokensSalida: integer('tokens_salida').notNull().default(0),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_correo_mensaje').on(t.hiloId, t.gmailId),
    index('ix_correo_mensaje_clasificacion').on(t.clasificacion),
    index('ix_correo_mensaje_fecha').on(t.fecha),
    check('ck_correo_mensaje_tokens', sql`${t.tokensEntrada} >= 0 and ${t.tokensSalida} >= 0`),
  ],
);

/**
 * Un adjunto de un correo (RF-2, RF-3). Se lee como una versión del Drive, con el mismo enum de
 * lectura. Sin copia (`media_id` nulo) cuando pasa de 25 MB: se abre en Gmail. El índice único es
 * la idempotencia de la subida.
 */
export const correoAdjuntos = pgTable(
  'correo_adjuntos',
  {
    id: text('id').primaryKey(),
    mensajeId: text('mensaje_id')
      .notNull()
      .references(() => correoMensajes.id),
    gmailAdjuntoId: text('gmail_adjunto_id').notNull(),
    nombre: text('nombre').notNull(),
    mime: text('mime').notNull(),
    bytes: bigint('bytes', { mode: 'number' }),
    mediaId: text('media_id').references(() => media.id),
    estado: estadoLecturaDrive('estado').notNull().default('pendiente'),
    motivo: text('motivo'),
    intentos: integer('intentos').notNull().default(0),
    leyendoDesde: timestamp('leyendo_desde', { withTimezone: true, mode: 'date' }),
    texto: text('texto'),
    tokensEntrada: integer('tokens_entrada').notNull().default(0),
    tokensSalida: integer('tokens_salida').notNull().default(0),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_correo_adjunto').on(t.mensajeId, t.gmailAdjuntoId),
    index('ix_correo_adjunto_estado').on(t.estado),
    check('ck_correo_adjunto_intentos', sql`${t.intentos} >= 0`),
    check('ck_correo_adjunto_tokens', sql`${t.tokensEntrada} >= 0 and ${t.tokensSalida} >= 0`),
  ],
);

/** Una fuente citada por un borrador (RF-24, RF-25): la consulta, el documento, el correo o el adjunto. */
export interface FuenteDelBorrador {
  tipo: 'consulta' | 'drive' | 'mensaje' | 'adjunto';
  etiqueta: string;
  /** La ruta del panel que abre la fuente, si tiene. */
  ruta: string | null;
  mediaId?: string | null;
}

/**
 * Un borrador de respuesta (RF-22 a RF-32). `texto_propuesto` es el de la IA y no cambia;
 * `texto`, el que corrigió una persona (RF-37, RF-38). Un borrador reemplazado por otro, o
 * descartado, se queda con su estado (RF-60, RF-65): nunca se borra. `redactando_desde` marca el
 * que un pulso tomó; nulo con estado `redactando`, el que espera turno (un pedido manual, RF-21).
 */
export const correoBorradores = pgTable(
  'correo_borradores',
  {
    id: text('id').primaryKey(),
    hiloId: text('hilo_id')
      .notNull()
      .references(() => correoHilos.id),
    respondeA: text('responde_a')
      .notNull()
      .references(() => correoMensajes.id),
    estado: estadoBorradorCorreo('estado').notNull().default('redactando'),
    textoPropuesto: text('texto_propuesto'),
    texto: text('texto'),
    fuentes: jsonb('fuentes').$type<FuenteDelBorrador[]>().notNull().default([]),
    faltantes: jsonb('faltantes').$type<string[]>().notNull().default([]),
    advertencias: jsonb('advertencias').$type<string[]>().notNull().default([]),
    /** Por qué no se pudo redactar (RF-31). */
    motivo: text('motivo'),
    intentos: integer('intentos').notNull().default(0),
    redactandoDesde: timestamp('redactando_desde', { withTimezone: true, mode: 'date' }),
    pedidoPor: text('pedido_por').references(() => usuarios.id),
    corregidoPor: text('corregido_por').references(() => usuarios.id),
    corregidoEn: timestamp('corregido_en', { withTimezone: true, mode: 'date' }),
    descartadoPor: text('descartado_por').references(() => usuarios.id),
    descartadoEn: timestamp('descartado_en', { withTimezone: true, mode: 'date' }),
    motivoDescarte: text('motivo_descarte'),
    tokensEntrada: integer('tokens_entrada').notNull().default(0),
    tokensSalida: integer('tokens_salida').notNull().default(0),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    index('ix_correo_borrador_hilo').on(t.hiloId),
    index('ix_correo_borrador_estado').on(t.estado),
    check('ck_correo_borrador_intentos', sql`${t.intentos} >= 0`),
    check('ck_correo_borrador_tokens', sql`${t.tokensEntrada} >= 0 and ${t.tokensSalida} >= 0`),
    // RF-40: un descarte siempre trae su motivo escrito.
    check(
      'ck_correo_borrador_descarte',
      sql`(${t.estado} <> 'descartado') or (${t.motivoDescarte} is not null and length(trim(${t.motivoDescarte})) > 0)`,
    ),
  ],
);

/**
 * La respuesta aprobada, tal cual sale (RF-50). **Una por borrador**: el índice único hace
 * imposible la segunda respuesta aunque dos personas aprueben a la vez (RF-41), sin la
 * transacción que Neon por HTTP no tiene. Una fila `enviado` no se vuelve a tocar (RF-51):
 * toda sentencia que la cambia lleva `where estado <> 'enviado'`.
 */
export const correoEnvios = pgTable(
  'correo_envios',
  {
    id: text('id').primaryKey(),
    borradorId: text('borrador_id')
      .notNull()
      .references(() => correoBorradores.id),
    texto: text('texto').notNull(),
    para: text('para').array().notNull(),
    copia: text('copia').array().notNull().default(sql`'{}'::text[]`),
    /** Los archivos que se adjuntan, como ids de `media` (RF-48). */
    adjuntos: text('adjuntos').array().notNull().default(sql`'{}'::text[]`),
    aprobadoPor: text('aprobado_por')
      .notNull()
      .references(() => usuarios.id),
    aprobadoEn: timestamp('aprobado_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
    estado: estadoEnvioCorreo('estado').notNull().default('por_enviar'),
    /** Por qué no se envió (RF-52). */
    motivo: text('motivo'),
    enviandoDesde: timestamp('enviando_desde', { withTimezone: true, mode: 'date' }),
    gmailId: text('gmail_id'),
    enviadoEn: timestamp('enviado_en', { withTimezone: true, mode: 'date' }),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex('ux_correo_envio_borrador').on(t.borradorId),
    index('ix_correo_envio_estado').on(t.estado),
    check('ck_correo_envio_para', sql`cardinality(${t.para}) > 0`),
    check('ck_correo_envio_enviado', sql`(${t.estado} <> 'enviado') or (${t.gmailId} is not null and ${t.enviadoEn} is not null)`),
  ],
);

/* ------------------------------------------------------------------------ */
/* Identidad (solo del servidor)                                             */
/* ------------------------------------------------------------------------ */

/**
 * Estas cinco tablas quedan creadas y vacías: las llena el entregable del
 * ingreso. Van aquí, y no en una migración posterior, porque para entonces la
 * base ya tendrá los datos reales de OCC dentro.
 *
 * Una sola identidad para las dos superficies: la misma persona es una fila de
 * `usuarios` con contraseña en la web y PIN en el celular. El PIN nunca sale del
 * teléfono; aquí no hay ni una columna donde pudiera caber.
 */

export const credencialesWeb = pgTable('credenciales_web', {
  usuarioId: text('usuario_id')
    .primaryKey()
    .references(() => usuarios.id),
  /** `pbkdf2$sha256$<iteraciones>$<salt>$<dk>`, auto-descriptivo para poder rotar parámetros. */
  hash: text('hash').notNull(),
  /**
   * La contraseña es temporal y hay que cambiarla al entrar.
   *
   * Por defecto `true` porque casi toda credencial nace de un administrador
   * generando una temporal que le dicta a otra persona. La excepción es la que
   * crea `scripts/crear-admin.ts`, donde quien la teclea es su propio dueño.
   */
  debeCambiar: boolean('debe_cambiar').notNull().default(true),
  /** Vacío significa que esa persona nunca ha entrado al panel. */
  ultimoIngresoEn: timestamp('ultimo_ingreso_en', { withTimezone: true, mode: 'date' }),
  actualizadoEn: actualizadoEn(),
});

/**
 * Quién generó cada contraseña temporal, para quién y cuándo (spec 041, RF-78).
 *
 * Desde la 041 también las generan los directores, y quien genera una la conoce hasta que la
 * persona la cambia al entrar. Esta constancia es lo que permite responder quién pudo entrar con
 * esa cuenta. Una fila por cada vez, y no una columna en `credenciales_web`: una columna se
 * pisaría con la siguiente. La contraseña no se guarda aquí, ni temporal ni su hash.
 */
export const clavesGeneradas = pgTable(
  'claves_generadas',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    generadaPor: text('generada_por')
      .notNull()
      .references(() => usuarios.id),
    generadaEn: timestamp('generada_en', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('ix_claves_generadas_usuario').on(t.usuarioId, t.generadaEn)],
);

export const codigosActivacion = pgTable(
  'codigos_activacion',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    tipo: tipoCodigo('tipo').notNull().default('activacion'),
    /** El código no se guarda en claro: si se filtra la tabla, no sirve de nada. */
    hash: text('hash').notNull(),
    /**
     * El de respaldo no caduca —tiene que servir el día que haga falta— así que
     * lleva una fecha muy lejana en vez de un nulo: una sola forma de comprobar
     * la vigencia, sin ramas.
     */
    expiraEn: timestamp('expira_en', { withTimezone: true, mode: 'date' }).notNull(),
    usadoEn: timestamp('usado_en', { withTimezone: true, mode: 'date' }),
    intentos: integer('intentos').notNull().default(0),
    creadoEn: creadoEn(),
  },
  (t) => [index('ix_codigos_usuario').on(t.usuarioId, t.tipo, t.usadoEn)],
);

export const dispositivos = pgTable(
  'dispositivos',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    /** El identificador del equipo que ya calcula `idDelDispositivo()` en el móvil. */
    identificadorEquipo: text('identificador_equipo').notNull(),
    etiqueta: text('etiqueta'),
    /**
     * SHA-256 del refresh token. El original solo existe en el teléfono.
     *
     * El access token es un JWT corto que no toca la base; este es el que
     * permite renovarlo, vive meses, y por eso se guarda hasheado igual que la
     * cookie del panel.
     */
    hashRefresh: text('hash_refresh'),
    /**
     * SHA-256 del refresh token que se acaba de reemplazar (spec 062, D1).
     *
     * Si la señal se corta mientras el teléfono renueva, la respuesta se pierde
     * y él se queda con el anterior. Por eso sigue sirviendo hasta que el equipo
     * use el nuevo, y en ese momento vuelve a quedar nulo.
     */
    hashRefreshAnterior: text('hash_refresh_anterior'),
    altaEn: creadoEn(),
    ultimaVistaEn: timestamp('ultima_vista_en', { withTimezone: true, mode: 'date' }),
    revocadoEn: timestamp('revocado_en', { withTimezone: true, mode: 'date' }),
    /** Quién dio de baja el equipo. Nulo en las bajas anteriores a la spec 062. */
    revocadoPor: text('revocado_por').references(() => usuarios.id),
  },
  (t) => [index('ix_dispositivos_usuario').on(t.usuarioId, t.revocadoEn)],
);

export const sesionesWeb = pgTable(
  'sesiones_web',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    /** SHA-256 de la cookie. Son 32 bytes aleatorios: ya tienen entropía completa. */
    hashCookie: text('hash_cookie').notNull(),
    creadoEn: creadoEn(),
    expiraEn: timestamp('expira_en', { withTimezone: true, mode: 'date' }).notNull(),
    /** Cada petición lo adelanta: es lo que hace deslizante la ventana de 12 h. */
    ultimoUsoEn: timestamp('ultimo_uso_en', { withTimezone: true, mode: 'date' }),
    revocadoEn: timestamp('revocado_en', { withTimezone: true, mode: 'date' }),
  },
  (t) => [uniqueIndex('ux_sesiones_hash').on(t.hashCookie)],
);

/**
 * Intentos fallidos, para que la escalera de espera de `@/features/auth/escalera`
 * —que ya es pura y estaba escrita pensando en esto— tenga dónde persistir.
 * La política no se duplica aquí: esta tabla solo cuenta.
 */
export const intentosAcceso = pgTable(
  'intentos_acceso',
  {
    id: text('id').primaryKey(),
    /** Nombre de usuario tal como se tecleó, aunque no exista. */
    identidad: text('identidad').notNull(),
    superficie: text('superficie').notNull(),
    exito: boolean('exito').notNull(),
    ocurridoEn: timestamp('ocurrido_en', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [index('ix_intentos_identidad').on(t.identidad, t.ocurridoEn)],
);

export const esquemaServidor = {
  obras,
  usuarios,
  tiposVehiculo,
  vehiculos,
  asignaciones,
  plantillas,
  preoperacionales,
  bitacoras,
  media,
  operacionesIdempotentes,
  credencialesWeb,
  codigosActivacion,
  dispositivos,
  sesionesWeb,
  intentosAcceso,
};
