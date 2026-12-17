# Validación — Spec 060, guardar en la bitácora todo lo que llega por WhatsApp

> Fecha: 2026-12-16 · Tarea T26 · **Etapa 1 (OCC)** · Veredicto: **cumplida en desarrollo**
>
> La etapa 2 (obras) y el cierre de la spec están al final: T41, 2026-12-17.

## Comprobaciones ejecutadas

| Comprobación | Resultado |
| --- | --- |
| `npm run verificar` | **1277 verificaciones correctas**, 26 de la spec 060 |
| `npm run typecheck` | sin errores (app y `scripts/`) |
| `npm run lint` | sin avisos |
| `npx expo export --platform web` | sale bien. Ningún archivo de `dist/client` tiene `DATABASE_URL`, `SECRETO_TOKENS`, `R2_LLAVE` ni `TOKEN_INTEGRACION`, ni el valor de ninguna credencial del `.env`. `ANTHROPIC_API_KEY` aparece solo como nombre, en un aviso de la spec 053. `dist` borrado |
| Migración | `0056_silent_blob.sql`, aplicada en `neondb`. En producción es la T27 |

## La demo de OCC

Hecha el 2026-12-16 en `neondb`, con mensajes mandados a `POST /api/integraciones/whatsapp/mensajes` y la sesión de gerencia en
Chrome. Días 2026-12-01 y 02, y un retrocargador Case de prueba con horómetro 500. Todo se borró al final.

| Paso | Qué se vio | Resultado |
| --- | --- | --- |
| 1. Llega un trabajo de un equipo no registrado | «Pajarita Case vía», «Sin identificar», con su motivo, quién lo reportó y el mensaje. El horómetro siguió en 500 y no hubo mantenimiento. Entregar el mensaje otra vez no repitió nada | verde |
| 2. El asistente, desde Elemental, informa el periodo | 1 confirmado, 4 sin confirmar, 5 reportados; la lectura, nombrada sin sumarse. Reportes dio las mismas cifras. El PDF trae la tabla de lo sin confirmar | verde |
| 3. Se identifica el nombre | Se confirmó ese trabajo, y solos la lectura del mismo día (horómetro a 620) y el trabajo del día 2. Aparecieron sus mantenimientos. Debajo del equipo queda «Escribieron «Pajarita Case vía»» | verde |
| 4. Llega otro mensaje con ese nombre | Entró confirmado, sin pedir nada | verde |
| 5. Se cierra con un renglón pendiente | Antes avisó «Hay 1 renglón sin confirmar: 1 sin identificar», y dejó cerrar | verde |
| 6. Llega un mensaje del día cerrado | Salió en «Llegó después del cierre», con la hora en que llegó. La bitácora cerrada quedó idéntica (misma huella), y ni el horómetro (decía 900) ni Mantenimientos cambiaron | verde |

Después del paso 6, la misma pregunta desde OCC dio 4 confirmados, 2 sin confirmar, 1 después del cierre y 7 reportados: lo mismo
que Reportes.

## RF por RF

«:N» es la línea del caso en `scripts/verificar-reglas.ts`. «Tn» es la prueba anotada en esa tarea, en `tareas.md`.

### Guardar sin rechazar

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-1 | casos :27039, :27458; T12; demo 1; caso :27104 (una lectura en cero o negativa ya no se pierde) | verde |
| RF-2 | caso :27395; demo 1 | verde |
| RF-3 | caso :27395; demo 1 | verde |
| RF-4 | casos :26585, :27039, :27386; demo 1 | verde |
| RF-5 | caso :27039; demo 1 | verde |
| RF-6 | caso :27039 (dos Komatsu: no elige ninguna) | verde |
| RF-7 | casos :27039, :27458; demo 1 («Equipo sin indicar») | verde |
| RF-8 | — | etapa 2 |
| RF-9 | casos :26585, :27104, :27458; prueba en `neondb` (abajo). Estaba en rojo en el primer recorrido | verde |
| RF-10, RF-11 | — | etapa 2 |
| RF-12 | demo 1 (no se registró ningún equipo) | verde |
| RF-13 | demo 1 (segunda entrega: `conservado`) | verde |
| RF-14 | T12 (sin clase, un renglón sigue en esa lista); T25 (un error técnico no se lleva) | verde |
| RF-15 | 038/RF-9g, sin cambios (`destinoEnGrupoDeEmpresa`) | verde |
| RF-63 | casos :27353, :27515; T13; visto en el historial («Con fecha dudosa: revísela») | verde |
| RF-64 | — | etapa 2 |
| RF-67 | T13; demo 1 (el mensaje del día 2 no traía nada reconocido y abrió su día) | verde |

