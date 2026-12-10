# Integración de los documentos de la obra: SharePoint (spec 059) y el Drive (spec 052)

Desde la spec 059, los documentos de la obra entran a Kontrola **desde el sitio de SharePoint de la obra**, por n8n. El
flujo listo para importar es **`docs/n8n/sharepoint-de-la-obra.json`**. Google Drive **ya no se recibe**: Kontrola
rechaza con 410 lo que mande el flujo viejo, y lo que se había copiado del Drive **se borra** al desplegar la spec 059
(cambio D12; ver «El Drive ya se apagó y se borró» y el anexo, al final).

Kontrola no tiene rutas propias para SharePoint: el flujo nuevo habla con **las mismas**
`/api/integraciones/drive/*`, con **el mismo token**, y solo agrega `origen: "sharepoint"` al inventario.

## SharePoint: qué hace el flujo, y por qué así

Son dos ramas, cada una con su disparo:

| Cada 15 minutos | Qué pasa |
| --- | --- |
| **Inventario** (minuto 0, 15, 30, 45) | n8n lista **toda** la carpeta y sus subcarpetas y se la manda a Kontrola con `origen: "sharepoint"`. Kontrola compara con lo que ya tiene y responde qué archivos le faltan. n8n los baja de SharePoint y los sube **de a uno**, hasta 15 por vuelta. |
| **Pulso** (minuto 5, 20, 35, 50) | Kontrola lee lo pendiente durante unos 4 minutos: el texto, la IA para PDF e imágenes si el freno está abierto, y el resumen. |

- **n8n no recuerda nada**, igual que con el Drive. Manda el listado completo, y Kontrola decide qué es nuevo, qué
  cambió, qué se movió y qué se retiró de SharePoint. Repetir una vuelta no hace daño.
- **El sitio entero, como una sola carpeta** (cambio D13): el flujo lee **todas las bibliotecas de documentos del
  sitio**, también las que se creen después, sin tocar el flujo. Para Kontrola el sitio es una carpeta, y cada
  biblioteca es la primera subcarpeta: «03 Ejecución/Actas». No entran las listas, las bibliotecas ocultas o del
  sistema, ni las cuatro que el sitio usa para sí mismo (`SiteAssets`, `Style Library`, `FormServerTemplates` y
  `SitePages`). Un archivo se identifica por su biblioteca y su número, porque Microsoft solo promete números
  únicos dentro de una biblioteca.
- **Cómo lista:** pide a Microsoft Graph cada biblioteca entera en un solo listado paginado (la consulta `delta`,
  **sin guardar su marca**), y arma el árbol desde la raíz de cada biblioteca por el padre de cada elemento. Es lo mismo que
  hace el flujo del Drive. Una consulta por carpeta serían cientos de respuestas en la memoria de n8n. La marca de
  la `delta` no se guarda a propósito: el contrato sigue siendo el inventario completo, que es lo que le permite a
  Kontrola saber qué se retiró (plan de la 059).
- **Si el listado se corta a medias** (un error, o alguna biblioteca no llega hasta su última página), el flujo lo dice
  (`completo: false`) y Kontrola recibe lo nuevo pero **no retira nada**.
- **Un archivo editado en línea** (Word u Excel abiertos en el navegador, que se guardan solos) llega como versión
  nueva en la vuelta siguiente a cada cambio: a lo sumo una versión por vuelta de 15 minutos.
- **15 archivos por vuelta**, unos 60 por hora: la primera carga de una carpeta grande se reparte en varias horas,
  en vez de juntar cientos de archivos en la memoria de n8n. El sitio de Magdalena (MAG787), con unos 6.000
  archivos, tarda **unos cuatro días** en llegar entero; la lista muestra lo que ya llegó.
