/**
 * Cómo responde el servidor, decidido una vez.
 *
 * Sin esto, cada endpoint inventa su propia forma de error y el panel acaba con
 * un `catch` distinto por pantalla. Aquí el contrato es uno solo: todo error
 * lleva `{ error: string }` con un mensaje que se le puede mostrar tal cual a
 * una persona, y los de validación añaden `campos` para poder señalar el campo
 * exacto del formulario.
 *
 * **Los errores inesperados no cuentan lo que pasó.** Se registran completos en
 * el log del servidor y hacia afuera dicen una frase genérica: el detalle de un
 * fallo de base de datos describe la estructura de la base a quien esté mirando.
 */
import { ZodError } from 'zod';

import { CODIGO_CUENTA_INACTIVA } from '@/shared/rules/acceso-del-celular';

import { ErrorDeConfiguracion } from './configuracion';
import { CuerpoMuyGrande, jsonDelCuerpo } from './cuerpo';

export interface ErrorConCampos {
  error: string;
  campos?: Record<string, string>;
  /**
   * El motivo, para quien tiene que decidir por él y no solo mostrarlo (spec 062).
   * El número no alcanza: un 403 es una cuenta inactiva y también la foto de una
   * máquina ajena, y el celular responde distinto a cada uno.
   */
  codigo?: CodigoDeError;
}

export type CodigoDeError = typeof CODIGO_CUENTA_INACTIVA;

/** `cabeceras` existe para la cookie de sesión, que es lo único que las usa. */
export function ok<T>(datos: T, estado = 200, cabeceras?: Record<string, string>): Response {
  return Response.json(datos, { status: estado, headers: cabeceras });
}

export function errorDePeticion(mensaje: string, estado = 400, codigo?: CodigoDeError): Response {
  return Response.json(
    { error: mensaje, ...(codigo ? { codigo } : {}) } satisfies ErrorConCampos,
    { status: estado },
  );
}

/** La persona no puede entrar: lo arregla su supervisor, no un código de activación. */
export function cuentaInactiva(): Response {
  return errorDePeticion(
    'Su cuenta está inactiva. Comuníquese con su supervisor.',
    403,
    CODIGO_CUENTA_INACTIVA,
  );
}

export function noEncontrado(que: string): Response {
  return errorDePeticion(`No existe ${que}.`, 404);
}

/** Traduce el fallo de Zod a algo que el formulario pueda pintar campo por campo. */
export function errorDeValidacion(fallo: ZodError): Response {
  const campos: Record<string, string> = {};
  for (const problema of fallo.issues) {
    const campo = problema.path.join('.') || '_';
    campos[campo] ??= problema.message;
  }
  const primero = Object.values(campos)[0] ?? 'Los datos enviados no son válidos.';
  return Response.json({ error: primero, campos } satisfies ErrorConCampos, { status: 400 });
}

/**
 * Envuelve el cuerpo de un endpoint.
 *
 * Un `throw` sin capturar dentro de una ruta `+api.ts` se convierte en una
 * respuesta vacía sin tipo, que en el navegador aparece como "error de red" y
 * manda a buscar el problema donde no está. Con esto siempre sale JSON.
 */
export async function responder(cuerpo: () => Promise<Response>): Promise<Response> {
  try {
    return await cuerpo();
  } catch (fallo) {
    if (fallo instanceof ZodError) return errorDeValidacion(fallo);

    // La petición venía mal, no el servidor: es un 400 con su motivo. Antes salía
    // como 500 y llenaba el registro de falsos fallos (defecto corregido el 2026-10-06).
    if (fallo instanceof CuerpoNoJson) return errorDePeticion(fallo.message);

    // Pasó del máximo y se dejó de leer: el mensaje dice cuál es (spec 062, RF-56).
    if (fallo instanceof CuerpoMuyGrande) return errorDePeticion(fallo.message, fallo.estado);

    // Un choque de dos escrituras simultáneas que el reintento no resolvió
    // (spec 009, RF-16). Es un choque de datos, no un fallo: se dice qué hacer.
    if (esChoqueDeSerializacion(fallo)) {
      return errorDePeticion(MENSAJE_DE_CHOQUE, 409);
    }

    if (esViolacionDeUnicidad(fallo)) {
      const { mensaje, campo } = duplicadoDe(detallePostgres(fallo)?.constraint);
      return Response.json(
        { error: mensaje, ...(campo ? { campos: { [campo]: mensaje } } : {}) } satisfies ErrorConCampos,
        { status: 409 },
      );
    }

    // Los dos errores cuyo detalle sí sale hacia afuera, porque los dos dicen
    // qué falta hacer y esconderlos solo consigue que se busque el problema en
    // otra parte.
    if (fallo instanceof ErrorDeConfiguracion) {
      return errorDePeticion(fallo.message, 503);
    }

    if (esTablaInexistente(fallo)) {
      return errorDePeticion(
        'La base de datos está conectada pero todavía no tiene las tablas. ' +
          'Créalas con: npm run db:migrar:servidor y luego npm run db:sembrar:servidor',
        503,
      );
    }

    console.error('[api] error no controlado:', fallo);
    return errorDePeticion('Algo falló en el servidor. Vuelve a intentarlo.', 500);
  }
}