### Posibles repetidos

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-16 | casos :26634, :26690; T20, T21 | verde |
| RF-17 | caso :26634; T21 | verde |
| RF-18 | — | etapa 2 |
| RF-19 a RF-22 | casos :26634, :26680, :26690, :26718; T20 por las rutas y T21 en Chrome | verde |
| RF-68 | caso :26634; demo 3 y 4 (dos trabajos del mismo equipo el mismo día) | verde |

### Lo que no mueve un dato dudoso

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-23 | demo 1 y 3 (horómetro en 500 hasta identificar) | verde |
| RF-24 | demo 1 y 3 | verde |
| RF-25 a RF-27 | — | etapa 2 |

### Informes y asistente

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-28 | T24; demo 2, desde Elemental y desde OCC | verde |
| RF-29, RF-30 | casos :26748, :26803; T23; demo 2 | verde |
| RF-31, RF-32 | casos :26748, :26803; T24 (6 quedaron fuera de los totales). La demo no traía ninguno | verde |
| RF-33 | casos :26748, :26803; demo 2 (la lectura) | verde |
| RF-34 | T23 (Excel de Reportes); T24 (PDF, Word y Excel); demo 2 (PDF leído) | verde |
| RF-35 | T24; demo 2 y 6 (cifras iguales, las dos veces) | verde |
| RF-36 | T22 (404 y 401); T24 (cinco cargos sin alcance, negados) | verde |

### Identificar

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-37 | casos :26718, :27182; demo 3 y 5 (se pudo cerrar sin identificar) | verde |
| RF-38 | T17, T20 por las rutas con el Encargado de OCC; demo 3 con gerencia. El residente de una obra es de la etapa 2 | verde |
| RF-39 | casos :26973, :27270; T18; demo 3 | verde |
| RF-40 | T18; demo 4 | verde |
| RF-41 | casos :26973, :27270; T18 | verde |
| RF-42 | caso :27182; demo 3 | verde |
| RF-43 | caso :27182; T17, T21 | verde |
| RF-44 | casos :27252, :27270; T19 | verde |
| RF-45 | T17; demo 3 (quedó la cuenta de gerencia) | verde |
| RF-46 | casos :27146, :27182; demo 3 | verde |
| RF-47 | casos :26718, :27182; T17, T21 | verde |
| RF-48 | caso :26718; T20, T21 | verde |
| RF-65 | — | etapa 2 |

### Cierre y mensajes tardíos

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-49, RF-50 | caso :26605; T15; demo 5 | verde |
| RF-51 | caso :27395; T15, T19; demo 6 | verde |
| RF-52 | casos :26737, :27395, :27576; T14; demo 6 | verde |
| RF-53 | casos :27395, :27500; demo 6 | verde |
| RF-54 | T11 (en página nueva al imprimir); demo 6 | verde |
| RF-55 | casos :26748, :26803; demo 6 | verde |
| RF-56 | T14; demo 6 (horómetro y Mantenimientos iguales) | verde |
| RF-66 | caso :27555; T16 | verde |
| RF-57, RF-69 | — | etapa 2 |

### Recuperar lo apartado

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-58 a RF-60 | caso :27299; T25 | verde en desarrollo; producción, T27 |
| RF-61 | caso :27314; T25 (aplicó justo lo que había contado) | verde en desarrollo; producción, T27 |
| RF-62 | T25 (la tercera pasada contó 0) | verde en desarrollo; producción, T27 |

## Lo que se corrigió: la RF-9

