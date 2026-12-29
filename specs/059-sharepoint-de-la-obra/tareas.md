# Tareas — Spec 059

Tareas de menos de 30 minutos, ordenadas por dependencia. Cada una lleva los RF que
cubre y una línea `Hecho cuando:` que se pueda comprobar sin interpretar.

**Se implementa una tarea cada vez** (`/sdd:implementar T1`), y al terminarla se para.
Ninguna tarea se marca sin `npm run verificar`, `npm run typecheck` y `npm run lint`
en verde.

### Reglas puras (sin pantalla)

- [x] ~~T1~~ (deshecha por D12, en la T12). T1. Comparar nombres y saber qué del Drive se reemplaza, con su prueba. (RF-29, RF-29a, RF-29b, RF-30, RF-32)
      - En `src/shared/rules/drive.ts`:
        - `ORIGENES_DE_CARPETA`;
        - `nombreParaComparar`;
        - `driveQueReemplaza`;
        - `cierraLaLectura`.
      - Casos en `verificar-reglas.ts`:
        - nombres: «Acta N° 12.DOCX» contra «acta nº 12», un punto en medio del nombre, un Documento de Google sin extensión contra un `.docx`, la ñ y espacios dobles;
        - reemplazo: dos del Drive con el mismo nombre en subcarpetas distintas; retirados y ya reemplazados no cuentan; otra obra no cuenta;
        - momento: `pendiente` y `leyendo` no reemplazan; `leido` y `no_se_pudo` sí.
      Hecho cuando: la prueba nueva pasa y los tres comandos están en verde.
- [x] T2. El freno por origen, la lista sin reemplazados y las carpetas que se pueden asociar, con su prueba. (RF-23, RF-24, RF-25, RF-25a, RF-27, RF-31, RF-38)
      - `frenoDelOrigen(origen, entorno)`:
        - SharePoint con `SHAREPOINT_LECTURA_ACTIVA`; Drive con `DRIVE_LECTURA_ACTIVA`;
        - los dos se prueban por separado.
      - `documentosParaLaLista` excluye los reemplazados, salvo que se pidan.
      - `opcionesDeCarpetasSinObra` solo ofrece las de SharePoint.
      - `.env.ejemplo` lleva `SHAREPOINT_LECTURA_ACTIVA=0`.
      Hecho cuando: los casos nuevos y los de la 052 ajustados (con la nota «cambiado por la 059») pasan, y los tres comandos están en verde.

### Datos

- [x] T3. Esquema y migración 0054. (RF-10, RF-29, RF-30)
      - `origen_de_carpeta` y `drive_carpetas.origen` (por defecto `drive`).
      - `drive_archivos.reemplazado_en` y `reemplazado_por`.
      - El índice único de obra pasa a (`obra_id`, `origen`).
      - `npm run db:generate:servidor` y aplicarla a `neondb` (no a `preoperaocc`).
      Hecho cuando: `drizzle/servidor/0054_*.sql` existe, está aplicada en `neondb` (una consulta lo confirma) y los tres comandos están en verde.

### Servidor

- [x] T4. Recibir de SharePoint y rechazar el Drive. (RF-1, RF-2, RF-3, RF-8, RF-26)
      - El inventario lleva `origen`:
        - sin `'sharepoint'`, o para una carpeta del Drive → 410, sin guardar nada;
        - una carpeta nueva nace `sharepoint` y sin obra.
      - Una subida a una carpeta del Drive → 410.
      - Por script contra el servidor local, con la credencial de desarrollo:
        1. un inventario «PRUEBA-059» con ids inventados → 200, con lo que hay que pedir;
        2. un inventario sin `origen` → 410;
        3. sin credencial → 401.
      Hecho cuando: las tres respuestas quedan anotadas aquí, la carpeta queda en `neondb` con origen `sharepoint` y los tres comandos están en verde.
- [x] T5 (el reemplazo, deshecho por D12 en la T12; el freno se queda). El freno por versión y el reemplazo al cerrar la lectura. (RF-16 a RF-18, RF-23, RF-24, RF-29, RF-29a, RF-29b)
      - En `leer.ts`:
        - el pulso salta, una a una, las versiones con freno, según su origen;
        - al cerrar una de SharePoint (`leido` o `no_se_pudo`), una sola sentencia repetible da de baja los del Drive que dice `driveQueReemplaza`.
      - `asociarCarpeta`:
        - corre el reemplazo para lo ya cerrado de la carpeta;
        - rechaza (409) una carpeta del Drive.
      - Por script, con PRUEBA-043, una carpeta del Drive de prueba asociada y la de SharePoint de la T4:
        1. con el freno de SharePoint puesto, un PDF queda «pendiente» y su par del Drive sigue vigente;
        2. un Word del mismo nombre se lee y su par del Drive queda reemplazado;
        3. al quitar el freno, el PDF se lee y reemplaza.
      Hecho cuando: los tres pasos quedan anotados aquí, la IA se usó solo con el freno quitado y los tres comandos están en verde.
- [x] T6. La lista y la búsqueda con origen y sin reemplazados. (RF-31, RF-33 a RF-41, RF-42)
      - `lista.ts`:
        - junta las dos carpetas de la obra;
        - cada documento trae su `origen`;
        - trae `ultimaEntregaSharePoint`;
        - sin reemplazados.
      - `buscar.ts`: sin reemplazados (salvo `conReemplazados`) y con el origen de cada fragmento.
      - `herramientas.ts`: el asistente dice «SharePoint» o «Drive, ya no se actualiza».
      - Contratos y cliente del panel al día.
      - Por script: la búsqueda de un texto del Word reemplazado devuelve el de SharePoint y no el del Drive; con `conReemplazados`, los dos.
      Hecho cuando: lo anterior queda anotado aquí y los tres comandos están en verde.

### Panel

- [x] T7. La pantalla de documentos de la obra con su origen. (RF-38 a RF-41, RF-27)
      - En `pantalla-drive.tsx`:
        - etiqueta «SharePoint» o «Drive» en cada documento;
        - la última entrega es la de SharePoint;
        - el título dice «SharePoint».
      - Las carpetas del Drive ya no se ofrecen para asociar.
      - La tabla medida contra 1280 (o en tarjetas, spec 050).
      Hecho cuando: con la sesión de Gerencia de Diego, en PRUEBA-043 se ven los documentos de SharePoint y los del Drive no reemplazados, con su origen, el reemplazado no sale, la carpeta «PRUEBA-059» sin obra se asocia desde el panel, y los tres comandos están en verde.

### Integración

- [x] T8. El flujo de n8n y su documentación. (RF-1, RF-5, RF-8, RF-18, RF-20, RF-26)
      - `docs/n8n/sharepoint-de-la-obra.json`: copia del flujo del Drive, con los nodos de Microsoft Graph, que:
        - lista la carpeta en forma recursiva;
        - manda el inventario con `origen: "sharepoint"` y `completo`;
        - sube lo pedido;
        - llama al pulso cada 15 minutos.
      - `docs/integracion-drive.md` ampliado a SharePoint:
        - cómo se autoriza la app en Microsoft 365;
        - la elección entre `Sites.Read.All` y `Sites.Selected`;
        - cómo se apaga el flujo del Drive;
        - qué variable abre el freno.
      - No se importa en n8n en esta tarea: eso va con el despliegue, con Diego.
      Hecho cuando: el JSON es válido (se lee con `JSON.parse`), sus nodos de HTTP apuntan a las rutas de `/api/integraciones/drive/*` con la credencial por nombre y sin valores secretos escritos, y los tres comandos están en verde.

### Cierre

- [ ] ~~T9~~ (reemplazada por la T22). Seguridad y export web. (RF-2, RF-43 a RF-45)
      - `npx expo export --platform web`, luego `grep` de `DATABASE_URL`, `TOKEN_INTEGRACION` y `SHAREPOINT_LECTURA_ACTIVA` sobre `dist/client`, y borrar `dist`.
      - Por script:
        - un residente de otra obra no recibe nada de SharePoint de PRUEBA-043, ni en la lista ni en la búsqueda;
        - un almacenista recibe 403.
      Hecho cuando: el `grep` sale vacío, las dos comprobaciones quedan anotadas y los tres comandos están en verde.
- [ ] ~~T10~~ (reemplazada por la T23). Validación final: recorrido RF por RF de la spec + demo manual. (Todos)
      - Los 8 pasos de los criterios de finalización, con el script que hace de n8n y la sesión de Gerencia de Diego.
      - La prueba con SharePoint de verdad queda para después del despliegue, con la carpeta que cree Grupo HS.
      Hecho cuando: cada RF tiene su comprobación con resultado, los tres comandos
      están en verde y la spec queda marcada como Cumplida.

### Cambio D12 (2026-12-09): el Drive se borra

> El plan se rehízo el 2026-12-09 (D12, aprobado por Diego). Lo que deshace de la T1 a la T8 está en el plan, «Qué se
> deshace de lo ya hecho». La T9 y la T10 quedan reemplazadas por la T22 y la T23, para que la validación siga siendo
> la última. Los números viejos no se reutilizan.

#### Reglas puras (sin pantalla)

- [x] T11. La regla de qué se muestra y el freno con valores, con sus pruebas. (RF-23 a RF-25a, RF-38, RF-47)
      - `seMuestraElOrigen(origen)` en `rules/drive.ts`: `true` solo para `sharepoint`.
      - `frenoDelOrigen(origen, { drive, sharepoint })` recibe los valores ya leídos; `leer.ts` los lee de
        `process.env`. Así el nombre `SHAREPOINT_LECTURA_ACTIVA` solo vive en el servidor.
      - Casos nuevos en `verificar-reglas.ts`, escritos antes, y los de `frenoDelOrigen` de la T2 con la forma nueva.
      Hecho cuando: los casos nuevos fallan antes de la regla y pasan después, `grep -rn "LECTURA_ACTIVA" src/shared`
      no encuentra nada, y los tres comandos están en verde.

#### Servidor: quitar el reemplazo y mostrar solo SharePoint

- [x] T12. Quitar el reemplazo por nombre. (RF-28 a RF-32 obsoletos)
      - Se borra `src/features/drive/servidor/reemplazo.ts`.
      - Se quita el barrido del pulso (`leer.ts`, y `reemplazados` de su resultado) y de `asociarCarpeta` (`lista.ts`).
      - Se quitan de `rules/drive.ts` `nombreParaComparar`, `driveQueReemplaza`, `cierraLaLectura` y
        `DocumentoDelDriveParaReemplazar`, con sus pruebas de la T1 y las de la T5 a la T7 que los usaban, cada una
        con su nota «Quitado por D12».
      Hecho cuando: `grep -rn "driveQueReemplaza\|nombreParaComparar\|reemplazarLoDelDrive" src scripts` no encuentra
      nada, y los tres comandos están en verde.
- [x] T13. La lista, la búsqueda y el asistente solo con SharePoint. (RF-33, RF-34, RF-36 a RF-38, RF-40, RF-41, RF-47, RF-49)
      - `lista.ts`: solo la carpeta de SharePoint de la obra, con `seMuestraElOrigen`; sin ella, `carpeta: null` y
        `documentos: []`.
      - `buscar.ts`: solo carpetas de SharePoint; se quitan `conReemplazados`, `reemplazado` y `origen` de cada
        fragmento.
      - `documentosParaLaLista` sin `conReemplazados`.
      - `herramientas.ts`: `drive_de_la_obra` sin `reemplazados` ni las marcas del Drive; la descripción, solo
        SharePoint.
      - `contratos.ts`: se quitan `DocumentoDelDriveFila.origen`, `reemplazado` y `ListaDelDrive.carpetaDelDrive`.
      - Caso nuevo en `verificar-reglas.ts` para `documentosParaLaLista` sin la opción.
      Hecho cuando: por script, en PRUEBA-043 la lista y la búsqueda traen solo los 3 de SharePoint y ninguno del Drive
      de prueba; una obra con Drive y sin SharePoint devuelve `carpeta: null` y lista vacía; el asistente no trae
      nada del Drive aunque se le pregunte por él; y los tres comandos están en verde.