- **Lo de más de 50 MB no se copia:** Kontrola no lo pide, y en el panel se abre en SharePoint.
- **Los blocs de OneNote no se mandan**: en SharePoint no son un archivo, son una carpeta especial.
- **Los PowerPoint (`.pptx` y `.ppt`) llegan como PDF:** Kontrola no lee presentaciones, así que n8n le pide a Graph el
  PDF al bajarlas (`/content?format=pdf`) y lo manda como tal. Se leen como cualquier PDF, con la IA y su freno. En
  la lista conservan su nombre, y «Abrir en SharePoint» abre la presentación original. Es lo que hacía el flujo del
  Drive con las presentaciones de Google (spec 059, RF-9).
- **El flujo solo lee SharePoint.** No crea, no mueve y no borra nada ahí.

## SharePoint: lo que hace falta

1. **El sitio de SharePoint de la obra**: solo su dirección (paso 3). Entran todas sus bibliotecas de documentos.
2. **Una aplicación registrada en Microsoft 365** con permiso de solo lectura (paso 1). La registra quien
   administra el Microsoft 365, una sola vez.
3. **El token de Kontrola**: el mismo del Drive (paso 2).

## Paso 1 — La aplicación en Microsoft 365

n8n entra a SharePoint **como aplicación**, no con la cuenta de una persona: así no depende de que alguien siga en
la empresa ni de que vuelva a iniciar sesión, y el permiso se ve y se quita en un solo sitio.

### 1.1 — Registrar la aplicación

1. Entre a <https://entra.microsoft.com/> con una cuenta de administrador del Microsoft 365.
2. **Aplicaciones → Registros de aplicaciones → Nuevo registro**.
   - **Nombre:** `Kontrola SharePoint`.
   - **Tipos de cuenta:** «Solo las cuentas de este directorio organizativo».
   - **URI de redirección:** vacío.
   - **Registrar**.
3. En la página de la aplicación, anote el **Id. de aplicación (cliente)** y el **Id. de directorio (inquilino)**.
4. **Certificados y secretos → Nuevo secreto de cliente**. Descripción `n8n`, vencimiento 24 meses.
   - **Copie el «Valor» en ese momento**: después no se vuelve a mostrar.
   - **Ese valor es la llave.** No lo mande por chat ni lo deje en el repositorio. Va en el paso 1.4 y nada más.
   - **Anote la fecha en que vence** en el calendario. El día que vence, el flujo empieza a fallar con 401 en el
     nodo **Sitio**, y la salida es crear otro secreto y cambiarlo en la credencial de n8n.

### 1.2 — El permiso: `Sites.Read.All` o `Sites.Selected`

En **Permisos de API → Agregar un permiso → Microsoft Graph → Permisos de aplicación**, uno de estos dos. **Se
recomienda `Sites.Selected`.**

| | `Sites.Read.All` | `Sites.Selected` (recomendado) |
| --- | --- | --- |
| Qué puede leer la aplicación | **Todos** los sitios del Microsoft 365, aunque el flujo solo pida la carpeta configurada | **Solo** el sitio que se le conceda (paso 1.3) |
| Pasos | Agregar el permiso y conceder el consentimiento | Lo mismo, y además conceder el sitio (paso 1.3) |
| Si se filtra el secreto | Se puede leer todo el SharePoint de la empresa | Se puede leer ese sitio |

Agregue el permiso escogido y pulse **Conceder consentimiento de administrador para …**. La columna «Estado» debe
quedar en verde. No agregue ningún permiso de escritura (`ReadWrite`, `Manage`, `FullControl`): el flujo no los
necesita.

### 1.3 — Solo con `Sites.Selected`: conceder el sitio

Con `Sites.Selected`, la aplicación arranca **sin acceso a nada**: hay que darle el sitio de la obra, con rol de
lectura. La forma más directa es el Explorador de Graph, con la cuenta de administrador:

1. Entre a <https://developer.microsoft.com/graph/graph-explorer> e inicie sesión con la cuenta de administrador.
2. Saque el id del sitio:
   `GET https://graph.microsoft.com/v1.0/sites/<empresa>.sharepoint.com:/sites/<sitio>?$select=id`.
   Si pide permiso, en **Modificar permisos** consienta `Sites.Read.All`. El `id` que responde tiene tres partes
   separadas por comas: va completo.
