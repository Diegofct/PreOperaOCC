# Plan técnico — Spec 058

> Lee antes `docs/constitucion.md` y el `spec.md` de esta carpeta.
> Aquí va el CÓMO. Si algo de esto cambia el comportamiento acordado, no se resuelve
> en el plan: se vuelve a la spec.

## Módulos y archivos

Casi todo existe: las compras, los pagos de compra, de pago y de OCC, los detalles y sus ventanas. Lo nuevo es una **regla de Tesorería**, la **lista unificada** del servidor y las **pestañas Aprobadas y Pagadas**. Lo demás son cambios de quién puede y de en qué pantalla sale cada botón.

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `src/shared/rules/tesoreria.ts` (**nuevo**) | Reglas puras de la bandeja: `estadoEnTesoreria` (por clase: compra con renglones y compras; pago con aprobado y pagado; OCC con líneas autorizadas y pagado), `estaVencidaEnTesoreria`, `resumenDeAprobadas`, `ordenDeAprobadas`, `ordenDePagadas`, `pasaLosFiltrosDeAprobadas` y `pasaLosFiltrosDePagadas`, `NOMBRE_DEL_ESTADO_EN_TESORERIA`. | RF-8 a RF-15d |
| `src/shared/rules/compras.ts` | `porQueNoPuedeDar`: **registrar_compra** lo da la Auxiliar; la Administradora y la Gerencia, solo si `hayAuxiliarActiva === false` (dato nuevo de `SolicitudParaPaso`). **cancelar** una RQ aprobada sin compra vigente: Administradora y Gerencia (amplía `DESDE` solo para requisiciones, vía `cancelaCualquierRequisicion`). Regla pura `faltaParaAnularLaCompra(pagadoVigente)` → «Tiene pagos registrados: anúlelos antes de anular la compra.» | RF-19, RF-21, RF-21a, RF-21b, RF-25, RF-35a, RF-35b |
| `src/shared/rules/pagos.ts` | `porQueNoPuedeDarPaso`: **cancelar** una RQ de pago `aprobada` (sin pagos, por definición del estado) a la Administradora y la Gerencia. | RF-35c |
| `src/shared/rules/requisiciones.ts` | `pasosDeLaPantalla`: `registrar_compra` y `anular_compra` pasan a `tesoreria`; `recibir` se queda en `requisiciones`. | RF-22, RF-27, RF-31, RF-32 |
| `src/shared/rules/permisos.ts` | **Sin cambios** en la tabla (ver decisiones). Solo el comentario de la fila `compras` de la Auxiliar cita la 058. | RF-21b, RF-36 |
| `src/features/compras/servidor/compras.ts` | `registrarCompra` calcula `hayAuxiliarActiva` (una consulta a usuarios activos con ese rol) y la pasa a la regla. `anularCompra` suma lo pagado vigente de esa compra y aplica `faltaParaAnularLaCompra`. | RF-19, RF-21a, RF-25 |
| `src/features/compras/servidor/solicitudes.ts` | Al armar `pasos` del detalle, pasa `hayAuxiliarActiva`. Cancelar una aprobada: deja el estado en `cancelada` con su evento, como hoy desde `enviada`. | RF-21a, RF-35a, RF-35d |
| `src/features/tesoreria/servidor/solicitudes-pago.ts` | Cancelar una RQ de pago aprobada, como hoy desde `enviada`. | RF-35c |
| `src/features/tesoreria/servidor/aprobadas.ts` (**nuevo**) | `aprobadasYPagadas(sesion)`: junta en una lista las RQ y SC de compra (aprobada, comprada, recibida en parte o recibida), las RQ y SP de pago (aprobada, pagada en parte o pagada) y las OCC (autorizada, pagada en parte o pagada). A cada una le da su estado con `estadoEnTesoreria` y la reparte en `aprobadas` (no Pagada) o `pagadas`. Pocas consultas agregadas por clase, no una por fila (RNF de 3 s). | RF-2 a RF-15f |
| `src/app/api/panel/tesoreria/aprobadas+api.ts` (**nuevo**) | `GET`: `requerirPermiso(peticion, 'tesoreria', 'listar')`. Devuelve `{ aprobadas, pagadas, resumen }`. Los filtros se aplican en el cliente con la misma regla, como hace hoy la bandeja de la 037. | RF-1 a RF-15f |
| `src/features/panel/contratos.ts`, `cliente-api.ts` | Tipos `RequisicionEnTesoreria` y `TesoreriaAprobadas`; `api.tesoreria.aprobadas()`. | — |
| `src/features/tesoreria/pantalla-tesoreria.tsx` | Pestañas **Aprobadas**, **Pagadas**, **Pagos**, **Cortes** y **Gasto**. Se quitan Solicitudes de pago, Compras por pagar y OCC por viernes. Al abrir una fila (`?abierta=clase:id`) se usa el detalle que ya existe: `VistaDeLaSolicitud`, `VistaDelPago` o `VistaDeRequisicionOcc`, con `volverA="Tesorería"`. | RF-1, RF-15a, RF-16, RF-33, RF-34 |
| `src/features/tesoreria/pantalla-aprobadas.tsx` y `pantalla-pagadas.tsx` (**nuevos**) | Las dos listas, con las cifras de arriba, los filtros y la tabla (pasa a tarjetas en pantallas angostas, según la spec 050). | RF-7, RF-13 a RF-15d |
| `src/features/compras/vista-de-la-solicitud.tsx` | En Tesorería: cada compra muestra lo que le falta por pagar y su botón «Registrar pago» (reusa `VentanaDePago` de `pasos-de-tesoreria.tsx`), y cada pago muestra a qué compra corresponde. | RF-17, RF-18, RF-18a, RF-28, RF-28a |
| `src/features/compras/pasos-de-gerencia.tsx` | Con `donde="tesoreria"` ofrece «Registrar compra» y «Anular una compra»; con `donde="requisiciones"`, ya no. Avisa si anular está frenado por pagos. | RF-19, RF-22, RF-24, RF-27 |
| `src/features/tesoreria/pantalla-compras-por-pagar.tsx`, `pantalla-occ-por-pagar.tsx` | **Se retiran** de la pantalla. Los archivos se borran si nada más los importa; las rutas del servidor que usan se conservan mientras alguna otra pantalla las use. | RF-34 |
| `specs/036`, `037`, `040`, `046`, `047` | Nota «Cambiado por la 058» en los RF que lista la cabecera de la spec. | — |

