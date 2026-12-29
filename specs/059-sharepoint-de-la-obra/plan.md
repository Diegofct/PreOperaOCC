# Plan técnico — Spec 059

> Lee antes `docs/constitucion.md` y el `spec.md` de esta carpeta.
> Aquí va el CÓMO. Si algo de esto cambia el comportamiento acordado, no se resuelve
> en el plan: se vuelve a la spec.
>
> **Replanificado el 2026-12-09 por el cambio D12** (el Drive se borra entero; RF-46 a RF-50, RF-48a, RF-48b;
> obsoletos RF-28 a RF-32, RF-35 y RF-39). La versión del 2026-12-07 planeaba el **reemplazo documento por
> documento**; lo que de ella ya está hecho (T1 a T8) y deja de valer se dice en «Qué se deshace de lo ya hecho».

## Idea general

La 052 ya hace todo lo que pide la 059: recibir el inventario de una carpeta, pedir lo que falta, guardar la copia,
leer, resumir, buscar, mostrar y entregar al asistente y al correo. Lo único que cambia es **de dónde viene la carpeta**.
Por eso la 059 **no crea un módulo nuevo**: las tablas `drive_*` y el código de `src/features/drive/` guardan carpetas
con un **origen**, `drive` o `sharepoint`, y **solo se muestra lo de SharePoint**.

Con D12, lo del Drive no espera a ser reemplazado: **se borra una sola vez**, con un script que primero cuenta y solo
borra con la cuenta confirmada por Diego (RF-46, RF-48a). Se queda únicamente lo que se adjuntó a un correo (RF-48).
Para eso se agregó la excepción al principio 4 de la constitución.

Del lado de afuera, el flujo de n8n de la T8 lee la carpeta de SharePoint con Microsoft Graph y le habla a Kontrola con
**el mismo contrato** de `/api/integraciones/drive/*`, con `origen: "sharepoint"`. El flujo del Drive ya se apagó en el
n8n del VPS el 2026-12-09 (respaldo en `/opt/occ-whatsapp/respaldos/KontrolaDrive052_antes_apagar_2026-12-09.json`).

