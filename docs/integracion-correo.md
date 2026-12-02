# Integración del correo de la obra (spec 053)

Cómo se conecta el Gmail de una obra a Kontrola por n8n. El flujo listo para importar es
**`docs/n8n/correo-de-la-obra.json`**.

## Qué hace el flujo, y por qué así

Son tres ramas, cada una con su disparo:

| Cuándo | Qué pasa |
| --- | --- |
| **Entrada**, cada 5 minutos (minuto 0, 5, 10…) | n8n le pide a Gmail los correos de **los últimos 2 días**, recibidos **y enviados**, y se los entrega a Kontrola. Kontrola responde qué adjuntos le faltan, y n8n los baja de Gmail y los sube **de a uno**, hasta 15 por vuelta. |
| **Pulso**, cada 5 minutos (minuto 2, 7, 12…) | Kontrola lee los adjuntos, decide qué correos necesitan respuesta y redacta los borradores, durante unos 4 minutos. |
| **Salida**, cada minuto | n8n recoge las respuestas que alguien **aprobó** en el panel, las envía desde el buzón **en el mismo hilo** del correo, con sus adjuntos, y le dice a Kontrola si salieron o por qué no. |

- **n8n no recuerda nada.** Cada vuelta manda los correos de 2 días y Kontrola ignora los que ya
  tiene. Por eso repetir una vuelta no duplica nada, y si n8n se cae hasta 2 días no se pierde ningún
  correo: la vuelta siguiente los trae.
- **Los enviados también entran**, para que el hilo quede completo. Si alguien responde un correo
  directamente desde Gmail, Kontrola lo ve y bloquea el borrador de ese hilo («Respondido fuera de
  Kontrola»): así nadie responde dos veces.
- **Nada sale sin que una persona lo apruebe en el panel.** La rama de salida solo envía lo que el
  panel dejó «por enviar».
- **Si Gmail rechaza un envío**, el correo queda «No se envió» con lo que dijo Gmail, y se reintenta
  desde el panel. Si n8n se cae en mitad de un envío, a los 15 minutos queda «No se envió»; y si la
  respuesta sí había salido, la entrada siguiente la reconoce y la marca «Enviado».
- **Los adjuntos de más de 25 MB no se copian:** Kontrola no los pide, y en el panel se abren en Gmail.
- **El flujo no borra, no archiva y no marca como leído nada** en el Gmail.

## Lo que hace falta

1. **El Gmail del buzón** de la obra, y que una persona que lo maneje inicie sesión una vez (paso 1.3).
2. **Un cliente OAuth de Google** (paso 1.1 y 1.2). Lo crea quien administra n8n, una sola vez.
3. **El token del correo** de Kontrola (paso 2).

## Paso 1 — El acceso a Gmail

A diferencia del Drive, aquí **no sirve una cuenta de servicio**: el correo es de una persona (o del
consorcio) y para leerlo y responder desde él, alguien con ese correo tiene que **autorizar** a n8n,
como cuando una aplicación pide «iniciar sesión con Google». Se usa la API de Gmail y no IMAP/SMTP con
contraseña de aplicación porque solo la API responde **en el mismo hilo** y deja ver los enviados.

### 1.1 — Activar la API de Gmail (una sola vez)

1. Entre a <https://console.cloud.google.com/> con la cuenta que administra el proyecto de Google
   (puede ser el mismo proyecto del Drive, «Kontrola Drive»).
2. **APIs y servicios → Biblioteca**, busque **Gmail API** y actívela.

### 1.2 — La pantalla de consentimiento y el cliente OAuth (una sola vez)

0. **Cómo llegar:** con el proyecto escogido arriba a la izquierda, entre a
   <https://console.cloud.google.com/auth/overview>, o escriba «Google Auth Platform» en la barra de
   búsqueda de la consola. También se llega por **☰ → APIs y servicios → Pantalla de consentimiento
   de OAuth**, que ahora abre Google Auth Platform. Si es la primera vez, sale **Get started** (o
   «Comenzar»): ese asistente es el punto 1 de aquí abajo.
1. **Google Auth Platform → Branding** (antes «Pantalla de consentimiento de OAuth»): nombre de la
   aplicación «Kontrola», el correo de soporte, y guardar. Tipo de usuario: **Externo**.
2. **Google Auth Platform → Audience**:
   - Para probar, agregue en **Test users** el Gmail con el que va a probar.
   - **Para producción, pulse «Publish app»** (pasa a «In production»). **Esto es importante:** mientras
     la aplicación está «en prueba», Google **vence la autorización a los 7 días** y el flujo deja de
     leer y de enviar sin avisar. Publicada, la autorización dura hasta que alguien la revoque.
   - Como la aplicación no pasa la verificación de Google, al iniciar sesión sale el aviso «Google no ha
     verificado esta aplicación». Es esperado para un uso interno: se pulsa **Configuración avanzada →
     Ir a Kontrola**. Mientras sean menos de 100 cuentas, Google no exige la verificación.
3. **Google Auth Platform → Clients → Create client**:
   - Tipo: **Aplicación web**, nombre «n8n».
   - **URI de redireccionamiento autorizados**: la dirección de retorno de **su** n8n, que aparece
     arriba en la ventana de la credencial de n8n (paso 1.3) como «OAuth Redirect URL». En el n8n local
     es `http://localhost:5678/rest/oauth2-credential/callback`; en el VPS, la del dominio de n8n.
   - Al crear, Google muestra el **ID de cliente** y el **secreto**. El secreto es una llave: no lo
     mande por chat ni lo deje en el repositorio.

### 1.3 — La credencial en n8n (la autoriza alguien con ese Gmail)

En n8n: **Credentials → Add credential → Gmail OAuth2 API**.

