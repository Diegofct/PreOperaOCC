# Spec 053 — El correo de la obra, respondido con aprobación

> Estado: **Cumplida** el 2026-11-26 (66 de 66 RF, `validacion.md`) · Aprobada el 2026-11-25 · Cambios del mismo día: estado «Enviando» (D7, en la T3) freno de los adjuntos (D8, en la T12) firma (D9, en la T16) y lista fija (D10, en la T21) · Fecha: 2026-11-25 · Primera obra: **Consorcio Magdalena** (en producción), buzón
> `consorciomagdalena787@gmail.com` (un Gmail, no Workspace) · Entrevista del 25-nov: D1 a D6, abajo · Usa el
> contenido del Drive de la spec 052 (RF-38 de esa spec)

## Contexto y objetivo

Al correo del Consorcio Magdalena llegan oficios de la interventoría y del departamento, preguntas de
proveedores y, mezclado con eso, notificaciones automáticas y publicidad. Hoy alguien tiene que leerlo todo,
separar lo que pide respuesta, buscar en el Drive o en Kontrola el dato que le piden y escribir la respuesta a
mano. Eso tarda, y un oficio sin responder a tiempo le puede costar a la obra.

Esta spec hace que Kontrola lea ese correo:
- separa lo que necesita respuesta de lo que no;
- para lo que la necesita, deja un **borrador** escrito con lo que dicen el Drive de la obra, el propio hilo y
  los datos de la obra en Kontrola, diciendo de dónde salió cada dato;
- una persona con autoridad lo revisa, lo corrige si hace falta y lo aprueba;
- **solo entonces** sale la respuesta, en el mismo hilo del correo.

Nada sale sin que una persona lo apruebe. La herramienta de automatización externa (la misma que trae el
WhatsApp y el Drive) solo trae los correos y entrega las respuestas aprobadas. Kontrola decide y guarda el
registro. Se arma por obra, como la 052: hoy se conecta Magdalena, y otra obra podrá conectar su buzón después
sin una spec nueva.

## Usuarios / actores

- **Gerencia** (rol `admin`):
  - asocia un buzón de correo a una obra;
  - ve la bandeja de cualquier obra, corrige, aprueba y envía, o descarta.
- **Director de Proyectos**: ve la bandeja de todas las obras; corrige, aprueba y envía, o descarta.
- **Director de obra**: ve la bandeja **solo de la obra a la que está asignado**; corrige, aprueba y envía, o
  descarta (D2).
- **Residente**: ve la bandeja **solo de la obra a la que está asignado** y corrige borradores, pero **no los
  envía ni los descarta** (D2).
- **Los demás cargos** (almacenista, encargado de planta, laboratorista, auxiliar administrativa, encargado de
  OCC…): no ven el correo de ninguna obra.
- **Operador**: no cambia; no entra al panel.
- **La integración** (la herramienta de automatización externa): trae los correos que llegan al buzón y sus
  adjuntos, avisa cuando el hilo se respondió desde el propio Gmail y entrega las respuestas aprobadas, con su
  credencial propia.

## Historias de usuario

- H1: Como gerencia quiero conectar el buzón de correo de una obra para que Kontrola lea lo que llega sin que
  nadie tenga que reenviarlo.
- H2: Como director de obra quiero encontrar en la bandeja cada correo que pide respuesta con un borrador ya
  escrito, y ver de dónde salió cada dato, para revisarlo y enviarlo en minutos.
- H3: Como residente quiero dejar corregido un borrador para que el director solo tenga que revisarlo y
  enviarlo.
- H4: Como gerencia quiero ver los correos que Kontrola consideró sin respuesta necesaria, para rescatar el que
  se le pasó.
- H5: Como gerencia quiero mantener una lista de remitentes que siempre llevan borrador (la interventoría, el
  departamento), para que nunca se queden sin respuesta por un error de la IA.
- H6: Como director de proyectos quiero consultar lo que se respondió, quién lo aprobó y cuándo, porque una
  respuesta enviada a la interventoría es un documento de la obra.