## Modelo de datos

**Sin cambios de esquema.** El estado en Tesorería se calcula con lo que ya existe:
- los renglones y sus compras vigentes;
- `compras.valor` y los pagos vigentes por compra;
- `solicitudes_pago.valor_aprobado` y sus pagos;
- las líneas de OCC con su respuesta y sus pagos.

Cancelar una aprobada usa el estado `cancelada` y el evento que ya existen.

## Algoritmo / reglas

`estadoEnTesoreria` (RF-8 a RF-12), puro:

1. **Compra:** recibe los renglones (cantidad aprobada y si tienen compra vigente) y las compras vigentes (valor y pagado).
   - Si algún renglón con cantidad aprobada mayor que 0 no tiene compra vigente → **Por comprar** (RF-9, D6).
   - Si no, sin nada pagado → **Por pagar** (RF-10); con algo pagado y algo por pagar → **Pagada en parte** (RF-11); con todo pagado → **Pagada** (RF-12).
2. **Pago:** recibe el aprobado y el pagado. Si no hay nada pagado → **Por pagar** (RF-10a); si hay algo → Pagada en parte; si está todo → Pagada.
3. **OCC:** recibe las líneas autorizadas (valor y pagado) y aplica lo mismo (RF-10b).

`estaVencidaEnTesoreria` (RF-13a): el «para cuándo» (en OCC, el viernes) es menor que hoy (`fechaDeJornada`) y el estado no es Pagada.

`ordenDeAprobadas` (RF-15): primero las vencidas, después las urgentes, después por «para cuándo» de menor a mayor, y al final el número para desempatar. `ordenDePagadas` (RF-15d): por fecha del último pago, la más reciente primero.

`resumenDeAprobadas` (RF-13): cuántas hay Por comprar; cuántas hay por pagar (Por pagar o Pagada en parte) y la suma de lo que les falta; cuántas están vencidas. Siempre se calcula sobre la lista completa, sin filtros.

Registrar una compra (RF-19, RF-21, RF-21a): sigue pidiendo el estado de hoy (`DESDE`). En cuanto a quién:
- puede la Auxiliar;
- pueden la Administradora y la Gerencia solo si `hayAuxiliarActiva` es falso;
- nadie más.

## Decisiones técnicas

