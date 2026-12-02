/**
 * El correo de la obra (spec 053). Reglas puras: sin I/O, como todo `shared/rules`.
 *
 * Aquí se decide lo que la entrada de n8n, el pulso que redacta y la bandeja del panel
 * tienen que entender igual:
 *
 * - **Historial es lo anterior a la conexión, sin incluirla** (RF-8, RF-9). El buzón anota
 *   `conectado_desde` con su primera entrega; un correo de ese mismo instante ya llegó con
 *   el buzón conectado, y lleva borrador.
 * - **Las direcciones se comparan solas, en minúsculas.** Gmail manda «Nombre <correo>» y
 *   el nombre cambia según quién escriba («Interventoría», «Oficios Lote 4»); la dirección
 *   no. Comparar el texto entero haría que la lista fija fallara por una tilde en el nombre.
 * - **Un dominio en la lista fija es ese dominio exacto, no sus subdominios.** `@antioquia.gov.co`
 *   no abre `@vias.antioquia.gov.co`: quien mantiene la lista escribe lo que quiere que
 *   pase, y un subdominio es otra oficina que se agrega aparte si hace falta. Lo contrario
 *   sería más cómodo y menos predecible.
 * - **La respuesta se propone al remitente, con las mismas copias** (D5, RF-46). Lo que iba
 *   en «para» sin ser el buzón (otra persona a la que también le escribieron) pasa a copia:
 *   la respuesta es para quien escribió, y los demás la reciben como la recibieron.
 */
import { cargoPorId } from '../catalogos/cargos';

import type { ModuloDeObraConsultable } from './asistente';
import { alcanza, ETIQUETA_ROL, type Rol } from './permisos';
import { normalizar } from './texto';

/** Lo que admite Gmail por correo: lo que pasa de esto no se copia y se abre en Gmail. */
export const TAMANO_MAXIMO_DE_ADJUNTO = 25 * 1024 * 1024;

/**
 * Si un adjunto pasa del tope (RF-2). Justo 25 MB todavía se copia. Sin un número útil (una
 * cabecera `content-length` ausente o mal escrita) no se decide: decide el cuerpo leído.
 */
export function pasaDelTopeDeAdjunto(bytes: number | null): boolean {
  return bytes !== null && Number.isFinite(bytes) && bytes > TAMANO_MAXIMO_DE_ADJUNTO;
}

/**
 * RF-28, RF-59, D4: lo que el redactor puede consultar para escribir un borrador, siempre de la
 * obra del buzón. Es la lista de la entrevista menos lo que nunca se le dice a alguien de fuera:
 * el contrato y su presupuesto (valores y precios) y las personas. Y nada de las empresas
 * (solicitudes, compras, pagos, cortes, Recursos Humanos), que el tipo ya deja fuera.
 *
 * Es la primera capa de D4 y la que no depende de la IA: lo que el redactor no puede
 * consultar no lo puede poner en un borrador, aunque un correo se lo pida con trampa. Las
 * instrucciones del redactor son la segunda. El almacén entra porque trae cantidades y no
 * precios; si un día trae valores, sale de aquí.
 */
export const MODULOS_DEL_REDACTOR: readonly ModuloDeObraConsultable[] = [
  'bitacoras',
  'preoperacionales',
  'cantera',
  'laboratorio',
  'almacen',
  'cumplimiento',
  'whatsapp',
  'vehiculos',
  'drive',
];

/**
 * RF-62 a RF-64, RF-66, D8: por qué la IA del correo no se puede usar ahora, o `null` si se
 * puede. Un solo freno, `CORREO_REDACCION_ACTIVA`, para todo lo que gasta en el correo:
 * clasificar, redactar y leer los PDF y las fotos adjuntos. **No** depende del freno del Drive
 * (D8): un oficio adjunto suele ser justo lo que hay que responder, y el gasto es de a un correo,
 * no la carga de una carpeta entera. Solo `1` enciende, como en el Drive: cualquier otro valor,
 * o ninguno, es apagado. Recibe el entorno en vez de leerlo, para poder probarla.
 */