#### Datos

- [x] T14. Quitar las columnas del reemplazo: esquema y migración 0055. (RF-46)
      - `drive_archivos.reemplazado_en` y `reemplazado_por`, con su llave, salen de `esquema.ts`; los comentarios
        dicen por qué.
      - `npm run db:generate:servidor` → `drizzle/servidor/0055_*.sql`, aplicada en `neondb` después de comprobar que
        el `.env` apunta a `/neondb`. Producción no se toca.
      Hecho cuando: la 0055 existe en `drizzle/servidor/`, una consulta en `neondb` confirma que las dos columnas ya no
      están, `grep -rn "reemplazado" src` solo encuentra comentarios, y los tres comandos están en verde.

#### Panel

- [x] T15. La pantalla de documentos de la obra, solo SharePoint. (RF-38, RF-41, RF-49, RF-50; RF-39 obsoleto)
      - `pantalla-drive.tsx`: sin la etiqueta de origen, sin el aviso «el Drive ya no se actualiza» y sin la línea
        «también se ven los del Drive».
      - Sin carpeta de SharePoint: lista vacía con «Los documentos de esta obra llegan desde SharePoint, y todavía no
        tiene carpeta conectada»; la gerencia ve «Conectar carpeta de SharePoint».
      - Ningún texto de la pantalla dice «Drive».
      Hecho cuando: con la sesión de Gerencia de Diego, PRUEBA-043 muestra sus 3 documentos sin etiqueta de origen,
      una obra sin SharePoint muestra el aviso y el botón, `grep -n "Drive" src/features/drive/pantalla-drive.tsx` solo
      encuentra nombres de código, y los tres comandos están en verde.
- [x] T16. El correo: adjuntar solo de SharePoint, y que lo diga. (RF-47, RF-48, RF-50)
      - `aprobar.ts`, `adjuntosDeLaObra`: solo versiones de una carpeta de SharePoint de la obra
        (`seMuestraElOrigen`).
      - «Adjuntar del Drive» pasa a «Adjuntar de SharePoint» (`aprobar-respuesta.tsx`), y cualquier otro texto del
        correo que diga Drive.
      Hecho cuando: por script, aprobar un borrador con la copia de un documento del Drive de prueba responde con el
      error de adjunto, y con uno de SharePoint lo acepta; la pantalla del borrador dice «Adjuntar de SharePoint»; y
      los tres comandos están en verde.
- [x] T17. Las citas viejas del Drive, sin enlace. (RF-48b)
      - `conversaciones.ts`: al devolver los mensajes, las fuentes de `drive` cuya copia ya no está en `media` (una
        sola consulta) salen sin ruta, con «Documento del Drive, ya borrado». No se reescribe lo guardado.
      - Lo mismo para las fuentes de los borradores de correo que citan una copia del Drive.
      - Las dos pantallas pintan una fuente sin ruta como texto, sin enlace.
      - Si la marca se decide con una función pura, va a `rules/` con su caso en `verificar-reglas.ts`.
      Hecho cuando: con una conversación y un borrador de prueba que citan una copia inexistente, el panel muestra la
      cita sin enlace y con el texto; una cita de SharePoint sigue con su enlace; y los tres comandos están en verde.

#### El borrado del Drive

- [x] T18. Borrar una copia del almacén: `almacen.borrar`. (RF-46)
      - `borrar(clave)` en `almacen.ts`: un `DELETE` firmado con `firma-s3.ts`; 204 y 404 cuentan como borrado, lo
        demás lanza un error. Sigue siendo el único archivo que sabe de R2.
      - Prueba por script en desarrollo: se guarda un objeto de prueba, se borra (204), se vuelve a borrar (404 sin
        error) y `leer` devuelve `null`.
      Hecho cuando: la prueba por script pasa como se describe, los vectores de SigV4 de `verificar-reglas.ts` siguen en
      verde, y los tres comandos están en verde.
- [x] T19. Qué se borra del Drive, y el script que cuenta. (RF-46, RF-48, RF-48a)
      - `queSeBorraDelDrive(...)` en `rules/drive.ts`, con sus casos en `verificar-reglas.ts`, escritos antes:
        - sin envíos de correo, todo se borra;
        - una versión adjuntada en un envío (enviado, por enviar o fallido) se queda con su archivo y su carpeta, y la
          otra versión de ese archivo se borra;
        - un adjunto que no es del Drive no cambia nada;
        - nunca marca nada de una carpeta de SharePoint.
      - `scripts/borrar-el-drive.ts` sin `--borrar`: imprime cuántas carpetas, archivos, versiones, fragmentos y copias
        (con sus MB) se borran y cuántos se quedan, y el número de control. Con `--produccion` usa
        `apuntarAProduccion`. En esta tarea no borra nada.
      Hecho cuando: los casos pasan, el script cuenta en `neondb` y su cuenta cuadra con una consulta a mano, y los
      tres comandos están en verde.
- [x] T20. El script que borra, probado en `neondb`. (RF-46, RF-48, RF-48a)
      - `--borrar --confirmo=<número>`: si el número no es el que acaba de contar, no borra nada. Si es, borra las
        copias en R2 con `almacen.borrar`, y después las filas en una sola sentencia con CTE, siempre con
        `origen = 'drive'` en la condición.
      - Antes de correrlo se crea un envío de correo de prueba con la copia de un documento del Drive de prueba.
      Hecho cuando, en `neondb`:
      1. con un número equivocado no se borra nada;
      2. con el correcto, en la base solo queda del Drive lo del envío de prueba, y cada copia borrada responde 404 en
         R2;
      3. una segunda corrida cuenta cero y no falla;
      4. lo de SharePoint de PRUEBA-043 sigue entero (archivos, versiones y copias);
      5. los tres comandos están en verde.

#### Documentación y despliegue

- [x] T21. La documentación y `compose.yaml`. (RF-23, RF-25a, RF-26, RF-46)
      - `compose.yaml`: `SHAREPOINT_LECTURA_ACTIVA: ${SHAREPOINT_LECTURA_ACTIVA:-0}` junto a `DRIVE_LECTURA_ACTIVA`.
      - `docs/integracion-drive.md`: «Apagar el flujo del Drive» pasa a «El Drive ya se apagó y se borró».
      - `docs/despliegue.md`, los pasos de la 059:
        - las migraciones 0053, 0054 y 0055 a `preoperaocc`, en orden;
        - el `compose.yaml` nuevo, con `diff` antes;
        - `borrar-el-drive.ts --produccion`, primero solo contar, con la cuenta confirmada por Diego en el chat, y
          sin respaldo (decisión del 2026-12-09);
        - borrar del n8n el flujo «Kontrola - Drive de la obra» y la credencial «Google — Drive de la obra»;
        - importar el flujo de SharePoint y conectar la carpeta de Magdalena.
      Hecho cuando: `docker compose config` sobre el `compose.yaml` del repositorio muestra la variable, los dos
      documentos tienen sus pasos, y los tres comandos están en verde.

#### Cierre

- [x] T22. Seguridad y export web (reemplaza a la T9). (RF-2, RF-43 a RF-45)
      - `npx expo export --platform web`, luego `grep` de `DATABASE_URL`, `TOKEN_INTEGRACION` y
        `SHAREPOINT_LECTURA_ACTIVA` sobre `dist/client`, y borrar `dist`.
      - `scratchpad/t9-059.mts`: un residente de otra obra no recibe nada de SharePoint de PRUEBA-043 (lista, búsqueda,
        copia ni asistente), y un almacenista recibe 403; un residente de PRUEBA-043 sí lo recibe.
      Hecho cuando: el `grep` sale vacío, las comprobaciones quedan anotadas con su resultado, y los tres comandos
      están en verde.
> **Lo que encontró la validación (T23, 2026-12-09).** La T24 y la T25 van antes de volver a correr la T23. Los números
> no se reordenan.

- [x] T24. Los textos que todavía dicen «Drive», y el del retirado. (RF-50, RF-20)
      - `rules/asistente.ts:753`: la presentación del asistente dice «documentos de SharePoint de la obra».
      - `rules/permisos.ts:920-923` y `:1059`: el módulo pasa a «SharePoint de la obra» y sus acciones dicen
        SharePoint. La clave `drive` no cambia.
      - `rules/drive.ts:708` («Retirado de SharePoint») y `pantalla-drive.tsx:165` («Retirados de SharePoint»).
      - De paso, la respuesta del pulso a n8n deja de nombrar el freno del Drive en `sinIa`.
      - Las pruebas de la 052 y la 059 que fijan esos textos se cambian con su nota, y una prueba nueva exige que no
        quede «Drive» en esos textos.
      Hecho cuando: la prueba nueva falla antes y pasa después, el mensaje del almacenista (script de la T22) dice
      SharePoint, y los tres comandos están en verde.
- [x] T25. Los PowerPoint llegan convertidos a PDF desde n8n. (RF-9)
      - `docs/n8n/sharepoint-de-la-obra.json`, por su generador:
        - en «Armar inventario», un `.pptx` o `.ppt` (por su mime, o por la extensión si el mime no dice nada) va
          con `mime: 'application/pdf'` y la marca `convertir`;
        - «Descargar de SharePoint» agrega `?format=pdf` si lleva la marca;
        - la subida ya usa el mime del inventario.
      - `docs/integracion-drive.md`: una línea que diga que los PowerPoint se leen como PDF.
      - Prueba en `verificar-reglas.ts`: lee el flujo y comprueba el mime, la marca y `format=pdf` en la descarga.
        Además, `claseDeArchivoDelDrive('application/pdf', 'Comité.pptx')` es `pdf`.
      Hecho cuando: la prueba pasa; `simular-059.mjs` muestra un `.pptx` con mime PDF y la dirección con
      `format=pdf`, y un `.docx` sin cambios; y los tres comandos están en verde. Graph de verdad se prueba en el
      despliegue.
> **Cambio D13 (2026-12-09): el sitio entero.** La T23 ya validó todo lo anterior. La T26 a la T28 cubren RF-51 a
> RF-55; los números no se reordenan.

- [x] T26. El flujo recorre todas las bibliotecas de documentos del sitio, con su prueba. (RF-51 a RF-55, RF-9)
      - Primero la prueba en `verificar-reglas.ts`. Corre `Elegir bibliotecas` y `Armar inventario` del JSON con un
        sitio inventado:
        - dos bibliotecas de documentos, una de ellas renombrada;
        - una oculta, una de sistema y `SiteAssets`;
        - una lista que no es biblioteca;
        - el mismo `itemId` en las dos bibliotecas.

        Exige que entren solo las dos, con rutas que empiezan por su nombre e ids `<bibliotecaId>|<itemId>` distintos;
        `completo: false` si una biblioteca no llega a su última página; y que la descarga use la biblioteca de cada
        archivo, con `?format=pdf` para un PowerPoint. La prueba de la T25 se adapta al flujo nuevo, con su nota.
      - Después, el generador (`scratchpad/generar-flujo-059.mjs`) y el JSON, como dice el plan, «Cambio D13».
      Hecho cuando: la prueba falla antes y pasa después; `comprobar-flujo-059.mjs` da OK; un simulador con el sitio
      inventado muestra las rutas y las descargas; y los tres comandos están en verde.
- [x] T27. La documentación del flujo nuevo. (RF-51 a RF-53)
      - `docs/integracion-drive.md`: el paso 3 (Ajustes: solo `sitio` y `kontrola`), el paso 4 (los errores sin
        biblioteca ni carpeta, y que la respuesta del inventario dice qué bibliotecas trajo) y «qué hace el flujo»
        (todas las bibliotecas, las que no entran y la primera carga de unos 4 días).
      - `docs/despliegue.md`, paso 6 de la 059: el sitio en vez de la carpeta.
      Hecho cuando: ninguno de los dos documentos pide una biblioteca o una carpeta para SharePoint (la prueba de la
      T21 lo vigila), y los tres comandos están en verde.
