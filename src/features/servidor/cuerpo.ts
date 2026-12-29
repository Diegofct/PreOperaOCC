/**
 * Leer lo que llega en una petición, **sin pasarse de un máximo** (spec 062, RF-52 a RF-55).
 *
 * `peticion.json()` y `peticion.arrayBuffer()` cargan el envío entero antes de que nadie pueda
 * mirar cuánto pesa. Un envío enorme agotaba así la memoria del servidor, que se comparte con
 * LicitApp, y no hacía falta ni haber iniciado sesión. Aquí se cuenta mientras se lee.
 *
 * ── El tamaño declarado sirve para rechazar, nunca para aceptar ──
 *
 * `Content-Length` puede faltar o mentir. Si dice que se pasa, se rechaza sin leer; si dice que
 * cabe, se cuentan los bytes igual.
 *
 * ── Al pasarse no se cancela la lectura: se descarta lo que falta ──
 *
 * Cancelar parece lo natural, pero en Node cierra la conexión antes de que salga la respuesta, y
 * quien subió el archivo vería «no se pudo contactar al servidor» en vez de cuál es el máximo
 * (RF-56). Se responde enseguida, y el resto se lee por detrás y se suelta trozo a trozo, sin
 * guardarlo. Node corta por su cuenta el envío que no termine en cinco minutos.
 */

const MB = 1024 * 1024;

/** El de un envío sin archivo (RF-54, D9). El dato más grande guardado en producción ocupa 35 KB. */
export const MAXIMO_SIN_ARCHIVO = 5 * MB;

/**
 * El de la lista de archivos del SharePoint de una obra (spec 059, RF-56, D14), la única excepción a
 * los 5 MB. La de Cartagena, con 10.648 archivos, pesa más de 6 MB, y con el máximo general se
 * rechazó en cada vuelta desde que se desplegó la 062. Los 20.000 archivos que admite el contrato
 * pesan unos 13 MB a ese tamaño por archivo.
 */
export const MAXIMO_DEL_INVENTARIO = 20 * MB;

/** Cómo dice una ruta que el envío es muy grande, cuando ya tenía su propia forma de decirlo. */
export interface RechazoPorTamano {
  estado: number;
  mensaje: string;
}

/** El envío pasó de su máximo. `responder` lo convierte en un 413, o en lo que diga la ruta. */
export class CuerpoMuyGrande extends Error {
  readonly maximo: number;
  readonly estado: number;

  constructor(maximo: number, rechazo?: RechazoPorTamano | null) {
    const enMb = (maximo / MB).toFixed(1).replace('.0', '').replace('.', ',');
    super(rechazo?.mensaje ?? `Lo que envió pesa demasiado: el máximo es ${enMb} MB.`);
    this.name = 'CuerpoMuyGrande';
    this.maximo = maximo;
    this.estado = rechazo?.estado ?? 413;
  }
}

type Lector = ReadableStreamDefaultReader<Uint8Array>;

async function descartar(lector: Lector): Promise<void> {
  try {
    while (!(await lector.read()).done);
  } catch {
    // Quien enviaba cortó. Ya se le respondió: no hay nada que hacer.
  }
}

/**
 * Recibe y suelta lo que la ruta no leyó, para poder contestar sin cortar la conexión.
 *
 * Una ruta que responde antes de leer —el acceso venció, la foto ya estaba arriba— deja el envío a
 * medias, y el celular reutiliza esa conexión para lo siguiente: la renovación o la próxima foto
 * fallaban como si se hubiera caído la señal. No guarda nada; si ya se leyó, no hace nada.
 */
export async function soltarLoNoLeido(peticion: Request): Promise<void> {
  if (!peticion.body || peticion.body.locked) return;
  await descartar(peticion.body.getReader() as Lector);
}

/**
 * Los bytes del envío. Lanza `CuerpoMuyGrande` en cuanto pasa de `maximo`.
 *
 * `rechazo` es para las rutas cuya respuesta ya la entiende alguien: la app instalada trata un 422
 * como definitivo y un 413 como pasajero, y con el otro número reintentaría para siempre.
 */
export async function bytesDelCuerpo(
  peticion: Request,
  maximo: number,
  rechazo?: RechazoPorTamano | null,
): Promise<Uint8Array<ArrayBuffer>> {
  const lector = peticion.body?.getReader() as Lector | undefined;
  if (!lector) return new Uint8Array(0);

  const rechazar = (): never => {
    void descartar(lector);
    throw new CuerpoMuyGrande(maximo, rechazo);
  };

  if (Number(peticion.headers.get('content-length')) > maximo) rechazar();

  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximo) rechazar();
    trozos.push(value);
  }

  const contenido = new Uint8Array(total);
  let desde = 0;
  for (const trozo of trozos) {
    contenido.set(trozo, desde);
    desde += trozo.byteLength;
  }
  return contenido;
}

/** El texto de un envío sin archivo, con su máximo de 5 MB si la ruta no pide otro. */
export async function textoDelCuerpo(peticion: Request, maximo = MAXIMO_SIN_ARCHIVO): Promise<string> {
  return new TextDecoder().decode(await bytesDelCuerpo(peticion, maximo));
}

/**
 * El JSON de un envío, o `undefined` si viene vacío o mal escrito, para las rutas donde el cuerpo es
 * opcional o el aviso es propio. Las demás usan `cuerpoJson`. Uno muy grande sí lanza: tomarlo por
 * vacío haría la acción sin lo que la persona escribió.
 */
export async function jsonDelCuerpo(peticion: Request, maximo = MAXIMO_SIN_ARCHIVO): Promise<unknown> {
  const texto = await textoDelCuerpo(peticion, maximo);
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}

/** Un archivo dentro de un formulario. */
export interface ArchivoDelFormulario {
  name: string;
  type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * Lo que se usa de un formulario. Con los tipos de React Native, `FormData` es el del celular; en el
 * servidor es el de la web.
 */
export interface FormularioRecibido {
  get(nombre: string): string | ArchivoDelFormulario | null;
  getAll(nombre: string): (string | ArchivoDelFormulario)[];
}

/** El formulario de un envío, o `null` si no lo es. `maximo` cuenta el envío entero, no cada archivo. */
export async function formularioDelCuerpo(
  peticion: Request,
  maximo: number,
  rechazo?: RechazoPorTamano | null,
): Promise<FormularioRecibido | null> {
  const contenido = await bytesDelCuerpo(peticion, maximo, rechazo);
  const tipo = peticion.headers.get('content-type') ?? '';
  // Los bytes ya están contados: `Response` solo se usa para separar las partes.
  return new Response(contenido, { headers: { 'content-type': tipo } })
    .formData()
    .then((formulario) => formulario as unknown as FormularioRecibido, () => null);
}