## Requisitos funcionales (criterios de aceptación en EARS)

### Recibir los correos (H1)

- RF-1: EL SISTEMA recibe de la integración cada correo nuevo que llega al buzón conectado, con su remitente, sus destinatarios, sus copias, su asunto, su fecha, su texto y su hilo.
- RF-2: EL SISTEMA recibe los adjuntos de cada correo junto con él.
- RF-3: EL SISTEMA guarda una copia de cada adjunto en el almacén privado, que no se expone con enlace público.
- RF-4: EL SISTEMA acepta entregas del correo únicamente con una credencial propia de esa integración, distinta de la de WhatsApp, de la del Drive, de la sesión del panel y de la del celular.
- RF-5: SI una entrega llega sin esa credencial o con una inválida, ENTONCES EL SISTEMA la rechaza sin guardar nada.
- RF-6: SI llega dos veces el mismo correo, ENTONCES EL SISTEMA conserva uno solo.
- RF-7: EL SISTEMA agrupa los correos de un mismo hilo, en el orden en que se escribieron.
- RF-8: CUANDO se conecta un buzón por primera vez, EL SISTEMA recibe también los correos que ya estaban en él, como historial (D6). [NECESITA ACLARACIÓN: ¿cuántos meses de historial se traen?]
- RF-9: EL SISTEMA no redacta borrador para los correos que llegaron como historial (D6).
- RF-10: EL SISTEMA recibe también las respuestas que se enviaron desde el propio buzón, fuera de Kontrola, para que el hilo quede completo.

### El buzón de cada obra (H1)

- RF-11: EL SISTEMA permite asociar cada buzón recibido a una obra.
- RF-12: EL SISTEMA permite asociar o cambiar la obra de un buzón únicamente a la gerencia.
- RF-13: MIENTRAS un buzón no tiene obra, EL SISTEMA muestra sus correos solo a la gerencia.
- RF-14: MIENTRAS un buzón no tiene obra, EL SISTEMA no redacta borradores para sus correos.
- RF-15: EL SISTEMA no mezcla nunca los correos del buzón de una obra con los de otra.

### Clasificar (H4, H5)

- RF-16: CUANDO llega un correo nuevo a un buzón con obra, EL SISTEMA decide si necesita respuesta (D1).
- RF-17: CUANDO decide que un correo no necesita respuesta, EL SISTEMA lo marca «Sin respuesta necesaria», con el motivo en una frase.
- RF-18: CUANDO llega un correo de un remitente de la lista fija de la obra, EL SISTEMA le redacta borrador aunque la clasificación diga que no necesita respuesta (D1).
- RF-19: EL SISTEMA permite mantener la lista fija de remitentes de cada obra, por dirección de correo o por dominio, a la gerencia, al director de proyectos y al director de obra asignado a esa obra (D10).
- RF-20: EL SISTEMA muestra en la bandeja los correos marcados «Sin respuesta necesaria», separados de los que tienen borrador.
- RF-21: CUANDO alguien que ve la bandeja pide borrador para un correo marcado «Sin respuesta necesaria», EL SISTEMA se lo redacta.

### Redactar el borrador (H2)

