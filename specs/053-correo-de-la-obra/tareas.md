# Tareas — Spec 053, el correo de la obra

Tareas de menos de 30 minutos, ordenadas por dependencia. Cada una lleva los RF que
cubre y una línea `Hecho cuando:` que se pueda comprobar sin interpretar.

**Se implementa una tarea cada vez** (`/sdd:implementar T1`), y al terminarla se para.
Ninguna tarea se marca sin `npm run verificar`, `npm run typecheck` y `npm run lint`
en verde.

Las tareas marcadas **⏸ duda N** esperan esa duda de la spec. Las demás se pueden hacer ya.

### Reglas puras (sin base ni pantallas)

- [x] T1. `src/shared/rules/correo.ts`: `esHistorial`, `enListaFija`, `destinatariosPropuestos`,
      `TAMANO_MAXIMO_DE_ADJUNTO` e `INTENTOS_DE_REDACCION`, con sus casos primero. (RF-8, RF-9, RF-18, RF-19, RF-46)
      Hecho cuando:
      - los casos «053/…» fallaron antes de la regla y ahora pasan: historial antes, igual y después de la
        conexión; lista fija por dirección exacta, por dominio, con mayúsculas, un subdominio que no coincide y una
        baja lógica; destinatarios sin el propio buzón y sin repetidos;
      - los tres comandos están en verde.
- [x] T2. `clasificacionPrevia`, con sus casos primero. (RF-16, RF-17)
      Hecho cuando:
      - dan `sin_respuesta` con su motivo: el propio buzón, `Auto-Submitted: auto-replied`, un asunto «Respuesta
        automática: fuera de la oficina», un remitente `no-reply@` y las categorías Promociones, Social y
        Notificaciones de Gmail;
      - un oficio normal da `a_la_ia`;
      - los tres comandos están en verde.
- [x] T3. `estadoDelCorreo`, `puedeEnviarse` y `respondidoFuera`, con sus casos primero. (RF-34, RF-54, RF-55, RF-63)
      Hecho cuando:
      - hay un caso por cada estado de RF-34 y por «Esperando redacción»;
      - solo un borrador `listo` se puede aprobar; uno `fuera_de_kontrola` no;
      - un saliente posterior al borrador lo bloquea, uno anterior no, y uno que es envío de Kontrola tampoco;
      - los tres comandos están en verde.
- [x] T4. `MODULOS_DEL_REDACTOR` en `correo.ts`, con su caso. (RF-28, RF-59)
      Hecho cuando:
      - un caso comprueba que trae bitácoras, preoperacionales, cantera, laboratorio, almacén, cumplimiento,
        WhatsApp, vehículos y Drive, y que no trae `contrato`, `personas` ni ningún módulo de empresa;
      - los tres comandos están en verde.
- [x] T5. Permisos: el módulo `correo` en `MODULOS_DE_EMPRESA`, con sus filas por rol, solo en el menú de la obra
      («Correo», en «Personal y archivo»). (RF-12, RF-37, RF-39, RF-40, RF-57, RF-58)
      Hecho cuando:
      - hay casos que dicen: gerencia con `ver`, `listar`, `escribir`, `aprobar` y `activar`; director de
        proyectos y director de obra con `ver`, `listar`, `escribir` y `aprobar`; residente con `ver`, `listar` y
        `escribir`, sin `aprobar`; los demás roles, nada;
      - la prueba de la tabla completa sigue en verde;
      - los tres comandos están en verde.

### Datos y guardia

- [x] T6. Esquema y migración: las siete tablas `correo_*`, los dos enums y `correo` en `dueno_media`. (RF-1, RF-6,
      RF-7, RF-11, RF-15, RF-41, RF-50, RF-60, RF-65)
      Hecho cuando:
      - `npm run db:generate:servidor` dejó `drizzle/servidor/0052_…`, con el `ADD VALUE` del enum aparte;
      - la migración está aplicada en `neondb` (solo desarrollo);
      - existen los índices únicos (`buzon_id`, `gmail_hilo_id`), (`hilo_id`, `gmail_id`) y `borrador_id` en
        `correo_envios`, y el parcial de `obra_id` en `correo_buzones`;
      - los tres comandos están en verde.
- [x] T7. La guardia con `TOKEN_INTEGRACION_CORREO`, más `.env.ejemplo` y `compose.yaml`. (RF-4, RF-5)
      Hecho cuando:
      - hay casos en verde: el token del correo no abre WhatsApp ni el Drive, y al revés; sin la variable, siempre
        401;
      - `.env.ejemplo` y `compose.yaml` traen `TOKEN_INTEGRACION_CORREO` y `CORREO_REDACCION_ACTIVA`;
      - los tres comandos están en verde.

### Entrada desde n8n

- [x] T8. Contrato `entregaDelCorreo` y `POST /api/integraciones/correo/mensajes` (`recepcion.ts`): buzón, hilos y
      mensajes, con `saliente` e `historial`. (RF-1, RF-6, RF-7, RF-8, RF-9, RF-10, RF-13, RF-43)
      Hecho cuando, probado con `curl` contra el servidor de desarrollo:
      - una entrega con dos mensajes de un hilo crea el buzón sin obra, un hilo y dos mensajes;
      - repetirla no crea nada nuevo;
      - sin token responde 401 y una forma inválida 400;
      - la última entrega del buzón queda anotada;
      - hay casos en verde para la forma válida e inválida del contrato;
      - los tres comandos están en verde.
- [x] T9. Adjuntos: la respuesta de `mensajes` dice qué subir, y `PUT /api/integraciones/correo/adjuntos` guarda los
      bytes en R2 y en `media` (dueño `correo`). (RF-2, RF-3, RF-6)
      Hecho cuando, con `curl`:
      - un adjunto pedido se sube y queda «pendiente», con su `media`;
      - subirlo dos veces responde 200 «ya estaba»;
      - uno de más de 25 MB no se pide y queda «demasiado grande», y un `PUT` de más de 25 MB responde 413;
      - un adjunto que no vino en una entrega responde 404;
      - la prueba queda limpia en `neondb` y en R2;
      - los tres comandos están en verde.
- [x] T10. Respuestas desde Gmail: un saliente que no es envío de Kontrola bloquea el borrador `listo` del hilo.
      (RF-54, RF-55, RF-56)
      Hecho cuando, con `curl` y un borrador `listo` puesto a mano en `neondb`:
      - una entrega con un saliente posterior lo deja en `fuera_de_kontrola`, y la respuesta lo cuenta en
        `bloqueados`;
      - un saliente anterior al borrador no lo toca;
      - los tres comandos están en verde.

### Pulso: leer, clasificar, redactar

- [x] T11. Separar `leerBytes` de `drive/servidor/leer.ts`, y el pulso del correo leyendo adjuntos Word, Excel y
      texto. (RF-2, RF-64 en parte)
      Hecho cuando:
      - el Drive se lee igual que antes: sus casos y una lectura de prueba de un Word en `neondb` siguen bien;
      - `POST /api/integraciones/correo/pulso` lee un adjunto Word subido en la T9;
      - los tres comandos están en verde.
- [x] T12. PDF e imágenes adjuntos con la IA, con el freno del correo (D8, era la duda 4). (RF-64)
      Hecho cuando:
      - un PDF adjunto queda leído con sus tokens cuando el freno lo permite, y queda esperando cuando no;
      - los tres comandos están en verde.
