# Validación — Spec 053, el correo de la obra respondido con aprobación

> Fecha: 2026-11-26 · Tarea T28 · Veredicto: **Cumplida** (66 de 66 RF en verde)

## Comprobaciones ejecutadas

| Comprobación | Resultado |
| --- | --- |
| `npm run verificar` | **1181 verificaciones correctas** (32 casos «053/…» en `scripts/verificar-reglas.ts`) |
| `npm run typecheck` | sin errores (app y `scripts/`) |
| `npm run lint` | sin avisos |
| `npx expo export --platform web` + `grep` en `dist/client` | 0 archivos con `TOKEN_INTEGRACION_CORREO` ni `DATABASE_URL`; ni el valor de la llave de la IA (`sk-ant`) ni la clave de la base. `ANTHROPIC_API_KEY` aparece **solo como nombre**, dentro del aviso «Falta ANTHROPIC_API_KEY: …» de `motivoSinIaDelCorreo` (ver «Observaciones»). `dist` borrado |
| Prueba con Gmail real (T26) | entrada, pulso y salida del flujo de n8n contra el Gmail de prueba de Diego: la respuesta llegó en el mismo hilo |
| Demo de punta a punta (T27) | los 8 pasos de los criterios de finalización, más dos aprobaciones a la vez, n8n caído y el freno en 0, en verde (ver `tareas.md`, notas de la T26 y la T27) |

Los números como «:24168» son líneas de `scripts/verificar-reglas.ts`. «Demo paso N» es el paso N de los criterios
de finalización, corrido el 2026-11-26 con n8n, Gmail, Google Drive y el servidor de desarrollo de verdad. «Tn» es
la prueba con `curl` o en Chrome anotada en la nota de esa tarea.

## Requisito por requisito

### Recibir los correos

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-1 | caso :24366 (contrato de la entrega); T8; T26 (los correos del Gmail de prueba llegaron con remitente, destinatarios, copias, asunto, fecha, texto e hilo) | verde |
| RF-2 | casos :24218, :24415, :24423; T9; T26 (el PDF del correo de Diego bajó de Gmail y subió a Kontrola de a uno) | verde |
| RF-3 | caso :24415; T9 (copia en R2 privado); T21 (la copia solo sale por `/api/panel/media/[id]` con sesión y la obra del buzón; almacenista y otra obra, 404) | verde |
| RF-4 | casos :8627, :8673 (cada token abre solo su puerta; sin la variable no entra nadie) | verde |
| RF-5 | caso :8627; T8; demo paso 8 (sin token y con token inventado: 401; el token del correo contra el pulso del Drive: 401) | verde |
| RF-6 | T8 (repetir la entrega: `nuevos: 0, repetidos: 2`); T26 y T27 (cada vuelta de 2 días contó como repetidos los que ya estaban) | verde |
| RF-7 | caso :24366; T17 (el hilo trae sus correos en orden); T26 (el correo y la respuesta en el mismo hilo) | verde |
| RF-8 | caso :24168; T8 (un correo de 2020 quedó historial); T26 (los 2 correos que había antes de conectar el buzón quedaron historial). Cuántos días se traen es el ajuste `dias` del flujo (ver «Pendientes») | verde |
| RF-9 | caso :24168; `abrirBorradores` excluye `historial`; T26 (los 2 de historial no hicieron fila ni llevaron borrador) | verde |
| RF-10 | caso :24366; T8 (un saliente en la entrega); T26 (la respuesta enviada entró como saliente) | verde |

### El buzón de cada obra

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-11 | caso :24617; T22 (la gerencia conecta desde «Conectar buzón»); T26 (el buzón de prueba se conectó a PRUEBA-046) | verde |
| RF-12 | caso :24332; T21 (el director no ve ni asocia buzones: 403; la gerencia sí) | verde |
| RF-13 | caso :24617; T17 (`?buzon=` de un buzón sin obra, solo la gerencia); T21 (su adjunto, solo la gerencia) | verde |
| RF-14 | T13 (con el buzón sin obra no se clasificó nada); `abrirBorradores` exige `obra_id is not null` | verde |
| RF-15 | T21 (otro buzón a la misma obra: 409); la bandeja, el hilo y el adjunto se filtran por la obra del buzón (T17, T21); demo paso 7 | verde |