export function motivoSinIaDelCorreo(entorno: { CORREO_REDACCION_ACTIVA?: string; DRIVE_LECTURA_ACTIVA?: string }, hayLlave: boolean): string | null {
  if (entorno.CORREO_REDACCION_ACTIVA?.trim() !== '1') {
    return 'La IA del correo está apagada (CORREO_REDACCION_ACTIVA): los correos esperan su redacción y los PDF y las fotos adjuntos, su lectura.';
  }
  if (!hayLlave) return 'Falta ANTHROPIC_API_KEY: los correos esperan su redacción y los PDF y las fotos adjuntos, su lectura.';
  return null;
}

/** Veces que se reintenta una redacción que falló por una causa pasajera (RF-31). */
export const INTENTOS_DE_REDACCION = 3;

/**
 * RF-31: lo que queda de un borrador después de un intento fallido. Una falla pasajera (la red,
 * la IA ocupada) lo devuelve a la cola, `redactando`, hasta el tercer intento; una definitiva (la
 * IA se niega, el borrador no cabe) lo deja «No se pudo redactar» de una vez. Desde ahí, quien
 * revisa puede pedir que se redacte otra vez (RF-32).
 */
export function despuesDeFallarLaRedaccion(
  intentos: number,
  pasajera: boolean,
): { estado: 'redactando' | 'no_se_pudo'; intentos: number } {
  const siguientes = intentos + 1;
  return { estado: pasajera && siguientes < INTENTOS_DE_REDACCION ? 'redactando' : 'no_se_pudo', intentos: siguientes };
}

type Fecha = Date | string;

const instante = (f: Fecha) => (f instanceof Date ? f : new Date(f)).getTime();

/** RF-8, RF-9: el correo llegó antes de conectar el buzón; entra como historial, sin borrador. */
export function esHistorial(fechaDelCorreo: Fecha, conectadoDesde: Fecha): boolean {
  return instante(fechaDelCorreo) < instante(conectadoDesde);
}

/** La dirección sola, en minúsculas, de «Nombre <correo>» o de un correo suelto. */
export function direccionDe(texto: string): string {
  const entreAngulos = /<([^<>]+)>\s*$/.exec(texto);
  return (entreAngulos ? entreAngulos[1] : texto).trim().toLowerCase();
}

/** Una fila de la lista fija de la obra (RF-19): una dirección o `@dominio`. */
export interface PatronDeListaFija {
  patron: string;
  eliminadoEn: Date | string | null;
}

/** RF-18: el remitente está en la lista fija vigente, por su dirección o por su dominio. */
export function enListaFija(remitente: string, lista: readonly PatronDeListaFija[]): boolean {
  const direccion = direccionDe(remitente);
  const dominio = direccion.slice(direccion.lastIndexOf('@'));
  return lista.some(({ patron, eliminadoEn }) => {
    if (eliminadoEn !== null) return false;
    const p = normalizar(patron);
    return p.startsWith('@') ? p === dominio : p === direccion;
  });
}

/**
 * RF-19, D10: quién cambia la lista fija de una obra. Los mismos que envían (`correo` →
 * `aprobar`): la gerencia, el director de proyectos y el director de obra, que conoce a sus
 * remitentes. El residente la ve con la bandeja, pero no la cambia. Va con la acción de enviar y
 * no con una propia porque decide lo mismo: qué correos de la obra llegan siempre a quien envía.
 */
export function puedeCambiarLaListaFija(rol: Rol): boolean {
  return alcanza(rol, 'correo', 'aprobar');
}

/**
 * RF-11, RF-13: los buzones que todavía no tienen obra, como opciones para «Conectar buzón». El
 * detalle dice cuánto trae cada uno, para reconocer el del consorcio entre otros de prueba.
 */
export function opcionesDeBuzonesSinObra(
  buzones: readonly { id: string; ultimaEntregaEn: string | null; correos: number }[],
): { valor: string; etiqueta: string; detalle: string }[] {
  return buzones.map((b) => ({
    valor: b.id,
    etiqueta: b.id,
    detalle:
      b.ultimaEntregaEn === null
        ? 'Todavía sin entregas de n8n'
        : `${b.correos} ${b.correos === 1 ? 'correo recibido' : 'correos recibidos'}`,
  }));
}