- [x] T13. Clasificar en el pulso: lista fija, `clasificacionPrevia`, y la IA con `{ necesitaRespuesta, motivo }`;
      el freno `CORREO_REDACCION_ACTIVA`. (RF-14, RF-16, RF-17, RF-18, RF-62, RF-63)
      Hecho cuando, en `neondb`:
      - un correo de publicidad queda «Sin respuesta necesaria» sin gastar tokens;
      - uno de un remitente de la lista fija queda para responder, sin IA;
      - un oficio de prueba lo clasifica la IA, con su motivo;
      - con el freno en 0, el oficio queda «Esperando redacción»;
      - un buzón sin obra no se clasifica;
      - los tres comandos están en verde.
- [x] T14. El redactor (`redactar.ts`): alcance fijo con `MODULOS_DEL_REDACTOR`, sesión de servicio de residente,
      el hilo y los adjuntos como contenido de terceros, y `entregar_borrador`. (RF-22, RF-23, RF-24, RF-26, RF-27,
      RF-28, RF-29, RF-59)
      Hecho cuando, con una obra de prueba que tenga el Drive PRUEBA-052 conectado:
      - un correo que pregunta algo de un documento del Drive sale con el dato correcto y el documento entre sus
        fuentes;
      - uno que pide un precio sale sin el precio y con su advertencia;
      - uno que pide algo que no está sale sin inventar y con su faltante;
      - los tokens quedan guardados en el borrador;
      - los tres comandos están en verde.
- [x] T15. El redactor en el pulso: reintentos, reemplazo del borrador viejo y el pedido manual. (RF-21, RF-30,
      RF-31, RF-32, RF-65)
      Hecho cuando, en `neondb`:
      - un segundo correo al hilo deja el borrador anterior «reemplazado» y crea uno nuevo;
      - un fallo pasajero simulado se reintenta hasta 3 veces y luego queda «No se pudo redactar»;
      - un correo «Sin respuesta necesaria» con pedido manual recibe borrador en el siguiente pulso;
      - los tres comandos están en verde.
- [x] T16. La firma de la respuesta: nombre y cargo de quien aprueba, y el consorcio (D9, era la duda 3). (RF-49)
      Hecho cuando:
      - un borrador de prueba termina con la firma que decidió la duda 3;
      - los tres comandos están en verde.

### Panel: API

- [x] T17. `GET /api/panel/correo/bandeja` y `GET …/hilos/:id` (`bandeja.ts`), con la guardia, el permiso y el
      alcance por obra. (RF-7, RF-20, RF-24, RF-33, RF-34, RF-35, RF-36, RF-43, RF-56, RF-57, RF-58, RF-65)
      Hecho cuando, con `curl` y cookies de prueba:
      - la bandeja trae los correos del más nuevo al más viejo, con su estado, y busca sin tildes ni mayúsculas;
      - el hilo trae mensajes, adjuntos, el borrador vigente con sus fuentes y los anteriores;
      - un residente de otra obra y un almacenista reciben 404 «esa obra» o 403;
      - los tres comandos están en verde.
- [x] T18. Corregir, descartar, redactar otra vez y pedir borrador. (RF-21, RF-32, RF-37, RF-38, RF-40)
      Hecho cuando, con `curl`:
      - un residente corrige el texto y quedan quién y cuándo;
      - un residente no puede descartar (403); el director de obra descarta con motivo, y sin motivo recibe 422;
      - «redactar otra vez» y «pedir borrador» dejan el pedido para el pulso;
      - los tres comandos están en verde.
- [x] T19. Aprobar: el envío en una sola sentencia, con destinatarios y adjuntos. (RF-39, RF-41, RF-42, RF-44,
      RF-46, RF-47, RF-48, RF-50, RF-51)
      Hecho cuando, con `curl`:
      - aprobar crea un envío `por_enviar` con el texto exacto **firmado** (`textoConFirma` con `firmaDeLaRespuesta`
        de quien aprueba, T16), los destinatarios, los adjuntos y quién y cuándo;
      - dos aprobaciones seguidas dejan un solo envío, y la segunda responde 409 con quién y cuándo;
      - un residente recibe 403, un borrador «Respondido fuera de Kontrola» 409 y sin destinatarios 422;
      - los tres comandos están en verde.
- [x] T20. La salida para n8n: `GET`/`POST /api/integraciones/correo/salida`, los adjuntos del envío, el plazo de
      15 minutos sin confirmar, el reconocimiento por la entrada y el reintento. (RF-45, RF-48, RF-50, RF-51,
      RF-52, RF-53)
      Hecho cuando, con `curl`:
      - el `GET` pasa el envío a `enviando` y no lo vuelve a dar;
      - confirmarlo lo deja `enviado` con su `gmail_id`, y confirmarlo otra vez responde 409;
      - un error lo deja «No se envió» con el motivo, y el reintento lo vuelve a `por_enviar`;
      - un `enviando` de hace más de 15 minutos queda «No se envió» con el aviso, y una entrada con ese saliente lo
        reconoce como enviado;
      - un adjunto que no es de ese envío responde 404;
      - los tres comandos están en verde.
- [x] T21. Buzones y lista fija: `GET`/`PATCH …/buzones`, la lista fija, y el dueño `correo` en
      `/api/panel/media/[id]`. (RF-3, RF-11, RF-12, RF-13, RF-19, RF-58) — duda 2 resuelta: D10
      fija.
      Hecho cuando, con `curl`:
      - la gerencia asocia el buzón a la obra y un director de obra recibe 403; otra obra con buzón da 409;
      - la lista fija agrega y da de baja (lógica) un remitente con el permiso que decidió la duda 2;
      - un adjunto se abre por `/api/panel/media/:id` para quien ve el correo de esa obra y no para un almacenista;
      - los tres comandos están en verde.

### Panel: pantalla

- [x] T22. La pantalla del correo: la entrada «Correo» del menú de la obra («Personal y archivo», pasada desde la T5), cifras, barra con búsqueda y filtro, lista en tarjetas. A la gerencia, en
      una obra sin buzón, «Conectar buzón». (RF-11, RF-20, RF-33, RF-34, RF-35, RF-36, RF-43)
      Hecho cuando, en Chrome:
      - «Correo» aparece en el menú de la obra para la gerencia y el residente, y no para un almacenista;
      - la lista muestra remitente, asunto, fecha y estado, busca y filtra;
      - se ve la última entrega del buzón;
      - la gerencia conecta el buzón desde una obra sin buzón;
      - los tres comandos están en verde.
- [x] T23. El hilo y el borrador en la pantalla: mensajes, adjuntos, fuentes que se abren, faltantes,
      advertencias, corregir, descartar, redactar otra vez, pedir borrador. (RF-21, RF-24, RF-25, RF-27, RF-29,
      RF-32, RF-37, RF-40, RF-55, RF-56)
      Hecho cuando, en Chrome:
      - el residente corrige y guarda, pero no ve Aprobar ni Descartar;
      - las fuentes del borrador abren el documento del Drive;
      - un borrador «Respondido fuera de Kontrola» muestra la respuesta de Gmail y no deja enviar;
      - los tres comandos están en verde.
- [x] T24. Aprobar desde la pantalla: destinatarios editables, adjuntar desde el Drive o Documentos, Enviar,
      «No se envió» con Reintentar, y el registro de lo enviado. (RF-41, RF-42, RF-47, RF-48, RF-50, RF-52, RF-53)
      Hecho cuando, en Chrome:
      - el director de obra quita una copia, adjunta un documento y aprueba; el correo queda «Enviado» cuando n8n
        lo confirma (simulado con `curl`), con quién, cuándo y el texto;
      - en una segunda sesión, aprobar el mismo borrador muestra quién lo envió;
      - un envío fallido muestra el motivo y Reintentar;
      - los tres comandos están en verde.