### Clasificar

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-16 | casos :24223, :24449; T13; T26 y demo (los correos con pregunta se mandaron a responder, con su motivo) | verde |
| RF-17 | caso :24223; demo paso 2 (publicidad: «Sin respuesta necesaria», «Gmail lo puso en Promociones») | verde |
| RF-18 | casos :24183, :24449; demo paso 3 («Recibido, gracias.» llevó borrador: «El remitente está en la lista fija de la obra.») | verde |
| RF-19 | casos :24183, :24582, :24588, :24649; T21; T25 (el director agrega y quita; el residente la ve sin poder cambiarla) | verde |
| RF-20 | caso :24258; T22 (cifras por estado que filtran, con «Sin respuesta necesaria» aparte) | verde |
| RF-21 | casos :24633; T18; demo paso 2 (pedir borrador para la publicidad: se redactó) | verde |

### Redactar el borrador

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-22 | T14; T26 y demo (todos los borradores en español) | verde |
| RF-23 | caso :24316; T14; demo paso 1 (el dato salió del acta del Drive); T26 (consultó el cumplimiento de la obra en Kontrola) | verde |
| RF-24 | T14; demo paso 1 (fuente «Acta comite de obra 9.docx»); T26 (fuente «Cumplimiento, PRUEBA-046…») | verde |
| RF-25 | T23 (la fuente del Drive abre su copia desde el borrador) | verde |
| RF-26 | T14 (no inventó toneladas); T26 (sin planificación aprobada, no dio un avance: «le enviaremos el informe…») | verde |
| RF-27 | T14; T26 (faltantes: el informe de la semana y la fecha del comité) | verde |
| RF-28 | caso :24316 (el redactor no consulta `contrato`, `personas` ni módulos de empresa); demo paso 4 | verde |
| RF-29 | T14; demo paso 4 (advierte que el precio no va y que una persona del consorcio decide) | verde |
| RF-30 | T15 (un segundo correo al hilo: el borrador viejo `reemplazado`, uno nuevo con el cambio) | verde |
| RF-65 | T15, T18 (el reemplazado conserva su corrección) | verde |
| RF-31 | caso :24479; T15 (con la IA inalcanzable volvió a la cola dos veces y al tercero «No se pudo redactar», `intentos: 3`) | verde |
| RF-32 | casos :24600, :24633; T18 (redactar otra vez: el viejo reemplazado y uno nuevo en la cola) | verde |

### La bandeja y la aprobación

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-33 | T22 (la bandeja en la obra con buzón; una obra sin buzón muestra «Conectar buzón» solo a la gerencia) | verde |
| RF-34 | caso :24258; T22 (asunto, remitente, recibido y estado); T17 | verde |
| RF-35 | T17 (del más reciente al más antiguo); demo (la bandeja salió en ese orden) | verde |
| RF-36 | T17 («INTERVENTORIA» encuentra «Interventoría»); T22 («ANTIOQUIA» encuentra la Gobernación) | verde |
| RF-37 | casos :24332, :24600, :24633; T18, T23; demo paso 5 (el residente corrigió) | verde |
| RF-38 | T18; demo paso 5 («corregido por Residente (prueba 046)» con la hora) | verde |
| RF-39 | casos :24286, :24332, :24600, :24658; demo paso 5 (residente: 403 «El Residente no aprueba…»; el director aprobó) | verde |
| RF-40 | casos :24332, :24600, :24633; T18 (residente 403, sin motivo 422, el director descarta con motivo) | verde |
| RF-41 | aprobar es una sola sentencia con `on conflict do nothing` (T19); T19 y demo (dos a la vez: 201 y 409, un solo envío) | verde |
| RF-42 | T19, T24 (la ventana se cierra y muestra el envío de quien se adelantó); demo («Esta respuesta ya la aprobó Diego el 26 de nov a las 14:06.») | verde |
| RF-43 | T22 (la bandeja muestra la última entrega y avisa si pasa de media hora); T26 (`ultimaEntregaEn` al día en cada vuelta) | verde |