/** Una dirección: algo, una arroba, un dominio con punto; sin espacios ni otra arroba. */
const DIRECCION = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOMINIO = /^[^\s@]+\.[^\s@]+$/;

/**
 * RF-19: lo que se escribe en la lista fija, como queda guardado: una dirección exacta o
 * `@dominio`, en minúsculas; o `null` si no es ninguna de las dos. Un dominio sin arroba
 * («antioquia.gov.co») es un dominio, y «Nombre <correo>» copiado de un correo es la dirección.
 */
export function patronDeListaFija(texto: string): string | null {
  const limpio = direccionDe(texto);
  if (limpio.startsWith('@')) return DOMINIO.test(limpio.slice(1)) ? limpio : null;
  if (limpio.includes('@')) return DIRECCION.test(limpio) ? limpio : null;
  return DOMINIO.test(limpio) ? `@${limpio}` : null;
}

/**
 * RF-19: lo que abarca una entrada de la lista fija, en palabras, para la pantalla. Un dominio y una
 * dirección se escriben casi igual y no hacen lo mismo: decirlo evita poner un dominio entero
 * creyendo que se ponía a una persona, o al revés.
 */
export function alcanceDelPatron(patron: string): string {
  return patron.startsWith('@') ? `Cualquier dirección que termine en ${patron}` : 'Solo esta dirección';
}

/** Lo que hace falta de un correo para apartarlo sin IA (RF-16, RF-17). */
export interface CorreoParaClasificar {
  de: string;
  asunto: string;
  /** Los encabezados que manda n8n; el nombre se compara sin mayúsculas. */
  encabezados: Readonly<Record<string, string>>;
  /** Las etiquetas de Gmail: `INBOX`, `CATEGORY_PROMOTIONS`… */
  etiquetas: readonly string[];
}

export type ClasificacionPrevia = { tipo: 'sin_respuesta'; motivo: string } | { tipo: 'a_la_ia' };

/** Las frases del asunto que delatan una respuesta automática, ya normalizadas. */
const ASUNTOS_AUTOMATICOS = ['respuesta automatica', 'fuera de la oficina', 'fuera de oficina', 'automatic reply', 'auto-reply', 'autoreply', 'out of office'];

/** Encabezados que pone un programa al responder solo. `Auto-Submitted: no` es el de una persona. */
const ENCABEZADOS_AUTOMATICOS = ['x-autoreply', 'x-autorespond'];

/** La parte antes de la arroba de quien no recibe respuestas, con un sufijo opcional («no-reply-avisos»). */
const NO_RECIBE_RESPUESTAS = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster)([-._+].*)?$/;

const CATEGORIAS_DE_GMAIL: Readonly<Record<string, string>> = {
  CATEGORY_PROMOTIONS: 'Promociones',
  CATEGORY_SOCIAL: 'Social',
  CATEGORY_UPDATES: 'Notificaciones',
};

/**
 * RF-16, RF-17: lo que se sabe que no necesita respuesta sin preguntarle a la IA, con su
 * motivo en una frase. Es la mayoría del ruido de un buzón (avisos de bancos, de Google,
 * publicidad, respuestas de «fuera de la oficina»), y apartarlo así no gasta nada. Lo demás
 * lo decide la IA (`a_la_ia`). La lista fija manda sobre esto (RF-18), y eso lo aplica quien
 * clasifica, no esta regla: aquí no se sabe de qué obra es el correo.
 */