- RF-22: CUANDO un correo necesita respuesta, EL SISTEMA redacta un borrador de respuesta en español.
- RF-23: EL SISTEMA redacta el borrador con lo que dicen el hilo, sus adjuntos, el Drive de la obra y los datos de esa obra en Kontrola (D3).
- RF-24: EL SISTEMA muestra junto al borrador de dónde salió cada dato: el documento del Drive, el correo del hilo, el adjunto o el registro de Kontrola.
- RF-25: EL SISTEMA permite abrir cada fuente citada desde el borrador.
- RF-26: SI no encuentra respaldo para lo que pide el correo, ENTONCES EL SISTEMA redacta solo la forma de la respuesta, sin inventar cifras, fechas ni compromisos (D3).
- RF-27: SI no encuentra respaldo para lo que pide el correo, ENTONCES EL SISTEMA le dice a quien revisa qué dato falta.
- RF-28: EL SISTEMA no pone nunca en un borrador el presupuesto, precios, nómina, costos de maquinaria ni datos personales de los trabajadores (D4).
- RF-29: SI el correo pide alguno de esos datos, ENTONCES EL SISTEMA se lo advierte a quien revisa, sin incluirlo en el borrador (D4).
- RF-30: CUANDO llega un correo nuevo a un hilo que ya tiene un borrador sin enviar, EL SISTEMA redacta un borrador nuevo que tenga en cuenta el correo nuevo.
- RF-65: CUANDO un borrador se reemplaza por uno nuevo, EL SISTEMA conserva el anterior con sus correcciones.
- RF-31: SI la redacción falla por una causa pasajera, ENTONCES EL SISTEMA la vuelve a intentar sola, hasta 3 veces, antes de marcar el correo «No se pudo redactar» con el motivo.
- RF-32: EL SISTEMA permite a quien ve la bandeja pedir que se vuelva a redactar un borrador.

### La bandeja y la aprobación (H2, H3)

- RF-33: EL SISTEMA muestra en cada obra con buzón conectado una bandeja con sus correos, a quien ve el correo de esa obra.
- RF-34: EL SISTEMA muestra de cada correo en la bandeja:
  - su remitente;
  - su asunto;
  - su fecha;
  - su estado: «Esperando redacción», «Borrador listo», «Sin respuesta necesaria», «No se pudo redactar», «Enviando», «Enviado», «No se envió», «Descartado» o «Respondido fuera de Kontrola» (D7).
- RF-35: EL SISTEMA ordena la bandeja del correo más reciente al más antiguo.
- RF-36: EL SISTEMA permite buscar en la bandeja por remitente, asunto y texto, sin distinguir mayúsculas ni tildes.
- RF-37: EL SISTEMA permite corregir el texto del borrador a quien ve la bandeja de esa obra.
- RF-38: EL SISTEMA guarda quién corrigió el borrador y cuándo.
- RF-39: EL SISTEMA permite aprobar y enviar un borrador únicamente a la gerencia, al director de proyectos y al director de obra asignado a esa obra (D2).
- RF-40: EL SISTEMA permite descartar un borrador únicamente a quien puede enviarlo, con un motivo escrito.
- RF-41: SI dos personas aprueban el mismo borrador casi a la vez, ENTONCES EL SISTEMA envía una sola respuesta.
- RF-42: SI alguien intenta aprobar un borrador que otra persona ya envió o descartó, ENTONCES EL SISTEMA se lo impide y le muestra quién lo hizo y cuándo.
- RF-43: EL SISTEMA muestra la fecha de la última entrega recibida del buzón, para notar si la integración dejó de mandar.

### Enviar (H2, H6)

- RF-44: EL SISTEMA no envía nunca una respuesta que una persona no haya aprobado.
- RF-45: CUANDO alguien aprueba un borrador, EL SISTEMA envía la respuesta en el mismo hilo del correo (D5).
- RF-46: EL SISTEMA propone como destinatarios de la respuesta al remitente y a las mismas copias que traía el correo (D5).
- RF-47: EL SISTEMA permite a quien aprueba quitar o agregar destinatarios antes de enviar (D5).
- RF-48: EL SISTEMA permite a quien aprueba adjuntar documentos del Drive de la obra o de los Documentos de la obra en el panel (D5).
- RF-49: CUANDO alguien aprueba una respuesta, EL SISTEMA la firma con su nombre y su cargo, y debajo el nombre del consorcio (D9).
- RF-50: CUANDO una respuesta sale, EL SISTEMA guarda el texto exacto enviado, sus destinatarios, sus adjuntos, quién la aprobó y cuándo.
- RF-51: EL SISTEMA no permite editar ni borrar una respuesta enviada (principio 4).
- RF-52: SI el envío falla, ENTONCES EL SISTEMA marca el correo «No se envió», con el motivo.
- RF-53: CUANDO alguien que puede enviar reintenta un envío marcado «No se envió», EL SISTEMA lo vuelve a enviar sin duplicar la respuesta.