El primer recorrido la encontró en rojo. En OCC, `99999999 km` de un equipo reconocido entraba confirmada y llegaba al medidor, que nunca
retrocede; y una lectura en cero o negativa se perdía sin aviso. Se corrigió el mismo día, a pedido de Diego:

- Cada lectura se compara con la registrada en Vehículos con la regla de las obras (`faltaContraElVehiculo`): ni menor, ni más de lo que
  cabe en los días que pasaron. Si no cuadra, queda «por revisar» con su cifra y su equipo. Lo mismo al completarla a mano y al recuperar
  las viejas. En cero o negativa, también queda «por revisar».
- Como en las obras, no se compara la de un día anterior a la registrada, ni la primera lectura de un equipo: esa vale.

Probado en `neondb` con un equipo en 500 h (datos ya borrados): `99999999`, `0` y `-5` quedaron «por revisar», fuera de los totales, y el
medidor en 500. Completada a mano con `88888` siguió «por revisar»; con `515` se confirmó y el medidor pasó a 515. Una vieja de `77777`
se recuperó sin confirmarse.

## Alcance y principios

- Nada de lo que está fuera de alcance se tocó: Berrio, las bitácoras cerradas, las fotos en el asistente, n8n y el celular.
- Se arreglaron tres fallos que no eran de la spec, anotados en `tareas.md`: `PATCH` de un vehículo sin estado (T19, a pedido de
  Diego), «Ver el día» (T23) y el enlace de la fuente del asistente (T24).
- Principios: no hay dependencias nuevas; las reglas van en `src/shared/rules/`; nada se borra; los secretos no salen al cliente.

## Observaciones

- En el PDF del asistente, el título de una tabla puede quedar solo al final de una página, y los encabezados de las columnas de
  números no se alinean con sus cifras. Es del generador de archivos, anterior a la 060.
- En la ventana de identificar, un equipo sin placa se busca por tipo y marca; por su código interno no aparece.
- Probado después en Chrome, el mismo día: la sesión del Encargado de OCC, el ancho de un teléfono (390 px) y «Descargar Excel» con clic.
  No se probó un periodo de OCC muy grande en el asistente.

## Veredicto

**Etapa 1: cumplida y desplegada el 2026-12-16**, con lo de OCC recuperado (T27). Todos los RF que le aplican a OCC están en verde. Falta
ver en producción el primer mensaje nuevo que no coincida. La etapa 2 se validó después: abajo.

---

# Etapa 2 — Obras (Magdalena y Cartagena), y cierre de la spec

> Fecha: 2026-12-17 · Tarea T41 · Veredicto: **cumplida y desplegada**

## Comprobaciones ejecutadas

| Comprobación | Resultado |
| --- | --- |
| `npm run verificar` | **1314 verificaciones correctas** |
| `npm run typecheck` | sin errores (app y `scripts/`) |
| `npm run lint` | sin avisos |
| `npx expo export --platform web` | sale bien. En `dist/client` no aparecen `DATABASE_URL`, `SECRETO_TOKENS`, `R2_LLAVE` ni `TOKEN_INTEGRACION`, ni el valor de ninguna credencial del `.env`. `dist` borrado |
| Producción | commit `8e3f1e9`, sin migración nueva; `/api/panel/resumen` con cookie inventada, 401; LicitApp, 200 |

## La demo de una obra

Hecha el 2026-12-17 en `neondb`, con una obra propia (presupuesto, Almacén y Control Cantera), una volqueta, un retrocargador en 500 h y 20
bultos de cemento. Mensajes mandados a `POST /api/integraciones/whatsapp/mensajes`; en Chrome, las sesiones de gerencia y de residente. Todo
se borró al final, también la conversación del asistente y su Excel.

