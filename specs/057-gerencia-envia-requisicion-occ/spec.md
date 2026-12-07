# Spec 057 — La Gerencia envía y corrige la requisición de pagos de OCC aunque no la haya elaborado

> Estado: **Cumplida el 2026-12-07** (validación T3, 17/17 RF en verde) · Aprobada por Diego el 2026-12-07 · Fecha: 2026-12-07 · **Modifica la 047:** RF-21 (quién envía), RF-36 (quién corrige y reenvía una devuelta) y RF-59 (quién importa la planilla en una devuelta). Entrevista con Diego el 2026-12-07 (D1–D4, abajo).

## Contexto y objetivo

En OCC la requisición de pagos de la semana la arma el Encargado de OCC, y la Gerencia ya puede agregarle, cambiarle y quitarle líneas mientras está en Borrador (047, RF-19). Pero solo quien la elaboró la puede **enviar** para autorizar (047, RF-21). Así, cuando la Gerencia termina de arreglar la requisición del Encargado, o el Encargado no alcanza a enviarla antes del viernes, la requisición se queda en Borrador: la Gerencia ve todos los botones menos el que la manda a autorizar. Lo encontró Diego el 7-dic en el recorrido de la Gerencia (la RQ-0017, en Borrador y elaborada por el Encargado de OCC: «Agregar línea», «Importar planilla» y «Cancelar», sin «Enviar para autorizar»).

Esta spec deja a la Gerencia enviar la requisición de OCC de otra persona y, si se la devuelven, corregirla y reenviarla, como si fuera suya. La requisición sigue siendo de quien la elaboró.

## Usuarios / actores

- **Gerencia** (panel web): envía, corrige y reenvía una requisición de pagos de OCC aunque la haya elaborado otra persona, y puede después autorizar sus líneas (D1).
- **Encargado de OCC** (panel web): sigue siendo quien la elaboró. Si se la devuelven, la corrige él o la Gerencia (D4).
- **Administradora de Elemental** (panel web): sin cambios. Autoriza, no autoriza, devuelve, cancela y paga, pero no arma, no envía ni corrige una requisición de OCC (D3).

## Historias de usuario

- H1: Como Gerencia quiero enviar para autorizar la requisición de pagos que armó el Encargado de OCC, para que no se quede en Borrador cuando él no alcanza a enviarla.
- H2: Como Gerencia quiero corregir y reenviar una requisición devuelta que elaboró el Encargado de OCC, para no tener que esperarlo cuando la corrección es mía.

## Requisitos funcionales (criterios de aceptación en EARS)

### Enviar la de otra persona (H1)

- RF-1: MIENTRAS una requisición de pagos de OCC está en Borrador, EL SISTEMA deja a la Gerencia enviarla para autorizar aunque la haya elaborado otra persona.
- RF-2: CUANDO la Gerencia envía una requisición que elaboró otra persona, EL SISTEMA la deja En autorización, en el paso de la Administradora de Elemental, igual que si la enviara quien la elaboró (047, RF-21).
- RF-3: SI la Gerencia envía una requisición sin ninguna línea, o con una línea a la que le falta algo, ENTONCES EL SISTEMA no la envía y dice qué falta, igual que a quien la elaboró (047, RF-12, RF-13, RF-22).
- RF-4: CUANDO la Gerencia envía una requisición que elaboró otra persona, EL SISTEMA escribe en su historia quién la envió y cuándo.
- RF-5: EL SISTEMA sigue mostrando como «elaborada por» a quien la creó, aunque la haya enviado la Gerencia.

### Corregir y reenviar la devuelta de otra persona (H2)

- RF-6: MIENTRAS una requisición de pagos de OCC está Devuelta, EL SISTEMA deja a la Gerencia agregar, cambiar y quitar sus líneas aunque la haya elaborado otra persona (D2).
- RF-7: MIENTRAS una requisición de pagos de OCC está Devuelta, EL SISTEMA deja a la Gerencia importar la planilla con IA aunque la haya elaborado otra persona, como en Borrador (047, RF-59).
- RF-8: MIENTRAS una requisición de pagos de OCC está Devuelta, EL SISTEMA deja a la Gerencia reenviarla para autorizar aunque la haya elaborado otra persona.
- RF-9: CUANDO la Gerencia reenvía una devuelta que elaboró otra persona, EL SISTEMA hace que todas sus líneas vuelvan a esperar respuesta, igual que al reenviarla quien la elaboró (047, RF-35).
- RF-10: CUANDO se devuelve una requisición que envió la Gerencia, EL SISTEMA se la devuelve a quien la elaboró, como hoy (D4).

### Autorizar después de enviar (D1)

- RF-11: CUANDO la Gerencia envió una requisición que no elaboró, EL SISTEMA deja a esa misma persona de la Gerencia autorizar o no autorizar sus líneas.
- RF-12: SI quien va a autorizar o no autorizar una línea es quien elaboró la requisición, ENTONCES EL SISTEMA sigue sin dejarlo, también si es de la Gerencia (047, RF-32).