## Módulos y archivos

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `src/shared/rules/drive.ts` | **Se queda** (T1, T2, T4): `ORIGENES_DE_CARPETA`, `frenoDelOrigen`, `porQueNoSeRecibe`, `opcionesDeCarpetasSinObra` solo con SharePoint. **Nuevo:** `seMuestraElOrigen(origen)` → `true` solo para `sharepoint`: la única regla de qué llega a la lista, la búsqueda, el asistente y los adjuntos del correo; `queSeBorraDelDrive(...)`: de las versiones del Drive y los adjuntos de los envíos de correo, qué se borra y qué se queda por RF-48. **Cambia:** `frenoDelOrigen` recibe `{ drive, sharepoint }` ya leídos, no los nombres de las variables (ver decisiones). **Se quita:** `nombreParaComparar`, `driveQueReemplaza`, `cierraLaLectura`, `DocumentoDelDriveParaReemplazar` y la opción `conReemplazados` de `documentosParaLaLista` | RF-23 a RF-25a, RF-27, RF-38, RF-46 a RF-48 |
| `src/db/servidor/esquema.ts` | **Se quitan** `drive_archivos.reemplazado_en` y `reemplazado_por`. **Se quedan** `drive_carpetas.origen` y el índice por (`obra_id`, `origen`) | RF-10, RF-46 |
| `drizzle/servidor/0055_*.sql` (**nueva**, generada) | Quita las dos columnas del reemplazo | — |
| `src/features/drive/servidor/reemplazo.ts` | **Se borra el archivo** (era de la T5) | — |
| `src/features/drive/servidor/leer.ts` | Se quita el barrido de reemplazo al final del pulso y `reemplazados` en su resultado. El freno por versión se queda; lee `process.env` y le pasa a la regla `{ drive, sharepoint }` | RF-16 a RF-18, RF-23, RF-24 |
| `src/features/drive/servidor/lista.ts` | La lista de la obra lee **solo su carpeta de SharePoint** (`seMuestraElOrigen`), sin juntarla con la del Drive. Sin carpeta de SharePoint, `carpeta: null` y lista vacía. `asociarCarpeta` sin el barrido; el 409 a una carpeta del Drive se queda | RF-27, RF-38, RF-40, RF-41, RF-47, RF-49 |
| `src/features/drive/servidor/buscar.ts` | Solo busca en carpetas de SharePoint. Se quitan `conReemplazados`, `reemplazado` y `origen` de cada fragmento | RF-33, RF-36, RF-37, RF-47 |
| `src/features/asistente/servidor/herramientas.ts` | `drive_de_la_obra` sin el parámetro `reemplazados` ni las marcas «Drive, ya no se actualiza» y «reemplazado». La descripción habla solo de SharePoint | RF-34, RF-36, RF-47 |
| `src/features/asistente/servidor/conversaciones.ts` | Al devolver una conversación, las fuentes de `drive` cuya copia ya no existe (una sola consulta por los ids de `media`) salen **sin ruta**, con «Documento del Drive, ya borrado» | RF-48b |
| `src/features/asistente/` (la pantalla que pinta las fuentes) | Una fuente sin ruta se pinta como texto, sin enlace (si hoy no lo hace) | RF-48b |
| `src/features/correo/servidor/aprobar.ts` | `adjuntosDeLaObra` acepta solo versiones de una carpeta de SharePoint de la obra (`seMuestraElOrigen`): una copia del Drive que se quedó por RF-48 no se vuelve a adjuntar | RF-47, RF-48 |
| `src/features/correo/servidor/redactar.ts` y la pantalla del borrador | El borrador ya solo recibe SharePoint (por `buscar.ts`). Las fuentes de borradores viejos que citaban una copia del Drive borrada salen sin enlace, como en el asistente | RF-47, RF-48b |
| `src/features/correo/aprobar-respuesta.tsx` | «Adjuntar del Drive» pasa a «Adjuntar de SharePoint», y cualquier otro texto del correo que diga Drive | RF-50 |
| `src/features/drive/pantalla-drive.tsx` | Se quitan la etiqueta de origen (RF-39 obsoleto), el aviso «el Drive ya no se actualiza» y la línea «también se ven los del Drive». Sin carpeta de SharePoint: lista vacía con «Los documentos de esta obra llegan desde SharePoint, y todavía no tiene carpeta conectada»; la gerencia ve «Conectar carpeta de SharePoint» | RF-38, RF-41, RF-49, RF-50 |
| `src/features/panel/contratos.ts` | Se quitan `DocumentoDelDriveFila.origen`, `reemplazado` y `ListaDelDrive.carpetaDelDrive`. `CarpetaDelDriveFila.origen` se queda (la gerencia solo asocia SharePoint) | RF-38, RF-49 |
| `src/features/media/servidor/almacen.ts` | **Nuevo:** `borrar(clave)`, `DELETE` firmado con la misma `firma-s3.ts`. Un 404 cuenta como borrado. Sigue siendo el único archivo que sabe que detrás hay R2 | RF-46 |
| `scripts/borrar-el-drive.ts` (**nuevo**) | Cuenta y, solo con `--borrar --confirmo=<número>`, borra lo del Drive: las copias en R2, luego las filas en una sola sentencia. Con `--produccion` apunta a `preoperaocc` con `apuntarAProduccion` | RF-46, RF-48, RF-48a |
| `docs/integracion-drive.md` | «Apagar el flujo del Drive» pasa a «El Drive ya se apagó y se borró»: se puede borrar el flujo y la credencial de Google del n8n | RF-26, RF-46 |
| `docs/despliegue.md` | Los pasos de esta spec en el despliegue: migraciones 0053, 0054 y 0055, `compose.yaml` con `SHAREPOINT_LECTURA_ACTIVA`, el borrado con su cuenta, importar el flujo de SharePoint | RF-46, RF-48a |
| `compose.yaml` | `SHAREPOINT_LECTURA_ACTIVA: ${SHAREPOINT_LECTURA_ACTIVA:-0}` junto al del Drive (lo encontró la T8) | RF-23, RF-25a |
| `scripts/verificar-reglas.ts` | Se quitan los casos del reemplazo (T1, y los de T5 a T7 que lo usaban); casos nuevos abajo | Los de reglas |