/**
 * Postgres 40001: una transacción serializable chocó con otra que leía y
 * escribía lo mismo, y Postgres la abortó sin guardar nada.
 */
export function esChoqueDeSerializacion(fallo: unknown): boolean {
  return codigoPostgres(fallo) === '40001';
}

export const MENSAJE_DE_CHOQUE =
  'Otro movimiento de este material se registró al mismo tiempo. Revise el stock y vuelva a ' +
  'intentarlo.';

/**
 * Ejecuta la operación y, si choca con otra simultánea, **la repite una vez**.
 *
 * Postgres abortó la operación sin guardar nada, y la otra ya terminó. Al
 * repetirla se lee el estado nuevo, así que lo normal es que el reintento dé la
 * respuesta de verdad: se guarda, o se rechaza con el stock real (009/RF-15). Se
 * rechaza la que llegó después, que es lo que pide RF-16.
 *
 * Una sola vez y no en bucle: si vuelve a chocar hay mucha actividad sobre el
 * mismo material, y quien registra tiene que mirar el stock antes de insistir.
 * El segundo choque sube hasta `responder`, que lo convierte en un 409 con
 * `MENSAJE_DE_CHOQUE`. Cualquier otro fallo sale tal cual, sin reintentar.
 */
export async function conReintentoSiChoca<T>(operacion: () => Promise<T>): Promise<T> {
  try {
    return await operacion();
  } catch (fallo) {
    if (!esChoqueDeSerializacion(fallo)) throw fallo;
    return operacion();
  }
}

/** Postgres 23505: índice único violado. Es un choque de datos, no un fallo. */
function esViolacionDeUnicidad(fallo: unknown): boolean {
  return codigoPostgres(fallo) === '23505';
}

/**
 * El índice único que violó la sentencia, o `null` si el fallo es otro. Para la ruta que quiere
 * responder algo más que el mensaje: la requisición de OCC del mismo viernes devuelve la que ya
 * estaba abierta (spec 047, RF-8, RF-82).
 */
export function indiceUnicoViolado(fallo: unknown): string | null {
  return esViolacionDeUnicidad(fallo) ? (detallePostgres(fallo)?.constraint ?? null) : null;
}

/**
 * Postgres 42P01: la tabla no existe.
 *
 * Es lo que responde una base recién creada a la que todavía no se le aplicaron
 * las migraciones, y sin este caso aparte se presenta como un fallo interno
 * genérico — que manda a revisar la cadena de conexión, que es justo lo único
 * que sí estaba bien.
 */
function esTablaInexistente(fallo: unknown): boolean {
  return codigoPostgres(fallo) === '42P01';
}

/**
 * Qué índice único se violó: el mensaje y **el campo del formulario** culpable.
 *
 * El campo va con el nombre del contrato del panel (`codigo`, `usuario`,
 * `placa`), no con el del índice, para que la pantalla pinte el mensaje
 * debajo de ese campo sin traducir nada (spec 007, RF-18). Hasta el 2026-09-15
 * solo devolvía el mensaje, y un código repetido se leía arriba de la página,
 * lejos del campo que había que corregir.
 *
 * Un índice que no está aquí no inventa campo: el mensaje sale arriba.
 */