- **Name:** `Google — Correo de la obra` (el flujo la busca con ese nombre).
- **Client ID** y **Client Secret:** los del paso 1.2.
- Pulse **Sign in with Google** e inicie sesión **con el Gmail del buzón**. Acepte los permisos: leer,
  enviar y organizar el correo (el flujo solo lee y envía).
- Guarde. Debe decir «Account connected».

> **Quién lo hace en producción:** alguien del consorcio que maneje el buzón, porque es quien
> autoriza el acceso a su correo. Se puede hacer en una llamada: quien administra n8n abre la
> credencial y la persona del consorcio inicia sesión.

## Paso 2 — El token de Kontrola

En la máquina de desarrollo, en la raíz del repositorio:

```sh
npx tsx scripts/token-integracion.ts correo
```

Imprime dos líneas:

- `TOKEN=…` → va en n8n. **Credentials → Add credential → Header Auth**, con **Name**
  `Kontrola — Correo de la obra`, **Header Name** `Authorization` y **Header Value** `Bearer `
  seguido del token (con el espacio).
- `TOKEN_INTEGRACION_CORREO=…` → es el hash y va en el `.env` del servidor (en desarrollo, el `.env`
  de la raíz; en el VPS, el de `/opt/preoperaocc`, ver `docs/despliegue.md`).

Un token distinto para desarrollo y para producción. Para revocarlo, se emite otro y se cambian los dos.

El freno de la IA es `CORREO_REDACCION_ACTIVA` en el mismo `.env`: con `0` (o sin poner), Kontrola
recibe y aparta los correos sin gastar, pero no clasifica con IA ni redacta borradores; con `1`, sí.

## Paso 3 — Importar y ajustar el flujo

1. En n8n: **Workflows → Import from File** → `docs/n8n/correo-de-la-obra.json`.
2. En los tres nodos de ajustes —**Ajustes**, **Ajustes del pulso** y **Ajustes de la salida**— revise
   `kontrola`: en producción ya viene `https://occ.licitapp-elementaling.cloud`. Para probar contra el
   servidor de desarrollo desde un n8n en Docker en el mismo PC, `http://host.docker.internal:8081`.
3. En **Ajustes**, `dias` es cuántos días hacia atrás mira cada vuelta (2). La primera vez se puede
   subir para traer historial: lo que llegó antes de conectar el buzón entra como **historial**, se ve
   en los hilos pero no se responde.
4. Si algún nodo marca la credencial en rojo, ábralo y escoja la del paso 1.3 o 2. Los de Google son
   **Perfil del buzón**, **Correos de los últimos días**, **Leer cada correo**, **Bajar de Gmail** y
   **Enviar por Gmail**; los demás nodos HTTP son de Kontrola.

## Paso 4 — Probar antes de activar

1. Clic en **Execute workflow** (el disparo «Ejecutar a mano»). Corre la entrada; debe quedar en verde.
   - **Perfil del buzón** en rojo con 401: la autorización de Google se venció o se revocó (paso 1.3).
   - **Entregar correos** con 401: el token de n8n y el hash del `.env` no son pareja, o el servidor no
     se reinició después de poner el hash.
2. Abra **Entregar correos**: la respuesta dice cuántos correos eran nuevos. La primera vez, todos.
3. En Kontrola, la **gerencia** entra a la obra → **Correo** → **Conectar buzón**, y escoge el buzón
   que acaba de aparecer. Hasta que no se conecta, el buzón existe pero sus correos no se clasifican.
4. Abra **Clasificar y redactar** y dele **Execute step**: la respuesta dice qué clasificó y redactó.
   Si dice que la IA está apagada, es el freno `CORREO_REDACCION_ACTIVA`.
5. Apruebe una respuesta en el panel, abra **Recoger lo aprobado** y dele **Execute step** (o espere
   al minuto con el flujo activo): la respuesta debe aparecer en Gmail dentro del mismo hilo.
6. Si todo está bien, active el flujo (interruptor **Active** arriba a la derecha).

> El flujo **no guarda las ejecuciones que salen bien** (`saveDataSuccessExecution: none`): la
> entrada corre cada 5 minutos con correos completos y llenaría el disco. Las que fallan sí quedan.

## Si se vence la autorización

Se nota porque la bandeja del panel avisa que **no llega una entrega desde hace más de media hora**, y
en n8n las ejecuciones fallan en **Perfil del buzón** con 401 o «invalid_grant». Pasa si:

- la aplicación de Google quedó «en prueba» (7 días): publíquela (paso 1.2) y vuelva a autorizar;
- alguien cambió la contraseña del Gmail o revocó el acceso en <https://myaccount.google.com/permissions>;
- la cuenta lleva 6 meses sin usarse.

La salida en todos los casos: abrir la credencial **Google — Correo de la obra** en n8n y volver a
pulsar **Sign in with Google** con el Gmail del buzón. Los 2 días que mira cada vuelta recuperan lo
que llegó mientras tanto; si el corte fue más largo, suba `dias` en **Ajustes** para una vuelta y
bájelo después. Las respuestas aprobadas en ese rato quedan «No se envió» y se reintentan desde el panel.

## Cortar la integración

Cualquiera de estas, de la más suave a la más dura:

- Desactivar el flujo en n8n (no entra ni sale nada).
- Poner `CORREO_REDACCION_ACTIVA=0`: siguen entrando los correos, pero la IA no gasta.
- Revocar el acceso de «Kontrola» en <https://myaccount.google.com/permissions> desde el Gmail del buzón.
- Vaciar `TOKEN_INTEGRACION_CORREO` en el `.env` del servidor y reiniciar: Kontrola rechaza todo con 401.

Lo que ya entró a Kontrola se queda: los correos, los borradores y el registro de lo enviado son el
archivo de lo que se respondió en nombre del consorcio.
