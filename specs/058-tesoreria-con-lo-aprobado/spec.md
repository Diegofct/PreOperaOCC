# Spec 058 — Lo aprobado pasa a Tesorería: la Auxiliar compra, paga y lleva el control

> Estado: **Cumplida el 2026-12-07** (T1–T11; falta ver en pantalla con la sesión de la Auxiliar y el caso sin Auxiliar activa) · Aprobada por Diego el 2026-12-07 · Clarificada el 2026-12-07 (D6–D12) · Fecha: 2026-12-07 · Segunda de la tanda del 7-dic (057 Gerencia, 058 Tesorería, 059 SharePoint). Entrevista con Diego el 2026-12-07 (D1–D5) y segunda ronda tras la clarificación (D6–D12), abajo.
>
> **Cambia:** la 036 (RF-5, RF-16: quién registra la compra), la 037 (RF-3, RF-4, RF-10, RF-17, RF-18: las pestañas y quién ve y paga en Tesorería), la 040 (RF-5: la Auxiliar ya no anula compras), la 046 (RF-37: se cancela una aprobada sin compras; RF-39, RF-63, RF-89, RF-90, RF-92: quién registra y anula la compra y dónde; RF-84) y la 047 (RF-43: las líneas de OCC por pagar van en Aprobadas). Cada una lleva su nota.

## Contexto y objetivo

Hoy una requisición de compra que la cadena aprueba se queda en Requisiciones de Elemental. Ahí la Gerencia o la Administradora registran la compra, y solo entonces aparece en Tesorería para pagarse. La Auxiliar Administrativa, que es quien de verdad hace las compras y los pagos del grupo, no puede registrar la compra. Además tiene que buscar lo pendiente en tres pestañas distintas: las solicitudes de pago, las compras por pagar y las requisiciones de OCC por viernes.

Diego lo pidió así: que lo aprobado «pase a tesorería, con el propósito de que la auxiliar administrativa pueda revisar lo que se aprobó, realice la compra y tenga el control de todo eso», y que Tesorería sea más clara, con las requisiciones aprobadas de las obras y de OCC en un solo sitio.

Esta spec junta en Tesorería una sola bandeja de **lo aprobado**, de donde sea y de cualquier clase. Desde ahí la Auxiliar registra la compra y los pagos y sigue cada requisición hasta que queda pagada. La Administradora y la Gerencia siguen aprobando en Requisiciones, y anulan compras y pagos desde Tesorería.

## Usuarios / actores

- **Auxiliar Administrativa** (panel web, Elemental): revisa lo aprobado, **registra la compra** (D1) y los pagos, y sigue el estado de cada requisición. No aprueba ni anula.
- **Administradora de Elemental** (panel web): aprueba en Requisiciones, como hoy. En Tesorería **anula compras** (D2) y pagos, y puede registrar pagos, como hoy. Ya no registra compras (D1), salvo cuando no hay ninguna Auxiliar activa (D10). Cancela una aprobada sin compras (D12).
- **Gerencia** (panel web, rol `admin`): lo mismo que la Administradora.
- **Quien pide y la obra** (Residente, Almacenista, Director de Obra, Laboratorista, Encargado de OCC): sin cambios. Piden y marcan lo recibido en Requisiciones, como hoy (D3).

## Historias de usuario

- H1: Como Auxiliar quiero ver en un solo lugar todo lo que se aprobó para comprar o pagar, de las obras, de GeoLab y de OCC, para no tener que buscar en varias pestañas.
- H2: Como Auxiliar quiero registrar la compra de una requisición aprobada, con su proveedor, valor y factura, para que lo comprado quede escrito y se pueda pagar.
- H3: Como Auxiliar quiero ver en qué va cada requisición —por comprar, por pagar, pagada en parte o pagada— y cuánto hay pendiente, para llevar el control.
- H4: Como Administradora o Gerencia quiero anular una compra mal registrada desde Tesorería, con su motivo, para corregir sin perder la historia.

## Requisitos funcionales (criterios de aceptación en EARS)

### La bandeja «Aprobadas» (H1, D4, D5)