### Respuestas fuera de Kontrola (H6)

- RF-54: CUANDO la integración avisa que el hilo se respondió desde el propio buzón mientras el borrador esperaba, EL SISTEMA marca el borrador «Respondido fuera de Kontrola» (D6).
- RF-55: MIENTRAS un borrador está marcado «Respondido fuera de Kontrola», EL SISTEMA no permite enviarlo (D6).
- RF-56: EL SISTEMA muestra en el hilo la respuesta enviada fuera de Kontrola, para que se vea qué se contestó.

### Quién ve qué (transversal)

- RF-57: EL SISTEMA muestra el correo de una obra solo a la gerencia, al director de proyectos, y al director de obra y al residente asignados a esa obra.
- RF-58: SI alguien que no ve el correo de una obra pide su bandeja, un correo, un adjunto o una acción sobre un borrador, ENTONCES EL SISTEMA lo rechaza.
- RF-59: EL SISTEMA no usa para el borrador de una obra información de otra obra.

### Reglas transversales

- RF-60: EL SISTEMA no borra nunca un correo, un borrador, una corrección ni una respuesta: los descartados y los reemplazados quedan con su estado (principio 4).
- RF-61: EL SISTEMA no borra, no mueve y no marca nada en el buzón de Gmail, salvo enviar las respuestas aprobadas.
- RF-62: EL SISTEMA permite apagar la redacción con IA sin apagar la recepción de correos, igual que el freno del Drive en la 052.
- RF-63: MIENTRAS la redacción con IA está apagada, EL SISTEMA sigue recibiendo y mostrando los correos, marcados «Esperando redacción».
- RF-64: MIENTRAS la redacción con IA del correo está encendida, EL SISTEMA lee con IA los PDF y las imágenes adjuntos de los correos, aunque la lectura con IA del Drive esté apagada (D8).
- RF-66: MIENTRAS la redacción con IA del correo está apagada, EL SISTEMA guarda los PDF y las imágenes adjuntos sin leerlos, y los lee cuando se encienda (D8).

## Superficies afectadas

- [ ] **Móvil** — sin cambios.
- [x] **Panel web** — la bandeja de correo en cada obra con buzón conectado: lista, hilo, borrador con sus
  fuentes, corregir, aprobar y enviar, descartar, reintentar; asociar buzones a obras (gerencia); la lista fija
  de remitentes.
- [x] **API** — una entrada nueva para la integración del correo, con su credencial (recibir correos, recibir
  respuestas hechas fuera, recoger respuestas aprobadas y avisar si salieron); las consultas y acciones del
  panel.
- [ ] **Sincronización** — sin cambios; el celular no ve nada de esto.
- [x] **Datos** — en el servidor: buzones, hilos, correos, adjuntos, borradores con sus fuentes, correcciones,
  respuestas enviadas, lista fija. Nada en el teléfono.
- [x] **Reglas** — quién ve la bandeja de una obra, quién corrige y quién envía (cargo y obra asignada); qué
  estados permiten enviar; cuándo un remitente está en la lista fija. Llevan casos en `verificar-reglas.ts`.

## Requisitos no funcionales

- Un correo nuevo aparece en la bandeja, clasificado y con su borrador si lo necesita, en menos de 15 minutos.
- Una respuesta aprobada sale en menos de 5 minutos.
- Adjuntos de hasta 25 MB, que es lo que admite Gmail por correo. Lo que pase de eso no se copia, se marca y se
  abre en Gmail, como lo de más de 50 MB en la 052.
- La interfaz está en español y usa los mismos tokens y patrones del panel (spec 050).
- La redacción con IA tiene costo por correo. [NECESITA ACLARACIÓN: ¿cuántos correos llegan al buzón por día,
  más o menos?]

