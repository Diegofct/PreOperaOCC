/**
 * Las instrucciones de protección que van en toda respuesta (spec 062, RF-44, RF-48 a RF-51).
 *
 * Salen de aquí y no del proxy del VPS porque ese proxy es de LicitApp.
 *
 * ── La huella del guion de arranque ──
 *
 * El navegador solo ejecuta lo que sirva el panel (`'self'`). Pero cada página que arma Expo trae
 * además un guion escrito dentro del HTML. Permitir todos los escritos (`'unsafe-inline'`) anularía la
 * protección, así que se permite **ese**, por su huella. Se calcula al arrancar, leyendo las páginas
 * del bundle: si una versión de Expo lo cambia, la huella cambia sola.
 *
 * ── Si algo del panel deja de verse ──
 *
 * La consola del navegador lo dice con «Content Security Policy». Se arregla en `politica` y se
 * despliega de nuevo. Los estilos escritos sí se permiten: React Native Web los inserta al vuelo.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

/** Los guiones escritos en un HTML, sin los que solo nombran un archivo. */
const GUION_ESCRITO = /<script\b(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi;

/** Las huellas de los guiones escritos en las páginas de `carpeta`, sin repetir. */
function huellasDeLosGuiones(carpeta) {
  const huellas = new Set();
  for (const archivo of fs.readdirSync(carpeta, { recursive: true })) {
    if (!archivo.endsWith('.html')) continue;
    const html = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
    for (const [, guion] of html.matchAll(GUION_ESCRITO)) {
      huellas.add(`'sha256-${crypto.createHash('sha256').update(guion).digest('base64')}'`);
    }
  }
  return [...huellas].sort();
}

function politica(huellas) {
  return [
    "default-src 'self'",
    ["script-src 'self'", ...huellas].join(' '),
    "style-src 'self' 'unsafe-inline'",
    // `data:` es el ícono de la pestaña; `blob:`, un archivo que se arma en el navegador.
    "img-src 'self' data: blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** Las cabeceras de toda respuesta. `carpeta` es la de las páginas, `dist/server`. */
function cabecerasDeProteccion(carpeta) {
  return {
    'Content-Security-Policy': politica(huellasDeLosGuiones(carpeta)),
    // Lo mismo que `frame-ancestors`, para navegadores que no lo conocen.
    'X-Frame-Options': 'DENY',
    // Un año, y sin subdominios: los demás son de otros proyectos.
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
  };
}

module.exports = { cabecerasDeProteccion, huellasDeLosGuiones };