**Lo que no se toca:** la recepción y el 410 del Drive (T4), el origen de cada carpeta, la versión y la copia en R2,
la lectura de PDF, Word y Excel, el alcance por cargo, las rutas `/api/panel/drive/*`, la guardia de la integración y el
flujo de n8n de la T8.

### Qué se deshace de lo ya hecho (T1 a T8)

- **T1** (reemplazo por nombre): se quita entera, con sus dos pruebas.
- **T2**: se queda; solo se quita `conReemplazados`.
- **T3**: la migración 0054 se queda tal cual (ya está en `neondb`), y la 0055 quita las dos columnas del reemplazo.
- **T4**: se queda entera.
- **T5**: se borra `reemplazo.ts` y el barrido; el freno por versión se queda.
- **T6**: la lista y la búsqueda vuelven a una sola carpeta, la de SharePoint; el asistente pierde las marcas del Drive.
- **T7**: la pantalla pierde la etiqueta de origen y los avisos del Drive, y gana el aviso sin carpeta (RF-49).
- **T8**: se queda; solo cambia la sección de la documentación sobre apagar el Drive.
- **Datos de prueba en `neondb`**: los de la T5 a la T7 (carpetas `prueba-059-sp` y `prueba-059-drive`) sirven para
  probar el borrado. Antes de desplegar, el borrado se corre también en `neondb`, que tiene lo del Drive de las pruebas.

## Modelo de datos

- **Local** (`src/db/local/schema.ts`): sin cambios. El celular no interviene.
- **Servidor** (`src/db/servidor/esquema.ts`):
  - se quedan, de la 0054: `pgEnum('origen_de_carpeta', ['drive', 'sharepoint'])`, `drive_carpetas.origen` (por defecto
    `drive`) y el índice `ux_drive_carpeta_obra` por (`obra_id`, `origen`). El índice ya no hace falta para tener las
    dos carpetas a la vez, pero se queda: entre la imagen nueva y el borrado, Magdalena tiene las dos;
  - se quitan `drive_archivos.reemplazado_en` y `reemplazado_por`, con su llave.
- **Migraciones**: `npm run db:generate:servidor` → `drizzle/servidor/0055_*.sql`. En `neondb` en la tarea; en
  `preoperaocc` al desplegar, en orden 0053, 0054 y 0055, antes de encender la imagen nueva.
- **Compatibilidad**: no hay teléfonos de por medio. El flujo de n8n del Drive ya está apagado; si se encendiera, recibe
  410 (RF-26).

## Algoritmo / reglas

1. **Inventario y subida** (RF-1, RF-8, RF-26): como quedó en la T4. Sin `origen: 'sharepoint'`, o para una carpeta del
   Drive, 410 sin guardar nada.
2. **Freno** (RF-23 a RF-25a): `frenoDelOrigen(origen, { drive, sharepoint })`, con los valores que `leer.ts` lee de
   `process.env.DRIVE_LECTURA_ACTIVA` y `process.env.SHAREPOINT_LECTURA_ACTIVA`. Solo `'1'` abre.
3. **Qué se muestra** (RF-38, RF-47): `seMuestraElOrigen(origen)` es `origen === 'sharepoint'`. La lista, la búsqueda,
   el asistente y los adjuntos del correo filtran las carpetas con ella. Así, lo que se queda por RF-48 no aparece.
