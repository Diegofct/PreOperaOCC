/**
 * El botón de las páginas que el panel arma para imprimir: los reportes y la respuesta del
 * Asistente (spec 062, RF-50).
 *
 * El botón llevaba su código escrito en el HTML (`onclick`). Desde la 062 el navegador solo ejecuta
 * código que venga del propio panel, y esa ventana hereda la regla: un `onclick` escrito se
 * bloquearía y el botón no haría nada, sin decir por qué. Por eso su código es un archivo que sirve
 * el panel, `public/imprimir.js`.
 *
 * No se conecta desde la pantalla que abre la ventana, aunque parezca más simple: se probó, y el
 * botón deja de servir en cuanto la persona cierra la pestaña del panel de donde salió.
 */
export const BOTON_DE_IMPRIMIR =
  '<div class="acciones"><button type="button" id="imprimir">Imprimir o guardar como PDF</button></div>' +
  '<script src="/imprimir.js"></script>';