## Casos límite

- **Sin señal**: no aplica. Esto pasa entre Gmail, la integración y el servidor; el celular no interviene.
- **Evidencia firmada**: no toca preoperacionales, bitácoras ni nada firmado. La respuesta enviada es evidencia
  de la obra: queda tal cual salió, con quién la aprobó, y nunca se edita (RF-50, RF-51).
- **Primer arranque**: el buzón recién conectado trae su historial, sin borradores (RF-8, RF-9); mientras no
  tenga obra, solo lo ve la gerencia (RF-13); una obra sin buzón no muestra la bandeja.
- **El mismo correo llega dos veces**: se guarda uno (RF-6).
- **Dos personas aprueban a la vez**: sale una sola respuesta (RF-41, RF-42).
- **Alguien responde desde Gmail mientras el borrador espera**: el borrador queda bloqueado (RF-54, RF-55).
- **Llega otro correo al hilo antes de enviar**: borrador nuevo, el anterior se conserva (RF-30).
- **Correo sin asunto o sin texto** (solo un adjunto): se recibe igual; el borrador se basa en el adjunto.
- **Correo escrito por el propio consorcio** (una copia a sí mismo, un reenvío interno): no lleva borrador.
- **Respuesta automática de «fuera de oficina»**: se marca «Sin respuesta necesaria».
- **Hilo muy largo**: el borrador responde al último correo, teniendo en cuenta los anteriores.
- **Google retira la autorización de la integración**: dejan de entrar correos y la bandeja lo muestra con la
  fecha de la última entrega (RF-43); lo aprobado queda «No se envió» (RF-52).
- **Un director de obra cambia de obra**: deja de ver y de enviar por la anterior desde ese momento (RF-57).
- **El correo pide un precio o un costo**: el borrador no lo incluye y lo advierte (RF-28, RF-29).

## Fuera de alcance

- Escribir correos nuevos desde Kontrola: solo se responden los que llegan.
- Enviar sin aprobación de una persona, ni siquiera a remitentes de la lista fija.
- Borrar, archivar, mover, etiquetar o marcar como leídos los correos en Gmail (RF-61).
- Conectar otro buzón u otra obra en esta iteración. Queda posible sin spec nueva, pero no se hace aquí.
- Otros proveedores de correo (Outlook, correos del dominio de la empresa).
- Responder por WhatsApp, o mezclar los correos con la bitácora de WhatsApp.
- Que el asistente del panel conteste preguntas sobre los correos.
- Avisos fuera del panel (WhatsApp, correo, notificaciones) cuando entra un borrador. [NECESITA ACLARACIÓN:
  ¿hace falta algún aviso, y a partir de cuántas horas sin responder se marca un correo como atrasado?]
- Abrir el freno de lectura con IA de los PDF del Drive: es una decisión aparte (spec 052).
- Plantillas de respuesta o respuestas automáticas predefinidas.

## Criterios de finalización

- Cada RF tiene cómo comprobarse:
  - las reglas puras (quién ve, quién corrige, quién envía, qué estados permiten enviar, lista fija) con casos
    en `scripts/verificar-reglas.ts`;
  - lo demás con un paso de la demo.
- `npm run verificar`, `npm run typecheck` y `npm run lint` en verde.
- El export web sale sin la credencial nueva en el código del navegador.
- Demo manual, en desarrollo, con un buzón de prueba asociado a una obra de prueba que tenga Drive conectado:
  1. Llega un correo que pregunta algo que está en un documento del Drive: aparece con borrador, el dato
     correcto y el documento citado.
  2. Llega publicidad: queda «Sin respuesta necesaria», con su motivo; se pide borrador a mano y se redacta.
  3. Llega un correo de un remitente de la lista fija que la IA no clasificaría: lleva borrador igual.
  4. Llega un correo que pide un precio: el borrador no lo trae y lo advierte.
  5. Un residente corrige el borrador y no puede enviarlo; el director de obra lo aprueba, quita una copia y
     adjunta un documento: la respuesta llega en el mismo hilo, y queda el registro de quién y cuándo.
  6. Se responde un hilo desde Gmail con el borrador esperando: queda «Respondido fuera de Kontrola» y no se
     puede enviar.
  7. Un residente de otra obra y un almacenista no ven la bandeja.
  8. Una entrega sin credencial se rechaza.