- RF-1: EL SISTEMA muestra en Tesorería de Elemental una pestaña **Aprobadas**, la primera.
- RF-2: EL SISTEMA muestra en Aprobadas toda requisición de compra **aprobada** de una obra o de GeoLab, desde que se aprueba hasta que se paga, aunque todavía no tenga compra registrada.
- RF-3: EL SISTEMA muestra en Aprobadas toda requisición de pago aprobada de una obra o de GeoLab, hasta que se paga.
- RF-4: EL SISTEMA muestra en Aprobadas toda requisición de pagos de OCC autorizada, hasta que se paga.
- RF-5: EL SISTEMA muestra en Aprobadas las solicitudes de compra y de pago de antes de la 046 (SC y SP) que estén aprobadas y no estén pagadas.
- RF-6: EL SISTEMA no muestra en Aprobadas lo que espera aprobación, lo devuelto, lo rechazado, lo no autorizado ni lo cancelado.
- RF-7: EL SISTEMA muestra de cada una su número, su clase (Compra, Pago u OCC), el lugar, qué se pide o a quién se paga, para cuándo (en OCC, el viernes de entrega), el valor aprobado (en OCC, lo autorizado) y su **estado en Tesorería** (D8).
- RF-8: EL SISTEMA da a cada una uno de estos estados en Tesorería: **Por comprar**, **Por pagar**, **Pagada en parte** o **Pagada**; en Aprobadas solo están las tres primeras (D14).
- RF-9: MIENTRAS a una requisición de compra aprobada le queda algún renglón con cantidad aprobada mayor que cero y sin compra vigente, EL SISTEMA la muestra **Por comprar**, aunque ya tenga otras compras y pagos (D6).
- RF-10: MIENTRAS todos los renglones de una requisición de compra tienen compra vigente y nada de sus compras está pagado, EL SISTEMA la muestra **Por pagar**.
- RF-10a: MIENTRAS una requisición de pago aprobada no tiene ningún pago vigente, EL SISTEMA la muestra **Por pagar**.
- RF-10b: MIENTRAS una requisición de OCC autorizada no tiene ninguna línea con pago vigente, EL SISTEMA la muestra **Por pagar**.
- RF-11: MIENTRAS una requisición que ya no está Por comprar tiene una parte pagada y otra por pagar, EL SISTEMA la muestra **Pagada en parte**.
- RF-12: CUANDO una requisición que ya no está Por comprar queda con todo pagado —para una de compra, todas sus compras; para una de pago, su valor aprobado; para una de OCC, sus líneas autorizadas—, EL SISTEMA la saca de Aprobadas y la muestra **Pagada** en la pestaña **Pagadas** (D14).
- RF-13: EL SISTEMA muestra encima de la bandeja cuántas requisiciones están **Por comprar**, cuántas **por pagar** (Por pagar o Pagada en parte) con el valor que les falta por pagar, y cuántas están **vencidas**, del grupo entero, aunque se filtre.
- RF-13a: EL SISTEMA marca **Vencida** la requisición de Aprobadas cuyo «para cuándo» (en OCC, su viernes de entrega) ya pasó y no está Pagada (D8).
- RF-14: EL SISTEMA deja filtrar la bandeja por lugar, por clase, por estado en Tesorería y por rango de «para cuándo» (en OCC, el viernes de entrega), y buscar por texto (D8).
- RF-15: EL SISTEMA ordena la bandeja con lo vencido primero, después lo urgente, después por «para cuándo» (en OCC, el viernes de entrega, y sin urgencia).

### La pestaña «Pagadas» (D14)

- RF-15a: EL SISTEMA muestra en Tesorería una pestaña **Pagadas**, después de Aprobadas, con las requisiciones de las tres clases que quedaron Pagadas.
- RF-15b: EL SISTEMA muestra de cada pagada su número, clase, lugar, qué se pide o a quién se pagó, el valor pagado y la fecha del último pago.
- RF-15c: EL SISTEMA deja filtrar Pagadas por lugar, por clase y por rango de fecha del último pago, y buscar por texto.
- RF-15d: EL SISTEMA ordena Pagadas de la pagada más recientemente a la más antigua.
- RF-15e: CUANDO se abre una pagada, EL SISTEMA muestra el mismo detalle que en Aprobadas (RF-16 a RF-18a).
- RF-15f: CUANDO se anula un pago de una pagada, EL SISTEMA la devuelve a Aprobadas con su nuevo estado.