export function clasificacionPrevia(correo: CorreoParaClasificar, buzon: string): ClasificacionPrevia {
  const apartar = (motivo: string): ClasificacionPrevia => ({ tipo: 'sin_respuesta', motivo });
  const remitente = direccionDe(correo.de);
  if (remitente === direccionDe(buzon)) return apartar('Lo escribió el propio buzón.');

  const encabezados = new Map(Object.entries(correo.encabezados).map(([k, v]) => [k.toLowerCase(), v.trim().toLowerCase()]));
  const autoSometido = encabezados.get('auto-submitted');
  const asunto = normalizar(correo.asunto);
  if (
    (autoSometido !== undefined && autoSometido !== 'no') ||
    ENCABEZADOS_AUTOMATICOS.some((e) => encabezados.has(e)) ||
    ASUNTOS_AUTOMATICOS.some((frase) => asunto.includes(frase))
  ) {
    return apartar('Es una respuesta automática.');
  }

  if (NO_RECIBE_RESPUESTAS.test(remitente.slice(0, remitente.lastIndexOf('@')))) return apartar('El remitente no recibe respuestas.');

  const categoria = correo.etiquetas.map((e) => CATEGORIAS_DE_GMAIL[e]).find(Boolean);
  if (categoria) return apartar(`Gmail lo puso en ${categoria}.`);

  return { tipo: 'a_la_ia' };
}

/**
 * Lo que se decidió de un correo entrante (RF-16 a RF-18). Las tres listas de abajo son también
 * los valores de sus enums en la base (`esquema.ts`): la regla y la columna no pueden divergir.
 */
export const CLASIFICACIONES_DEL_CORREO = ['pendiente', 'responder', 'sin_respuesta'] as const;
export type ClasificacionDelCorreo = (typeof CLASIFICACIONES_DEL_CORREO)[number];

/**
 * El borrador de un hilo. `reemplazado` es el que dejó de valer porque llegó otro correo
 * (RF-30, RF-65); `aprobado` es el que ya tiene su envío, y desde ahí manda el envío.
 */
export const ESTADOS_DE_BORRADOR = ['redactando', 'listo', 'no_se_pudo', 'reemplazado', 'descartado', 'fuera_de_kontrola', 'aprobado'] as const;
export type EstadoDeBorrador = (typeof ESTADOS_DE_BORRADOR)[number];

/** La respuesta aprobada, de camino a Gmail (D7, RF-50, RF-52). */
export const ESTADOS_DE_ENVIO = ['por_enviar', 'enviando', 'enviado', 'no_se_envio'] as const;
export type EstadoDeEnvio = (typeof ESTADOS_DE_ENVIO)[number];

export type EstadoDelCorreo =
  | 'esperando_redaccion'
  | 'borrador_listo'
  | 'sin_respuesta'
  | 'no_se_pudo_redactar'
  | 'enviando'
  | 'enviado'
  | 'no_se_envio'
  | 'descartado'
  | 'fuera_de_kontrola';

/** RF-34, RF-63, D7: lo que dice la bandeja de cada correo. */
export const TEXTO_DEL_ESTADO_DEL_CORREO: Readonly<Record<EstadoDelCorreo, string>> = {
  esperando_redaccion: 'Esperando redacción',
  borrador_listo: 'Borrador listo',
  sin_respuesta: 'Sin respuesta necesaria',
  no_se_pudo_redactar: 'No se pudo redactar',
  enviando: 'Enviando',
  enviado: 'Enviado',
  no_se_envio: 'No se envió',
  descartado: 'Descartado',
  fuera_de_kontrola: 'Respondido fuera de Kontrola',
};

const DEL_ENVIO: Readonly<Record<EstadoDeEnvio, EstadoDelCorreo>> = {
  por_enviar: 'enviando',
  enviando: 'enviando',
  enviado: 'enviado',
  no_se_envio: 'no_se_envio',
};

const DEL_BORRADOR: Readonly<Record<EstadoDeBorrador, EstadoDelCorreo>> = {
  redactando: 'esperando_redaccion',
  listo: 'borrador_listo',
  no_se_pudo: 'no_se_pudo_redactar',
  descartado: 'descartado',
  fuera_de_kontrola: 'fuera_de_kontrola',
  // Un aprobado sin envío no debería existir (se crean en la misma sentencia); si pasa, va saliendo.
  aprobado: 'enviando',
  // El vigente nunca es un reemplazado: si llega a serlo, es que el nuevo todavía se escribe.
  reemplazado: 'esperando_redaccion',
};