3. Conceda la lectura. Para este paso, el Explorador necesita el permiso `Sites.FullControl.All`; esto es
   **solo para la cuenta del administrador dentro del Explorador, no para la aplicación**. Haga
   `POST https://graph.microsoft.com/v1.0/sites/<id del sitio>/permissions` con este cuerpo:

   ```json
   {
     "roles": ["read"],
     "grantedToIdentities": [
       { "application": { "id": "<Id. de aplicación (cliente)>", "displayName": "Kontrola SharePoint" } }
     ]
   }
   ```

   Debe responder **201**. Para revisar qué aplicaciones tienen el sitio:
   `GET https://graph.microsoft.com/v1.0/sites/<id del sitio>/permissions`.

Quien prefiera PowerShell puede hacer lo mismo con PnP:
`Grant-PnPAzureADAppSitePermission -AppId <id> -DisplayName "Kontrola SharePoint" -Site <dirección del sitio> -Permissions Read`.

### 1.4 — La credencial en n8n

En n8n: **Credentials → Add credential → OAuth2 API**.

- **Name:** `Microsoft — SharePoint de la obra` (el flujo la busca con ese nombre).
- **Grant Type:** `Client Credentials`.
- **Access Token URL:** `https://login.microsoftonline.com/<Id. de directorio (inquilino)>/oauth2/v2.0/token`.
- **Client ID:** el Id. de aplicación (cliente).
- **Client Secret:** el valor del secreto del paso 1.1.
- **Scope:** `https://graph.microsoft.com/.default`.
- **Authentication:** `Send credentials in body`.
- Guarde.

> No se usa la credencial «Microsoft SharePoint OAuth2 API» que trae n8n: esa entra **con la cuenta de una
> persona**, que tiene que iniciar sesión y deja de funcionar si se va de la empresa o cambia su contraseña.

## Paso 2 — El token de Kontrola

Es **el mismo del Drive** (spec 059, RF-2): la credencial `Kontrola — Drive de la obra` que ya existe en n8n
sirve tal cual, y en el servidor no cambia `TOKEN_INTEGRACION_DRIVE`. Si n8n no la tiene (un n8n nuevo, o un token
revocado), se emite como en el «Paso 2» del anexo del Drive, más abajo.

## Paso 3 — Importar y ajustar el flujo

1. En n8n: **Workflows → Import from File** → `docs/n8n/sharepoint-de-la-obra.json`. Llega **apagado**.
2. Abra el nodo **Ajustes** y cambie:
   - `sitio`: la dirección del sitio de SharePoint de la obra, tal como se ve en el navegador al entrar a él, por
     ejemplo `https://grupohs.sharepoint.com/sites/MAG787`. No se escoge biblioteca ni carpeta: entran todas las
     bibliotecas de documentos del sitio. Para el sitio principal, solo
     `https://grupohs.sharepoint.com`.
   - `kontrola`: la dirección del panel. En producción ya viene puesta
     (`https://occ.licitapp-elementaling.cloud`). Para probar contra el servidor de desarrollo
     desde un n8n en Docker en el mismo PC, `http://host.docker.internal:8081`.
3. Haga lo mismo con `kontrola` en **Ajustes del pulso**.
4. Si al importar algún nodo marca la credencial en rojo, ábralo y escoja la del paso 1.4 o la del paso 2. Son
   los nodos de Microsoft (**Sitio**, **Bibliotecas del sitio**, **Toda la biblioteca**,
   **Descargar de SharePoint**) y los de Kontrola (**Entregar inventario**, **Subir a Kontrola**,
   **Leer lo pendiente**).

Una obra, un sitio: para conectar otra obra se importa el flujo otra vez, con su sitio, y se le cambia el nombre
(«Kontrola - SharePoint de Cartagena»).

## Paso 4 — Probar antes de activar