### El detalle (H3)

- RF-16: CUANDO se abre una requisición desde Aprobadas, EL SISTEMA muestra su detalle dentro de Tesorería, sin llevar a otro módulo, con lo aprobado (renglones o líneas, con sus cantidades y valores), sus compras, lo recibido y sus pagos.
- RF-17: EL SISTEMA muestra en el detalle de cada renglón de una requisición de compra cuánto se pidió, cuánto se aprobó, cuánto se compró y cuánto se ha recibido.
- RF-18: EL SISTEMA muestra en el detalle cada compra con su proveedor, valor, fecha, factura, los renglones que cubre y lo que le falta por pagar.
- RF-18a: EL SISTEMA muestra en el detalle cada pago con su fecha, valor, medio, comprobante y a qué compra o línea corresponde.

### Comprar (H2, D1)

- RF-19: MIENTRAS una requisición de compra está aprobada y le quedan renglones sin compra vigente, EL SISTEMA deja a la Auxiliar **registrar una compra** desde Tesorería, como la 036 y la 046: proveedor, valor, fecha, factura y los renglones que cubre.
- RF-20: CUANDO la Auxiliar registra una compra que cubre renglones «por cotizar», EL SISTEMA les pone el proveedor de la compra, como la 056 (RF-73 a RF-75).
- RF-21: MIENTRAS haya al menos una Auxiliar Administrativa activa, EL SISTEMA no deja a la Administradora ni a la Gerencia registrar compras (D1).
- RF-21a: MIENTRAS no haya ninguna Auxiliar Administrativa activa, EL SISTEMA deja a la Administradora y a la Gerencia registrar la compra desde Tesorería, como a la Auxiliar (D10).
- RF-21b: EL SISTEMA no le da a la Auxiliar ninguna otra acción de compras además de registrar la compra: no aprueba, no corrige solicitudes ni anula (D11).
- RF-22: EL SISTEMA no muestra «Registrar compra» en Requisiciones de Elemental, a nadie (D1).
- RF-23: SI la compra que se registra no tiene proveedor, valor en pesos mayor que cero, fecha o algún renglón, ENTONCES EL SISTEMA no la guarda y dice qué falta junto a su campo, como hoy.

### Anular (H4, D2)

- RF-24: EL SISTEMA deja a la Administradora y a la Gerencia **anular una compra** desde el detalle en Tesorería, con su motivo; lo que estaba por cotizar vuelve a estarlo, como hoy (056, RF-76).
- RF-25: SI una compra tiene pagos vigentes, ENTONCES EL SISTEMA no la anula y dice que primero se anulen sus pagos (D9; cambia lo de hoy, que la dejaba anular).
- RF-26: EL SISTEMA no deja a la Auxiliar anular compras ni pagos (D2).
- RF-27: EL SISTEMA no muestra «Anular una compra» en Requisiciones de Elemental, a nadie (D2).

### Pagar (H3)

- RF-28: EL SISTEMA deja registrar pagos desde el detalle en Tesorería a la Auxiliar, a la Administradora y a la Gerencia, como hoy: en partes, con fecha, valor, medio y comprobante.
- RF-28a: EL SISTEMA registra cada pago de una requisición de compra a una compra concreta, con su saldo, como hoy (D7); en una de OCC, a una línea autorizada, como la 047.
- RF-29: SI un pago haría que lo pagado pase de lo comprado, de lo aprobado o de lo autorizado, ENTONCES EL SISTEMA no lo registra y dice cuánto falta por pagar, como hoy (037 RF-15, 047 RF-80).
- RF-30: EL SISTEMA deja anular pagos a la Administradora y a la Gerencia, con motivo, y recalcula el estado en Tesorería, como hoy.

### Recibir (D3)

- RF-31: EL SISTEMA sigue dejando marcar lo recibido desde Requisiciones, en la obra y en Elemental, como hoy.
- RF-32: EL SISTEMA no ofrece marcar lo recibido desde Tesorería.