4. **El borrado del Drive** (RF-46, RF-48, RF-48a), `scripts/borrar-el-drive.ts`:
   1. **Contar** (siempre): lee las carpetas `drive`, sus archivos, versiones, fragmentos y copias (`media` con
      `dueno_tipo = 'drive'` y `dueno_id` = la versión), y los ids de `correo_envios.adjuntos`, en **cualquier**
      estado (por enviar, enviado o fallido). `queSeBorraDelDrive` decide:
      - **se queda** una versión cuya copia está en algún envío, con sus fragmentos, su archivo y la carpeta de ese
        archivo;
      - **se borra** todo lo demás: las demás versiones de ese mismo archivo, sus fragmentos y sus copias.

      Imprime cuántas carpetas, archivos, versiones, fragmentos y copias (con sus MB) se borran y cuántos se quedan,
      y el **número de control**: el total de filas que se van a borrar.
   2. **Borrar** (solo con `--borrar --confirmo=<número de control>`; si el número no coincide con el que acaba de
      contar, no borra nada):
      1. cada copia en R2 con `almacen.borrar(clave)`, de una en una; un 404 cuenta como hecho;
      2. **una sola sentencia** con CTE que borra, en orden de dependencia: fragmentos, versiones, filas de `media`,
         archivos y carpetas, **solo** de lo que el paso 1 marcó y siempre con `origen = 'drive'` en la condición.
         Postgres comprueba las llaves (`no action`) al final de la sentencia, así que el orden dentro del CTE no
         rompe nada, y la sentencia entera pasa o no pasa.
   3. **Si se corta**: entre el paso 2.1 y el 2.2, las filas apuntan a copias que ya no están en R2. Nada lo muestra
      (RF-47), y volver a correr el script termina: los 404 cuentan como hechos y la sentencia borra lo que falta.
5. **Citas viejas** (RF-48b): `conversaciones.ts`, al devolver los mensajes, junta los ids de `/api/panel/media/<id>`
   de las fuentes con `modulo: 'drive'`, pregunta en una sola consulta cuáles siguen en `media`, y a las que no
   les quita la ruta y les pone «Documento del Drive, ya borrado». **No se reescribe lo guardado** en
   `asistente_mensajes`: se calcula al mostrar.

## Decisiones técnicas

- **El borrado es un script que se corre una vez, con la cuenta como confirmación** → se descartó un botón en el panel
  para la gerencia: es una operación de una sola vez, y un botón de «borrar todo el Drive» quedaría ahí para siempre.
  Se descartó también ponerlo en una migración de Drizzle, porque correría sola al migrar, sin contar antes ni
  esperar la confirmación (RF-48a), y una migración no puede borrar objetos de R2. Diego confirma en el chat después
  de ver la cuenta, y el número de control evita que se borre algo distinto de lo que vio.
- **Primero R2, después la base** → se descartó al revés: si la base se borra primero y el script se corta, se pierden
  las claves de las copias y quedan objetos huérfanos en R2 que nadie sabe encontrar. Al revés, un corte deja filas
  invisibles que el siguiente intento termina de borrar.
- **Las filas, en una sola sentencia con CTE** → Neon no da transacciones interactivas, y cinco `delete` sueltos
  podrían quedar a medias. Una sentencia es atómica.
- **Lo que se queda por RF-48 es la versión adjuntada entera** (copia, fragmentos, archivo y carpeta) → se descartó
  dejar solo la fila de `media`: el correo muestra el nombre del adjunto leyendo su archivo (`nombresDeLosAdjuntos`).
  No se muestra en ningún otro lado porque todo filtra con `seMuestraElOrigen`.
- **Las columnas del reemplazo se quitan con una migración nueva (0055)** → se descartó regenerar la 0054 sin ellas:
  ya está aplicada en `neondb`, y Drizzle no reaplica una migración cambiada. Que en producción la 0054 las cree y la
  0055 las quite no hace daño, porque nada las llena.
- **Una sola regla, `seMuestraElOrigen`, para la lista, la búsqueda, el asistente y el correo** (principio 3) → se
  descartó repetir `origen = 'sharepoint'` en cada consulta: la próxima que se escriba se olvidaría.
- **`frenoDelOrigen` recibe los valores, no los nombres de las variables** → la T9 encontró el nombre
  `SHAREPOINT_LECTURA_ACTIVA` en el código del navegador, porque la regla compartida lo traía. Ningún valor se filtraba,
  pero así el nombre de la variable solo está en `leer.ts`, que es del servidor, y el `grep` de la T9 sale limpio. Se
  descartó aceptar el nombre en el bundle, porque esa comprobación tiene que salir vacía para ser útil.