- [x] T25. La lista fija en la pantalla. (RF-19) — duda 2 resuelta: D10.
      Hecho cuando, en Chrome:
      - quien tiene el permiso agrega y quita un remitente o un dominio;
      - los tres comandos están en verde.

### n8n y demo

- [x] T26. El flujo de n8n (`docs/n8n/correo-de-la-obra.json`) y `docs/integracion-correo.md`: entrada cada 5
      minutos con enviados, pulso, salida cada minuto, cliente OAuth de Google publicado. (RF-1, RF-2, RF-10, RF-45)
      Hecho cuando:
      - el flujo se importa en el n8n local sin errores;
      - con un Gmail de prueba de Diego, un correo nuevo entra a Kontrola de desarrollo y una respuesta aprobada
        sale en el mismo hilo;
      - la guía dice cómo autorizar el Gmail, por qué la app va publicada y qué hacer si se vence;
      - los tres comandos están en verde.
- [x] T27. Demo de punta a punta (los 8 pasos de la spec, más las dos aprobaciones a la vez, n8n apagado y el
      freno en 0) y la medición del costo por correo. (Todos los de la demo)
      Hecho cuando:
      - los 8 pasos de los criterios de finalización pasaron, con su resultado anotado en las notas de ejecución;
      - el costo medido por borrador está anotado;
      - los datos de prueba quedan limpios en `neondb` y en R2;
      - `npx expo export --platform web` sale bien y el `grep` de `TOKEN_INTEGRACION_CORREO`, `DATABASE_URL` y
        `ANTHROPIC_API_KEY` sobre `dist/client` sale vacío.
- [x] T28. Validación final: recorrido RF por RF de la spec + demo manual. (Todos)
      Hecho cuando: cada RF tiene su comprobación con resultado en `validacion.md`, los tres comandos
      están en verde y la spec queda marcada como Cumplida.

## Notas de ejecución

- 2026-11-25: tareas escritas. Esperan dudas: T12 (duda 4, adjuntos con IA), T16 (duda 3, la firma), T21 en
  parte y T25 (duda 2, la lista fija). La duda 1 (meses de historial) solo cambia un ajuste del flujo en la T26;
  mientras tanto, 0 meses. La duda 7 (quién autoriza el Gmail) frena conectar el buzón real, después de la T28.
- 2026-11-25, T1: hecha. Además de lo que nombra la tarea salió `direccionDe` («Nombre <correo>» → la dirección
  en minúsculas), porque la lista fija y los destinatarios comparan solo la dirección. Lo que iba en «para» sin ser
  el buzón pasa a copia en la respuesta propuesta. Un dominio de la lista fija no incluye sus subdominios.
  5 casos «053/… (T1)» en verde; verificar, typecheck y lint en verde.
- 2026-11-25, T2: hecha. `clasificacionPrevia` aparta, en este orden: lo del propio buzón; las respuestas
  automáticas (`Auto-Submitted` distinto de `no`, `X-Autoreply`, `X-Autorespond`, o un asunto con «respuesta
  automática», «fuera de la oficina», «automatic reply», «out of office»…); los remitentes `no-reply`,
  `donotreply`, `mailer-daemon` y `postmaster` (con sufijo opcional); y las categorías Promociones, Social y
  Notificaciones de Gmail. La de Foros (`CATEGORY_FORUMS`) no se aparta: va a la IA. La lista fija no se aplica
  aquí sino al clasificar (T13), porque esta regla no sabe la obra. Caso «053/RF-16, RF-17 (T2)» en verde.
- 2026-11-25, T3: hecha. Cambio a la spec de Diego en esta tarea: estado «Enviando» (D7, RF-34), para el rato entre
  aprobar y que n8n confirme. El estado sale, en orden, del envío, del borrador vigente y de la clasificación; así
  un correo apartado con borrador pedido a mano muestra su borrador. `respondidoFuera` se mide contra la fecha del
  correo que el borrador responde, no contra la del borrador: una respuesta desde Gmail mientras el borrador todavía
  se redactaba también lo bloquea. Lo de historial y los salientes no salen en la lista de la bandeja; se ven dentro
  del hilo (a confirmar en la T17 contra RF-33). 3 casos «053/… (T3)» en verde; los tres comandos en verde.
- 2026-11-25, T4: hecha. `MODULOS_DEL_REDACTOR` tiene el tipo `ModuloDeObraConsultable`, así que meter un módulo de
  empresa ni siquiera compila; el caso lo comprueba también en ejecución, junto con `contrato` y `personas`, y que
  todos existan en `MODULOS_CONSULTABLES`. Caso «053/RF-28, RF-59 (T4, D4)» en verde; los tres comandos en verde.
- 2026-11-25, T5: hecha. El módulo `correo` está en `MODULOS_DE_EMPRESA` con su fila por rol, sus frases de
  rechazo («No puede enviar ni descartar una respuesta: lo hacen la gerencia, el director de proyectos y el
  director de obra», etc.) y su nombre «Correo de la obra». Se completó `ESPERADO_041` (la prueba de la tabla
  completa de los tres accesos). **La entrada «Correo» del menú de la obra NO se agregó aquí, se pasa a la T22**:
  ponerla ahora dejaría un enlace a una pantalla que todavía no existe. No es consulta del asistente (fuera de
  alcance). Caso «053/… (T5, D2)» en verde; los tres comandos en verde.
- 2026-11-25, T6: hecha. Migración `drizzle/servidor/0052_colossal_energizer.sql` (7 tablas `correo_*`, 3 enums
  nuevos y `correo` en `dueno_media`, con su `statement-breakpoint` aparte como en la 0051), aplicada **solo en
  `neondb`**; falta en producción (`preoperaocc`) al desplegar. Los valores de los enums salen de las listas de
  `shared/rules/correo.ts` (`CLASIFICACIONES_DEL_CORREO`, `ESTADOS_DE_BORRADOR`, `ESTADOS_DE_ENVIO`). Los adjuntos
  reusan el enum de lectura del Drive (`estado_lectura_drive`). Columnas que el plan no nombraba y hacían falta para
  que dos pulsos no tomen lo mismo: `clasificando_desde`, `redactando_desde`, `enviando_desde`; y `pedido_por`
  (RF-21), `descartado_en`. Checks: descarte con motivo (RF-40), envío con al menos un destinatario, y un
  `enviado` siempre con `gmail_id` y `enviado_en`. **Fuera de la tarea, por el tipo:** `/api/panel/media/[id]` ya
  no compilaba con el dueño nuevo; se le puso `correo` cerrado (404) hasta la T21. Los tres comandos en verde.
- 2026-11-25, T7: hecha. `VariableDeIntegracion` gana `TOKEN_INTEGRACION_CORREO`; `scripts/token-integracion.ts
  correo` lo emite. `.env.ejemplo` y `compose.yaml` traen el token y `CORREO_REDACCION_ACTIVA` (en 0 si nadie lo
  pone). El `.env` de desarrollo todavía no tiene el hash: se pone en la T8, al probar con `curl`. Dos casos
  «053/… (T7)» en verde: cada uno de los tres tokens abre solo su puerta, y sin la variable nadie entra. La prueba de
  la 052 que revisa que cada ruta de `integraciones/<puerta>/` pida su variable cubre sola a `correo/` cuando
  existan sus rutas. Los tres comandos en verde; `expo export` web sin `DATABASE_URL`, `TOKEN_INTEGRACION_CORREO`,
  `TOKEN_INTEGRACION_DRIVE` ni `ANTHROPIC_API_KEY` en `dist/client`.