### Las pestañas de Tesorería (D5)

- RF-33: EL SISTEMA muestra en Tesorería de Elemental solo las pestañas **Aprobadas**, **Pagadas**, **Pagos**, **Cortes** y **Gasto** (D14).
- RF-34: EL SISTEMA ya no muestra las pestañas Solicitudes de pago, Compras por pagar ni OCC por viernes.
- RF-35: EL SISTEMA sigue mostrando en Requisiciones las requisiciones que no llegan a Aprobadas (en aprobación, devueltas, rechazadas, no autorizadas y canceladas).

### Cancelar una aprobada (D12)

- RF-35a: MIENTRAS una requisición de compra aprobada no tiene ninguna compra vigente, EL SISTEMA deja a la Administradora y a la Gerencia cancelarla con un motivo (cambia la 046, RF-37, que no dejaba cancelar una aprobada).
- RF-35b: SI una requisición de compra aprobada tiene alguna compra vigente, ENTONCES EL SISTEMA no la cancela y dice que primero se anulen sus compras (y, por RF-25, antes sus pagos).
- RF-35c: MIENTRAS una requisición de pago aprobada no tiene ningún pago vigente, EL SISTEMA deja a la Administradora y a la Gerencia cancelarla con un motivo. (D13)
- RF-35d: CUANDO se cancela una requisición aprobada, EL SISTEMA la saca de Aprobadas y la deja Cancelada en Requisiciones, con quién, cuándo y por qué.
- RF-35e: EL SISTEMA sigue dejando cancelar una de OCC autorizada sin pagos, como la 047 (RF-25), y la saca de Aprobadas.

### Reglas transversales

- RF-36: EL SISTEMA muestra Tesorería a los mismos de hoy: la Auxiliar Administrativa, la Administradora de Elemental y la Gerencia.
- RF-37: EL SISTEMA no borra nada al anular: la compra o el pago anulado queda con quién, cuándo y por qué (constitución, principio 4).
- RF-38: CUANDO dos personas actúan a la vez sobre la misma requisición, EL SISTEMA guarda solo la primera y a la otra le dice que la requisición cambió, como hoy.

## Superficies afectadas

- [ ] **Móvil** — sin cambios: requisiciones y Tesorería son del panel.
- [x] **Panel web** — Tesorería de Elemental (las pestañas Aprobadas y Pagadas y su detalle; se quitan tres pestañas) y Requisiciones de Elemental (sin «Registrar compra» ni «Anular una compra»).
- [x] **API** — la bandeja de Aprobadas; registrar compra con la Auxiliar como única que puede; anular compra para la Administradora y la Gerencia.
- [ ] **Sincronización** — sin cambios.
- [ ] **Datos** — en principio sin cambios de esquema: el estado en Tesorería se calcula de lo aprobado, lo comprado y lo pagado. Lo confirma el plan.
- [x] **Reglas** — quién registra y anula una compra, en qué pantalla sale cada paso, y el estado en Tesorería de cada clase. Con su caso en `verificar-reglas.ts`.

## Requisitos no funcionales

- La bandeja Aprobadas carga en menos de 3 s con 500 requisiciones aprobadas, en el panel de desarrollo.
- Textos en español, sin siglas nuevas: «Por comprar», «Por pagar», «Pagada en parte», «Pagada».

## Casos límite

- **Sin señal**: no aplica; es del panel.
- **Evidencia firmada**: no aplica; las requisiciones no son preoperacionales ni bitácoras. Lo comprado y lo pagado no se sobrescribe: se anula con motivo (RF-37).
- **Primer arranque**: con nada aprobado, Aprobadas muestra la bandeja vacía con las cifras en cero.
- **Una requisición aprobada antes de la 058 y sin compra**: aparece en Aprobadas como Por comprar, y solo la Auxiliar la compra.
- **Una con compra registrada por la Gerencia antes de la 058**: aparece con su compra; se paga igual y la anulan la Administradora o la Gerencia.
- **Un renglón recortado a 0 al aprobar**: no cuenta para comprar ni para pagar.
- **Una de OCC con líneas NO autorizadas**: solo cuentan las autorizadas (047).
- **La Auxiliar y la Gerencia actúan a la vez**: RF-38.
- **Sin ninguna Auxiliar activa**: la Administradora y la Gerencia registran la compra (RF-21a). Cuando vuelve a haber una, deja de salirles.
- **Una compra anulada que tenía pagos**: no pasa; primero se anulan los pagos (RF-25).
- **Una aprobada que se cancela**: solo sin compras (RF-35a, RF-35b).