/**
 * RF-34, RF-63, D7: el estado de un correo. Manda el envío, si lo hay; si no, el borrador
 * vigente; si no, la clasificación. Así un correo apartado al que se le pidió borrador a mano
 * (RF-21) muestra su borrador. «Esperando redacción» se muestra igual con el freno puesto que
 * con la cola andando: para quien mira, el correo todavía no tiene borrador.
 */
export function estadoDelCorreo(correo: {
  clasificacion: ClasificacionDelCorreo;
  borrador: EstadoDeBorrador | null;
  envio: EstadoDeEnvio | null;
}): { clave: EstadoDelCorreo; texto: string } {
  const clave: EstadoDelCorreo = correo.envio
    ? DEL_ENVIO[correo.envio]
    : correo.borrador
      ? DEL_BORRADOR[correo.borrador]
      : correo.clasificacion === 'sin_respuesta'
        ? 'sin_respuesta'
        : 'esperando_redaccion';
  return { clave, texto: TEXTO_DEL_ESTADO_DEL_CORREO[clave] };
}

/** RF-39, RF-55: solo se aprueba un borrador listo; uno respondido desde Gmail, no. */
export function puedeEnviarse(borrador: EstadoDeBorrador): boolean {
  return borrador === 'listo';
}

/**
 * RF-32, RF-37, RF-39, RF-40: lo que se puede hacer con un borrador según su estado; el permiso de
 * quien lo pide se mira aparte (`correo` → `escribir` o `aprobar`). Lo usan las rutas para negarse
 * y la pantalla para mostrar los botones, y así las dos dicen lo mismo:
 *
 *  - corregir y aprobar, solo uno `listo` (aprobar es `puedeEnviarse`);
 *  - descartar, uno `listo` o uno que no se pudo redactar;
 *  - pedir que se redacte otra vez, esos dos y uno descartado (quien descartó puede cambiar de idea).
 *
 * Lo que se está redactando espera; lo aprobado ya es un envío (RF-51); lo reemplazado tiene uno
 * nuevo; y lo respondido desde Gmail no se responde otra vez (RF-55).
 */
export function accionesDelBorrador(estado: EstadoDeBorrador): {
  corregir: boolean;
  aprobar: boolean;
  descartar: boolean;
  redactarOtraVez: boolean;
} {
  return {
    corregir: estado === 'listo',
    aprobar: puedeEnviarse(estado),
    descartar: estado === 'listo' || estado === 'no_se_pudo',
    redactarOtraVez: estado === 'listo' || estado === 'no_se_pudo' || estado === 'descartado',
  };
}

/**
 * RF-32, RF-37, RF-40, D2: los botones que ve una persona en un borrador, sin el de aprobar (que
 * tiene su propia ventana). Es `accionesDelBorrador` cruzado con la tabla de permisos: corregir y
 * pedir otra redacción con `correo` → `escribir` (también el residente); descartar con `aprobar`,
 * como enviar. Las rutas del servidor exigen lo mismo, así que un botón que no se ve tampoco se
 * podría usar por fuera.
 */
export function botonesDelBorrador(estado: EstadoDeBorrador, rol: Rol): { corregir: boolean; descartar: boolean; redactarOtraVez: boolean } {
  const puede = accionesDelBorrador(estado);
  const escribe = alcanza(rol, 'correo', 'escribir');
  return {
    corregir: puede.corregir && escribe,
    descartar: puede.descartar && alcanza(rol, 'correo', 'aprobar'),
    redactarOtraVez: puede.redactarOtraVez && escribe,
  };
}

/**
 * RF-39, RF-52, RF-53, D2: los dos botones del envío. «Aprobar y enviar» en un borrador que todavía
 * se puede enviar y no tiene envío; «Reintentar» en uno que no se envió. Los dos con `correo` →
 * `aprobar`, como las rutas: el residente no los ve.
 */
export function botonesDelEnvio(
  borrador: EstadoDeBorrador,
  envio: EstadoDeEnvio | null,
  rol: Rol,
): { aprobar: boolean; reintentar: boolean } {
  const envia = alcanza(rol, 'correo', 'aprobar');
  return {
    aprobar: envia && envio === null && accionesDelBorrador(borrador).aprobar,
    reintentar: envia && envio === 'no_se_envio',
  };
}