| Paso | Qué se vio | Resultado |
| --- | --- | --- |
| 1. Llegan un ítem fuera del presupuesto, un equipo desconocido, un viaje incompleto y una salida de almacén sin unidad | Cada uno en su sección, con su marca, su motivo, quién lo reportó y el mensaje. Lo demás del reporte entró. Control Cantera siguió en 0 viajes, el inventario en 20, el retrocargador en 500 h y sin mantenimientos. Entregar el mensaje otra vez no repitió nada | verde |
| 2. El asistente, desde la obra, informa la maquinaria | 0 h confirmadas, 11 sin confirmar, 11 reportadas, y 50 km: lo mismo que Reportes. El Excel lleva esas tablas y los renglones sin confirmar. A otro usuario no le abre (404) | verde |
| 3. Se identifica el nombre | El residente corrigió solo su renglón: el nombre no se recordó y el del día 15 siguió igual. La gerencia lo enseñó, y se corrigieron solos la máquina del 15 y el mantenimiento del 14 | verde |
| 4. Llega otro mensaje con ese nombre | Entró confirmado, sin pedir nada | verde |
| 5. Se cierra con pendientes | «Hay 4 renglones sin confirmar: 2 sin identificar y 2 por completar», y dejó cerrar. Con una cuenta vieja, 409 | verde |
| 6. Llegan mensajes del día cerrado | Salieron en «Llegó después del cierre». La bitácora cerrada quedó idéntica (misma huella), y ni el horómetro ni Mantenimientos cambiaron. El ingreso de almacén completo sí entró al inventario (RF-69). Completar un renglón de ese día, 409 | verde |

## RF por RF

«:N» es la línea del caso en `scripts/verificar-reglas.ts` al 2026-12-17 (las de la etapa 1, arriba, son de antes de crecer el archivo). «Tn» es
la prueba anotada en esa tarea. «Demo n» es el paso de arriba. Los RF que ya estaban en verde en OCC se repiten aquí para las obras.

