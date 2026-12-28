/*
 * El botón «Imprimir» de las páginas que el panel arma para imprimir (spec 062, RF-50).
 * Es un archivo aparte, y va en `public/` para que se sirva tal cual: ver
 * `src/features/panel/boton-de-imprimir.ts`.
 */
document.getElementById('imprimir').addEventListener('click', function () {
  window.print();
});
