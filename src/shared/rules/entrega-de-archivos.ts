/**
 * Qué archivo se abre en el navegador y cuál se descarga (spec 062, D3, RF-40 a RF-43). Puro.
 *
 * El tipo de un archivo lo declara quien lo manda: un correo, un mensaje de WhatsApp, el Drive. Si
 * el panel lo repite tal cual, un archivo que diga ser una página web se abre **como página del
 * panel**, con la sesión de quien le dio clic. Por eso lo que se muestra es una lista cerrada, y
 * lo que no está en ella se descarga: un tipo nuevo o mal escrito cae del lado seguro.
 *
 * ── Lo que no está, a propósito ──
 *
 * - **SVG**: es una imagen, pero puede llevar código (RF-42).
 * - **HEIC y TIFF**: el navegador no los dibuja; mostrarlos sería una pestaña en blanco.
 * - **Texto, CSV y Office**: se descargan (D3).
 *
 * ── El tipo que sale es el nuestro, no el declarado ──
 *
 * Lo que se muestra sale con el nombre normal de su formato y sin parámetros. Lo que se descarga
 * sale como `application/octet-stream`, que no le dice al navegador nada que pueda interpretar; la
 * extensión la pone el nombre del archivo.
 *
 * Esta regla mira solo el tipo declarado, no los bytes. Un archivo que miente —dice PDF y es HTML—
 * se trata como PDF y se ve dañado, pero no se ejecuta: de eso se encarga `nosniff` (RF-44).
 */

export interface EntregaDeArchivo {
  modo: 'mostrar' | 'descargar';
  /** El `Content-Type` con que sale. */
  tipo: string;
}

const DESCARGA: EntregaDeArchivo = { modo: 'descargar', tipo: 'application/octet-stream' };

/** Cada tipo que se muestra, con los otros nombres que recibe el mismo formato. */
const SE_MUESTRAN: Record<string, readonly string[]> = {
  'application/pdf': ['application/x-pdf'],
  'image/jpeg': ['image/jpg', 'image/pjpeg'],
  'image/png': ['image/x-png'],
  'image/webp': [],
  'image/gif': [],
  'image/bmp': ['image/x-ms-bmp', 'image/x-bmp'],
  'image/avif': [],
  'audio/ogg': ['audio/opus', 'application/ogg'],
  'audio/mpeg': ['audio/mp3', 'audio/x-mp3'],
  'audio/mp4': ['audio/m4a', 'audio/x-m4a'],
  'audio/aac': ['audio/x-aac'],
  'audio/wav': ['audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
  'audio/webm': [],
  'video/mp4': ['video/x-m4v'],
  'video/webm': [],
  'video/quicktime': [],
};

/** Un `Map` y no el objeto: `objeto['constructor']` existe, y el tipo lo escribe un extraño. */
const TIPO_NORMAL = new Map(
  Object.entries(SE_MUESTRAN).flatMap(([tipo, otros]) => [tipo, ...otros].map((nombre) => [nombre, tipo] as const)),
);

/**
 * Con qué nombre se guarda (RF-47): el original, y nada más se le agrega la extensión si no la trae.
 *
 * Hace falta porque lo que se descarga sale sin decir su tipo: antes el navegador deducía el
 * `.xlsx` del tipo, y un documento de WhatsApp, que llega sin nombre, quedaría sin extensión y
 * Windows no sabría con qué abrirlo. El «.2» de «Informe v1.2» no es una extensión: empieza por letra.
 */
export function nombreParaGuardar(original: string | null, id: string, extension: string | null): string {
  const nombre = original?.trim() || `archivo-${id.slice(-12)}`;
  if (!extension || /\.[a-z][a-z0-9]{0,4}$/i.test(nombre)) return nombre;
  return `${nombre}.${extension}`;
}

export function entregaDelArchivo(tipoDeclarado: string | null | undefined): EntregaDeArchivo {
  // Lo que sigue al punto y coma son parámetros: `audio/ogg; codecs=opus`.
  const nombre = (tipoDeclarado ?? '').split(';')[0].trim().toLowerCase();
  const tipo = TIPO_NORMAL.get(nombre);
  return tipo ? { modo: 'mostrar', tipo } : DESCARGA;
}
