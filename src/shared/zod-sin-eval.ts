/**
 * Le dice a Zod que no arme código al vuelo (spec 062, RF-50).
 *
 * Para validar más rápido, Zod prueba al cargar si puede crear una función a partir de un texto. El
 * panel le prohíbe eso al navegador, así que la prueba falla y Zod sigue por el camino normal: no se
 * daña nada, pero cada página dejaba un bloqueo en la consola y taparía uno de verdad.
 *
 * Tiene que cargarse antes que cualquier esquema, y por eso es lo primero que importa el layout raíz.
 */
import { config } from 'zod';

config({ jitless: true });