/** RF-21: pedir borrador para un correo apartado, con `correo` → `escribir`. */
export function puedePedirBorrador(rol: Rol): boolean {
  return alcanza(rol, 'correo', 'escribir');
}

/**
 * RF-54: alguien contestó el hilo desde el propio Gmail después del correo que el borrador
 * responde. Se mide contra ese correo y no contra el borrador: una respuesta de Gmail escrita
 * mientras el borrador todavía se redactaba también lo deja sin sentido. Lo que salió desde
 * Kontrola (su id de Gmail está entre los envíos) no cuenta.
 */
export function respondidoFuera(hilo: {
  respondeA: Fecha;
  salientes: readonly { gmailId: string; fecha: Fecha }[];
  enviosDeKontrola: readonly string[];
}): boolean {
  const desde = instante(hilo.respondeA);
  return hilo.salientes.some((s) => instante(s.fecha) > desde && !hilo.enviosDeKontrola.includes(s.gmailId));
}

export type ClasificacionSinIa =
  | { tipo: 'responder'; porListaFija: true; motivo: string }
  | ClasificacionPrevia;

/**
 * RF-16 a RF-18, D1: lo que se decide de un correo sin preguntarle a la IA, en este orden:
 *
 *  1. lo que escribió el propio buzón no se responde, **ni con la lista fija**: el consorcio no
 *     se contesta a sí mismo, aunque su dominio esté en la lista;
 *  2. un remitente de la lista fija siempre lleva borrador (RF-18), aunque Gmail lo haya puesto
 *     en Notificaciones o venga de un «no-reply» de ese dominio: la lista existe justo para que
 *     esos no se pierdan por una regla general;
 *  3. lo demás pasa por `clasificacionPrevia`, y lo que ella no aparta va a la IA.
 */
export function clasificacionSinIa(
  correo: CorreoParaClasificar,
  buzon: string,
  lista: readonly PatronDeListaFija[],
): ClasificacionSinIa {
  if (direccionDe(correo.de) !== direccionDe(buzon) && enListaFija(correo.de, lista)) {
    return { tipo: 'responder', porListaFija: true, motivo: 'El remitente está en la lista fija de la obra.' };
  }
  return clasificacionPrevia(correo, buzon);
}

/**
 * RF-46, RF-47: los destinatarios que deja quien aprueba, limpios. Lo que escribió a mano puede
 * traer mayúsculas, repetidos o el propio buzón (por copiar el «para» del correo): el consorcio
 * no se manda la respuesta a sí mismo, nadie la recibe dos veces, y quien va en «para» no va
 * también en copia. Si no queda nadie en «para», la ruta lo rechaza.
 */
export function destinatariosDeLaRespuesta(
  para: readonly string[],
  copia: readonly string[],
  buzon: string,
): { para: string[]; copia: string[] } {
  const propio = direccionDe(buzon);
  const limpios = (lista: readonly string[], sin: readonly string[]) => {
    const fuera: string[] = [];
    for (const texto of lista) {
      const d = direccionDe(texto);
      if (d && d !== propio && !sin.includes(d) && !fuera.includes(d)) fuera.push(d);
    }
    return fuera;
  };
  const enPara = limpios(para, []);
  return { para: enPara, copia: limpios(copia, enPara) };
}

/** RF-45: el asunto de la respuesta, con «Re:» delante si no lo trae ya. */
export function asuntoDeLaRespuesta(asunto: string): string {
  const limpio = asunto.trim() || '(sin asunto)';
  return /^re:/i.test(limpio) ? limpio : `Re: ${limpio}`;
}

/**
 * D7, RF-52: lo que espera la confirmación de n8n antes de darse por no enviado. n8n recoge lo
 * aprobado cada minuto y Gmail responde en segundos: 15 minutos sin confirmación es que algo se
 * cayó a la mitad (n8n, la red, la autorización de Google).
 */
export const CONFIRMACION_MAXIMA_MS = 15 * 60 * 1000;