- [x] T28. Validación de RF-51 a RF-55, y en el despliegue, la prueba con Graph de verdad. (RF-51 a RF-55)
      - RF por RF con la prueba de la T26.
      - En el despliegue, con Diego: registrar la aplicación de Microsoft 365, importar el flujo, correrlo a mano y ver
        que el inventario de MAG787 trae las 7 bibliotecas y nada más; después, conectar la carpeta en el panel.
      Hecho cuando: los RF nuevos tienen su comprobación con resultado, los tres comandos están en verde, y la spec
      vuelve a quedar Cumplida.

- [x] T23. Validación final: recorrido RF por RF de la spec + demo manual (reemplaza a la T10). (Todos)
      - Los pasos de los criterios de finalización, con el script que hace de n8n y la sesión de Gerencia de Diego.
      - La prueba con SharePoint de verdad y el borrado en producción quedan para el despliegue, con Diego.
      Hecho cuando: cada RF vigente tiene su comprobación con resultado (los obsoletos, marcados así), los tres
      comandos están en verde y la spec queda marcada como Cumplida.

### Cambio D14 (2026-12-29): obras grandes y lectura en espera

- [x] T29. La lista de archivos de una obra admite hasta 20 MB. (RF-56, RF-57; 062/RF-54)
      Hecho cuando: una lista como la de Cartagena entra, una de más de 20 MB da 413 sin guardar nada, y otra ruta sigue
      rechazando más de 5 MB.
- [x] T30. Lo que espera la IA no detiene lo demás. (RF-58)
      Hecho cuando: con 60 PDF esperando y un Word más nuevo, el ciclo lee el Word y no toca los PDF.
- [x] T31. «En espera» en la lista, con su cifra. (RF-24, RF-59, RF-60)
      Hecho cuando: en Chrome se ven por separado «En espera» y «Leyendo», con sus cifras.
- [x] T32. El asistente dice cuánto falta por leer. (RF-37, RF-61, RF-62)
      Hecho cuando: sin resultados y con documentos sin leer, dice cuántos faltan; con todo leído, dice que no está.
- [x] T33. Medir la memoria con los Excel más pesados. (RF-58)
      Hecho cuando: se leen dentro de los 2 GB del contenedor; si no, se para y va a la spec.
- [ ] T34. Validación de RF-24, RF-37 y RF-56 a RF-62, y despliegue con el sí de Diego.
      Hecho cuando: Cartagena vuelve a entregar, bajan los Word y Excel en espera, el panel responde bien y la spec vuelve
      a quedar Cumplida.

## Notas de ejecución

- Datos de prueba en `neondb`: obra PRUEBA-043 Magdalena (`01a1c5d5-82fa-74c9-9f4f-06f808362a45`). Hoy no tiene carpeta del Drive; en la T5 se le asocia una de prueba, «PRUEBA-059 Drive», con documentos, para tener qué reemplazar. Todo lo creado lleva «PRUEBA-059».
- La 0054 no se aplica a `preoperaocc` en ninguna tarea: va con el despliegue, después de la 0053.
- **T1 (2026-12-07), hecha:**
  - En `src/shared/rules/drive.ts`, sección nueva «SharePoint en lugar del Drive (spec 059)»: `ORIGENES_DE_CARPETA` y `OrigenDeCarpeta`, `nombreParaComparar`, `DocumentoDelDriveParaReemplazar`, `driveQueReemplaza` y `cierraLaLectura`.
  - **Qué es extensión:** lo que va tras el último punto, si empieza con letra y tiene hasta 5 caracteres sin espacios. Así «Acta 1.2», «Informe v2.1» y «Planos. Versión final» no pierden nada. Las tildes y las mayúsculas se quitan con `normalizar` (`rules/texto.ts`), que ya existía; la ñ queda como n.
  - `driveQueReemplaza` recibe la obra del archivo de SharePoint. Sin obra devuelve `[]` (RF-13).
  - **Cambio sobre lo escrito en la tarea:** el caso «Acta N° 12.DOCX» contra «acta nº 12» no puede pasar, porque «°» (grado) y «º» (ordinal) son símbolos distintos y la regla no los iguala. Tratarlos como iguales sería una regla que la spec no pide (D7: extensión, tildes y mayúsculas). La prueba usa «°» en los dos nombres.
  - Dos pruebas nuevas, «059/RF-32 (T1)» y «059/RF-29 … (T1)», escritas antes que la regla; la verificación falló hasta que existió.
  - **Comandos:** `verificar` 1234 en verde, `typecheck` y `lint` limpios.
- **T2 (2026-12-07), hecha:**
  - **En `rules/drive.ts`:**
    - `frenoDelOrigen(origen, entorno)` y la interfaz `FrenosDeLectura`. Cada origen se abre solo con su variable en `1`; devuelve el motivo para mostrar, o `null` si se puede usar la IA.
    - `documentosParaLaLista` recibe `{ conReemplazados }` y por defecto salta los `reemplazado`. En `ArchivoParaLaLista`, ese campo es opcional para que lo de hoy siga compilando.
    - `opcionesDeCarpetasSinObra` solo ofrece las de origen `sharepoint`. Sin origen cuenta como del Drive, que es el valor por defecto que tendrá la base (T3).
  - **`.env.ejemplo`:** `SHAREPOINT_LECTURA_ACTIVA=0`, con su explicación. El `.env` de desarrollo no se tocó: sin la variable, el freno ya está puesto.
  - **Prueba cambiada por la 059:** la de la 052 «RF-8 a RF-10 (T16)» ahora arma carpetas de SharePoint, con su nota.
  - **Efecto de paso:** mientras la T6 no mande el origen de cada carpeta al panel, «Conectar carpeta» no ofrece ninguna. Es lo que pide RF-27 para las del Drive, que son todas las que hay hoy.
  - **Comandos:** `verificar` 1236 en verde, `typecheck` y `lint` limpios.
- **T3 (2026-12-07), hecha:**
  - **Esquema:**
    - `origenDeCarpeta` (enum `origen_de_carpeta`, con los valores de `ORIGENES_DE_CARPETA` de la regla) y `drive_carpetas.origen` not null, por defecto `drive`.
    - `drive_archivos.reemplazado_en` y `reemplazado_por`; este último es una llave a `drive_archivos`, con `AnyPgColumn` como en `whatsapp_mensajes`.
    - `ux_drive_carpeta_obra` pasa a (`obra_id`, `origen`), siempre parcial.
    - Los comentarios del módulo dicen por qué.
  - **Migración:** `drizzle/servidor/0054_stiff_sumo.sql`, con 7 sentencias:
    1. el enum;
    2. quitar el índice;
    3. y 4. las dos columnas de archivos;
    5. el origen;
    6. la llave;
    7. el índice nuevo.

    Se aplicó con `npm run db:migrar:servidor` después de confirmar que el `.env` apunta a `/neondb`.
  - **Comprobado por consulta en `neondb`:** las tres columnas existen (`origen` con defecto `'drive'::origen_de_carpeta`) y el índice es `(obra_id, origen) WHERE (obra_id IS NOT NULL)`. En desarrollo no hay ninguna carpeta del Drive: la T5 crea la de prueba.
  - **Producción** (`preoperaocc`) no se tocó: la 0054 va al desplegar, después de la 0053.
  - **Comandos:** `verificar` 1236 en verde, `typecheck` y `lint` limpios.
- **T4 (2026-12-07), hecha:**
  - **Regla pura nueva:** `porQueNoSeRecibe(origen, origenRegistrado)` y `YA_NO_SE_RECIBE_EL_DRIVE` en `rules/drive.ts`, con su prueba «059/RF-1, RF-26 (T4)» escrita antes.
  - **Inventario:**
    - `inventarioDelDrive` lleva `origen` opcional: sin él, el flujo viejo recibe un 410 que lo dice, y no un 422 de forma.
    - `recibirInventario`, antes de escribir nada, mira el origen registrado de la carpeta y rechaza con 410.
    - La carpeta nueva nace con `origen: 'sharepoint'`.
  - **Subida:** `guardarVersion` une el archivo con su carpeta y devuelve `del_drive` si es del Drive; la ruta responde 410.
  - **Prueba de las rutas,** en el mismo proceso y como n8n (`scratchpad/t4-059.mts`). La huella del token se puso solo en ese proceso: el `.env` no se tocó.
    1. Inventario «PRUEBA-059 SharePoint» con un PDF, un Word y un Excel → **200**, con los 3 por pedir. La carpeta queda `sharepoint` y sin obra.
    2. Inventario sin `origen` → **410** «El Drive ya no se recibe…», y la carpeta no se guardó.
    3. Inventario de SharePoint para la carpeta «PRUEBA-059 Drive», ya registrada como del Drive → **410**. La subida de uno de sus archivos → **410**, sin versión creada.
    4. Sin credencial → **401**. También por HTTP contra el servidor reiniciado: sin cabecera y con un token inventado, **401** las dos.
  - **Datos nuevos en `neondb`:**
    - la carpeta «PRUEBA-059 SharePoint» (`prueba-059-sp`, sin obra, con 3 archivos registrados y sin versiones);
    - la carpeta «PRUEBA-059 Drive» (`prueba-059-drive`, origen `drive`, sin obra), con el archivo «Acta de obra 12» y sin versión.

    Las dos son para la T5.
  - **Comandos:** `verificar` 1237 en verde, `typecheck` y `lint` limpios.
- **T5 (2026-12-07), hecha:**
  - **Cambio sobre el plan:** el reemplazo no va «al cerrar la lectura» en un solo sitio. Una lectura se cierra en cuatro: leída, «No se pudo» del lector, cortada varias veces, y «demasiado grande» desde el inventario. Por eso es un **barrido**: `src/features/drive/servidor/reemplazo.ts` (nuevo), `reemplazarLoDelDrive()`.
    - Lee los archivos de SharePoint con obra y con alguna lectura cerrada (los estados de `cierraLaLectura`) y los del Drive vigentes con obra.
    - `driveQueReemplaza` decide cuáles caen.
    - Escribe una sola sentencia repetible con `reemplazado_en is null`.
    - Corre al final de cada pulso y al asociar una carpeta.

    No es un proceso aparte (lo que descartó el plan): va dentro del pulso que n8n ya llama. El comportamiento de D11 no cambia.
  - **`leer.ts`:**
    - el freno se decide por versión, con el origen de su carpeta (`frenoDelOrigen`); la llave de la IA falta para los dos por igual;
    - el resumen solo corre para los orígenes sin freno;
    - el resultado del pulso trae `reemplazados`, y `sinIa` junta los motivos de cada origen;
    - el comentario del módulo dice el porqué.
  - **`lista.ts`, `asociarCarpeta`:**
    - solo actualiza carpetas `sharepoint`; una del Drive responde 409 con `CARPETA_DEL_DRIVE_NO_SE_ASOCIA` (regla nueva);
    - el 409 de obra ocupada dice «otra carpeta de SharePoint»;
    - al asociar, barre el reemplazo.
  - **Recorrido por script** (`scratchpad/t5-059.mts`), con PRUEBA-043. El token, solo en el proceso; el freno de SharePoint, quitado solo en el proceso.
    0. La carpeta «PRUEBA-059 Drive» se asoció a PRUEBA-043 **por SQL**, porque el panel ya no asocia del Drive. Se le agregaron «Informe de interventoría», «Cuadro de cantidades» y «Oficio 007 sin par en SharePoint.pdf», sin versiones.
    1. Asociar la del Drive desde la función del panel → **409**; la de SharePoint → **200**.
    2. Subidos por la ruta un PDF (pdf-lib), un Word (jszip) y un Excel (exceljs) → **201** los tres.
    3. Pulso con el freno de SharePoint puesto: se leen el Word y el Excel, sin IA; el PDF queda pendiente. Se reemplazan 2 del Drive («Informe de interventoría» y «Cuadro de cantidades»), y «Acta de obra 12» del Drive **sigue vigente** (RF-29a).
    4. Pulso con `SHAREPOINT_LECTURA_ACTIVA=1`: el PDF se lee con IA, 3 resúmenes, y se reemplaza «Acta de obra 12». El del Drive sin par sigue vigente. El freno del Drive siguió puesto.
    - **Gasto:** 4 083 tokens de entrada y 587 de salida.
  - **Para la T6 y la T7:** los archivos de prueba del Drive no tienen versiones, y la lista no muestra un archivo sin versiones. Para verlos en pantalla hay que darles una versión leída.
  - **Comandos:** `verificar` 1237 en verde, `typecheck` y `lint` limpios.