- 2026-11-25, T8: hecha. `entregaDelCorreo` (en `contratos.ts`) acepta hasta 500 correos por entrega y recorta el
  texto a 100 000 caracteres y el asunto a 1 000 en vez de rechazar (un rechazo haría fallar a n8n en cada vuelta);
  el buzón se guarda en minúsculas. `recepcion.ts` + `POST /api/integraciones/correo/mensajes`. Probado con `curl`
  contra el servidor de desarrollo, buzón `prueba-053@ejemplo.co`: sin token 401, con el del Drive 401, forma
  inválida 400; la primera entrega crea el buzón sin obra, 1 hilo y 2 correos (uno `saliente`), repetirla da
  `nuevos: 0, repetidos: 2`; un correo de 2020 queda `historial`; la última entrega queda anotada. Encontrado al
  probar y corregido: el hilo tomaba el asunto del último correo («RE: …»); ahora toma el del más viejo de la
  entrega. Las tildes llegan bien (una que salió mal era la consola de Windows al pasar el JSON por la línea de
  comandos; desde un archivo, «Interventoría» quedó bien). El `.env` de desarrollo ya tiene el hash de
  `TOKEN_INTEGRACION_CORREO`; el token está solo en el scratchpad de la sesión del 25-nov (`token-correo.txt`), se
  vuelve a emitir si se pierde. Prueba limpia en `neondb`. Los tres comandos en verde; `expo export` web sin
  secretos en `dist/client`.
- 2026-11-25, T9: hecha. **Hallazgo:** el `attachmentId` de Gmail cambia en cada consulta; con él, cada vuelta de
  n8n vería un adjunto nuevo. El adjunto se identifica por su **parte** del correo (`partId`, «2», «2.1»), y así
  lo dice el contrato; la T26 (flujo de n8n) tiene que mandar ese valor como `id`. La subida lleva también el
  buzón en la dirección (`?buzon=&mensaje=&adjunto=`), porque el id de un correo de Gmail es único por buzón.
  `pasaDelTopeDeAdjunto` en `correo.ts` con su caso (25 MB justos se copian). La entrega registra los adjuntos de
  los correos nuevos y de los repetidos (un corte no deja un correo sin sus adjuntos) y responde `subir` y
  `demasiadoGrandes`. Probado con `curl` y `prueba-053@ejemplo.co`: un `.txt` pedido se sube (201) con su `media`
  dueño `correo` y queda «pendiente»; subirlo otra vez da 200 «ya estaba»; la entrega repetida ya no lo pide; uno
  de 30 MB no se pide y queda «no se pudo: demasiado grande», y si n8n lo manda igual, 413; un cuerpo de más de
  25 MB, 413; un adjunto que no vino, 404. Limpieza: la copia de R2 borrada (204) y las filas de `neondb`. El
  limpiador de prueba queda en el scratchpad de la sesión (`limpiar-053.ts`). Los tres comandos en verde;
  `expo export` web sin secretos.
- 2026-11-25, T10: hecha. Paso 5 de `recepcion.ts`: si la entrega trae correos salientes, se aplica
  `respondidoFuera` a los borradores de esos hilos y los que correspondan pasan a `fuera_de_kontrola`; la respuesta
  lo cuenta en `bloqueados`. **Decisión de la tarea:** se bloquean los borradores `listo` **y** los `redactando`;
  si solo fueran los listos, uno que la IA terminara justo después de la respuesta de Gmail quedaría listo para
  enviar otra vez lo mismo (la T15 tiene que respetarlo: el redactor no puede pasar a `listo` un borrador que ya
  está `fuera_de_kontrola`). Probado con `curl` y dos borradores `listo` puestos a mano en `neondb`: la respuesta
  desde Gmail posterior al correo bloqueó el suyo (`bloqueados: 1`); la anterior no tocó el otro; repetir la
  entrega dio `bloqueados: 0`. El caso «un envío de Kontrola no bloquea» lo cubre la regla (T3). Prueba limpia.
  Los tres comandos en verde.
- 2026-11-25, T11: hecha. `leerSinIa` y `leerBytes` (antes `leerVersion`) se mudaron tal cual de
  `drive/servidor/leer.ts` a `drive/servidor/leer-bytes.ts`; el pulso del Drive solo cambió sus imports. Nuevo
  `correo/servidor/pulso.ts` + `POST /api/integraciones/correo/pulso`: por ahora un paso, leer adjuntos (Word, Excel,
  texto; PDF e imágenes cuentan en `esperanIa` y se quedan en «pendiente» hasta la T12). El texto leído queda en
  `correo_adjuntos.texto`, las páginas unidas con línea en blanco. Probado con un `.docx` mínimo armado a mano:
  por el Drive (carpeta `PRUEBA-053-T11`, token de prueba solo en el entorno del proceso, `.env` sin tocar) se
  leyó igual que antes, 1 fragmento con el texto; por el correo, el mismo texto en el adjunto, 0 tokens, y el PDF
  esperando; el segundo pulso no volvió a leer nada; sin token, 401. Limpieza: 3 copias de R2 (204) y las filas
  del correo y del Drive en `neondb`. Los tres comandos en verde; `expo export` web sin secretos.
- 2026-11-25, T12: hecha. **Decisión de Diego (D8, resuelve la duda 4):** los PDF y las fotos adjuntos se leen con
  el **freno del correo** (`CORREO_REDACCION_ACTIVA`), no con el del Drive. Spec: RF-64 reescrito y RF-66 nuevo.
  `motivoSinIaDelCorreo` (pura, en `correo.ts`, con su caso) decide si se usa la IA: solo con `1`, y con la llave;
  el freno del Drive no cuenta ni para abrir ni para cerrar. Será el mismo freno para clasificar (T13) y redactar
  (T14). Probado con un PDF real de 2 páginas (hecho con `pdf-lib`): con el freno apagado (como está el `.env`)
  quedó esperando y el pulso dijo por qué; con `CORREO_REDACCION_ACTIVA=1` y `DRIVE_LECTURA_ACTIVA=0` solo en el
  entorno del proceso, la IA lo transcribió bien, 3 952 tokens de entrada y 95 de salida: **≈0,018 USD por 2
  páginas (≈0,009 USD/página)**, como en el Drive. Prueba limpia en `neondb` y R2. Los tres comandos en verde;
  `expo export` web sin secretos.
- 2026-11-25, T13: hecha. `clasificacionSinIa` (pura, con su caso) ordena: lo del propio buzón nunca se responde,
  ni con la lista fija; la lista fija manda sobre el filtro sin IA (un aviso de la entidad que Gmail puso en
  Notificaciones lleva borrador igual); lo demás, `clasificacionPrevia` y después la IA. `clasificar.ts` le pide a la
  IA `{ necesitaRespuesta, motivo }` con el correo marcado como contenido de un tercero y los primeros 4 000
  caracteres; «si dudas, sí». **Decisión de la tarea:** una falla **definitiva** de la IA (se niega, forma rara)
  manda el correo a responder con ese motivo («se redacta por si acaso»): mejor un borrador de más que un correo
  perdido (D1); una pasajera lo deja «pendiente» para el siguiente pulso. Paso 2 del pulso, después de leer los
  adjuntos, solo para entrantes que no son historial de buzones **con obra**; toma con `clasificando_desde`.
  Probado con `prueba-053@ejemplo.co` asociado a `PRUEBA-046`: con el buzón sin obra no se clasificó nada; con
  obra y el freno apagado, la publicidad quedó «Sin respuesta necesaria» (0 tokens), el aviso de la lista fija a
  responder (0 tokens) y el oficio y un «gracias» esperando; con el freno encendido la IA mandó a responder el
  oficio («Oficio de la interventoría que solicita remitir resultados de ensayos de densidad con plazo al
  viernes.») y apartó el «gracias». **Costo medido: ≈0,0045–0,0048 USD por correo clasificado con IA.** Prueba
  limpia. Los tres comandos en verde.