1. Clic en **Execute workflow** (el disparo «Ejecutar a mano»). Debe quedar todo en verde.
   - **Sitio** en rojo:
     - **401**: la credencial está mal o el secreto venció;
     - **403**: falta el consentimiento del paso 1.2 o, con `Sites.Selected`, conceder el sitio (paso 1.3);
     - **404**: la dirección del sitio está mal.
   - **Elegir bibliotecas** en rojo: el sitio no tiene bibliotecas de documentos; el mensaje dice qué listas hay.
     Casi siempre es la dirección de otro sitio.
   - **Elegir bibliotecas** en verde: ábralo y mire las bibliotecas que entran. En MAG787 deben ser las 7
     (00 Control a 99 Otros) y «Documents», que está vacía. Si se coló una biblioteca interna del sitio, se agrega a
     `INTERNAS` en ese nodo.
   - **Entregar inventario**:
     - **401**: el token de n8n y el hash del `.env` no son pareja, o el servidor no se reinició después de poner
       el hash;
     - **410**: la carpeta está registrada como del Drive, o el servidor es una imagen anterior a la spec 059.
2. Abra **Entregar inventario**: la respuesta dice cuántos archivos son nuevos y qué pidió. La primera vez, todo
   (RF-8).
3. En Kontrola, la **gerencia** entra a la obra → **SharePoint** → **Conectar carpeta de SharePoint**, y escoge la
   carpeta que acaba de aparecer. Hasta que no se conecta, la carpeta existe pero solo la ve la gerencia, y la obra
   muestra su lista vacía con el aviso de que los documentos llegan desde SharePoint.
4. Abra el nodo **Leer lo pendiente** y dele **Execute step**: la respuesta dice cuántos documentos leyó, cuántos
   resumió y cuántos siguen pendientes. Si dice que la lectura con IA de SharePoint está apagada, es el freno (ver abajo): los Word,
   los Excel y el texto se leen igual; los PDF y las fotos esperan.
5. Si todo está bien, active el flujo (interruptor **Active** arriba a la derecha).

> El flujo **no guarda las ejecuciones que salen bien** (`saveDataSuccessExecution: none`): cada
> vuelta lleva archivos y llenaría el disco del VPS. Las que fallan sí quedan, para revisarlas.

## El freno del gasto: `SHAREPOINT_LECTURA_ACTIVA`

Leer un PDF o una foto con IA cuesta unos **0,0085 USD por página** (medido en la spec 052). El freno de SharePoint
es un interruptor del servidor, aparte del del Drive, del correo y de WhatsApp (spec 059, D8 y D10):

- `SHAREPOINT_LECTURA_ACTIVA=1` → se leen con IA los PDF y las imágenes de SharePoint.
- `SHAREPOINT_LECTURA_ACTIVA=0`, o sin la variable → **freno puesto**. Es como arranca. Los Word, los Excel y el
  texto se leen igual. Lo demás espera en «pendiente» y se lee en el primer pulso después de abrirlo.

Va en el `.env` del servidor (en el VPS, el de `/opt/preoperaocc`), con `ANTHROPIC_API_KEY` también puesta, y el
servidor se reinicia para tomarla. **Se abre cuando Diego decida el gasto de la primera carga, no antes.**

> **Ojo al desplegar:** el contenedor solo ve las variables que declara `compose.yaml`. El del repositorio declara
> `SHAREPOINT_LECTURA_ACTIVA` desde la spec 059; si el del VPS no se actualiza, poner `1` en el `.env` del VPS no
> abre nada y el freno queda puesto para siempre, sin error a la vista.

`DRIVE_LECTURA_ACTIVA` sigue existiendo, pero ya no tiene nada nuevo que frenar: el Drive no recibe más archivos.

## El Drive ya se apagó y se borró