- **T6 (2026-12-07), hecha:**
  - **`lista.ts`:**
    - `documentosDeLaObra` junta las carpetas de la obra, la de SharePoint primero;
    - cada documento trae su `origen`;
    - lo reemplazado no sale (`documentosParaLaLista`);
    - la búsqueda por contenido mira las dos carpetas.
  - **Cambio sobre el plan:** en vez de `ultimaEntregaSharePoint`, `carpeta` es la que recibe (la de SharePoint si la obra la tiene), con su última entrega. `carpetaDelDrive` es la que quedó del Drive. Así la pantalla de la T7 sigue leyendo `carpeta.ultimaEntregaEn` (RF-41).
  - **Contratos:** `CarpetaDelDriveFila.origen`, `DocumentoDelDriveFila.origen` y `ListaDelDrive.carpetaDelDrive`. El cliente del panel no cambia: solo usa el tipo.
  - **`buscar.ts`:**
    - opción `conReemplazados`;
    - cada fragmento trae `origen` y `reemplazado`.
  - **Asistente (`herramientas.ts`):**
    - la herramienta `drive_de_la_obra` recibe `reemplazados`;
    - la cita dice «SharePoint», «Drive, ya no se actualiza» o «Drive, reemplazado por SharePoint»;
    - cada fragmento dice su origen.
    - Las instrucciones (`conversacion.ts`), el correo (`redactar.ts`) y el aviso «Buscando en los documentos de la obra» hablan de SharePoint.
    - Los borradores de correo usan la misma herramienta, así que la RF-42 queda cubierta sin más código.
  - **Pruebas:**
    - dos de la 052 (T13) ajustadas, con su nota «Cambiado por la 059»;
    - caso nuevo «059/RF-31, RF-34 a RF-36, RF-38, RF-39, RF-42 (T6)».
  - **Recorrido por script** (`scratchpad/t6-059.mts`). A los 4 documentos del Drive de prueba se les dio por SQL una versión leída con texto.
    1. La lista de PRUEBA-043 muestra los 3 de SharePoint y el oficio del Drive sin par. Los 3 reemplazados no salen. La carpeta que recibe es la de SharePoint.
    2. Buscar «avance interventoría» en la lista trae solo el Informe de SharePoint.
    3. El asistente, con esa misma búsqueda, trae el Informe de SharePoint y no la copia del Drive.
    4. Con `conReemplazados` salen los dos, el del Drive marcado como reemplazado.
    5. Lo que solo está en el oficio del Drive se encuentra, marcado como del Drive.
  - **Fin de línea:** al editar con Python, varios archivos habían quedado en CRLF y una prueba de la 052 falló por eso. Se pasaron a LF; git los guarda en LF de todos modos.
  - **Comandos:** `verificar` 1238 en verde, `typecheck` y `lint` limpios.
- **T7 (2026-12-07), hecha:**
  - **`pantalla-drive.tsx`:**
    - título «SharePoint»;
    - cada tarjeta lleva una etiqueta con su origen, en texto («SharePoint» o «Drive»), y la fecha dice «modificado en SharePoint» o «en el Drive (ya no se actualiza)»;
    - «Abrir en SharePoint» o «Abrir en el Drive» según el origen;
    - el aviso de entrega atrasada solo vigila la carpeta de SharePoint (RF-41);
    - con las dos carpetas, una línea dice que también se ven los del Drive sin reemplazar;
    - con solo la del Drive, un aviso dice que ya no se actualiza, y la gerencia ve «Conectar carpeta de SharePoint»;
    - la ventana de conectar dice SharePoint y explica el reemplazo;
    - las tarjetas siguen siendo tarjetas a lo ancho (spec 050): no hay tabla que medir.
  - **Fuera de la pantalla:**
    - el menú de la obra dice «SharePoint» (`empresas.ts`); la ruta y el módulo siguen siendo `drive`;
    - el estado «Retirado del Drive» pasa a «Retirado de la carpeta» (`rules/drive.ts`), porque también aplica a SharePoint. Dos pruebas de la 052 ajustadas, con su nota.
  - **Pruebas:** caso nuevo «059/RF-27, RF-38 a RF-41 (T7)».
  - **Demo con la sesión de Gerencia de Diego**, en PRUEBA-043. Antes, la carpeta «PRUEBA-059 SharePoint» se dejó sin obra por SQL.
    1. Con solo la carpeta del Drive se ve el aviso «ya no se actualiza» y solo el oficio sin par: los 3 reemplazados no salen.
    2. «Conectar carpeta de SharePoint» ofrece solo «PRUEBA-059 SharePoint». La del Drive no aparece.
    3. Al conectarla salen los 3 de SharePoint (etiqueta «SharePoint», con su resumen) y el oficio (etiqueta «Drive»), con la última entrega de SharePoint.
  - **Notado, fuera de la tarea:** en el correo, el botón «Adjuntar del Drive» (`aprobar-respuesta.tsx`) todavía dice «Drive». Busca en los mismos documentos, así que funciona; solo es el nombre. Queda para la validación o un cambio.
  - **Comandos:** `verificar` 1239 en verde, `typecheck` y `lint` limpios.
- **T8 (2026-12-09), hecha:**
  - **`docs/n8n/sharepoint-de-la-obra.json`** (nuevo, 18 nodos, llega apagado), sacado del flujo del Drive:
    - **Ajustes:** `sitio` (la dirección, como se ve en el navegador), `biblioteca` («Documentos»), `carpeta` (la ruta dentro de la biblioteca) y `kontrola`.
    - **Sitio → Bibliotecas → Elegir biblioteca → Carpeta raíz:** resuelve la carpeta por su ruta. Si la biblioteca no existe, el nodo se para con la lista de las que hay.
    - **Toda la biblioteca:** el listado recursivo es la consulta `delta` de Graph **sin guardar su marca**, paginada por `@odata.nextLink`; el árbol se arma desde la raíz por el padre, como en el flujo del Drive.
      - **Cambio sobre el plan:** el plan descartó la `delta` como detección de cambios, y aquí no se usa así: solo enumera todo de una vez. El contrato sigue siendo el inventario completo (RF-20). Una consulta por carpeta habría sido el problema de memoria que ya tuvo el Drive con 2.243 carpetas.
      - `completo` es `false` si una página falla o si el listado no llega a la última página (la que trae `@odata.deltaLink`).
    - **Armar inventario:** manda `origen: 'sharepoint'`, solo archivos, sin los borrados ni los blocs de OneNote. Word y Excel van tal cual: no hay conversión como en el Drive.
    - **Bajada y subida:** de a uno, 15 por vuelta; se baja con `/drives/{id}/items/{id}/content`.
    - **Disparos:** inventario cada 15 minutos (D5) y pulso en los minutos 5, 20, 35 y 50.
    - **Credenciales por nombre:** `Microsoft — SharePoint de la obra` (OAuth2 genérica, Client Credentials, aplicación sin persona) en los 5 nodos de Graph, con 3 reintentos; `Kontrola — Drive de la obra` en los 3 de Kontrola (la misma del Drive, RF-2).
    - Se genera con `scratchpad/generar-flujo-059.mjs`.
  - **`docs/integracion-drive.md`** reescrito. Arriba va SharePoint, abajo queda el Drive como anexo, con sus títulos un nivel más abajo. Explica:
    - cómo se registra la aplicación en Entra, con el vencimiento del secreto;
    - la elección entre `Sites.Read.All` y `Sites.Selected` (se recomienda `Sites.Selected`) y cómo se concede el sitio;
    - la credencial de n8n;
    - los errores de la prueba;
    - el freno `SHAREPOINT_LECTURA_ACTIVA`;
    - cómo se apaga el flujo del Drive sin borrar su credencial de Kontrola.
  - **Comprobado:**
    - `scratchpad/comprobar-flujo-059.mjs`: el JSON se lee, cada conexión va a un nodo que existe, los 3 nodos de Kontrola van a `/api/integraciones/drive/(inventario|archivos|pulso)`, las credenciales van por nombre y no hay secretos ni nodos de Google. El flujo del Drive no pasa esa misma comprobación.
    - `scratchpad/simular-059.mjs`: los nodos de código y las direcciones de Graph, corridos con datos inventados:
      - la ruta con tildes y espacios se codifica;
      - el sitio principal no lleva ruta;
      - la biblioteca se encuentra por «shared documents» y por «DOCUMENTOS»;
      - fuera de la carpeta, lo borrado y OneNote no entran;
      - sin la última página o con un error, `completo: false`.
    - El inventario resultante pasa `inventarioDelDrive` (`contratos.ts`).
    - **Graph de verdad no se probó**: no hay n8n ni Microsoft 365 en desarrollo. Va con el despliegue (T10 y plan).
  - **Encontrado, fuera de la tarea:** `compose.yaml` no declara `SHAREPOINT_LECTURA_ACTIVA`. En el VPS, poner `1` en el `.env` no llegaría al contenedor y el freno quedaría puesto sin aviso. Hay que agregar `SHAREPOINT_LECTURA_ACTIVA: ${SHAREPOINT_LECTURA_ACTIVA:-0}` junto a `DRIVE_LECTURA_ACTIVA` antes de desplegar. Quedó escrito también en la documentación.
  - **Comandos:** `verificar` 1239 en verde, `typecheck` y `lint` limpios.
- **T9 (2026-12-09), a medias, sin marcar:**
  - **Export web:** `npx expo export --platform web` sale bien.
    - `DATABASE_URL` y `TOKEN_INTEGRACION` no aparecen en `dist/client`.
    - **`SHAREPOINT_LECTURA_ACTIVA` sí aparece, en 1 archivo.** Es el nombre de la propiedad `entorno.SHAREPOINT_LECTURA_ACTIVA` en `frenoDelOrigen` (`rules/drive.ts`), una regla compartida que entra al bundle con la pantalla. El valor solo se lee en `leer.ts` (servidor), así que no se filtra nada secreto. Aun así, la condición de la tarea pide el `grep` vacío. Falta decidir si se renombra la propiedad (por ejemplo `entorno.sharepoint`, y `leer.ts` hace la traducción) o si se acepta el nombre en el bundle.
  - **Pruebas de acceso:** el script está listo (`scratchpad/t9-059.mts`) y no corrió. Neon respondió **402 «exceeded the quota»** en la primera consulta.
    - Crea un residente de PRUEBA-043 (control), un residente de otra obra PRUEBA y un almacenista de PRUEBA-043.
    - Con cada uno pide la lista, la búsqueda, la lista sin obra, la copia de un documento de SharePoint y la herramienta `drive_de_la_obra` del asistente.
    - Al final borra las cuentas y sus sesiones.
  - **El mismo 402 tumba producción:** `/api/panel/resumen` con una cookie inventada da **500** en `occ.licitapp-elementaling.cloud` y en `kontrola.grupohs.co`.
- **T11 (2026-12-09), hecha:**
  - **Pruebas primero**, en `verificar-reglas.ts`:
    - «059/RF-23 a RF-25a (T2, cambiado en la T11)», con la forma `{ drive, sharepoint }` y sin nombres de variable en el motivo;
    - «059/RF-38, RF-47 (T11)» para `seMuestraElOrigen`;
    - «059/T11», que comprueba que `rules/drive.ts` no nombra `SHAREPOINT_LECTURA_ACTIVA` y que `leer.ts` sí la lee.

    La verificación falló hasta que existió la regla.
  - **`rules/drive.ts`:**
    - `seMuestraElOrigen(origen)`: solo `sharepoint`;
    - `FrenosDeLectura` pasa a `{ drive?, sharepoint? }` con los valores;
    - los motivos dicen «apagada en el servidor», sin el nombre de la variable;
    - dos comentarios que nombraban `DRIVE_LECTURA_ACTIVA` ahora remiten a `leer.ts`.
  - **`leer.ts`:** arma `{ drive, sharepoint }` desde `process.env`. Ahí viven los nombres.
  - **Ajuste de la condición «Hecho cuando»:** `grep -rn "LECTURA_ACTIVA" src/shared` todavía encuentra `src/shared/rules/correo.ts:69`. Es un **tipo** de `motivoSinIaDelCorreo` (spec 053) que nombra `DRIVE_LECTURA_ACTIVA`, y no se usa en el cuerpo. Los tipos se borran al compilar, así que no llega al navegador. No se tocó porque es de otra spec. `SHAREPOINT_LECTURA_ACTIVA` ya no aparece en `src/shared`, que es lo que pedía la T9 (y ahora la T22).
  - **Comandos:** `verificar` 1241 en verde, `typecheck` y `lint` limpios.