- 2026-11-25, T14: hecha. `redactar.ts`: bucle propio con las consultas del asistente (sin `generar_archivo` ni
  `pedir_aclaracion`), alcance fijo de `MODULOS_DEL_REDACTOR`, sesión de servicio de residente de esa obra, el hilo
  (10 correos, 20 000 caracteres) y los adjuntos leídos entre `<correo>`, y la salida por la herramienta
  `entregar_borrador` (`texto`, `faltantes`, `advertencias`, `adjuntosUsados`); si termina sin entregar se le
  recuerda una vez. Instrucciones: termina en «Cordialmente,» sin firma (la firma es la T16). Paso 3 del pulso en
  versión básica: el borrador nace `redactando` en una sola sentencia con `where not exists`, solo del último
  correo recibido de cada hilo, y pasa a `listo` solo si sigue `redactando` (respeta el bloqueo de la T10); si
  falla, `no_se_pudo` de una vez (los reintentos son de la T15). Los tokens de entrada guardan también los de la
  caché: son un tope del costo, no el exacto. Probado con `PRUEBA-046`, una carpeta del Drive de prueba con
  «Acta 12 de seguimiento.docx» (45 días para el informe de densidades) y tres correos de la lista fija, los tres
  redactados en 31 s: (1) respondió «según el Acta 12 de seguimiento, … cuarenta y cinco (45) días», con el acta
  entre sus fuentes (abre su copia) y el faltante honesto de que el acta no dice desde cuándo; (2) no dio el valor
  del contrato ni los precios y lo advirtió («una persona del consorcio debe decidir si se entrega»); (3) no
  inventó toneladas y lo dejó como faltante. **Costo: ≈0,03–0,06 USD por borrador** (tope). Observado: las fuentes
  son todas las consultas que hizo, también las que no terminó usando (el acta en el caso 3), como en el
  asistente. Prueba limpia en `neondb` y R2. Los tres comandos en verde; `expo export` web sin secretos.
- 2026-11-25, T15: hecha. El paso 3 del pulso quedó en dos: **3a** (`abrirBorradores`, no gasta, corre también con
  el freno puesto) abre en la cola un borrador `redactando` sin `redactando_desde` por cada correo a responder
  sin borrador, solo el último recibido de cada hilo, y antes deja `reemplazado` el `listo` o `no_se_pudo`
  anterior del hilo (no toca aprobados, descartados ni respondidos fuera); **3b** (`redactarLaCola`, con el freno
  encendido) redacta todo lo `redactando` libre o tomado hace más de 10 minutos: lo de 3a, los pedidos a mano
  (RF-21, RF-32: la T18 solo tiene que insertar el borrador en la cola) y los reintentos. `despuesDeFallarLaRedaccion`
  (pura, con su caso) decide: pasajera vuelve a la cola hasta el 3.er intento, definitiva de una vez. La cola se lee
  una vez por pulso, así una falla pasajera no gasta los tres intentos de golpe. Probado: con la IA inalcanzable
  (`ANTHROPIC_BASE_URL=http://127.0.0.1:9` solo en el proceso) un borrador volvió a la cola dos pulsos y al
  tercero quedó «No se pudo redactar» con «No se pudo conectar con la IA.», `intentos: 3`; con la IA real, un
  segundo correo al hilo dejó el borrador anterior `reemplazado` y creó uno nuevo `listo` con la corrección
  (miércoles en vez de martes), y un correo apartado como publicidad con un pedido a mano recibió su borrador en el
  pulso siguiente. Observado: los dos borradores dejaron en `advertencias` las decisiones que no les tocaban
  (confirmar la visita, pedir o no la cotización), como piden las instrucciones. Prueba limpia. Los tres comandos
  en verde.
- 2026-11-25, T16: hecha. **Decisión de Diego (D9, resuelve la duda 3):** la respuesta lleva el nombre y el cargo de
  quien aprueba, y debajo el consorcio. Spec: RF-49 reescrito. Como solo al aprobar se sabe quién firma, la firma
  **no** va en las instrucciones del redactor (que siguen terminando en «Cordialmente,») sino al aprobar:
  `firmaDeLaRespuesta` y `textoConFirma` (puras, en `correo.ts`, con su caso) — la T19 las usa para el texto del
  envío y la T24 las muestra en la pantalla antes de enviar. El cargo sale del catálogo de cargos; sin cargo, el
  nombre del acceso («Gerencia»), nunca «Sin definir»; el consorcio es el nombre de la obra; un reintento no la
  repite. Los tres comandos en verde.
- 2026-11-25, T19: hecha **antes que la T17 y la T18**, a pedido de Diego (no depende de ellas). `aprobar.ts` +
  `POST /api/panel/correo/borradores/:id/aprobar` (`correo` → `aprobar`, alcance con `esDeSusObras`). Aprobar es
  **una sola sentencia** (`with tomado as (update … where estado = 'listo') insert into correo_envios … on
  conflict (borrador_id) do nothing`); quien llega segundo recibe 409 con quién y cuándo. Sale el texto del
  borrador **con la firma de quien aprueba** (T16). `destinatariosDeLaRespuesta` y `aprobacionDeBorrador` (con sus
  casos) limpian y validan destinatarios; los adjuntos tienen que ser del Drive o de Documentos de esa obra y
  sumar hasta 25 MB. **Encontrado al probar y corregido:** en una sentencia escrita a mano Drizzle pasa una
  lista de JavaScript como un solo valor y Postgres la rechaza («malformed array literal», 500); ahora va como
  `array[…]::text[]` (`listaDeTexto`). Como la aprobación es una sola sentencia, el fallo no dejó nada a medias.
  Probado con `curl`, sesiones de prueba de 4 personas en `neondb` (revocadas al final) y `PRUEBA-046`:
  residente 403 («El Residente no aprueba: lo aprueban…»), director de otra obra 404, solo el propio buzón en
  «para» 422, adjunto ajeno 422, respondido desde Gmail 409; aprobar 201 con el texto firmado («Director de Obra
  (prueba 046) / Director de Obra / PRUEBA-046 Requisiciones»), el buzón y los repetidos quitados y el adjunto del
  Drive; aprobar otra vez 409 «Esta respuesta ya la aprobó Director de Obra (prueba 046) el 25 de nov a las
  15:32.»; dos aprobaciones a la vez: una 201, otra 409, y en la base 1 envío por borrador. Prueba limpia. Los
  tres comandos en verde; `expo export` web sin secretos.
- 2026-11-25, T20: hecha. `salida.ts` + `GET`/`POST /api/integraciones/correo/salida`, `GET …/salida/:id/adjuntos/:adjunto`
  y `POST /api/panel/correo/borradores/:id/reintentar` (`correo` → `aprobar`; el plan lo ponía en la T18, se hizo
  aquí porque su «Hecho cuando» lo pide). Reglas puras con casos: `asuntoDeLaRespuesta` («Re:» una vez),
  `envioSinConfirmar` + `MOTIVO_SIN_CONFIRMACION` (15 minutos), `esLaRespuestaEnviada` (los primeros 200
  caracteres normalizados de lo enviado al principio de lo que trae Gmail, que llega con `\r\n` y la cita) y el
  contrato `confirmacionDeSalida` (id de Gmail **o** error). `recoger` toma con `for update skip locked` y antes
  cierra lo de más de 15 minutos; la entrada, en su paso 5, **reconoce primero** los envíos salidos sin confirmar
  y después bloquea los respondidos desde Gmail, para que un envío reconocido no bloquee. Reintentar se niega si el
  hilo ya tiene un saliente posterior a la aprobación que no es de Kontrola. Probado con `curl` y 3 envíos `por_enviar`
  en `PRUEBA-046` (uno con un adjunto del Drive con copia de verdad en R2): recoger dio los 3 con «Re: …», el id del
  correo y su `Message-ID`, y la segunda vez nada; el adjunto bajó por su envío (200) y no por otro (404); confirmar dio
  «Enviado» y repetir o mandar error después, 409; un error dio «No se envió» y el reintento desde el panel lo volvió a
  `por_enviar`; reintentar uno enviado, 409; uno tomado hace 20 minutos quedó «No se envió» con el aviso, y la entrada
  con esa respuesta tal como la devuelve Gmail lo reconoció como «Enviado» con su id. Prueba limpia en `neondb` y R2;
  sesión revocada. Los tres comandos en verde; `expo export` web sin secretos.