| RF | Qué lo cubre en las obras | Resultado |
| --- | --- | --- |
| RF-1 | casos :27833, :27880, :28134; demo 1 | verde |
| RF-2 | caso :28156; demo 1 | verde |
| RF-3 | demo 1 | verde |
| RF-4 | casos :27698, :27727, :27789, :27906; demo 1 | verde |
| RF-5 | casos :27698 a :27789; demo 1 | verde |
| RF-6 | casos :27698 a :27789 | verde |
| RF-7 | casos :27698 a :27789; en OCC, demo 1 de la etapa 1 | verde |
| RF-8 | caso :27698; demo 1 (ítem 99.99, con su texto y su cantidad) | verde |
| RF-9 | casos :27860, :27880, :27906 | verde |
| RF-10 | casos :27789, :27966, :28134; demo 1 | verde |
| RF-11 | casos :27789, :27980, :28134; demo 1 | verde |
| RF-12 | demo 1 (ningún equipo nuevo) | verde |
| RF-13 | demo 1 (segunda entrega: `conservado`) | verde |
| RF-14 | T32 (un reporte sin fecha sigue en esa lista); caso :28559 | verde |
| RF-15 | 024/RF-6, sin cambios | verde |
| RF-16, RF-17 | casos :28043, :28243; T36 | verde |
| RF-18 | casos :27924, :27966, :28262, :28441; T30 | verde |
| RF-19 a RF-22 | casos :26686, :26732, :28243, :28262; T36 | verde |
| RF-23 | demo 1, 3 y 6 | verde |
| RF-24 | demo 1, 3 y 6 | verde |
| RF-25 | caso :28415; T38 (el acumulado y el % son solo de lo confirmado); demo 1 (el ítem 99.99 no entró a las actividades) | verde |
| RF-26 | demo 1 | verde |
| RF-27 | demo 1 | verde |
| RF-28 | casos :28502, :28517, :28550; demo 2 | verde |
| RF-29, RF-30 | casos :28306, :28355, :28415, :28441, :28465; demo 2 | verde |
| RF-31 a RF-33 | casos :28328, :28355, :28482 | verde |
| RF-34 | casos :28381, :28517; demo 2 (Excel). PDF y Word de una obra no se generaron: usan las mismas tablas, vistas en OCC | verde |
| RF-35 | caso :28517; demo 2 | verde |
| RF-36 | casos :28397, :28502; demo 2 (404) | verde |
| RF-37 | T36; demo 3 y 5 | verde |
| RF-38 | T36; demo 3, con residente y con gerencia | verde |
| RF-39 | caso :28210; demo 3 | verde |
| RF-40 | caso :28199; demo 4 | verde |
| RF-41 | caso :28210 | verde |
| RF-42 | T36; demo 3 (al confirmarse, el horómetro avanzó y apareció el mantenimiento) | verde |
| RF-43 | T36; demo 6 (completar sin la unidad con el día abierto lo dejó «por completar») | verde |
| RF-44 | casos :27304, :28210; T36 | verde |
| RF-45 | demo 3 (quedó quién resolvió cada renglón) | verde |
| RF-46 | caso :28229; demo 3 | verde |
| RF-47 | T36; demo 3. Las ventanas de máquina, actividad, viaje y almacén, vistas en Chrome como residente | verde |
| RF-48 | T36 | verde |
| RF-49, RF-50 | casos :26657, :28088, :28115; demo 5 | verde |
| RF-51 | T34; demo 6 | verde |
| RF-52 | casos :27628, :28068; demo 6 | verde |
| RF-53 | caso :27552; demo 6 | verde |
| RF-54 | demo 6: sale aparte, al final, con «Esto no es parte de la bitácora cerrada ni la cambia». La bitácora de la obra no tiene impresión propia | verde |
| RF-55 | casos :28306, :28355; demo 6 (5 h «después del cierre» en Reportes) | verde |
| RF-56 | demo 6 | verde |
| RF-57 | caso :28068; T33 | verde |
| RF-58 | casos :28559, :27366; T40 en producción: 230 renglones y 11 mensajes | verde |
| RF-59 | caso :28559; T40 (10 de días cerrados, quedaron) | verde |
| RF-60 | caso :28559; T40 (205 de Berrio, sin tocar) | verde |
| RF-61 | caso :28583; T40 (aplicó justo lo contado) | verde |
| RF-62 | caso :28583; T40 (el conteo siguiente dio 0) | verde |
| RF-63 | caso :28015; T32 | verde |
| RF-64 | T30, T31, T36 (obra sin esos módulos) | verde |
| RF-65 | demo 3 | verde |
| RF-66 | T33 (anular y abrir por las rutas) | verde |
| RF-67 | T32; demo 1 | verde |
| RF-68 | caso :26686; ver la segunda observación | verde |
| RF-69 | T31, T33; demo 6 | verde |

## Alcance y principios

- Desde antes de la spec no cambió ningún archivo del celular, la sincronización, `src/db/local`, n8n, `package.json` ni la configuración de Expo.
- Lo declarado fuera de alcance sigue fuera: Berrio, las bitácoras cerradas, escribirle a quien reportó, y las fotos en el asistente.
- Principios: sin dependencias nuevas; las reglas en `src/shared/rules/`, con su caso; nada se borra; los secretos no salen al cliente.

## Observaciones: no son incumplimientos, y cada una necesita una decisión aparte

1. **Un segundo reporte con la misma fecha reemplaza al primero** (regla de la 021). En la demo se vio además que la final nueva pasó a ser la
   inicial del día siguiente (039/RF-21), que quedó con una final menor que su inicial. En producción pasó con los títulos del 13 y del 26 de noviembre.
2. **Dos correctivos del mismo equipo el mismo día** quedan como uno en Mantenimientos (030/RF-42). No se marca como repetido, que es lo que
   pide la RF-68, pero el segundo no se registra ni se avisa. No calza con la D12: «son dos trabajos».
3. **Una máquina sin ninguna lectura** no entra a la bitácora (021/RF-69): 36 renglones el 2026-12-16, 27 con operador.
4. Menor: al completar un ítem que no está en el presupuesto, el campo dice «elija el capítulo», y el ítem no tiene capítulo.
5. Sin abrir: la versión para imprimir de Reportes con renglones sin confirmar.

## Veredicto

**Sí: la spec 060 está cumplida.** Los 69 RF están en verde, las dos etapas están en producción y lo apartado quedó recuperado.