- **T12 (2026-12-09), hecha:**
  - **Borrado:** `src/features/drive/servidor/reemplazo.ts`.
  - **`rules/drive.ts`:** salen `nombreParaComparar`, `DocumentoDelDriveParaReemplazar`, `driveQueReemplaza` y `cierraLaLectura`, con sus comentarios.
  - **`leer.ts`:** sale el barrido del pulso, su import, el párrafo «El reemplazo» del comentario del módulo y `reemplazados` de `ResultadoDelPulso`.
  - **`lista.ts`:** `asociarCarpeta` ya no barre. Su comentario dice que se quitó con D12.
  - **Pruebas:** salen «059/RF-32 (T1)» y «059/RF-29, RF-29a, RF-29b, RF-30 (T1)», con su nota «Quitado por D12». La única comprobación que no era del reemplazo, los dos orígenes de carpeta, queda como «059/T1, lo que se conserva tras la T12». Ninguna prueba de la T5 a la T7 usaba estas funciones.
  - **Comprobado:** `grep -rn "driveQueReemplaza\|nombreParaComparar\|reemplazarLoDelDrive" src scripts` no encuentra nada.
  - **Para la T21:** `docs/integracion-drive.md` todavía dice, en el paso 4, que el pulso responde «cuántos del Drive reemplazó». El pulso ya no lo devuelve.
  - **Comandos:** `verificar` 1240 en verde (2 pruebas quitadas, 1 agregada), `typecheck` y `lint` limpios.
- **T13 (2026-12-09), hecha:**
  - **Pruebas primero:** se reescribieron dos pruebas.
    - «059/RF-27, RF-38 (T2, cambiado en la T13)»: la regla de la lista ya no tiene `reemplazado` ni opciones.
    - «059/RF-34, RF-36 a RF-38, RF-42, RF-47, RF-49 (T6, cambiado en la T13)»: la búsqueda y la lista filtran con `ORIGENES_DE_CARPETA.filter(seMuestraElOrigen)`, sin nada de reemplazados, con `carpetaDelDrive: null` y con el asistente sin marcas del Drive.

    La verificación falló antes del cambio.
  - **`rules/drive.ts`:** `documentosParaLaLista` ya no recibe opciones, y `ArchivoParaLaLista` pierde `reemplazado`.
  - **`lista.ts`:**
    - la obra lee solo su carpeta de SharePoint, y sin ella responde `carpeta: null` con la lista vacía (RF-49);
    - `ORIGENES_MOSTRADOS` también filtra la carpeta sin obra y la lista de carpetas de la gerencia, porque RF-47 dice que nada del Drive llega a ninguna lista;
    - `carpetaDelDrive` queda siempre `null` en el contrato, hasta que la T15 quite el aviso de la pantalla y el campo.
  - **`buscar.ts`:** `and c.origen in (…)` con los orígenes mostrados. Ya no existen `conReemplazados`, `origen` ni `reemplazado` en el resultado.
  - **Asistente (`drive_de_la_obra`):**
    - sin el parámetro `reemplazados`;
    - la descripción habla solo de SharePoint;
    - toda cita se marca «SharePoint».
  - **Comandos:** `verificar` 1240 en verde, `typecheck` y `lint` limpios.
- **T14 (2026-12-09), hecha:**
  - **Prueba primero:** «059/RF-46 (T14)». Exige que la tabla `driveArchivos` de `esquema.ts` no nombre nada de reemplazo, y que una migración de `drizzle/servidor/` quite las dos columnas. La verificación falló antes del cambio.
  - **`esquema.ts`:** salen `reemplazadoEn` y `reemplazadoPor`, con su llave a sí misma. El comentario de la tabla dice por qué (D12). `AnyPgColumn` se queda, porque lo usan otras tablas.
  - **`drizzle/servidor/0055_nappy_makkari.sql`:** quita la llave `drive_archivos_reemplazado_por_drive_archivos_id_fk` y las dos columnas, nada más.
  - **Aplicada en `neondb`** con `db:migrar:servidor`, después de comprobar que el `.env` apunta a `/neondb`. Una consulta a `information_schema` sobre `neondb` lo confirma: `drive_archivos` queda con id, carpeta_id, drive_id, enlace, nombre, subcarpeta, mime, retirado_en, creado_en y actualizado_en. **Producción no se tocó**: la 0053, la 0054 y la 0055 siguen pendientes en `preoperaocc`.
  - **Ajuste de la condición «Hecho cuando»:** `grep -rn "reemplazado" src` sí encuentra código, pero de otros módulos que usan la palabra con otro sentido: renglones de la solicitud de compra, borradores del correo, presupuestos. Ningún resultado es del Drive. Lo del Drive solo aparece en comentarios.
  - **Comandos:** `verificar` 1241 en verde, `typecheck` y `lint` limpios.
- **T15 (2026-12-09), hecha:**
  - **Pruebas primero:**
    - «059/RF-27, RF-38, RF-41, RF-49, RF-50 (T7, cambiado en la T15)»: quita los comentarios y exige que «Drive» no aparezca fuera de nombres de código; exige además el aviso y el botón de RF-49, y que el contrato no tenga `carpetaDelDrive`.
    - La de la T6 pasa a exigir que `lista.ts` no nombre `carpetaDelDrive`.
    - Se ajustaron, con su nota, dos de la 052: el botón «Conectar carpeta de SharePoint» (052/RF-9, T16) y el mensaje de 50 MB, que ahora dice «se abre en SharePoint».

    La verificación falló antes del cambio.
  - **`pantalla-drive.tsx`:**
    - salen `NOMBRE_DEL_ORIGEN` con su etiqueta, el aviso «solo tiene la carpeta del Drive», la línea «también se ven los del Drive» y el botón aparte para la obra con solo Drive;
    - la tarjeta dice «modificado en SharePoint», y el botón, «Abrir en SharePoint»;
    - en la ventana de conectar sale «reemplazan a los del Drive»;
    - el comentario del módulo se reescribió.
  - **`contratos.ts` y `lista.ts`:** `ListaDelDrive` pierde `carpetaDelDrive`.
  - **`rules/drive.ts`:** `motivoParaNoReleer` dice «se abre en SharePoint».
  - **Comprobado en el panel local**, con la sesión de Gerencia de Diego:
    - PRUEBA-043 tiene en `neondb` 4 archivos del Drive y 3 de SharePoint, y muestra solo los 3 de SharePoint, «3 registros», sin etiqueta de origen. El texto de la página no contiene «Drive».
    - OBR-001, sin carpeta, muestra el aviso de RF-49 y el botón «Conectar carpeta de SharePoint».
  - **Resultado del `grep -n "Drive" pantalla-drive.tsx`:** solo nombres de código, más una línea del comentario del módulo que cuenta la historia (D12).
  - **Fuera de la tarea (anotado, sin tocar):**
    - el 413 de `archivos+api.ts` dice «se abre en el Drive», pero ese mensaje es para n8n y no sale en pantalla;
    - `CARPETA_DEL_DRIVE_NO_SE_ASOCIA` ya no se puede ver, porque la ventana de conectar no lista carpetas del Drive.
  - **Comandos:** `verificar` 1241 en verde, `typecheck` y `lint` limpios.
- **T16 (2026-12-09), hecha:**
  - **Prueba primero:** «059/RF-47, RF-48, RF-50 (T16)». Exige tres cosas:
    - `adjuntosDeLaObra` filtra con `c.origen in (…)` desde `ORIGENES_DE_CARPETA.filter(seMuestraElOrigen)` y da el mensaje nuevo;
    - la ventana tiene el botón «Adjuntar de SharePoint», y ningún texto visible dice «Drive»;
    - las instrucciones de redacción no dicen «del Drive».

    La verificación falló antes del cambio.
  - **`correo/servidor/aprobar.ts`:**
    - `adjuntosDeLaObra` acepta solo versiones de una carpeta que se muestra;
    - el mensaje dice «Solo se adjuntan documentos de SharePoint o de Documentos de esta obra.»;
    - la función se exportó para comprobarla por script sin crear un envío.
  - **`correo/aprobar-respuesta.tsx`:**
    - el valor `'Drive'` del origen del adjunto pasa a `'SharePoint'`, que es el que se lee en cada adjunto;
    - cambian a SharePoint el botón, el título de la ventana para escoger, el aviso de buscar y el comentario del módulo.

    El archivo tiene finales de línea CRLF, y se respetaron.
  - **`correo/servidor/redactar.ts`:** las dos líneas de las instrucciones dicen «documento de SharePoint».
  - **`salida.ts`:** solo cambió un comentario.
  - **Por script contra `neondb`:**
    - en desarrollo ningún documento del Drive tiene copia. Se pasó un momento la copia de un documento de SharePoint de PRUEBA-043 a una versión del Drive;
    - `adjuntosDeLaObra` respondió con el error de adjunto;
    - se restauraron las dos versiones (comprobado), y la misma copia, ya en SharePoint, «se acepta».
  - **En el panel local, con la sesión de Gerencia de Diego:**
    - con autorización de Diego se creó en `neondb` un borrador de prueba: buzón `01a25c0d-0448-766f-bb1c-cb5554340cd9` asociado a PRUEBA-043, hilo «PRUEBA-059: solicitud del acta 12», un mensaje de `interventoria@prueba-059.invalid` y un borrador `listo`;
    - la ventana «Aprobar y enviar» muestra «Adjuntar de SharePoint», y la ventana para escoger se titula «Adjuntar de SharePoint de la obra»;
    - al buscar «acta» solo aparece «Acta de obra 12.pdf» de SharePoint;
    - se cerró todo **sin aprobar ni enviar**.

    Estos datos de prueba quedan en `neondb` para la validación (T23). Se borran con los demás datos de prueba de desarrollo.
  - **Comandos:** `verificar` 1242 en verde, `typecheck` y `lint` limpios.
- **T17 (2026-12-09), hecha:**
  - **Prueba primero:** «059/RF-48b (T17)», sobre las reglas nuevas de `rules/drive.ts`: `CITA_DEL_DRIVE_BORRADA`, `mediaDeLaRuta` y `fuentesAlMostrar`. Comprueba:
    - una fuente de drive sin copia pierde ruta y `mediaId` y lleva «· Documento del Drive, ya borrado»;
    - la de SharePoint, con su copia viva, y la de otro módulo no cambian;
    - no se reescribe lo guardado.

    Además exige que las dos pantallas y los dos servidores usen la regla. La verificación falló antes de la regla. La prueba se ajustó dos veces a la forma del código, sin cambiar lo que comprueba: `ruta === null ?` y el genérico de `fuentesAlMostrar<…>(`.
  - **`asistente/servidor/conversaciones.ts`:** `abrirConversacion` junta las copias citadas por fuentes `drive` y pregunta en una sola consulta cuáles siguen en `media`. `MensajeFila.fuentes` admite `ruta: null`.
  - **`correo/servidor/bandeja.ts`:** lo mismo para las fuentes de los borradores, con `mediaId` o la ruta.
  - **`contratos.ts`:** `MensajeDelAsistente.fuentes[].ruta` pasa a `string | null`.
  - **`pantalla-asistente.tsx`:**
    - una fuente sin ruta se pinta como texto, no como enlace;
    - tiene su propio estilo, `textoFuenteSinEnlace`, sin subrayado y en `Panel.textoApoyo`. El primer intento la dejaba subrayada y parecía un enlace.
  - **La pantalla del correo** ya pintaba como texto una fuente sin `mediaId` ni ruta, así que no cambió.
  - **Comprobado en el panel local**, con la sesión de Gerencia de Diego, sobre datos de prueba en `neondb`:
    - una conversación «PRUEBA-059: citas del Drive borrado» (`01a25c13-71c7-726c-ae19-705efa5f1d47`) de Diego, sobre PRUEBA-043;
    - las fuentes del borrador PRUEBA-059 de la T16, que ahora citan dos documentos: la copia inexistente `prueba-059-copia-del-drive-borrada` y la copia real del «Acta de obra 12.pdf» de SharePoint.

    En las dos pantallas la cita borrada sale como texto, con «Documento del Drive, ya borrado», y la de SharePoint sigue siendo enlace o botón. Los datos de prueba se quedan para la T23.
  - **Fuera de la tarea (anotado, sin tocar):** la presentación del asistente todavía dice «Lo que dicen los documentos del Drive de la obra» (`rules/asistente.ts:753`). Va contra RF-50 y le toca a la T21 o se revisa en la T23.
  - **Comandos:** `verificar` 1243 en verde, `typecheck` y `lint` limpios.