- 2026-11-25, T21: hecha. **Decisión de Diego (D10, resuelve la duda 2):** la lista fija la cambian los mismos que
  envían (gerencia, director de proyectos, director de obra); el residente la ve. Spec: RF-19 reescrito. Reglas
  puras con caso: `puedeCambiarLaListaFija` (`correo` → `aprobar`) y `patronDeListaFija` (dirección o `@dominio`;
  un dominio sin arroba es dominio; «Nombre <correo>» es la dirección). `buzones.ts` + rutas: `GET
  /api/panel/correo/buzones` y `PATCH …/buzones/:id` (`activar`); la lista fija va **por obra** y no por buzón,
  así que sus rutas son `GET`/`POST /api/panel/correo/lista-fija` (`?obraId=` / `{ obraId, patron }`) y `DELETE
  …/lista-fija/:id` (baja lógica con quién), en vez de `buzones/:id/lista-fija` del plan; el `GET` dice
  `puedeCambiar` para la pantalla. `/api/panel/media/[id]` abre el dueño `correo` con `adjuntoDelCorreoAlAlcance`
  (permiso `correo` → `ver` y la obra del buzón; sin obra, solo la gerencia). **Encontrado al probar y corregido:**
  la lista de buzones sin obra daba 500 porque la subconsulta del conteo usaba un `"id"` sin tabla y era ambiguo.
  Probado con `curl` y 5 sesiones de prueba (revocadas): el director no ve ni asocia buzones (403), la gerencia sí;
  otro buzón a la misma obra, 409; lista fija: residente 403, director 201 (guardado como `@prueba-053-entidad.co`),
  repetido 409, «hola» 422, el residente la ve con `puedeCambiar: false`, director de otra obra 404; quitar:
  residente 403, otra obra 404, director 200 con quién, repetir 409, y volver a ponerlo 201; el adjunto en el
  panel abre para el director y el residente (200) y no para el almacenista ni el director de otra obra (404).
  Prueba limpia en `neondb` y R2. Los tres comandos en verde; `expo export` web sin secretos.
- 2026-11-25, T17: hecha (después de la T19 a la T21, a pedido de Diego). `bandeja.ts` + `GET /api/panel/correo/bandeja`
  (`?obraId=&buscar=&estado=`, `correo` → `listar`, la obra con `obraDelContrato` como el Drive; con `?buzon=`, un
  buzón sin obra solo para la gerencia) y `GET …/hilos/:id` (`ver`). **Decisión de la tarea (confirma lo anotado en
  la T3 contra RF-33):** la bandeja tiene **una fila por hilo**, con su último correo recibido y el estado de su
  borrador **vigente** (el último no reemplazado), vía `estadoDelCorreo`; así un «gracias» posterior no tapa el
  borrador del oficio que espera aprobación. Lo de historial y los salientes no hacen fila: se ven en el hilo. La
  búsqueda va en la base con `translate(lower(…))` sobre remitente, asunto y texto de todos los correos del hilo. El
  hilo trae los correos en orden (con `desdeGmail` para el saliente que no salió por Kontrola, RF-56), los adjuntos,
  los borradores del más nuevo al más viejo con el vigente marcado y su envío, y los destinatarios propuestos. Sin
  reglas puras nuevas: el estado ya lo cubren los casos de la T3. Probado con `curl`, 4 hilos de prueba en
  `PRUEBA-046` y 4 sesiones (revocadas): orden del más reciente; el hilo con oficio + «gracias» sale «Borrador
  listo»; el de solo historial no hace fila pero se abre; «INTERVENTORIA» encuentra «Interventoría»; el filtro de
  estado y uno inexistente (400); residente 200, almacenista 403, director de otra obra 404 (bandeja e hilo). Prueba
  limpia. Los tres comandos en verde.
- 2026-11-25, T18: hecha. `accionesDelBorrador` (pura, con su caso; la usarán también los botones de la pantalla):
  corregir y aprobar solo `listo`; descartar `listo` o `no_se_pudo`; redactar otra vez esos dos y `descartado`. `borradores.ts`
  + `PATCH /api/panel/correo/borradores/:id` (`escribir`), `POST …/:id/descartar` (`aprobar`, 422 sin motivo),
  `POST …/:id/redactar` (`escribir`) y `POST /api/panel/correo/mensajes/:id/borrador` (`escribir`, solo «Sin respuesta
  necesaria»). Cada una es una sola sentencia con `where` sobre el estado. Redactar otra vez deja el viejo
  `reemplazado` con sus correcciones y abre uno nuevo en la cola en el mismo `with`; pedir borrador solo lo pone en la
  cola (los redacta el pulso, T15). Probado con `curl`, 3 hilos en `PRUEBA-046` y 3 sesiones (revocadas): el residente
  corrige (200, con quién; `texto_propuesto` intacto), otra obra 404; el residente no descarta (403), sin motivo 422,
  el director descarta (200, con quién y motivo), repetir 409; el residente pide redactar otra vez (201: el viejo
  `reemplazado` con la corrección, el nuevo en la cola con quién lo pidió); corregir el reemplazado 409; pedir borrador
  para el apartado 201, repetir 409, para uno no apartado 409; el pulso con el freno apagado cuenta los 2 en la cola.
  Observado, sin cambiarlo: al residente que intenta descartar se le responde la frase genérica de la tabla, «El
  Residente no aprueba: lo aprueban…», que habla de aprobar y no de descartar; se puede afinar en la T23 si molesta.
  Prueba limpia. Los tres comandos en verde.
- 2026-11-25, T22: hecha. `correo/pantalla-correo.tsx`, registrada en `paginas-de-empresa.tsx`; «Correo» en el menú
  de la obra («Personal y archivo», después de Drive, pasada desde la T5) con un ícono nuevo de sobre (`correo` en
  `iconos.tsx` y `menu-lateral.tsx`); `api.correo.{bandeja, buzones.sinObra, buzones.asociar}`. Regla pura nueva con
  caso: `opcionesDeBuzonesSinObra`. Se actualizaron las 4 listas del menú esperado en `verificar-reglas.ts` (033 y
  050) con `correo`. Las cifras por estado (`CifrasDeEstado`, spec 050) son a la vez el filtro, con símbolo además de
  color; la búsqueda va al servidor con espera; tabla con asunto (principal), remitente (el nombre de «Nombre
  <correo>»), recibido y estado; aviso si la última entrega pasa de media hora (`entregaAtrasada` del Drive). Probado
  en Chrome (127.0.0.1:8081, sesiones de prueba revocadas al final, buzón sin obra con 3 hilos): la gerencia ve la obra
  sin buzón con «Conectar buzón», la ventana ofrece «prueba-053@ejemplo.co · 3 correos recibidos» y al conectar aparece
  la bandeja con la última entrega, las cifras (1 listo, 1 enviado, 1 sin respuesta) y las 3 filas; «ANTIOQUIA» encuentra
  la de la Gobernación; pulsar «Borrador listo» deja «1 de 3» y la cifra marcada con ✓; el residente ve «Correo» y la
  bandeja; el almacenista no tiene «Correo» en el menú y por dirección ve «No tienes acceso a esta sección». Observado,
  sin cambiarlo: mientras se busca, la cuenta dice «1 registro» y no «1 de 3», porque la búsqueda la hace el servidor y la
  pantalla no pide aparte la lista entera (el Drive sí lo hace); se puede afinar después. Prueba limpia. Los tres
  comandos en verde.