### Enviar

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-44 | la salida solo entrega lo `por_enviar`, que solo nace al aprobar (T19, T20); en la demo el flujo no envió nada sin aprobación | verde |
| RF-45 | caso :24544; T26 (Gmail lo envió con el `threadId` del correo: llegó en el mismo hilo, como «Re: …»); demo paso 5 | verde |
| RF-46 | casos :24201, :24512; demo paso 5 (propuso al remitente y la copia que traía) | verde |
| RF-47 | casos :24512, :24526; T24 (quitar y agregar en la ventana); demo paso 5 (quitó la copia: llegó sin ella) | verde |
| RF-48 | caso :24526; T24; T26 (PDF de Documentos) y demo paso 5 (el acta del Drive) llegaron adjuntos | verde |
| RF-49 | caso :24490; T26 (la respuesta llegó firmada «Director de Obra (prueba 046) / Director de Obra / PRUEBA-046 Requisiciones») | verde |
| RF-50 | caso :24574; T19, T20; demo paso 5 (texto, destinatarios, adjuntos, quién aprobó, cuándo se aprobó y cuándo salió) | verde |
| RF-51 | no hay ruta que edite o borre un envío; corregir solo acepta un borrador `listo` (caso :24600); confirmar otra vez un enviado da 409 (T20) | verde |
| RF-52 | casos :24553, :24574; T20 (un error de n8n deja «No se envió» con el motivo); demo (n8n caído: «No se envió» con el aviso de revisar Gmail) | verde |
| RF-53 | casos :24553, :24562, :24658; T20 (la entrada reconoce un envío que sí salió); demo (reintentar lo volvió a la cola y salió una sola vez) | verde |

### Respuestas fuera de Kontrola

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-54 | caso :24294; T10; demo paso 6 (Diego respondió desde Gmail: «Respondido fuera de Kontrola») | verde |
| RF-55 | casos :24286, :24294; T19 (409); demo paso 6 (aprobar: 409 «Este correo ya se respondió desde Gmail…») | verde |
| RF-56 | T17 (`desdeGmail`); T23 (la respuesta marcada en el hilo); demo paso 6 (entró como saliente «desde Gmail») | verde |

### Quién ve qué

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-57 | caso :24332; T17, T22; demo paso 7 (almacenista: 403 y sin «Correo» en el menú; residente de otra obra: 404) | verde |
| RF-58 | caso :24332; T17, T18, T19, T21 (otra obra: 404 en bandeja, hilo, adjunto y acciones); demo paso 7 | verde |
| RF-59 | caso :24316; T14 (el redactor trabaja con una sesión de servicio de esa obra y el alcance fijo) | verde |

### Reglas transversales

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-60 | ninguna ruta ni módulo del correo borra filas: el único `DELETE` (quitar de la lista fija) es una baja lógica con quién; descartados y reemplazados quedan con su estado (T18) | verde |
| RF-61 | el flujo solo llama a Gmail para leer (perfil, lista, correo, adjunto) y para `messages/send`; no marca, no mueve, no etiqueta ni borra | verde |
| RF-62 | casos :8673, :24434; demo (freno en 0: siguen entrando correos) | verde |
| RF-63 | casos :24258, :24434; demo (freno en 0: «Esperando redacción», 0 tokens, y el pulso lo dice en `sinIa`) | verde |
| RF-64 | caso :24434; T12; T26 (el PDF del correo se leyó con IA con `DRIVE_LECTURA_ACTIVA=0`) | verde |
| RF-66 | caso :24434; T12; demo (con el freno en 0 el pulso contó los PDF en `esperanIa`; con el freno en 1 se leyeron) | verde |

## Requisitos no funcionales

- **Menos de 15 minutos de punta a punta:** la entrada corre cada 5 minutos y el pulso a los 2 minutos de cada
  entrada. En la demo, el pulso clasificó y redactó dos correos en unos 2 minutos. **Cumple por diseño:** no se
  cronometró con los disparadores activos.
- **La respuesta sale en menos de 5 minutos:** la salida corre cada minuto. En la demo pasaron 22 s entre la
  aprobación (20:43:51) y el envío (20:44:13).
- **25 MB:** RF-2 y RF-48 (casos :24218 y :24415; T9: lo de 30 MB no se pide y se abre en Gmail).
- **Español y tokens del panel:** pantallas de la T22 a la T25, en Chrome.
- **Costo** (medido en la T27; tope, porque los tokens de entrada cuentan la caché a precio completo):
  - clasificar con IA: ≈0,005 USD por correo;
  - redactar: 0,03 a 0,10 USD por borrador, ≈0,05 en promedio;
  - un correo que se responde: ≈0,06 USD;
  - un PDF adjunto: ≈0,009 USD por página;
  - con 20 correos para responder al día: unos 35 USD al mes. Cuántos llegan es una duda abierta.

## Alcance