- **T18 (2026-12-09), hecha:**
  - **Prueba primero:** «059/RF-46 (T18)». Exige un `borrar` en `almacen.ts` con `DELETE` firmado y un 404 que cuente como borrado. También exige que solo `almacen.ts` y `firma-s3.ts` firmen peticiones al almacén, el único que sabe de R2. La verificación falló antes del cambio.
  - **`media/servidor/almacen.ts`:**
    - `borrar(clave)` firma con `firmarPeticion({ metodo: 'DELETE', url })`; un 2xx o un 404 cuentan como borrado, y cualquier otra respuesta se registra en el log y lanza un error;
    - el comentario de la función dice que es la única baja física y que solo existe para la excepción del principio 4;
    - el comentario del módulo nombra a `borrar`.
  - **Prueba por script** contra el bucket del `.env` (`preoperaocc`, el mismo de producción), con claves propias `prueba-059/t18-<uuid>.txt` que no pueden chocar con copias reales:
    - se guardó un objeto y se leyó;
    - `borrar` funcionó sin error, y volver a borrarlo también;
    - `leer` devuelve `null`.

    Con un `fetch` directo se vio el código real: **R2 responde 204 las dos veces**, también para una clave que ya no existe, no 404 como suponía la tarea. Por eso el 404 queda como salvaguarda. Los dos objetos de prueba quedaron borrados.
  - **Comandos:** los vectores de SigV4 siguen en verde dentro de `verificar` (1244), y `typecheck` y `lint` están limpios.
- **T19 (2026-12-09), hecha:**
  - **Pruebas primero:** «059/RF-46, RF-48, RF-48a (T19)», con los cuatro casos de la tarea:
    - sin envíos se borra todo;
    - una versión adjuntada se queda con su archivo y su carpeta, y la otra versión de ese archivo se borra;
    - un adjunto que no es del Drive, de Documentos o de SharePoint, no cambia nada;
    - nunca marca nada de SharePoint.

    Comprueba además los bytes y `filasQueSeBorran`. La verificación falló antes de la regla.
  - **`rules/drive.ts`:** `queSeBorraDelDrive(inventario, adjuntosDeEnvios)`, con sus tipos `InventarioParaBorrar`, `FilasDelDrive` y `BorradoDelDrive`.
    - Recibe carpetas, archivos, versiones y copias (`media` con `duenoId` = la versión).
    - Una versión se queda si alguna de sus copias está en un envío.
    - Devuelve qué se borra y qué se queda en cada nivel, los bytes y el total de filas. Los fragmentos los cuenta el script.
  - **`scripts/borrar-el-drive.ts`:**
    - cuenta con el cliente HTTP de Neon: carpetas `drive`, archivos, versiones, copias (`media` con `dueno_tipo = 'drive'` de esas versiones) y los adjuntos de `correo_envios` en cualquier estado;
    - decide con la regla, suma los fragmentos e imprime la tabla «se borra / se queda» con los MB y el número de control;
    - con `--produccion` usa `apuntarAProduccion`;
    - con `--borrar` se niega y sale con 1 (hasta la T20).

    Va dentro de una función `principal`, porque los scripts del proyecto compilan a CJS y no admiten `await` fuera de una función.
  - **En `neondb`** el script cuenta: 1 carpeta, 4 archivos, 4 versiones, 4 fragmentos y 0 copias (0 MB), con nada que se quede, y número de control 13. Una consulta a mano independiente, sin la regla, da 1, 4, 4, 4 y 0, más 0 copias huérfanas y 0 envíos. Cuadra. **No se borró nada.**
  - **Producción:** no se contó, porque la tarea pide `neondb`. Contar en producción solo lee, y se hará antes del borrado real, con Diego.
  - **Comandos:** `verificar` 1245 en verde, `typecheck` (app y `scripts/`) y `lint` limpios.
- **T20 (2026-12-09), hecha:**
  - **`scripts/borrar-el-drive.ts`** borra con `--borrar --confirmo=<n>`:
    - vuelve a contar, y si `n` no es el número de control de esa cuenta, sale con 1 sin borrar nada;
    - si coincide, primero borra las copias en R2 con `almacen.borrar` (importado después de decidir la base), y una falla detiene el script antes de tocar la base;
    - después borra fragmentos, versiones, `media`, archivos y carpetas en **una sola sentencia** con CTE. Cada `delete` exige, además de los ids contados, que la fila sea de una carpeta `origen = 'drive'` (CTE `del_drive`); `media` exige además `dueno_tipo = 'drive'`;
    - imprime lo borrado y avisa si no coincide con la cuenta.

    El comentario del módulo explica el orden, el corte entre pasos y que no hay respaldo, por decisión de Diego.
  - **Prueba de forma** (escrita después del script, porque el borrado se comprueba en la base): «059/RF-46, RF-48a (T20)» fija las salvaguardas. Se borra solo con el número de control, el almacén va antes que la base, y cada `delete` lleva su condición de Drive.
  - **Datos de prueba en `neondb`:**
    - una segunda versión del archivo `prueba-059-drive-acta12`;
    - tres copias de prueba en `media` y en R2, con claves `prueba-059/t20-<id>.txt`: la de la versión `-v1`, la de su otra versión y la de otro archivo;
    - un envío de prueba en estado `no_se_envio`, que ningún proceso manda, con su hilo, mensaje y borrador «PRUEBA-059 T20», que adjunta la copia de la `-v1`.

    Antes de borrar se comprobó que esas tres eran las únicas copias del Drive en `neondb`. Así el borrado en R2, que es el mismo bucket que producción, solo tocó claves de prueba.
  - **Resultados en `neondb`:**
    1. Con `--confirmo=11` (la cuenta era 12): «no se borró nada», salida 1, y la cuenta siguió en 12.
    2. Con `--confirmo=12` borró 2 copias en R2 y 12 filas: 3 archivos, 4 versiones, 3 fragmentos y 2 copias. Del Drive solo queda la carpeta `prueba-059-drive` con el archivo y la versión del envío, y su copia sigue en `media` y en R2. Las dos copias borradas ya no están ni en `media` ni en R2: `leer` da `null`, el 404. El envío sigue con su adjunto.
    3. La segunda corrida cuenta 0, y `--borrar --confirmo=0` termina sin error con 0 borrados.
    4. Lo de SharePoint de PRUEBA-043 (3 archivos con sus versiones y copias) queda idéntico, y las 3 copias siguen en R2.
    5. `verificar` 1246 en verde, `typecheck` y `lint` limpios.
  - **Quedan en `neondb` para la T23:** la carpeta del Drive con lo del envío y el envío «PRUEBA-059 T20».
  - **Para el despliegue (anotado):** en producción, contar con `--produccion` y que Diego confirme el número en el chat antes de `--borrar`. Como R2 es el mismo bucket, nunca se corre el borrado en `neondb` con copias del Drive que no sean de prueba sin revisar antes sus claves.
- **T21 (2026-12-09), hecha:**
  - **Prueba primero:** «059/RF-23, RF-25a, RF-46 (T21)». Exige tres cosas:
    - la línea `SHAREPOINT_LECTURA_ACTIVA: ${SHAREPOINT_LECTURA_ACTIVA:-0}` en `compose.yaml`;
    - la sección «El Drive ya se apagó y se borró» en `integracion-drive.md`, sin «reemplaz» antes del anexo;
    - la sección «SharePoint y el borrado del Drive» en `despliegue.md`, con cada paso de la tarea.

    La verificación falló antes del cambio.
  - **`compose.yaml`:** la variable, junto a `DRIVE_LECTURA_ACTIVA`, con un comentario que explica el riesgo de no declararla. `docker compose config` con un `.env` de valores inventados (el real no se usa, porque `config` imprime los secretos) muestra `SHAREPOINT_LECTURA_ACTIVA: "0"` por defecto y `"1"` cuando el `.env` la pone.
  - **`docs/integracion-drive.md`:**
    - la entrada dice que lo del Drive se borra;
    - el paso 3 de la prueba dice que la obra sin carpeta muestra su aviso, y el paso 4 ya no habla de reemplazados;
    - el aviso del `compose.yaml` se actualizó;
    - «Apagar el flujo del Drive» pasó a «El Drive ya se apagó y se borró»: apagado el 2026-12-09 con su respaldo en el VPS, el borrado por script y sin respaldo, lo que se queda por RF-48, la limpieza de n8n, y que la credencial de Kontrola no se borra.
  - **`docs/despliegue.md`:** la sección nueva «SharePoint y el borrado del Drive», con siete pasos:
    1. migraciones 0053, 0054 y 0055 con `migrar-produccion.ts`, más la nota de que la 0055 es `DROP COLUMN` y por qué no rompe la imagen actual;
    2. `compose.yaml` con `scp` y `diff`, y `SHAREPOINT_LECTURA_ACTIVA=0` en el `.env`;
    3. la imagen nueva;
    4. `borrar-el-drive.ts --produccion` solo para contar, una parada para que Diego confirme el número en el chat, después `--borrar --confirmo=` sin respaldo, y otra cuenta que debe dar 0;
    5. borrar el flujo y la credencial de Google en n8n, conservando la de Kontrola;
    6. importar SharePoint y conectar Magdalena;
    7. comprobar con una sesión.

    `SHAREPOINT_LECTURA_ACTIVA=0` también se agregó al `.env` de ejemplo del paso 3 del despliegue inicial.
  - **Pendiente fuera de la tarea (anotado, sin tocar):** la presentación del asistente todavía dice «Lo que dicen los documentos del Drive de la obra» (`rules/asistente.ts:753`). Es código, no documentación, así que se trata en la validación (T23) como hallazgo de RF-50.
  - **Comandos:** `verificar` 1247 en verde, `typecheck` y `lint` limpios.
