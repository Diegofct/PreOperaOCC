# Validación — Spec 060, guardar en la bitácora todo lo que llega por WhatsApp

> Fecha: 2026-12-16 · Tarea T26 · **Etapa 1 (OCC)** · Veredicto: **cumplida en desarrollo**
>
> La etapa 2 (obras) se valida en la T41.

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
ver en producción el primer mensaje nuevo que no coincida. La spec sigue «En curso» hasta la etapa 2.