- **El flujo** «Kontrola - Drive de la obra» se apagó en el n8n del VPS el 2026-12-09 (spec 059). Si alguien lo
  vuelve a encender, no daña nada: Kontrola le responde **410** («El Drive ya no se recibe…») y el flujo queda en
  rojo. El respaldo del flujo antes de apagarlo está en el VPS, en
  `/opt/occ-whatsapp/respaldos/KontrolaDrive052_antes_apagar_2026-12-09.json`.
- **Lo copiado del Drive se borra** al desplegar la spec 059 (cambio D12, aprobado por Diego el 2026-12-09, con la
  excepción del principio 4 de la constitución): carpetas, archivos, versiones, texto leído y copias, también en R2.
  Lo hace `scripts/borrar-el-drive.ts`, que primero cuenta y solo borra con el número de control confirmado. **No se
  guarda respaldo**, por decisión de Diego: los originales siguen en el Drive del consorcio. Solo se queda lo que ya
  salió adjunto en una respuesta de correo (RF-48), oculto de la lista y del asistente. Los pasos están en
  `docs/despliegue.md`, «SharePoint y el borrado del Drive».
- **Después del borrado**, en n8n se borran el flujo «Kontrola - Drive de la obra» y la credencial
  `Google — Drive de la obra`, y se deja de compartir la carpeta del Drive con la cuenta de servicio.

**No se borra la credencial `Kontrola — Drive de la obra`**: es la que usa el flujo de SharePoint.

## Cortar la integración de SharePoint

Cualquiera de estas, de la más suave a la más dura:

- Desactivar el flujo en n8n.
- Poner `SHAREPOINT_LECTURA_ACTIVA=0` (deja de gastar en IA; los archivos siguen llegando).
- Con `Sites.Selected`, quitarle el sitio a la aplicación:
  `DELETE https://graph.microsoft.com/v1.0/sites/<id del sitio>/permissions/<id del permiso>`.
- En Entra, borrar el secreto de la aplicación, o la aplicación entera.
- Vaciar `TOKEN_INTEGRACION_DRIVE` en el `.env` del servidor y reiniciar: Kontrola rechaza todo con 401.

Lo que ya entró a Kontrola se queda: es la copia de lo que había en SharePoint, y sigue disponible para el
asistente.

---

## Anexo: el Drive de la obra (spec 052, ya no se recibe)

Lo que sigue es cómo se conectaba una carpeta de Google Drive. **Desde la spec 059 Kontrola rechaza lo que llega del
Drive** (410). Se conserva para entender lo que ya entró, para emitir el token de Kontrola (paso 2) y por si hubiera
que revisar el flujo viejo. No se importa en un n8n nuevo.

### Qué hace el flujo, y por qué así

Son dos ramas, cada una con su disparo:

| Cada 5 minutos | Qué pasa |
| --- | --- |
| **Inventario** (minuto 0, 5, 10…) | n8n lista **toda** la carpeta y sus subcarpetas y se la manda a Kontrola. Kontrola compara con lo que ya tiene y responde qué archivos le faltan. n8n baja esos archivos y los sube **de a uno**, hasta 15 por vuelta. |
| **Pulso** (minuto 2, 7, 12…) | Kontrola lee lo que está pendiente durante unos 4 minutos: el texto, la IA para PDF e imágenes, y el resumen. |

- **n8n no recuerda nada.** Manda el listado completo y Kontrola decide qué es nuevo, qué cambió,
  qué se renombró o movió y qué se sacó del Drive. Por eso repetir una vuelta, o que se encimen dos,
  no hace daño: lo que ya estaba no se vuelve a subir.
- **15 archivos por vuelta** a propósito: la primera carga de una carpeta con años de documentos
  se reparte en varias vueltas en vez de juntar cientos de archivos en la memoria de n8n. Lo que no
  alcanza a subir se vuelve a pedir en la siguiente. Unos 180 archivos por hora.
- **Si el listado de Google falla a medias**, el flujo lo dice (`completo: false`) y Kontrola recibe
  lo nuevo pero **no retira nada**. Un listado incompleto nunca hace desaparecer documentos.