- **T22 (2026-12-09), hecha:**
  - **Export web:** `npx expo export --platform web` sale con 0. En `dist/client` no aparece `DATABASE_URL`, `TOKEN_INTEGRACION`, `SHAREPOINT_LECTURA_ACTIVA`, `DRIVE_LECTURA_ACTIVA` ni `R2_LLAVE_SECRETA`: 0 archivos cada uno. `dist` se borró. Esto resuelve lo que quedó a medias en la T9, gracias al cambio de la T11.
  - **RF-2, la credencial**, contra el servidor local:
    - sin token: `inventario` 401, `pulso` 401 y `archivos` (PUT) 401;
    - con un token inventado: `pulso` 401;
    - con una cookie de sesión del panel y sin token: `inventario` 401 y `pulso` 401. La sesión del panel no sirve para la integración.
  - **RF-43 a RF-45, quién recibe**, con `scratchpad/t9-059.mts` adaptado: sin el parámetro `reemplazados`, que ya no existe, y corrido como `scripts/_t22-temporal.mts` en `neondb`. Creó tres cuentas de prueba con sesión, que borró al terminar junto con sus sesiones.

    | | Lista de PRUEBA-043 | Búsqueda | Lista sin obra | Copia de SharePoint | Asistente (`drive_de_la_obra`) |
    |---|---|---|---|---|---|
    | Residente de PRUEBA-043 | 200, 3 de SharePoint | 200, 2 | 200, 3 | 200 | 784 caracteres, 2 fuentes |
    | Residente de otra obra (PRUEBA-043-C) | 404 | 404 | 200 con 0 | 404 | «Esa información no está a su alcance.» |
    | Almacenista de PRUEBA-043 | 403 | 403 | 403 | 404 | rechazado |
  - **Hallazgo para la T23 (RF-50, sin tocar):** el 403 del almacenista dice «No puede ver el Drive de la obra…». El texto sale del nombre del módulo `drive: 'Drive de la obra'` en `rules/permisos.ts:1059`. Se suma a la frase del asistente en `rules/asistente.ts:753`.
  - **Comandos:** `verificar` 1247 en verde, `typecheck` y `lint` limpios.
- **T23 (2026-12-09), validación corrida, SIN MARCAR. La spec no está cumplida:** 3 RF en rojo y 1 pendiente de demo.
  - **Comandos:** `verificar` 1247 en verde, `typecheck` y `lint` limpios.
  - **Demo, pasos 4 y 5** (antes sin probar en la 059). Un script hizo de n8n contra las rutas reales en `neondb` (`scripts/_t23-demo.mts`, ya borrado), con el token solo en ese proceso y el freno puesto (sin gasto de IA). Resultados:
    1. El Word «INFORME DE INTERVENTORIA» llega con fecha nueva: el inventario pide solo esa versión, la subida da 201, y la misma subida otra vez da 200 «ya_estaba», sin duplicar (RF-4).
    2. El pulso la lee. En la lista manda la del 9-dic y la del 7-dic sigue con su copia en R2 (1581 bytes) (RF-17 a RF-19).
    3. Sin el PDF en el inventario, queda `retirado = true` con el texto «**Retirado de la carpeta**» (RF-20 pide «Retirado de SharePoint»).
    4. El Word renombrado y movido a «Informes/2026» es el mismo documento, con sus 2 versiones (RF-22).
    5. El PDF vuelve y queda «Leído» (RF-21). El Word regresó a su nombre.

    La lista de PRUEBA-043 quedó con 3 documentos, todos de SharePoint. El Word de prueba conserva ahora 2 versiones.
  - **En rojo:**
    - **RF-9, PowerPoint:** `claseDeArchivoDelDrive` no conoce `pptx` ni `ppt`, y el flujo de SharePoint los manda tal cual. Quedan «No se pudo leer: tipo no admitido». La 052 sí leía las presentaciones de Google, porque n8n las convertía a PDF. Hace falta decidir cómo, y la decisión es del plan:
      - recomendado: que n8n las baje ya convertidas a PDF con Graph (`/content?format=pdf`), como hacía la 052;
      - la alternativa es leer el texto del `pptx` en el servidor, sin IA, pero se pierden las imágenes.
    - **RF-50, textos con «Drive» en pantalla:**
      - `rules/asistente.ts:753`: la presentación del asistente dice «Lo que dicen los documentos del Drive de la obra»;
      - `rules/permisos.ts:920-923` y `:1059`: el nombre del módulo y de sus acciones, que sale en los «No puede ver el Drive de la obra…» (lo comprobó la T22).
    - **RF-20, el texto del retirado:** la T7 cambió «Retirado del Drive» por «Retirado de la carpeta» (`rules/drive.ts:708`), y la cifra «Retirados de la carpeta» (`pantalla-drive.tsx:165`). Con D12 solo hay SharePoint: tiene que decir «Retirado de SharePoint».
  - **Pendiente de demo manual: RF-37.** Preguntarle al asistente, en PRUEBA-043, algo que no está en sus 3 documentos, y ver que lo dice sin inventar. Gasta IA; se hace con la sesión de Diego.
  - **Sin cambio de alcance ni de constitución:** solo se borra lo del Drive (principio 4, con su excepción), y Kontrola solo lee SharePoint.
  - **Visto, sin RF:** la respuesta del pulso a n8n todavía nombra el freno del Drive en `sinIa`. No es una pantalla; se puede quitar junto con RF-50.
  - **Fuera de la spec, en el despliegue:** Graph de verdad y el borrado en producción.
- **T24 (2026-12-09), hecha:**
  - **Prueba primero:** «059/RF-20, RF-50 (T24)». Falló antes del cambio. Exige:
    - «Retirado de SharePoint» en el estado y «Retirados de SharePoint» en la cifra de la pantalla;
    - las cuatro acciones del permiso con SharePoint y sin Drive;
    - la presentación del asistente con SharePoint;
    - `NOMBRE_DEL_MODULO.drive` del asistente;
    - el pulso que solo nombra los frenos de lo que se muestra.
  - **Textos cambiados:**
    - `rules/drive.ts` (estado retirado) y `pantalla-drive.tsx` (cifra);
    - `rules/permisos.ts`: las acciones y el nombre del módulo, «SharePoint de la obra», con la clave `drive` intacta y un comentario que dice por qué;
    - `rules/asistente.ts`: la presentación;
    - `asistente/servidor/herramientas.ts:1151`: «Anulados en SharePoint de la obra…». No estaba en la lista de la tarea, pero sale en las respuestas del asistente: es RF-50.
  - **Pulso:** `leer.ts` arma `sinIa` solo con `ORIGENES_DE_CARPETA.filter(seMuestraElOrigen)`. El freno del Drive sigue existiendo, pero ya no se le nombra a n8n.
  - **Pruebas de la 052:** tres ajustadas, con su nota «Cambiado por la 059 (T24)»: el estado retirado (dos sitios), los motivos de rechazo y la presentación.
  - **Comprobado:** el script de accesos de la T22, corrido otra vez (tres cuentas de prueba, borradas al terminar). El almacenista recibe 403 «No puede ver el SharePoint de la obra: lo hacen la gerencia, el residente, el director de proyectos y el director de obra.»
  - **Quedan con «Drive», a propósito, solo textos internos:**
    - comentarios;
    - el 410 que recibe el flujo viejo del Drive;
    - el 409 `CARPETA_DEL_DRIVE_NO_SE_ASOCIA`, que el panel ya no puede provocar;
    - `CITA_DEL_DRIVE_BORRADA`, que es lo que pide RF-48b.
  - **Comandos:** `verificar` 1248 en verde, `typecheck` y `lint` limpios.
- **T25 (2026-12-09), hecha:**
  - **Prueba primero:** «059/RF-9 (T25)». Corre el código del nodo «Armar inventario» del JSON como lo haría n8n, con:
    - un `.pptx`, un `.ppt` y un `.PPT` sin tipo (`application/octet-stream`): los tres van `application/pdf` con `convertir: true`, conservando su nombre;
    - un `.docx`, que no cambia.

    Evalúa la dirección de «Descargar de SharePoint» (`/content?format=pdf` solo con la marca) y exige `claseDeArchivoDelDrive('application/pdf', '….pptx') === 'pdf'` y la línea en la documentación. Falló antes del cambio por la razón correcta (`p1`).
  - **Flujo:** `docs/n8n/sharepoint-de-la-obra.json` se regeneró con `scratchpad/generar-flujo-059.mjs`. Cambios:
    - `esPresentacion`: por el mime, o por la extensión si el mime no dice nada, como en el servidor;
    - el mime pasa a PDF y `porId` lleva `convertir`;
    - la descarga agrega `?format=pdf`;
    - el comentario del nodo explica por qué.

    «Subir a Kontrola» ya usaba el mime de «De a uno», así que no cambió. El servidor no cambió.
  - **Comprobado:**
    - `comprobar-flujo-059.mjs`: OK, con 18 nodos, 5 de Graph, 3 de Kontrola y el flujo apagado;
    - `simular-t25.mjs` (nuevo): «Comité.pptx» queda `application/pdf` y se baja de `…/items/p1/content?format=pdf`; «Acta 12.docx» sigue igual;
    - `simular-059.mjs` de la T8 sigue corriendo.

    Graph de verdad se prueba en el despliegue.
  - **`docs/integracion-drive.md`:** una viñeta en «qué hace el flujo» que dice que los PowerPoint llegan como PDF.
  - **Tropiezo, sin daño:** al insertar la prueba, el `$'` de `'$', '$input'` es un patrón especial de `String.replace`, y metió una copia del resto del archivo. Se reconstruyó con el prefijo y desde el anclaje, y `verificar` volvió a dar 1248 antes de seguir. La prueba se insertó después con `split/join`.
  - **Caso límite, anotado:** el inventario declara el tamaño del `.pptx`, no el del PDF. Si el PDF pasara de 50 MB, la subida respondería 413 y n8n lo volvería a intentar en cada vuelta, sin daño pero sin leerlo. No hay RF que lo cubra; se vigila en el despliegue.
  - **Encontrado, fuera de la tarea (resto de la T21):** la tabla de `docs/integracion-drive.md` todavía dice que el pulso «da de baja lo del Drive que ya llegó leído desde SharePoint». La prueba de la T21 buscaba «reemplaz» y esta frase no lo dice. Va en la T23.
  - **Comandos:** `verificar` 1249 en verde, `typecheck` y `lint` limpios.
- **T23, segunda vuelta (2026-12-09): CUMPLIDA.**
  - **Antes de validar:** la frase vieja del pulso en la tabla de `docs/integracion-drive.md` («da de baja lo del Drive…») se quitó, y la prueba de la T21 ahora la busca también. El servidor de desarrollo se reinició para tomar la T24 en las rutas.
  - **Comandos:** `verificar` 1249 en verde, `typecheck` y `lint` limpios.
  - **Los rojos de la primera vuelta:**
    - **RF-9:** verde con la T25. Graph de verdad se prueba en el despliegue.
    - **RF-50:** verde con la T24. En el panel, la lista dice «Retirados de SharePoint», y el almacenista recibe «No puede ver el SharePoint de la obra…».
    - **RF-20:** verde con la T24.
  - **RF-37, con la sesión de Gerencia de Diego en el panel local (PRUEBA-043):** la pregunta «PRUEBA-059 T23: … ¿hasta cuándo se amplió el plazo de la meta 3, y qué resultado dio el ensayo de densidad del relleno en el K5+000?» (conversación `01a25c59-e088-7bf1-ae62-8d0346222f62`).
    - Respondió «hasta el 20 de diciembre», citando «Acta de obra 12.pdf (Actas), SharePoint», versión vigente (RF-33, RF-34, RF-36).
    - Sobre el ensayo dijo que ningún documento de SharePoint lo menciona, sin inventar, y ofreció buscar en laboratorio y bitácoras (RF-37).
    - Gastó 1 de las 30 preguntas del día.
  - **En el panel también se ve la demo del paso 4:** el Word con «Versiones anteriores (1)».
  - **Todos los RF vigentes en verde.** RF-28 a RF-32, RF-35 y RF-39 quedan obsoletos por D12.
  - **Fuera de la spec, en el despliegue:** Graph de verdad (con la conversión de PowerPoint), las migraciones 0053 a 0055, el borrado del Drive en producción con la cuenta confirmada por Diego, y conectar Magdalena.
  - **Datos de prueba en `neondb`:**
    - el hilo, el borrador y el envío «PRUEBA-059»;
    - las conversaciones «PRUEBA-059: citas del Drive borrado» y «PRUEBA-059 T23…»;
    - la carpeta, el archivo y la versión del Drive adjuntados al envío;
    - el Word de prueba con 2 versiones.

    Nada se aprobó ni se envió.