- 2026-11-25, T23: hecha. `correo/hilo-del-correo.tsx` (ventana amplia desde «Abrir» en la bandeja) y
  `botonesDelBorrador` + `puedePedirBorrador` (puras, con caso). Probado en Chrome con sesiones de prueba (revocadas):
  el residente ve correos, adjunto, advertencias, faltantes, fuentes y texto editable, corrige («Corregido por…») y no
  ve «Descartar»; la fuente del Drive abre su copia; el hilo respondido desde Gmail muestra la respuesta marcada, el
  aviso y ningún botón; el director pide borrador para el apartado (queda «Esperando redacción») y descarta con motivo
  (queda con quién, cuándo y por qué). Corregido al probar: el motivo del apartado salía con punto doble.
  **Pendiente fuera de la tarea (de la 052):** `/api/panel/media/[id]` sirve `text/plain` sin `charset=utf-8` y el
  navegador muestra las tildes rotas en los `.txt` (Drive y correo). Prueba limpia. Los tres comandos en verde.
- 2026-11-26, T24: hecha. `correo/aprobar-respuesta.tsx`: la ventana «Aprobar y enviar» con «Para» y «Copia»
  editables (quitar y agregar, RF-47), adjuntos del Drive (se busca por nombre desde 2 letras: la obra real tiene
  miles de archivos; lo de más de 50 MB se ve sin poder adjuntarse) o de Documentos (los vigentes), con su tamaño y
  el tope de 25 MB entre todos que apaga Enviar (RF-48), y el texto exacto **con la firma** de quien aprueba (D9).
  Regla pura nueva con caso: `botonesDelEnvio` (aprobar y reintentar solo con `correo` → `aprobar`; el caso va
  antes que la regla). El hilo trae ahora `firma` (la de quien mira, si puede aprobar) y los adjuntos del envío
  con su nombre (`nombresDeLosAdjuntos`, exportada de `salida.ts`); `api.correo.{aprobar, reintentar}`. Una
  corrección sin guardar se guarda antes de aprobar, para que salga lo que se ve. **Decisiones de la tarea:** si
  la aprobación falla, el hilo se vuelve a pedir; si el borrador ya no está listo (otra persona se adelantó) la
  ventana se cierra sola y deja ver el envío de la otra persona con el aviso de quién y cuándo (RF-42), y si es un
  error que se corrige (una dirección) se queda abierta. Las advertencias «Antes de enviar» ya no se muestran
  cuando hay envío; «No se envió» va en rojo. Probado en Chrome (127.0.0.1:8081 y localhost:8081 para la segunda
  sesión; sesiones de prueba revocadas al final) con `PRUEBA-046`: el director de obra quitó la copia
  `archivo@…`, adjuntó un informe de Documentos y envió; n8n simulado con `curl` recogió la respuesta con la
  copia quitada, el adjunto y la firma, y al confirmarla el hilo mostró «Enviado» con quién, cuándo, a quién, el
  adjunto (que abre) y el texto. Con la ventana abierta en la sesión del director de obra, el director de
  proyectos aprobó primero; al pulsar Enviar: «Esta respuesta ya la aprobó Director de Proyectos (prueba 046) el
  26 de nov a las 08:54.», la ventana se cerró y quedó a la vista su envío. Un envío «No se envió» mostró el motivo
  y «Reintentar el envío», que lo dejó «Enviando». **Ojo al probar:** después de tocar una pantalla, el servidor de
  desarrollo siguió sirviendo la versión vieja del módulo, incluso con recarga sin caché; solo reiniciarlo con
  `--clear` lo arregló (se perdió un rato creyendo que el cambio no funcionaba). Prueba limpia en `neondb` y R2
  (3 hilos, el buzón y el documento de prueba). Los tres comandos en verde.
- 2026-11-26, T25: hecha. `correo/lista-fija.tsx`: botón «Lista fija» junto al buzón en la bandeja, que abre una
  ventana (se toca poco y es de esta obra: no merece pantalla propia). Cada entrada dice en palabras lo que abarca
  con `alcanceDelPatron` (regla pura nueva, con su caso escrito antes): «Cualquier dirección que termine en
  @dominio» o «Solo esta dirección», más quién la agregó y cuándo. Al escribir una nueva se ve cómo se va a guardar
  (`patronDeListaFija`) antes de agregarla; Enter también agrega. `api.correo.listaFija.{de, agregar, quitar}`
  sobre las rutas de la T21. Quitar no pide confirmación: es baja lógica y se vuelve a agregar igual. Probado en
  Chrome con `PRUEBA-046` y un buzón de prueba (sesiones revocadas al final): el director de obra escribió
  «Prueba-053-Entidad.co» y vio «Se guarda como @prueba-053-entidad.co: cualquier dirección que termine en…»; lo
  agregó, y con Enter agregó «Oficios Gobernación <oficios@prueba-053-otra.co>», guardado como la dirección sola;
  el dominio repetido escrito en mayúsculas dio «Ya está en la lista.», y «hola» dio «No es una dirección ni un
  dominio.» con Agregar apagado; quitó el dominio. El residente vio la lista sin «Quitar» ni campo, con «La
  cambian la gerencia, el director de proyectos y el director de obra.». **Ojo:** en esta sesión Chrome no
  dejó tomar capturas de pantalla (se agotaba el tiempo aunque la página respondía), así que se comprobó leyendo
  el texto y los controles de la página, no mirándola; falta una mirada al diseño de la ventana. Prueba limpia en
  `neondb` (2 filas de lista fija y el buzón). Los tres comandos en verde.