- **Lo propio de Google** se manda convertido: un documento de Google llega como Word, una hoja como
  Excel y una presentación como PDF. Los formularios, los accesos directos y los mapas no se mandan.
- **Lo de más de 50 MB no se copia:** Kontrola no lo pide, y en el panel se abre en el Drive.
- **El flujo solo lee el Drive.** No crea, no mueve y no borra nada ahí.

### Lo que hace falta

1. **La carpeta del Drive** y su id. El id es lo que sigue a `/folders/` en la dirección de la
   carpeta: en `https://drive.google.com/drive/folders/1AbCdEf…` es `1AbCdEf…`.
2. **Un acceso de solo lectura a esa carpeta** para n8n (paso 1).
3. **El token del Drive** de Kontrola (paso 2).

### Paso 1 — El acceso a Google: una cuenta de servicio

Se recomienda una **cuenta de servicio** de Google en vez de la cuenta de una persona: es como un
usuario robot con su propio correo. **El consorcio no le da a n8n acceso a toda su cuenta, solo
comparte esa carpeta**, como Lector, igual que la compartiría con un ingeniero. Para cortar el acceso,
basta dejar de compartirla.

#### 1.1 — Crear la cuenta de servicio (lo hace quien administra n8n, una sola vez)

1. Entre a <https://console.cloud.google.com/> con una cuenta de Google propia (no hace falta que sea
   la del consorcio) y cree un proyecto, por ejemplo «Kontrola Drive».
2. En **APIs y servicios → Biblioteca**, busque **Google Drive API** y actívela.
3. En **APIs y servicios → Credenciales → Crear credenciales → Cuenta de servicio**: póngale un nombre
   («kontrola-drive»), y termine sin darle roles.
4. Abra la cuenta de servicio, pestaña **Claves → Agregar clave → Crear clave nueva → JSON**. Se
   descarga un archivo `.json`. **Ese archivo es la llave:** no lo mande por chat ni lo deje en el
   repositorio. Se usa en el paso 1.3 y después se guarda en un lugar seguro.
5. Anote el **correo** de la cuenta de servicio, del estilo
   `kontrola-drive@kontrola-drive.iam.gserviceaccount.com`.

#### 1.2 — Compartir la carpeta (lo hace el consorcio)

En el Drive, clic derecho sobre la carpeta → **Compartir** → pegar el correo de la cuenta de servicio
→ rol **Lector** → desmarcar «Notificar» → **Compartir**. Las subcarpetas quedan compartidas solas.

> **Si Google no deja compartir con ese correo**, es que el Workspace del consorcio prohíbe compartir
> fuera de su dominio. Hay dos salidas: que el administrador del Workspace permita esa cuenta, o usar
> en su lugar una cuenta de Google del consorcio (ver «Con la cuenta de una persona», al final).

#### 1.3 — La credencial en n8n

En n8n: **Credentials → Add credential → Google Service Account API**.

- **Name:** `Google — Drive de la obra` (el flujo la busca con ese nombre).
- **Service Account Email:** el correo del paso 1.1.
- **Private Key:** el valor de `private_key` del archivo `.json`, completo, desde
  `-----BEGIN PRIVATE KEY-----` hasta `-----END PRIVATE KEY-----`.
- Active **Set up for use in HTTP Request node**, y en **Scope(s)** ponga
  `https://www.googleapis.com/auth/drive.readonly`.
- Guarde.

### Paso 2 — El token de Kontrola

En la máquina de desarrollo, en la raíz del repositorio:

```sh
npx tsx scripts/token-integracion.ts drive
```

Imprime dos líneas:

- `TOKEN=…` → va en n8n. En n8n: **Credentials → Add credential → Header Auth**, con
  **Name** `Kontrola — Drive de la obra`, **Header Name** `Authorization` y **Header Value**
  `Bearer ` seguido del token (con el espacio).