- **Las citas viejas se arreglan al mostrar, no reescribiendo `asistente_mensajes`** → se descartó cambiar las
  fuentes guardadas, porque son el registro de lo que el asistente respondió.
- **Se quedan las tablas `drive_*`, las rutas `/api/integraciones/drive/*` y la credencial `TOKEN_INTEGRACION_DRIVE`**
  (sin cambio desde la versión del 2026-12-07) → renombrarlas es una migración grande que no cambia nada para nadie.
- **Microsoft Graph desde n8n, con una aplicación de Entra por Client Credentials** (T8) → se descartó la credencial
  de SharePoint de n8n, que entra con la cuenta de una persona, y sincronizar con OneDrive en el VPS.
- **El listado de Graph con `delta` sin guardar su marca** (T8) → se descartó una consulta por carpeta (el problema de
  memoria del Drive) y guardar la marca (cambiaría el contrato del inventario completo, que permite retirar, RF-20).
- **Los PowerPoint llegan convertidos a PDF desde n8n** (RF-9; hallado en la validación T23, decidido por Diego el
  2026-12-09). El flujo los baja con `/content?format=pdf` de Graph y los declara `application/pdf` en el inventario
  y en la subida. El nombre se queda como está en SharePoint (`.pptx`), igual que el enlace. Kontrola no cambia:
  ya lee los PDF, con IA y con el freno de SharePoint. Es lo mismo que hacía la 052 con las presentaciones de Google.
  Se descartó leer el texto del `pptx` en el servidor sin IA: no gasta, pero pierde las imágenes, las tablas dibujadas
  y los escaneos pegados en las diapositivas, que en una presentación de obra son casi todo. Valen `.pptx` y `.ppt`.
  Graph convierte los dos; los `.pps` y `.potx` siguen como «tipo no admitido», sin RF que los pida.


## Impacto en la sincronización

Sin impacto: no hay celular de por medio. La idempotencia es la de la integración, como en la 052:
- (`carpeta_id`, `drive_id`) para los archivos;
- (`archivo_id`, `modificado_en_drive`) para las versiones.

El borrado es repetible: los 404 de R2 cuentan como hechos, y la sentencia borra lo que encuentre.

## Contrato de API

Sin rutas nuevas.
- `POST /api/integraciones/drive/inventario`, `PUT …/archivos`, `POST …/pulso`: como quedaron en la T4 y la T5
  (guardia `TOKEN_INTEGRACION_DRIVE`; 401, 410, 422). El pulso ya no devuelve `reemplazados`.
- `GET /api/panel/drive/documentos?obraId=&buscar=`: `requerirPermiso(…, 'drive', 'listar')` y `obraDelContrato`,
  sin cambios. Solo trae documentos de SharePoint. Sin carpeta de SharePoint, `carpeta: null` y `documentos: []`.
- `GET /api/panel/drive/carpetas` y `PATCH …/carpetas/:id`: solo la gerencia, como hoy; 409 a una carpeta del Drive.
- `GET /api/panel/media/[id]`: sin cambios. Una copia borrada responde 404.
- El correo: aprobar con un adjunto que no es de SharePoint responde con el error de «adjunto que no es de la obra»
  que ya existe.

## Estrategia de verificación

- **`scripts/verificar-reglas.ts`**:
  - `seMuestraElOrigen`: SharePoint sí, Drive no (RF-38, RF-47);
  - `queSeBorraDelDrive`:
    - sin envíos de correo, se borra todo;
    - una versión adjuntada en un envío enviado se queda con su archivo y su carpeta, y la otra versión de ese mismo
      archivo se borra;
    - un adjunto de un envío fallido o por enviar también la salva;
    - un id de un envío que no es del Drive (un adjunto de Documentos) no cambia nada;
    - nunca devuelve una carpeta de SharePoint para borrar (RF-46, RF-48);
  - `frenoDelOrigen` con `{ drive, sharepoint }`: los casos de la T2, con la nueva forma;
  - `documentosParaLaLista` sin `conReemplazados`;
  - se quitan los casos de `nombreParaComparar`, `driveQueReemplaza` y `cierraLaLectura`, y los de la T5 a la T7 que
    los usaban, con su nota.