- **Una regla explícita de quién registra la compra en `porQueNoPuedeDar`**, con `hayAuxiliarActiva` como dato → se descartó cambiar la tabla de permisos (darle a la Auxiliar `compras·escribir` y quitárselo a las otras dos). La tabla no puede expresar «solo si no hay Auxiliar activa» (D10). Además `compras·escribir` hoy solo lo usa `registrar_compra` (comprobado con grep), así que dejar la tabla como está no le abre a la Auxiliar nada más (RF-21b, D11).
- **Reutilizar los tres detalles existentes** dentro de Tesorería → se descartó un detalle nuevo común a las tres clases. Cada uno ya pinta sus renglones o líneas, sus compras, recibos y pagos, y OCC ya paga por línea. Un detalle común duplicaría tres pantallas probadas (spec, RF-16: «dentro de Tesorería, sin llevar a otro módulo»).
- **Una sola ruta que devuelve Aprobadas y Pagadas juntas**, filtradas en el cliente con la regla pura → se descartaron filtros por consulta en el servidor. Es el patrón de la bandeja de la 037, y con cientos de filas cabe sin paginar en el servidor. Si el requisito de 3 s no se cumple, se pagina en el servidor (riesgo abajo).
- **El estado en Tesorería se calcula, no se guarda** → se descartó una columna nueva. Guardarlo obligaría a mantenerlo al día en cada compra, pago y anulación, sin transacciones en Neon.
- **Retirar las pantallas viejas de Tesorería** (Compras por pagar, OCC por viernes) → se descartó dejarlas ocultas. Lo que no se ve se pudre (constitución 2: no hay comportamiento sin spec). Sus rutas de API se quitan solo si quedan sin usuarios.

## Impacto en la sincronización

Sin impacto en la sincronización: todo es del panel.

## Contrato de API

- **`GET /api/panel/tesoreria/aprobadas`**, nueva. Guardia `requerirPermiso('tesoreria', 'listar')`; sin filtro por obra, porque Tesorería es del grupo, como hoy. Responde **200** `{ aprobadas: RequisicionEnTesoreria[], pagadas: RequisicionEnTesoreria[], resumen }` y **401** o **403** como toda ruta del panel.
- **`POST /api/panel/solicitudes-compra/[id]/compras`**, la de hoy. Ahora la Auxiliar recibe 200. La Administradora y la Gerencia reciben **403** «Registra la compra la Auxiliar Administrativa.» mientras haya una Auxiliar activa.
- **`POST /api/panel/compras/[id]/anular`**, la de hoy. Responde **409** si la compra tiene pagos vigentes.
- **Cancelar** (la ruta de paso de cada clase, la de hoy). Una aprobada sin compras (o, en pago, sin pagos) responde 200 a la Administradora y la Gerencia; con compras, **409** «Tiene compras registradas: anúlelas antes de cancelarla.».
- Sin transacciones interactivas. Cancelar y anular siguen usando la versión de la fila (`tomarLaVersion`), con **409** si cambió (RF-38).

## Estrategia de verificación

- **`scripts/verificar-reglas.ts`**:
  - `estadoEnTesoreria` por clase: compra sin compras; parcial con pagos (sigue Por comprar, D6); todo comprado sin pagar; en parte; pagada; un renglón recortado a 0 que no cuenta. Pago: 0, parte, todo. OCC: líneas no autorizadas que no cuentan.
  - `estaVencidaEnTesoreria` con un «para cuándo» de ayer, de hoy y una pagada vencida.
  - `ordenDeAprobadas`, `ordenDePagadas`, `resumenDeAprobadas` (no cambia con filtros), y los filtros.
  - Quién registra la compra: Auxiliar sí; Administradora y Gerencia no con Auxiliar activa y sí sin ella; Almacenista y Residente no.
  - `faltaParaAnularLaCompra`. Cancelar aprobada: compra sin compras sí, con compras 409; pago aprobado sí, pagado en parte 409; quien la pidió no.
  - `pasosDeLaPantalla`: registrar_compra y anular_compra solo en tesorería; recibir solo en requisiciones.
- **Demo manual**: los 7 pasos de los criterios de la spec, con la Auxiliar de prueba (sesión armada por script donde haga falta el permiso de Diego para un token, como en la 056), la Administradora PRUEBA-046 y la Gerencia de Diego, sobre requisiciones «PRUEBA-058».
- **Medida del requisito de 3 s**: un script que crea 500 aprobadas de prueba en `neondb` (y las cancela después) y mide la respuesta de `/api/panel/tesoreria/aprobadas`.
- **Comprobaciones extra**: no se lee ningún secreto nuevo y no hay rutas del operador.

## Riesgos

- **Que una compra con dos renglones y un recibo parcial calcule mal su estado.** Lo cubren las pruebas del estado con los casos de la 046 y la 056. Se revierte con la regla, que vive en un solo sitio.
- **Que la Gerencia o la Administradora se queden sin poder comprar porque una Auxiliar de prueba quedó activa.** En producción solo cuenta la Auxiliar real. En la demo se activa y desactiva la de prueba a propósito. Se detecta en el paso 6 de la demo.
- **Los 3 s con 500 filas.** Se mide. Si no se cumplen, se pagina en el servidor sin cambiar la regla.
- **Que se quite una ruta que todavía usa otra pantalla**, por ejemplo `/requisiciones-occ/por-pagar`. Antes de borrar se busca con grep, y solo se retira lo que quedó sin usuarios.
- **Revertir**: no hay migraciones, así que se revierte con el commit.