/**
 * El motivo de un envío que se cerró sin confirmar. Puede haber salido de verdad —n8n envió y se
 * cayó antes de avisar—, y por eso no se reintenta solo: quien reintenta mira Gmail primero. Si
 * salió, la entrada siguiente lo reconoce (`esLaRespuestaEnviada`) y lo pasa a «Enviado».
 */
export const MOTIVO_SIN_CONFIRMACION = 'n8n no confirmó el envío: revise el hilo en Gmail antes de reintentar.';

/** D7: un envío tomado por n8n hace más de 15 minutos sin confirmar. Sin fecha de toma, no. */
export function envioSinConfirmar(enviandoDesde: Date | null, ahora: number): boolean {
  return enviandoDesde !== null && ahora - enviandoDesde.getTime() > CONFIRMACION_MAXIMA_MS;
}

/** Lo que se compara del principio de una respuesta: basta para distinguirla de otra del hilo. */
const CARACTERES_PARA_RECONOCER = 200;

/** El texto sin las diferencias que mete Gmail: saltos `\r\n`, espacios repetidos, mayúsculas. */
const comparable = (texto: string) => normalizar(texto).replace(/\s+/g, ' ');

/**
 * RF-53: el correo saliente que trajo la entrada es la respuesta que Kontrola mandó. Gmail la
 * devuelve con otros saltos de línea y con la cita del correo anterior debajo, así que se compara
 * **el principio**: los primeros 200 caracteres de lo enviado, normalizados, al inicio de lo que
 * trae Gmail. Dos respuestas distintas del mismo hilo no empiezan igual por tanto trecho.
 */
export function esLaRespuestaEnviada(textoDeGmail: string, textoEnviado: string): boolean {
  const enviado = comparable(textoEnviado).slice(0, CARACTERES_PARA_RECONOCER);
  return enviado.length > 0 && comparable(textoDeGmail).startsWith(enviado);
}

/** Quien aprueba la respuesta, para firmarla (RF-49). */
export interface Firmante {
  nombreCompleto: string;
  /** El cargo del catálogo (`shared/catalogos/cargos`), o `null` si se registró sin él. */
  cargo: string | null;
  rol: Rol;
}

/**
 * RF-49, D9: la firma de la respuesta. El nombre y el cargo de **quien aprueba**, y debajo el
 * consorcio (el nombre de la obra): queda claro quién responde y en nombre de quién. Va al aprobar
 * y no al redactar, porque solo ahí se sabe quién firma; el borrador termina en la despedida.
 * Sin cargo en el catálogo, el nombre del acceso («Gerencia»): un correo hacia fuera nunca dice
 * «Sin definir».
 */
export function firmaDeLaRespuesta(persona: Firmante, consorcio: string): string {
  const cargo = cargoPorId(persona.cargo)?.nombre ?? ETIQUETA_ROL[persona.rol];
  return [persona.nombreCompleto.trim(), cargo, consorcio.trim()].join('\n');
}

/** El texto de la respuesta con su firma después de la despedida. Si ya la tiene, no la repite. */
export function textoConFirma(texto: string, firma: string): string {
  const limpio = texto.trimEnd();
  return limpio.endsWith(firma) ? limpio : `${limpio}\n\n${firma}`;
}

/** Lo que trae un correo para proponer a quién se responde. */
export interface DestinatariosDelCorreo {
  de: string;
  para: readonly string[];
  copia: readonly string[];
}

/**
 * RF-46: el remitente en «para», y en copia los demás que recibieron el correo, sin el
 * propio buzón, sin el remitente y sin repetir. Quien aprueba los cambia (RF-47).
 */
export function destinatariosPropuestos(correo: DestinatariosDelCorreo, buzon: string): { para: string[]; copia: string[] } {
  const remitente = direccionDe(correo.de);
  const propio = direccionDe(buzon);
  const copia: string[] = [];
  for (const texto of [...correo.para, ...correo.copia]) {
    const d = direccionDe(texto);
    if (d && d !== propio && d !== remitente && !copia.includes(d)) copia.push(d);
  }
  return { para: [remitente], copia };
}