- **Prueba del borrado en `neondb`**, por script:
  1. `--contar` sobre lo de prueba: la cuenta cuadra con una consulta a mano;
  2. un envío de correo de prueba con la copia de un documento del Drive: se queda;
  3. `--borrar` con un número equivocado: no borra nada;
  4. `--borrar` con el número correcto: en la base no queda nada del Drive salvo lo del envío, y en R2 cada copia
     borrada responde 404;
  5. se corre otra vez: cuenta cero y no falla;
  6. lo de SharePoint de PRUEBA-043 sigue entero (archivos, versiones y copias).
- **Demo manual** (sesión de Gerencia de Diego): los pasos de los criterios de finalización de la spec, con el script
  que hace de n8n. En la pantalla: sin etiquetas de origen; una obra con Drive y sin SharePoint, vacía con su aviso;
  «Adjuntar de SharePoint» en el correo; una conversación vieja que citaba el Drive, con la cita sin enlace.
- **T9** (seguridad, sin cambios en su fondo): el export web sin `DATABASE_URL`, `TOKEN_INTEGRACION` ni
  `SHAREPOINT_LECTURA_ACTIVA`, y las pruebas de acceso del script `scratchpad/t9-059.mts`.
- **En producción**: el borrado con `--produccion`, primero `--contar`; Diego confirma la cuenta en el chat, y entonces
  `--borrar --confirmo=<número>`. Luego, entrar al panel y ver la obra de Magdalena.

## Riesgos

- **Borrar de más.**
  - *Riesgo:* que la sentencia alcance algo que no es del Drive.
  - *Cómo se evita:* cada `delete` lleva `origen = 'drive'` en su condición, además de los ids contados; la cuenta se
    ve antes y el número de control tiene que coincidir; se prueba primero en `neondb`.
  - *Cómo se revierte:* no se puede, y no se guarda respaldo: Diego lo decidió el 2026-12-09 al aprobar el plan, para
    que no quede nada del Drive. El original sigue en el Drive del consorcio.
- **Un adjunto de un correo enviado pierde su copia.**
  - *Cómo se evita:* `queSeBorraDelDrive` cuenta los envíos en cualquier estado, con su prueba.
  - *Cómo se detecta:* el paso 2 de la prueba del borrado.
- **Magdalena queda sin documentos entre el despliegue y la conexión de SharePoint** (caso límite aceptado en la spec).
  - *Cómo se acorta:* el flujo de SharePoint se importa y se corre a mano el mismo día del despliegue, y la gerencia
    conecta la carpeta apenas aparece.
- **Migraciones atrasadas en producción.**
  - *Riesgo:* la 0053, la 0054 y la 0055 tienen que ir antes de la imagen nueva.
  - *Cómo se detecta:* el 401 de `/api/panel/resumen` y entrar al panel (AGENTS.md).
- **La factura de Neon.**
  - *Riesgo:* con el plan Launch se paga lo que se lee; el inventario de SharePoint relee la lista de la carpeta cada
    15 minutos.
  - *Cómo se detecta:* el consumo en el panel de Neon y su aviso de gasto.
  - *Mitigación:* fuera de esta spec. Si crece, se revisa la frecuencia del flujo o que el inventario compare menos.
- **Permisos de Microsoft 365** (sin cambio): `Sites.Selected` recomendado, en `docs/integracion-drive.md`.
- **Ediciones en línea y gasto** (D6, sin cambio): el freno (RF-23) lo detiene.

## Cambio D13: el sitio entero (2026-12-09)

**Qué cambia.** Solo el flujo de n8n y su documentación. Kontrola no se entera de que hay varias bibliotecas: recibe
un solo inventario, de una sola carpeta (el sitio), con subcarpetas que empiezan por el nombre de cada biblioteca. Las
reglas de la 052 (versiones, retiros, renombres, el inventario incompleto que no retira) siguen igual.

