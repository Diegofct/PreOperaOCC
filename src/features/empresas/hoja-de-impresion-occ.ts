/**
 * Imprimir un día de la Bitácora de OCC desde su pantalla (spec 060, RF-54).
 *
 * ── Por qué una hoja de estilos y no una página aparte ──
 *
 * El día tiene tablas, fotos y renglones sin confirmar; armarlo otra vez como HTML suelto sería
 * mantener dos veces la misma bitácora. Esta hoja deja solo el día y quita el menú y los botones,
 * igual que el informe de laboratorio.
 *
 * ── En qué se aparta de la del laboratorio ──
 *
 * Aquella es una hoja fija (`position: fixed`) y un día puede ocupar varias. Por eso lo demás se
 * esconde con `display` y los contenedores del panel —alto de la ventana, desplazamiento por
 * dentro— pasan a ser bloques corrientes: así el navegador reparte el contenido en páginas.
 *
 * El `zoom` es porque las tablas están medidas para una pantalla: a tamaño real, en carta, la marca
 * «Operativo» se partía en dos líneas.
 *
 * ── El anexo, en su propia página ──
 *
 * Lo que llegó después del cierre no es parte del documento. Empieza en página nueva y con su
 * título, para que la bitácora cerrada se pueda entregar sola.
 */
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { Panel } from '@/constants/theme';
import { MARCA } from '@/shared/catalogos/marca';

/** Los `id` que busca la hoja. */
export const PARTES_DE_LA_HOJA = {
  hoja: 'bitacora-occ-hoja',
  encabezado: 'bitacora-occ-encabezado',
  anexo: 'bitacora-occ-anexo',
  tituloDelAnexo: 'bitacora-occ-titulo-anexo',
} as const;

const { hoja, encabezado, anexo, tituloDelAnexo } = PARTES_DE_LA_HOJA;

const ESTILO_DE_IMPRESION = `
@page { size: letter; margin: 12mm 10mm 14mm; @bottom-center { content: "${MARCA.pie}"; font-family: system-ui, sans-serif; font-size: 9px; color: ${Panel.textoApoyo}; } }
@media print {
  body *:not(#${hoja}, #${hoja} *, :has(#${hoja})) { display: none !important; }
  html, body, body *:has(#${hoja}) {
    display: block !important; position: static !important; transform: none !important;
    height: auto !important; min-height: 0 !important; max-height: none !important; max-width: none !important; width: auto !important;
    overflow: visible !important; margin: 0 !important; padding: 0 !important; background: ${Panel.superficie} !important;
  }
  #${hoja} { print-color-adjust: exact; -webkit-print-color-adjust: exact; zoom: 0.8; }
  #${hoja}, #${anexo} { display: block !important; }
  #${hoja} > *, #${anexo} > * { margin-bottom: 14px !important; }
  #${encabezado}, #${tituloDelAnexo} { display: flex !important; }
  #${hoja} [role="button"], #${hoja} button { display: none !important; }
  #${hoja} * { -webkit-line-clamp: unset !important; overflow: visible !important; }
  #${anexo} { break-before: page; }
}`;

/** Pone la hoja de impresión mientras el día está abierto, y solo en la web. */
export function useHojaDeImpresion() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const estilo = document.createElement('style');
    estilo.setAttribute('data-hoja', hoja);
    estilo.textContent = ESTILO_DE_IMPRESION;
    document.head.appendChild(estilo);
    return () => estilo.remove();
  }, []);
}