- **T26 (2026-12-09), hecha:**
  - **Pruebas primero:** «059/RF-51 a RF-55 (T26)», y la de la T25 rehecha como «059/RF-9 (T25, cambiado en la T26)». Comparten el ayudante `flujoDeSharePoint()`, que corre los nodos del JSON como n8n. Fallaron antes del cambio: el flujo viejo pedía «Carpeta raíz».
    - **La prueba nueva exige:**
      - Ajustes con solo `kontrola` y `sitio`;
      - que `Elegir bibliotecas` deje solo las dos de documentos, sin la oculta, la del sistema, las cuatro internas por dirección ni la lista;
      - una sola carpeta con el id y el nombre del sitio;
      - rutas que empiezan por el nombre de la biblioteca;
      - el mismo `itemId` en dos bibliotecas como dos archivos (`b!C|X1` y `b!E|X1`);
      - `completo: false` si una biblioteca no llega a su última página o si una página falla;
      - la descarga desde la biblioteca de cada archivo, con `?format=pdf` para el PowerPoint.
  - **Generador (`scratchpad/generar-flujo-059.mjs`; su versión anterior quedó en `generar-flujo-059.antes-t26.mjs`):**
    - Ajustes sin `biblioteca` ni `carpeta`.
    - «Bibliotecas del sitio» (`/lists?$select=id,displayName,webUrl,list,system&$expand=drive($select=id)&$top=200`) y «Elegir bibliotecas» reemplazan a «Bibliotecas», «Elegir biblioteca» y «Carpeta raíz».
    - «Toda la biblioteca» corre una vez por biblioteca (sin `executeOnce`) y pide también `root`.
    - «Armar inventario» agrupa por `parentReference.driveId`, arma un árbol por biblioteca desde su raíz, usa ids `<bibliotecaId>|<itemId>` y cuenta las bibliotecas que llegaron a su `deltaLink`.
    - `porId` lleva `bibliotecaId` e `itemId`, y la descarga los usa.
    - Se actualizaron la nota del flujo y las conexiones.
  - **Comprobado:**
    - `comprobar-flujo-059.mjs`: OK. Ahora espera 4 nodos de Graph, porque «Carpeta raíz» ya no existe; está anotado en el script. El flujo tiene 17 nodos y llega apagado.
    - `simular-t26.mjs` (nuevo), con las 7 bibliotecas de MAG787, «Documents» y las 4 internas: entran las 7 más «Documents», que está vacía y no trae nada, y no entran las internas. Las rutas, los ids y las descargas salen bien, incluido el PowerPoint con `?format=pdf`.
    - `simular-059.mjs` de la T8 era del flujo viejo y ya no aplica.
  - **Sin cambios en el servidor:** el inventario acepta hasta 20.000 archivos; MAG787 tiene unos 6.000.
  - **Para la T28, con Graph de verdad:** confirmar que cada elemento de la consulta `delta` trae `parentReference.driveId`, incluida la raíz, y que `/lists` trae `system`. El flujo depende de las dos cosas. Si una falla, el inventario sale sin archivos o con bibliotecas de más, y se ve en la prueba a mano.
  - **Comandos:** `verificar` 1250 en verde, `typecheck` y `lint` limpios.
- **T27 (2026-12-09), hecha:**
  - **Prueba primero:** «059/RF-51 a RF-53 (T27)».
    - `integracion-drive.md`, antes del anexo, no puede nombrar `biblioteca`, `carpeta`, «Carpeta raíz», «Elegir biblioteca» ni «Bibliotecas».
    - Debe nombrar «Elegir bibliotecas», «Bibliotecas del sitio», `SiteAssets`, «cuatro días» y «03 Ejecución/Actas».
    - El paso 6 de `despliegue.md` debe nombrar MAG787.
    - Falló antes del cambio.
  - **`docs/integracion-drive.md`:**
    - La entrada habla del sitio de la obra.
    - «Qué hace el flujo» explica que el sitio entero llega como una sola carpeta, con las bibliotecas como subcarpetas. Dice cuáles no entran y por qué el id lleva la biblioteca, y que un corte en cualquier biblioteca no retira nada.
    - La primera carga de MAG787 tarda unos cuatro días.
    - «Lo que hace falta» pide solo el sitio.
    - Paso 3: el ejemplo es MAG787, los Ajustes ya no tienen `biblioteca` ni `carpeta`, la lista de nodos es la nueva, y la regla es «una obra, un sitio».
    - Paso 4: los errores de «Elegir bibliotecas» y la revisión de qué bibliotecas entraron. En MAG787 son las 7 y «Documents». Si se cuela una interna, se agrega a `INTERNAS`.
  - **`docs/despliegue.md`, paso 6:** Ajustes con solo el sitio de MAG787, la carpeta «MAG787» que se conecta desde el panel y los cuatro días. El archivo es CRLF y se editó respetándolo.
  - **Comandos:** `verificar` 1251 en verde, `typecheck` y `lint` limpios.
- **T28 (2026-12-09), validación del cambio D13:**

  | RF | Qué lo cubre | Resultado |
  | --- | --- | --- |
  | RF-51 | `verificar-reglas.ts:26420`: una sola carpeta con el id y el nombre del sitio, cada biblioteca como primera subcarpeta («03 Ejecución/Actas»), ids `<biblioteca>\|<elemento>` distintos para el mismo elemento en dos bibliotecas, Ajustes solo con `sitio` y `kontrola`. Además `simular-t26.mjs` con las bibliotecas de MAG787. | verde |
  | RF-52 | `:26420`: «Elegir bibliotecas» decide en cada vuelta a partir de lo que el sitio tiene, sin lista guardada, así que una biblioteca nueva entra en la vuelta siguiente. | verde |
  | RF-53 | `:26420`: no entran la oculta, la del sistema, las cuatro internas (por dirección) ni la lista. `simular-t26.mjs`: no entran Form Templates, Site Assets, Style Library ni Site Pages. | verde (pendiente de confirmar con Graph de verdad) |
  | RF-54 | `rf54.mjs` (scratchpad): una biblioteca renombrada conserva los ids y cambia la ruta; una borrada deja de venir con `completo: true`. Kontrola lo trata con lo de la 052: el renombre en `:23753` (`renombrados`) y el retiro en `:23879`, con la protección de la caída de más de la mitad en `:23892`. | verde |
  | RF-55 | `:26420`: `completo: false` si una biblioteca no llega a su `deltaLink` o una página falla. Que eso no retire nada lo prueba `:23892`. | verde |

  - Además, RF-9 (PowerPoint como PDF) se rehízo sobre el flujo nuevo (`:26394`), y la documentación tiene su prueba (`:26477`).
  - **Alcance:** solo cambiaron el flujo de n8n (su generador y el JSON), las dos guías y las pruebas. Ni servidor, ni base, ni panel. Fuera de alcance sigue fuera: no se puede escoger una carpeta ni algunas bibliotecas, y el flujo solo lee.
  - **Constitución:** sin choque. No se borra nada nuevo, y lo de SharePoint solo se lee.
  - **Comandos:** `verificar` 1251 correctas, `typecheck` y `lint` limpios (salida al cerrar la T28).
  - **Pendiente de demo, en el despliegue y con Diego:** registrar la aplicación de Microsoft 365, importar el flujo con `sitio = https://grupohs.sharepoint.com/sites/MAG787`, correrlo a mano y ver en «Elegir bibliotecas» que entran las 7 y «Documents», y nada más. En «Armar inventario», confirmar que cada elemento trae `parentReference.driveId`, raíz incluida; si no, el inventario sale vacío. Después, conectar la carpeta «MAG787» a Magdalena en el panel.
  - **Veredicto:** la 059 vuelve a quedar **Cumplida**, con el cambio D13.
- **T29 (2026-12-29), hecha:**
  - `cuerpoJson` recibe un máximo opcional, y solo la ruta del inventario pide `MAXIMO_DEL_INVENTARIO` (20 MB). La credencial se comprueba antes de leer.
  - Prueba nueva «059/RF-56, RF-57 (T29, D14)», escrita antes; falló hasta el cambio. Una lista inventada de 10.648 archivos y más de 6 MB entra, la misma sin el máximo nuevo da 413, y una de más de 20 MB da 413.
  - No se probó con la lista real de Cartagena: se ve en el despliegue (T34).
- **T30 (2026-12-29), hecha:**
  - `tandaDelPulso` (`rules/drive.ts`) aparta lo que espera la IA y después cuenta hasta 50. El ciclo le pasa todo lo pendiente, con lo justo para escoger.
  - Prueba nueva «059/RF-58 (T30, D14)», escrita antes; falló hasta el cambio.
  - Ciclo real contra `neondb`, con la IA apagada: 60 PDF viejos y un Word más nuevo. Leyó el Word y dejó los 60 PDF sin tocar, en 1,1 segundos. Los datos de prueba se retiraron.
  - Para la T31: el aviso del freno que recibe n8n todavía dice «Leyendo».
- **T31 (2026-12-29), hecha:**
  - `estadoDelDocumento` separa «En espera» (`pendiente`) de «Leyendo». La pantalla suma la cifra y un símbolo propio, y el aviso del freno que recibe n8n dice «En espera».
  - Prueba nueva «059/RF-24, RF-59, RF-60 (T31, D14)», y cambiadas las dos de la 052 que los daban por iguales. Se vieron fallar antes del cambio.
  - Visto en Chrome contra `neondb`, con una cuenta y cinco documentos de prueba: Leídos 3, En espera 3, Leyendo 1, No se pudo leer 1. La cuenta y los documentos se retiraron.
- **T32 (2026-12-29), hecha:**
  - `documentosSinLeer` (`buscar.ts`) cuenta por la versión vigente, sin retirados; sin versión es «todavía no se copia». La cuenta solo se pide cuando la búsqueda no trae nada. Lo que se dice lo decide `notaSinResultados` (`rules/drive.ts`).
  - Las instrucciones del asistente mandan a decir la nota. Las del correo, a no escribirle al tercero que faltan documentos por leer: va en faltantes.
  - Prueba nueva «059/RF-37, RF-61, RF-62 (T32, D14)», escrita antes; falló hasta el cambio.
  - Dos preguntas reales contra `neondb`. Con todo leído, dijo que no lo encontró. Con seis sin leer, dijo 3 leídos, 5 por leer y 1 que no se pudo, sin afirmar que la obra no lo tiene. Los documentos de prueba se retiraron. El borrador de correo no se probó con la IA.
- **T33 (2026-12-29), medida y abierta:**
  - Cinco Excel reales de Magdalena, de 35 a 49 MB, leídos en un proceso aparte con el tope de memoria de Node del servidor (unos 1.000 MB): pico de 279 a 338 MB y menos de 1 segundo cada uno. Se midió con Node 26; el servidor usa Node 22. Las copias se borraron.
  - **Falla uno inventado de 6 KB** con dos datos, el segundo en la última fila (1.048.576) y la columna 60: agota la memoria y cierra el proceso. Abrirlo y recorrerlo va bien; lo que no cabe es la matriz completa que arma `matrizDeLaHoja` (`leer-excel.ts`), con un lugar por cada celda vacía.
  - No se sabe si alguno de los demás Excel en espera es así. Falta decidir con Diego antes de la T34.
- **T33, resuelta (2026-12-29), con el sí de Diego de hacer lo necesario:**
  - Lector nuevo `libroSinVacias` (`leer-excel.ts`), solo para SharePoint y los adjuntos del correo: no reserva las celdas vacías, no despliega validaciones ni nombres definidos, y una fecha imposible no deja sin leer el libro. Los demás módulos siguen con la matriz completa y **conservan el riesgo**: va en una spec aparte.
  - Leídos en memoria, sin guardar en disco, los 1.145 Excel y Word en espera en producción. Con el lector anterior habrían cerrado el panel al menos dos reales: «CUADRO DE PAGOS MAGDALENA nuevo.xlsx» (matriz de 17.133 millones de celdas) y «Oferta economica 1179» (16.145 nombres definidos).
  - Pasada final de los Excel: 469 de 470 leídos y ninguna caída; el otro está dañado. Los 675 Word: 648 leídos y 27 con motivo, ninguna caída. El más lento tarda 5,8 segundos.
  - El texto salió idéntico al del lector anterior en los 456 que se pudieron comparar, antes de saltar los nombres definidos, que no son texto.
  - Tres pruebas nuevas «059/RF-58 (T33, D14)».