- Después de la demo, se conecta el buzón real de Magdalena en producción. Para eso, el consorcio debe haber
  autorizado a la integración a leer y enviar desde su Gmail. [NECESITA ACLARACIÓN: ¿quién del consorcio da
  esa autorización?]

## Dudas resueltas (entrevista del 2026-11-25)

- **D1 Qué entra.** La IA clasifica cada correo y solo redacta para los que necesitan respuesta. Los
  remitentes de una lista fija siempre llevan borrador. Lo descartado queda visible por si la IA se equivocó.
- **D2 Quién envía.** Gerencia, director de proyectos y el director de obra de esa obra. El residente ve y
  corrige, pero no envía. Los demás cargos no ven el correo.
- **D3 Fuentes.** El Drive de la obra, el hilo con sus adjuntos y los datos de la obra en Kontrola. Sin
  respaldo, la IA redacta solo la forma y no inventa.
- **D4 Lo que nunca se revela.** Presupuesto, precios, nómina, costos de maquinaria y datos personales de los
  trabajadores. Si el correo lo pide, el borrador lo advierte y no lo incluye.
- **D5 Envío.** Mismo hilo, mismo remitente y mismas copias; quien aprueba puede cambiar destinatarios y
  adjuntar documentos. Queda el registro de quién aprobó, cuándo y el texto exacto.
- **D6 Fuera de Kontrola y antes.** Si el hilo se respondió desde Gmail, el borrador se bloquea. Los correos
  anteriores a la conexión entran como historial, sin borrador.
- **D7 Entre aprobar y salir** (25-nov, en la T3). Mientras la respuesta aprobada espera a n8n, el correo dice
  «Enviando». Si n8n no confirma en 15 minutos, pasa a «No se envió» con el aviso de revisar Gmail.
- **D8 Los PDF y las fotos adjuntos** (25-nov, en la T12; era la duda 4). Se leen con IA con **el freno del correo**,
  no con el del Drive: un oficio adjunto suele ser justo lo que hay que responder, y el gasto es de a un correo.
  Con el freno del correo apagado, se guardan y esperan.
- **D9 La firma** (25-nov, en la T16; era la duda 3). El nombre y el cargo de quien aprueba, y debajo el consorcio.
  Se pone al aprobar, porque solo ahí se sabe quién firma; el borrador termina en la despedida.
- **D10 Quién mantiene la lista fija** (25-nov, en la T21; era la duda 2). Los mismos que envían: la gerencia, el
  director de proyectos y el director de obra de esa obra. El residente la ve, pero no la cambia.

## Dudas abiertas

- [NECESITA ACLARACIÓN: ¿cuántos meses de historial se traen al conectar el buzón? (RF-8)]
- ~~¿Quién mantiene la lista fija? (RF-19)~~ Resuelta: D10.
- ~~¿Qué firma lleva la respuesta? (RF-49)~~ Resuelta: D9.
- ~~¿Los PDF y las fotos adjuntos se leen con IA aunque el freno del Drive esté apagado? (RF-64)~~ Resuelta: D8.
- [NECESITA ACLARACIÓN: ¿cuántos correos llegan por día, más o menos? (costo)]
- [NECESITA ACLARACIÓN: ¿hace falta avisar fuera del panel cuando entra un borrador, y a partir de cuántas horas un correo cuenta como atrasado?]
- [NECESITA ACLARACIÓN: ¿quién del consorcio autoriza a la integración a leer y enviar desde su Gmail?]