**Módulos y archivos:**
- `docs/n8n/sharepoint-de-la-obra.json`, por `scratchpad/generar-flujo-059.mjs` (RF-51 a RF-55):
  - `Ajustes`: quedan `sitio` y `kontrola`; se quitan `biblioteca` y `carpeta`;
  - `Sitio` → **`Bibliotecas del sitio`**: `/sites/{id}/lists?$expand=drive`, con todas las listas del sitio;
  - **`Elegir bibliotecas`** (código): deja las bibliotecas de documentos (`list.template === 'documentLibrary'`) que
    no estén ocultas (`list.hidden`), que no sean del sistema (`system`) y cuya dirección no sea la de una biblioteca
    interna: `SiteAssets`, `Style Library`, `FormServerTemplates` y `SitePages`. Sale un elemento por biblioteca,
    con su `bibliotecaId` y su nombre (RF-52, RF-53);
  - `Toda la biblioteca`: la misma consulta `delta` paginada, una por cada biblioteca;
  - `Armar inventario`: agrupa los elementos por `parentReference.driveId`. Arma el árbol de cada biblioteca
    desde su raíz (el elemento con `root`), y la ruta empieza por el nombre de la biblioteca;
  - la carpeta es `{ id: <id del sitio>, nombre: <nombre del sitio> }`;
  - `completo` es `true` solo si cada biblioteca llegó hasta su última página sin error (RF-55);
  - el `driveId` de cada archivo es `<bibliotecaId>|<itemId>`;
  - `porId` guarda la biblioteca y el elemento de cada archivo, para la descarga;
  - `Descargar de SharePoint` usa `/drives/{bibliotecaId}/items/{itemId}/content` desde `porId`, con
    `?format=pdf` para los PowerPoint (T25);
  - se quitan los nodos `Elegir biblioteca` y `Carpeta raíz`.
- `docs/integracion-drive.md`: los Ajustes, la prueba y los errores, sin biblioteca ni carpeta.
- `scripts/verificar-reglas.ts`: la prueba de la T25 se rehace sobre el flujo nuevo, y una prueba nueva corre
  `Elegir bibliotecas` y `Armar inventario` con un sitio inventado.

**Modelo de datos:** sin cambios. Ni migración, ni rutas, ni contratos.

**Decisiones técnicas:**
- **Las bibliotecas se ven como subcarpetas de una sola carpeta** → se descartó una carpeta por biblioteca. Esa salida
  obligaba a que una obra tuviera varias carpetas, y eso toca `asociarCarpeta` (hoy 409 si ya tiene una), la lista,
  la búsqueda y la última entrega: es un cambio del servidor para lo mismo que el flujo resuelve solo.
- **El id de cada archivo es `<bibliotecaId>|<itemId>`** → se descartó el `itemId` solo. Graph promete que es único
  dentro de una biblioteca, no entre bibliotecas. El compuesto cabe en los 200 caracteres del contrato y no cambia
  entre vueltas, así que la idempotencia (RF-4) y el renombre (RF-22) siguen funcionando.
- **Las bibliotecas se eligen por las listas del sitio** (`/lists?$expand=drive`) → se descartó `/sites/{id}/drives`.
  Ese devuelve también las internas sin decir cuáles son; las listas traen `template`, `hidden` y `system`. Las
  cuatro internas que no siempre vienen marcadas se excluyen además por su dirección.
- **Una biblioteca renombrada cambia la ruta de sus archivos** (RF-54): es el renombre de subcarpeta de la 052. Una
  borrada deja de venir y sus archivos se retiran con la misma protección de la 052: una caída de más de la mitad no
  retira.

**Impacto en la sincronización:** ninguno: no hay celular de por medio.

**Contrato de API:** sin cambios. Inventario de hasta 20.000 archivos: MAG787 tiene unos 6.000, y el Drive entregó
7.324.