## Fuera de alcance

- Pagar una requisición de compra sin compra registrada.
- Avisos o notificaciones a la Auxiliar cuando llega algo aprobado.
- Marcar lo recibido desde Tesorería (D3).
- Cambiar la cadena de aprobación, los Cortes, el Gasto o la pestaña Pagos.
- Que el Almacenista o la obra vean Tesorería.
- El SharePoint (spec 059).

## Criterios de finalización

- Cada RF tiene su comprobación: las reglas (estado en Tesorería por clase, quién registra y anula, en qué pantalla sale cada paso) en `scripts/verificar-reglas.ts`; lo demás, en la demo.
- `npm run verificar`, `npm run typecheck` y `npm run lint` en verde.
- Demo manual en el panel de desarrollo:
  1. Se aprueba en Requisiciones una requisición de compra de prueba; en Requisiciones de Elemental ya no sale «Registrar compra».
  2. Con la Auxiliar de prueba, en Tesorería → Aprobadas aparece «Por comprar»; registra una compra, pasa a «Por pagar»; un pago parcial la deja «Pagada en parte»; el saldo, «Pagada».
  3. Lo mismo con una requisición de pago aprobada y con una de OCC autorizada.
  4. La Auxiliar no ve «Anular»; la Administradora anula la compra desde Tesorería y la requisición vuelve a «Por comprar»; con un pago vigente, no la deja anular.
  5. La Administradora cancela una aprobada sin compras y sale de Aprobadas; con una compra, no la deja.
  6. Con la Auxiliar de prueba inactiva, a la Administradora le sale «Registrar compra» en Tesorería.
  7. Las cifras de arriba y los filtros responden; ya no están Solicitudes de pago, Compras por pagar ni OCC por viernes.

## Dudas abiertas

- El requisito no funcional de 500 aprobadas se mide con datos de prueba preparados para eso: en desarrollo no las hay.

Decisiones de Diego del 2026-12-07:

- **D1:** la compra la registra solo la Auxiliar, en Tesorería; en Requisiciones de Elemental deja de salir.
- **D2:** anular una compra: la Administradora y la Gerencia, en Tesorería; la Auxiliar no anula.
- **D3:** lo recibido se sigue marcando en Requisiciones, como hoy.
- **D4:** Aprobadas junta compras de obras y de GeoLab, pagos aprobados y OCC autorizadas.
- **D5:** Aprobadas reemplaza Solicitudes de pago, Compras por pagar y OCC por viernes.

Segunda ronda, tras la clarificación (7-dic):

- **D6:** compra parcial: «Por comprar» mientras le falte algún renglón por comprar, aunque ya tenga compras y pagos.
- **D7:** cada pago se le hace a una compra concreta, como hoy.
- **D8:** «vencida» es la que pasó su «para cuándo» (en OCC, el viernes) sin quedar pagada; el valor es lo aprobado (en OCC, lo autorizado); se filtra por «para cuándo».
- **D9:** una compra con pagos no se anula: primero sus pagos.
- **D10:** sin ninguna Auxiliar activa, la Administradora y la Gerencia registran la compra.
- **D11:** la Auxiliar gana solo «registrar compra».
- **D12:** una aprobada de obra o GeoLab se puede cancelar mientras no tenga compras vigentes; con compras, primero se anulan. (La pregunta partió de que ya se podía cancelar una aprobada; no es así en la 046, RF-37, y Diego escogió permitirlo.)
- **D13:** una requisición de pago aprobada también se puede cancelar mientras no tenga ningún pago vigente.
- **D14** (al planificar, 7-dic): las pagadas salen de Aprobadas y van a una pestaña nueva, **Pagadas**.