export function duplicadoDe(indice: string | undefined): { mensaje: string; campo?: string } {
  switch (indice) {
    case 'ux_corte_dueno_fecha':
      // Spec 033, RF-36. La ruta lo mira antes para nombrar la fecha; esto es el respaldo
      // si dos registran el mismo día a la vez.
      return { mensaje: 'Ya hay un corte vigente con esa fecha; anúlalo para registrar otro.', campo: 'fechaCorte' };
    case 'ux_planificacion_lectura_en_curso':
      // Spec 043, RF-117; spec 045, RF-29. Antes de reservar se vencen las pasadas de tiempo: si
      // choca, es que en esa misma obra hay ahora mismo un Excel leyéndose o una propuesta de la IA.
      return {
        mensaje:
          'Ya hay una planificación preparándose en esta obra (un Excel que se está leyendo o una propuesta de la IA). Espere a que termine y vuelva a intentarlo.',
      };
    case 'ux_plan_semanal_lectura_en_curso':
      // Spec 044, RF-101. `abrirLectura` vence antes las pasadas de tiempo: si choca, es que otra
      // propuesta o lectura de esa misma obra y semana sigue viva.
      return { mensaje: 'Ya se está armando el plan de esa semana en esta obra. Espere a que termine y vuelva a intentarlo.' };
    case 'ux_plan_semanal_vigente':
      // Spec 044, RF-51. `aprobarPlan` lo mira antes; esto es el respaldo si dos aprueban a la vez.
      return { mensaje: 'Esa semana ya tiene un plan aprobado. Anúlelo antes de aprobar otro.' };
    case 'ux_requisicion_occ_viernes_abierta':
      // Spec 047, RF-8, RF-82. La ruta lo ataja antes con la que ya estaba abierta; esto es el respaldo.
      return { mensaje: 'Ya hay una requisición de pagos abierta para ese viernes.', campo: 'viernes' };
    case 'ux_obras_codigo':
      return { mensaje: 'Ya existe una obra con ese código.', campo: 'codigo' };
    case 'ux_usuarios_usuario':
      return { mensaje: 'Ese nombre de usuario ya está en uso.', campo: 'usuario' };
    case 'ux_vehiculos_codigo':
      // Spec 032: el código interno es la placa normalizada (RF-10). Las rutas de
      // vehículos lo miran antes para nombrar la placa; esto es el respaldo.
      return { mensaje: 'Ya hay un vehículo con esa placa.', campo: 'placa' };
    case 'ux_almacen_material_nombre':
      // Spec 009, RF-3. El índice compara el nombre sin tildes ni mayúsculas.
      return {
        mensaje: 'Ya hay un material con ese nombre en el almacén de esta obra.',
        campo: 'nombre',
      };
    case 'ux_cantera_sitio_nombre':
      // Spec 010, RF-3. Mismo criterio: sin tildes ni mayúsculas.
      return { mensaje: 'Ya hay un sitio con ese nombre en esta obra.', campo: 'nombre' };
    case 'ux_cantera_material_nombre':
      return {
        mensaje: 'Ya hay un material de cantera con ese nombre en esta obra.',
        campo: 'nombre',
      };
    case 'ux_ensayo_granulometria_informe':
      // Spec 018, RF-40. El índice compara sin mayúsculas ni espacios, y solo entre
      // ensayos vigentes: uno anulado o descartado deja libre su número (RF-41).
      return {
        mensaje: 'Ya hay un ensayo vigente con ese número de informe en esta obra.',
        campo: 'numeroInforme',
      };
    default:
      return { mensaje: 'Ya existe un registro con esos datos.' };
  }
}

/**
 * El error de Postgres, buscándolo también dentro de `cause`.
 *
 * Drizzle no propaga el error del driver: lo envuelve en un `DrizzleQueryError`
 * cuyo `message` es "Failed query: …" y que **no** lleva `code` propio. El error
 * real de Neon —con su código SQLSTATE y el nombre del índice— queda un nivel
 * más abajo. Mirar solo el nivel de arriba hace que todo choque de datos se
 * presente como un fallo interno, que es exactamente lo que pasaba.
 */
function detallePostgres(fallo: unknown): { code?: string; constraint?: string } | null {
  let actual: unknown = fallo;

  // Tope de saltos: una cadena de causas cíclica colgaría la respuesta.
  for (let salto = 0; salto < 5 && typeof actual === 'object' && actual !== null; salto += 1) {
    const posible = actual as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof posible.code === 'string') {
      return {
        code: posible.code,
        constraint: typeof posible.constraint === 'string' ? posible.constraint : undefined,
      };
    }
    actual = posible.cause;
  }

  return null;
}

/** El código de error de Postgres del fallo (`23505`, `22012`…), o `null` si no viene de la base. */
export function codigoPostgres(fallo: unknown): string | null {
  return detallePostgres(fallo)?.code ?? null;
}

/**
 * El cuerpo de la petición no se pudo leer como JSON. Una clase propia, y no un
 * `SyntaxError` cualquiera, para que `responder` lo distinga de un fallo de código
 * —que también puede ser un `SyntaxError`— y responda 400 en vez de 500.
 */
export class CuerpoNoJson extends Error {
  constructor() {
    super('El cuerpo de la petición no es JSON válido.');
    this.name = 'CuerpoNoJson';
  }
}

/**
 * Lee y valida el cuerpo JSON de la petición. Lanza `CuerpoNoJson` si no es JSON
 * y `ZodError` si no cuadra; `responder` convierte los dos en un 400.
 *
 * Lee como máximo `MAXIMO_SIN_ARCHIVO` (en `cuerpo.ts`), salvo que la ruta pida otro `maximo`; al pasarse lanza `CuerpoMuyGrande`, que sale como 413
 * (spec 062, RF-54). Vale también antes de iniciar sesión, que es donde más importa (RF-55).
 */
export async function cuerpoJson<T>(
  peticion: Request,
  esquema: { parse: (dato: unknown) => T },
  maximo?: number,
): Promise<T> {
  const crudo = await jsonDelCuerpo(peticion, maximo);
  if (crudo === undefined) throw new CuerpoNoJson();
  return esquema.parse(crudo);
}