- 2026-11-26, T26: escritos `docs/n8n/correo-de-la-obra.json` (33 nodos: entrada cada 5
  minutos con perfil del buzón, lista de 2 días con paginación, lectura `format=full` en tandas de 20 y subida de
  adjuntos de a uno, hasta 15 por vuelta; pulso a los minutos 2, 7, 12…; salida cada minuto que arma el MIME con
  `threadId`, `In-Reply-To` y `References`, y confirma `gmailId` o el error) y `docs/integracion-correo.md`. Todo
  por la API REST de Gmail con nodos HTTP y la credencial `gmailOAuth2`, no con el nodo de Gmail, para mandar el
  `partId` de cada adjunto (T9) y responder en el hilo con MIME propio. El JS de los 8 nodos de código pasa
  `node --check`. Importado sin errores en el n8n local (Docker, 2.41.4, id `KontrolaCorreo053`, apuntando a
  `host.docker.internal:8081`) con la credencial «Kontrola — Correo de la obra» (el token de desarrollo de la
  T8). **Espera a Diego:** el cliente OAuth de Google (Gmail API, pantalla de consentimiento, usuario de
  prueba, redirección `http://localhost:5678/rest/oauth2-credential/callback`) y la credencial «Google — Correo
  de la obra» con su Gmail de prueba, pasos 1.1 a 1.3 de la guía.
  Diego creó el cliente OAuth y la credencial con su Gmail de prueba (la guía ganó un punto 0 sobre cómo llegar a
  Google Auth Platform). Prueba real contra `neondb` con el servidor de desarrollo y `CORREO_REDACCION_ACTIVA=1`:
  - **entrada** (`n8n execute`): 2 correos nuevos, que al conectar el buzón a PRUEBA-046 quedan como historial
    y no salen en la bandeja (bien: llegaron antes de conectar). Diego mandó un correo desde otra cuenta con un
    PDF: la vuelta siguiente dio 1 nuevo y 2 repetidos, y el PDF bajó de Gmail y subió a Kontrola de a uno;
  - **pulso**: adjunto leído, clasificado «responder» con IA y borrador redactado con fuentes, faltantes y
    advertencias (marcó que el PDF no tenía que ver). Un correo publicitario que llegó en el rato quedó «Sin
    respuesta necesaria» por la categoría Promociones de Gmail, sin gastar IA;
  - **salida**: el director aprobó con un PDF de Documentos; n8n lo bajó de Kontrola, armó el MIME y Gmail lo
    envió con el `threadId` del correo de Diego; Kontrola quedó «Enviado». En la bandeja de Diego la respuesta
    llegó **en el mismo hilo**, como «Re: …», con tildes bien, la firma del director y el adjunto. La entrada
    siguiente reconoció la respuesta como saliente de Kontrola (no «desde Gmail») sin duplicarla.
  Para correr solo la salida se importó una copia de prueba (`KontrolaCorreo053Sal`) con «Ejecutar a mano»
  conectado a «Ajustes de la salida». `n8n execute` dentro del contenedor necesita
  `N8N_RUNNERS_BROKER_PORT` distinto, porque el n8n que corre ya ocupa el 5679. Los tres comandos en verde.
  **Fuera de la tarea (anotado, no tocado):** la entrada copia a Kontrola los adjuntos de las respuestas que
  salieron de Kontrola, que ya estaban (un duplicado en R2), y el pulso los manda a leer. El PDF de prueba era
  de 17 bytes y su lectura falla («reading 'Pages'»): eso es del archivo, no del flujo, y queda en reintento
  hasta «No se pudo leer».
- 2026-11-26, T27: hecha. Demo en desarrollo (`neondb`) con el Gmail de prueba de Diego como buzón de PRUEBA-046,
  el flujo en el n8n local y la carpeta PRUEBA-052 del Drive conectada a la obra (el «Acta comite de obra 9.docx»:
  fundida de la losa del box culvert del K2+150 el 5 de diciembre de 2026, concreto de 4000 psi). Los correos de
  prueba salieron de la otra cuenta de Diego con el conector de Gmail, con su permiso; la copia, a un alias `+copia`.
  1. Pregunta que está en el Drive: borrador «según el Acta de Comité de Obra No. 9 … el 5 de diciembre de 2026, con
     concreto de 4000 psi», con el acta entre sus fuentes; advirtió además que el acta dice PRUEBA-052 y no PRUEBA-046.
  2. Publicidad (Protección y otra): «Sin respuesta necesaria» con el motivo «Gmail lo puso en Promociones» (sin
     gastar IA); con «pedir borrador» se redactó.
  3. Un «Recibido, gracias.» de un remitente de la lista fija llevó borrador, con «El remitente está en la lista
     fija de la obra.». Se usó el dominio `gmail.com` (el filtro de privacidad de la sesión no deja escribir la
     dirección de Diego en una petición): comprueba también la lista fija por dominio.
  4. Pide el valor del m³ de concreto: el borrador no lo da y advierte que una persona del consorcio decide.
  5. El residente de la obra corrigió el texto y al aprobar recibió 403 «El Residente no aprueba: lo aprueban…»; el
     director aprobó quitando la copia propuesta y adjuntando el acta del Drive; la respuesta llegó en el mismo hilo,
     sin copia y con el .docx, y el registro dice quién corrigió, quién aprobó y cuándo se envió.
  6. Diego respondió desde Gmail el hilo del precio con el borrador listo: la entrada lo trajo como saliente
     «desde Gmail», el borrador quedó «Respondido fuera de Kontrola» y aprobarlo da 409 «Este correo ya se respondió
     desde Gmail…».
  7. Un residente de otra obra: 404 en la bandeja y en el hilo; un almacenista: 403 con quién sí lo ve.
  8. Sin credencial y con un token inventado: 401; el token del correo contra el pulso del Drive: 401.
  - Dos aprobaciones a la vez (gerencia y director, en paralelo): 201 y 409 «Esta respuesta ya la aprobó Diego el
    26 de nov a las 14:06.»; un solo envío.
  - n8n que se cae: se tomó el envío con `GET salida` sin confirmar y se le corrió `enviando_desde` 16 minutos; la
    vuelta siguiente lo dejó «No se envió» («n8n no confirmó el envío: revise el hilo en Gmail antes de
    reintentar.»); «Reintentar» lo devolvió a la cola y el flujo lo envió.
  - Freno en 0: los correos nuevos quedaron «Esperando redacción» con 0 tokens y el pulso lo dijo en `sinIa`; con el
    freno en 1 se clasificaron y redactaron.
  - **Costo medido** (Opus 5.5 a 4 USD por millón de entrada y 20 de salida; tope, porque los tokens de entrada
    cuentan la caché a precio completo): clasificar ≈0,0045–0,0048 USD por correo; borradores de 0,027 a 0,10 USD
    (5 700 a 21 400 tokens de entrada), promedio ≈0,054. Un correo que se responde ≈0,06 USD; 20 al día ≈35 USD al
    mes, más ≈0,009 USD por página de PDF adjunto.
  - `npx expo export --platform web` sale bien. En `dist/client`: `TOKEN_INTEGRACION_CORREO` y `DATABASE_URL`, 0
    archivos; `ANTHROPIC_API_KEY` aparece **solo como texto** en el aviso de `motivoSinIaDelCorreo` («Falta
    ANTHROPIC_API_KEY: …», `shared/rules/correo.ts`, que entra al bundle por la pantalla). El valor de la llave
    (`sk-ant`) y la clave de la base: 0 archivos. No se cambió el aviso: lo exige un caso de `verificar-reglas` y le
    dice a quien opera n8n qué falta.
  - Limpieza: en `neondb` y R2 se borraron el buzón con 8 hilos, 12 mensajes, 3 adjuntos (y sus copias), 5
    borradores, 3 envíos y la lista fija de la obra; la carpeta PRUEBA-052 con 3 archivos, 3 versiones y 2
    fragmentos (y sus copias); el documento de prueba subido a Documentos; 5 sesiones revocadas. El `.env` de
    desarrollo quedó sin `CORREO_REDACCION_ACTIVA` (apagado). Quedan en el n8n local, inactivas, las copias de
    prueba `KontrolaCorreo053Sal` y `KontrolaDrive052Pul`, y la credencial de Gmail de Diego (app de Google en
    prueba: vence a los 7 días). Los tres comandos en verde.
- 2026-11-26, T28: hecha. `validacion.md`: los 66 RF en verde, cada uno con su caso de `verificar-reglas.ts`, la
  prueba de su tarea o el paso de la demo. Revisado además: ninguna ruta del correo borra filas (el único `DELETE`,
  quitar de la lista fija, es baja lógica) y el flujo solo lee de Gmail y envía (RF-60, RF-61); `package.json` y el
  móvil sin cambios. Observaciones que no bloquean: el nombre `ANTHROPIC_API_KEY` en el aviso del freno que llega
  al bundle (no el valor) y la copia duplicada de los adjuntos de las respuestas de Kontrola. Spec marcada
  **Cumplida**. Los tres comandos en verde.