### Quién no cambia

- RF-13: EL SISTEMA no deja a la Administradora de Elemental enviar, reenviar ni armar una requisición de pagos de OCC que no elaboró (D3).
- RF-14: EL SISTEMA no deja enviar ni reenviar una requisición de pagos de OCC que no elaboró a nadie más que a la Gerencia.
- RF-15: MIENTRAS una requisición está En autorización o en un estado posterior, EL SISTEMA no deja a la Gerencia agregarle líneas, como a todos (047, RF-23).

### Pantalla

- RF-16: MIENTRAS la Gerencia ve una requisición en Borrador o Devuelta con al menos una línea, EL SISTEMA le muestra «Enviar para autorizar», aunque la haya elaborado otra persona.
- RF-17: MIENTRAS la Gerencia ve una requisición Devuelta que elaboró otra persona, EL SISTEMA le muestra las acciones para corregir sus líneas, como en Borrador.

## Superficies afectadas

- [ ] **Móvil** — sin cambios: la requisición de OCC es solo del panel.
- [x] **Panel web** — el detalle de la requisición de pagos de OCC: «Enviar para autorizar» y las acciones de corregir para la Gerencia.
- [x] **API** — enviar, armar e importar sobre la requisición de OCC dejan pasar a la Gerencia; los mensajes de rechazo para los demás cambian de texto.
- [ ] **Sincronización** — sin cambios.
- [ ] **Datos** — sin cambios de esquema: quién envió ya queda en la historia.
- [x] **Reglas** — quién puede armar y enviar una requisición de OCC en cada estado, con su caso en `verificar-reglas.ts`.

## Requisitos no funcionales

- Ninguno nuevo. Los textos, en español, siguen el tono de la 047.

## Casos límite

- **Sin señal**: no aplica: es del panel, y el operador no ve requisiciones de OCC.
- **Evidencia firmada**: no aplica: la requisición de OCC no es un preoperacional ni una bitácora. Lo autorizado y lo pagado no se toca: después de enviarla nadie le agrega líneas (RF-15).
- **Primer arranque / equipo recién activado**: no aplica.
- **El Encargado y la Gerencia la envían a la vez**: la envía uno solo; el otro recibe el aviso de que la requisición cambió, como en cualquier paso de la 047.
- **Quien la elaboró ya no está activo**: la Gerencia la envía o la corrige y la reenvía; antes solo podía cancelarla (047, casos límite).
- **La Gerencia la elaboró**: no cambia nada: la envía ella, y la autoriza la Administradora u otra persona de la Gerencia (RF-12).
- **Viernes de entrega ya pasado**: la Gerencia la envía igual que podría quien la elaboró. La marca Vencida (047, RF-51) no cambia.

## Fuera de alcance

- Que la **Administradora** arme, envíe o corrija requisiciones de OCC (D3).
- Cambiar quién figura como «elaborada por», o pasarle la requisición a la Gerencia (D4).
- Avisar al Encargado de OCC, fuera de la historia, que la Gerencia envió o corrigió su requisición.
- Las requisiciones de las obras, GeoLab y Elemental: se envían al crearlas y no tienen este hueco.
- Mostrar «Enviar» en una requisición sin líneas (caso 2 del recorrido): sigue saliendo el aviso de la 047.
- Lo de Tesorería (spec 058) y SharePoint (spec 059).

## Criterios de finalización

- Cada RF tiene su comprobación: las reglas de quién arma y quién envía en `scripts/verificar-reglas.ts` (Gerencia, Encargado, Administradora y Auxiliar, en Borrador, Devuelta y En autorización); lo de la pantalla, en la demo.
- `npm run verificar`, `npm run typecheck` y `npm run lint` en verde.
- Demo manual en el panel de desarrollo:
  1. Con la sesión de Gerencia, abrir una requisición de OCC en Borrador elaborada por el Encargado de OCC: sale «Enviar para autorizar»; se envía; queda En autorización; la historia dice que la envió la Gerencia y sigue «elaborada por» el Encargado.
  2. La misma Gerencia autoriza sus líneas.
  3. Otra, enviada por la Gerencia y devuelta por la Administradora: la Gerencia le cambia una línea, importa la planilla y la reenvía; las líneas vuelven a esperar respuesta.
  4. Con la sesión de la Administradora, en una Borrador ajena, no sale «Enviar para autorizar», y el servidor responde 403 si se intenta.

## Dudas abiertas

Ninguna. Decisiones de Diego del 2026-12-07:

- **D1:** la Gerencia que envía una requisición que no elaboró puede después autorizar sus líneas.
- **D2:** con una devuelta ajena, la Gerencia hace lo mismo que con un borrador: corrige y reenvía.
- **D3:** solo la Gerencia; la Administradora sigue como hoy.
- **D4:** una devuelta vuelve a quien la elaboró, aunque la haya enviado la Gerencia.