**Estrategia de verificación:**
- `verificar-reglas.ts`: corre el código del flujo con un sitio inventado que tiene:
  - dos bibliotecas de documentos, una de ellas renombrada;
  - una oculta, una de sistema y `SiteAssets`;
  - una lista que no es biblioteca;
  - archivos con el mismo `itemId` en dos bibliotecas.

  Comprueba que entran solo las dos, con rutas que empiezan por su nombre e ids distintos; que `completo` es `false`
  si una biblioteca no llegó a su última página; y que la descarga usa la biblioteca de cada archivo.
- **En el despliegue, con Graph de verdad:** importar el flujo, correrlo a mano y ver que el inventario de MAG787
  trae las 7 bibliotecas. Después, conectar la carpeta desde el panel.

**Riesgos:**
- **Una biblioteca interna que no esté en la lista de exclusión** entraría como subcarpeta. *Se detecta:* en la
  prueba a mano, el inventario dice qué bibliotecas trae. *Se corrige:* agregándola a la exclusión. No daña nada.
- **La primera carga dura unos 4 días** (6.000 archivos a 60 por hora). Aceptado en la spec. Si hiciera falta,
  se sube el lote por vuelta en `Archivos pedidos`.

## Cambio D14: obras grandes y lectura en espera (2026-12-29)

**Módulos y archivos:**
- `src/features/servidor/cuerpo.ts` y `respuestas.ts` (RF-56, RF-57): el máximo de un envío sin archivo se puede subir por
  ruta. Solo lo hace `api/integraciones/drive/inventario+api.ts`, con 20 MB; las demás siguen en 5 MB (062, RF-54).
- `src/features/drive/servidor/leer.ts` (RF-58): el ciclo escoge entre todo lo pendiente y no entre los 50 más antiguos.
- `src/shared/rules/drive.ts`: qué toma el ciclo (RF-58), «En espera» aparte de «Leyendo» (RF-24, RF-59) y qué cuenta
  como sin leer (RF-62).
- `src/features/drive/pantalla-drive.tsx` y `panel/contratos.ts` (RF-59, RF-60): el estado nuevo y su cifra.
- `src/features/drive/servidor/buscar.ts`, `asistente/servidor/herramientas.ts` y `conversacion.ts` (RF-37, RF-61, RF-62).
  Los borradores de correo usan la misma consulta y también cambian.

**Modelo de datos, sincronización y flujo de n8n:** sin cambios. «En espera» es el estado `pendiente`, que ya se guarda.

**Decisiones técnicas:**
- **Qué necesita IA lo decide la regla que ya existe** (`seLeeSinIa`), sobre una consulta liviana de todo lo pendiente (id,
  tipo y nombre) → se descartó escribir los tipos en la consulta de Postgres: la regla quedaría en dos sitios (principio 3).
- **20 MB solo para la lista de archivos** → se descartó subir el máximo de todos: los demás envíos no lo necesitan.
- **La guarda va antes de leer**: sin la credencial de la integración nadie llega a los 20 MB.

**Contrato de API:** el inventario responde 413 al pasar de 20 MB. Las rutas y las formas no cambian.

**Riesgos:**
- **Memoria.** Magdalena tiene 357 Excel en espera que suman 1,4 GB, y uno muy pesado podría pasar de los 2 GB del
  contenedor y reiniciar el panel. Se mide en la T33, antes de desplegar. Si no cabe, se para y se propone un máximo por la spec.

## Aprobación

- **Cambio D14**: spec y plan aprobados por Diego el 2026-12-29.

- **Cambio D13**: spec aprobada por Diego el 2026-12-09. Este plan está pendiente de su revisión.

- **Aprobado por Diego el 2026-12-09.** Al aprobarlo:
  - confirmó que los borradores de correo viejos reciben el mismo trato que el asistente (RF-48b, ya en la spec);
  - decidió que no se guarda respaldo del Drive antes de borrarlo.
- **Al desplegar, después del borrado**, se borran también del n8n del VPS el flujo «Kontrola - Drive de la obra» y la
  credencial «Google — Drive de la obra». Así no queda nada del Drive en la integración. Se queda la credencial
  «Kontrola — Drive de la obra», que es la que usa SharePoint.