- `TOKEN_INTEGRACION_DRIVE=…` → es el hash y va en el `.env` del servidor (en desarrollo, el `.env`
  de la raíz; en el VPS, ver `docs/despliegue.md`, «La integración del Drive»).

Un token distinto para desarrollo y para producción. Para revocarlo, se emite otro y se cambian los dos.

### Paso 3 — Importar y ajustar el flujo

1. En n8n: **Workflows → Import from File** → `docs/n8n/drive-de-la-obra.json`.
2. Abra el nodo **Ajustes** y cambie:
   - `carpetaRaiz`: el id de la carpeta;
   - `kontrola`: la dirección del panel. En producción ya viene puesta
     (`https://occ.licitapp-elementaling.cloud`). Para probar contra el servidor de desarrollo
     desde un n8n en Docker en el mismo PC, `http://host.docker.internal:8081`.
3. Haga lo mismo con `kontrola` en **Ajustes del pulso**.
4. Si al importar algún nodo marca la credencial en rojo, ábralo y escoja la del paso 1.3 o 2. Son
   los nodos de Google (**Carpeta raíz**, **Todas las carpetas**, **Todos los archivos**,
   **Descargar del Drive**) y los de Kontrola (**Entregar inventario**, **Subir a Kontrola**,
   **Leer lo pendiente**).

### Paso 4 — Probar antes de activar

1. Clic en **Execute workflow** (el disparo «Ejecutar a mano»). Debe quedar todo en verde.
   - **Carpeta raíz** en rojo con 404: el id está mal, o la carpeta no se compartió con la cuenta de
     servicio.
   - **Entregar inventario** con 401: el token de n8n y el hash del `.env` no son pareja, o el
     servidor no se reinició después de poner el hash.
2. Abra **Entregar inventario**: la respuesta dice cuántos archivos son nuevos y qué pidió. La
   primera vez, todo.
3. En Kontrola, la **gerencia** entra a la obra → **Drive** → **Conectar carpeta**, y escoge la
   carpeta que acaba de aparecer. Hasta que no se conecta, la carpeta existe pero solo la ve la
   gerencia.
4. Abra el nodo **Leer lo pendiente** y dele **Execute step**: la respuesta dice cuántos documentos
   leyó. Si dice que la lectura con IA está apagada, es el freno `DRIVE_LECTURA_ACTIVA` (ver
   `docs/despliegue.md`): los Word y los Excel se leen igual, los PDF y las fotos esperan.
5. Si todo está bien, active el flujo (interruptor **Active** arriba a la derecha).

> El flujo **no guarda las ejecuciones que salen bien** (`saveDataSuccessExecution: none`): cada
> vuelta lleva archivos y llenaría el disco del VPS. Las que fallan sí quedan, para revisarlas.

### Con la cuenta de una persona (si no se puede la cuenta de servicio)

Si el consorcio no puede compartir con una cuenta de servicio, se usa una cuenta suya de Google:

1. En n8n, una credencial **Google Drive OAuth2 API**, con su propio cliente OAuth creado en la
   consola de Google, e **iniciar sesión con la cuenta del consorcio** que ve la carpeta. Lo tiene que
   hacer alguien del consorcio, porque es quien autoriza.
2. En cada nodo de Google del flujo (los cuatro del paso 3.4): **Authentication → Predefined Credential
   Type → Google Drive OAuth2 API**, y escoger esa credencial.

La diferencia que importa: así n8n puede leer **todo** el Drive de esa cuenta, no solo la carpeta,
aunque el flujo solo lea la carpeta del nodo **Ajustes**.

### Cortar la integración

Cualquiera de estas, de la más suave a la más dura:

- Desactivar el flujo en n8n.
- Dejar de compartir la carpeta con la cuenta de servicio.
- Vaciar `TOKEN_INTEGRACION_DRIVE` en el `.env` del servidor y reiniciar: Kontrola rechaza todo con 401.

Lo que ya entró a Kontrola se queda: es la copia de lo que había en el Drive, y sigue disponible para el
asistente.