- **Nada fuera de la spec.** Además del plan, solo hay piezas que la sostienen:
  - `GET /api/panel/correo/buzones` y el aviso de entrega atrasada (RF-11, RF-43);
  - el estado «Enviando» (D7);
  - `compose.yaml` y `.env.ejemplo` con el token y el freno.
- **Cambios frente al plan, anotados en sus tareas:**
  - la lista fija va **por obra** y no por buzón (T21);
  - reintentar se hizo en la T20 y no en la T18;
  - el flujo usa la API REST de Gmail con nodos HTTP y no el nodo de Gmail, para mandar el `partId` de cada
    adjunto (T9) y responder en el hilo con un MIME propio (T26).

  Ninguno cambia un RF.
- **Fuera de alcance, sigue fuera:**
  - no se escriben correos nuevos;
  - nada sale sin aprobación;
  - el flujo no toca el Gmail salvo para enviar;
  - un solo buzón;
  - solo Gmail;
  - nada por WhatsApp;
  - el asistente no habla de los correos;
  - no hay avisos fuera del panel;
  - el freno del Drive no se tocó.

## Constitución

| Principio | Estado |
| --- | --- |
| 1 Local-first | sin cambios en el móvil |
| 2 La spec manda | ver Alcance; los cambios D7 a D10 entraron por la spec |
| 3 Una regla, un sitio | las reglas viven en `shared/rules/correo.ts` y `permisos.ts`, con sus 32 casos; las pantallas usan las mismas (`botonesDelBorrador`, `botonesDelEnvio`, `alcanceDelPatron`) |
| 4 Nada se borra | correos, borradores, correcciones, envíos y la lista fija se conservan con su estado (RF-60) |
| 5 Puerta de calidad | en verde |
| 6 Fronteras duras | guardia propia de la integración con su token; los secretos solo en `+api.ts` y el servidor; el export no trae ningún valor secreto |
| 7 Español | todo en español, con los tokens del panel |
| 8 Sin dependencias nuevas | `package.json` no cambió |

## Observaciones

- **`ANTHROPIC_API_KEY` en el código del navegador, solo el nombre.** `motivoSinIaDelCorreo` vive en
  `shared/rules/correo.ts`, que también usa la pantalla, y su aviso nombra la variable («Falta
  ANTHROPIC_API_KEY: …») para que quien opera n8n sepa qué falta. El valor de la llave no está en `dist/client`.
  El caso :24446 exige que el aviso la nombre. Si se quiere que el `grep` por nombre salga vacío, se puede mover
  ese aviso a un módulo de servidor; no cambia ningún RF.
- **La entrada copia también los adjuntos de las respuestas que salieron de Kontrola.** Visto en la T26: el
  adjunto ya estaba en Kontrola, queda una copia duplicada en R2 y el pulso la manda a leer. Con un PDF, son unos
  0,009 USD por página de más. No rompe ningún RF; se puede afinar marcando esos adjuntos como ya leídos.
- Anotados en sus tareas, sin cambiarlos:
  - al residente que intenta descartar se le responde la frase de aprobar (T18);
  - mientras se busca, la cuenta dice «1 registro» y no «1 de 3» (T22);
  - la ventana de la lista fija se comprobó leyendo la página, porque Chrome no tomaba capturas (T25): falta
    una mirada al diseño.

## Pendientes que no bloquean el cumplimiento

Son del despliegue y de la conexión del buzón real, que la spec deja para después de la demo.

- **Las dudas abiertas de la spec:**
  - cuántos días de historial se traen al conectar el buzón: el flujo trae 2 y se sube `dias` para una vuelta;
  - cuántos correos llegan al día (para el costo);
  - si hace falta avisar fuera del panel, y desde cuántas horas un correo cuenta como atrasado;
  - quién del consorcio autoriza el Gmail (`consorciomagdalena787@gmail.com`).
- **Desplegar:**
  - la migración `0052` en `preoperaocc`;
  - el `compose.yaml` nuevo en el VPS;
  - un token de producción;
  - el flujo y sus dos credenciales en el n8n del VPS;
  - el cliente OAuth con la app de Google **publicada**: «en prueba» vence a los 7 días;
  - el freno `CORREO_REDACCION_ACTIVA` en 0 hasta que se decida el costo.
- **Fuera de esta spec (de la 052):** `/api/panel/media/[id]` sirve los `.txt` sin `charset=utf-8` y el navegador
  muestra mal las tildes.
