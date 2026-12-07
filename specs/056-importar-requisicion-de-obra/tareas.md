# Tareas — Spec 056, importar la requisición de una obra desde su Excel

Tareas de menos de 30 minutos, ordenadas por dependencia. Cada una lleva los RF que
cubre y una línea `Hecho cuando:` que se pueda comprobar sin interpretar.

**Se implementa una tarea cada vez** (`/sdd:implementar T1`), y al terminarla se para.
Ninguna tarea se marca sin `npm run verificar`, `npm run typecheck` y `npm run lint`
en verde.

El orden:
1. esquema y migración (T1);
2. reglas puras con sus casos (T2 a T7);
3. el proveedor por renglón en lo que ya existe (T8 a T12);
4. la importación en el servidor y sus rutas (T13 a T17);
5. las pantallas (T18 a T21);
6. la validación (T22).

Las pruebas con datos van en `neondb` (desarrollo), nunca en `preoperaocc`. Tras tocar un `+api.ts` se reinicia `npm run web`.

### Esquema

- [x] T1. Esquema del servidor y migración 0053. (RF-7, RF-42, RF-67, RF-80)
      - En `esquema.ts`:
        - `solicitud_compra_renglones` gana `proveedor`, `por_cotizar` y `nota`, con el `check` de «uno y solo uno» (todo nulo en los de antes).
        - `solicitudes_compra` gana `importacion_id`, con índice único parcial.
        - Tabla nueva `requisicion_obra_importaciones`, con sus índices y sus `check`.
        - Valor `requisicion_obra` en `media_dueno_tipo`.
      - Se genera con `npm run db:generate:servidor` y se aplica a `neondb` con `npm run db:migrar:servidor`.
      Hecho cuando:
      - `drizzle/servidor/0053_*.sql` existe y el `ADD VALUE` del enum va solo, al principio;
      - la migración corrió en `neondb` sin error;
      - una consulta a `neondb` muestra las columnas nuevas nulas en los renglones existentes;
      - los tres comandos están en verde.

### Reglas puras

- [x] T2. Proveedor o «por cotizar» por renglón en `compras.ts`. (RF-30, RF-42, RF-79)
      - `faltasPorCampo` y `faltasDeLaSolicitud` ganan la opción `proveedorPorRenglon`.
      - `RenglonPedido` gana `proveedor`, `porCotizar` y `nota`, opcionales.
      Hecho cuando `verificar-reglas.ts` tiene casos en verde para:
      - un renglón sin proveedor ni «por cotizar», que da «El renglón n no dice proveedor ni está por cotizar»;
      - un renglón con las dos cosas, que da falta;
      - un renglón con solo una de las dos, que pasa;
      - sin la opción (GeoLab, SC), que no pide nada;
      - los casos existentes de compras siguen pasando sin tocarlos;
      - los tres comandos están en verde.

- [x] T3. Lo que se ve de un renglón en `requisiciones.ts`. (RF-38, RF-71, RF-72, RF-74 a RF-76, RF-80)
      - `estaPorCotizar(renglon, compraVigente)`.
      - `proveedorQueSeVe(renglon, compraVigente, cabecera)`.
      - `porCotizarDeLaRequisicion(renglones)`.
      Hecho cuando hay casos en verde para:
      - por cotizar sin compra: sí;
      - con compra vigente: no, y se ve el proveedor de la compra;
      - con compra anulada: vuelve a sí;
      - renglón de antes (`porCotizar` nulo): se ve el proveedor de la cabecera y no cuenta;
      - la cuenta de una RQ con 3 renglones, dos por cotizar y uno de ellos comprado, da 1;
      - los tres comandos están en verde.

- [x] T4. `requisicion-obra-ia.ts`, la planilla. Se exportan de `requisicion-occ-ia.ts`, sin cambiarlos: `esTituloOTotal`, `estaVacia`, `filaCitada`, `limpio` y `comparable`. (RF-3, RF-4, RF-48, RF-51, RF-52)
      - `esExcelParaImportarObra` y su mensaje.
      - `hojaDeLaRequisicion(hojas)`, que la escoge por su fila de títulos.
      - `filasConDatos(hoja)` y `MAXIMO_DE_FILAS = 100`.
      Hecho cuando hay casos en verde para:
      - un libro con ITEMS D primero y REQUISICIONES después, que escoge REQUISICIONES;
      - un libro sin esa fila de títulos, que da `null`;
      - las filas con solo `FALSO`, que no cuentan;
      - 100 filas con datos, que pasan; 101, que dan el rechazo;
      - los casos de la 047 siguen pasando sin tocarlos;
      - los tres comandos están en verde.

- [x] T5. `requisicion-obra-ia.ts`, lo que se le manda a la IA. (RF-9, RF-19, RF-21, RF-59 a RF-61)
      - `INSTRUCCIONES_PARA_IMPORTAR_OBRA`.
      - `textoParaLeerObra({ obra, materiales, opciones, contenido })`: materiales vigentes con su id, y opciones con su código o su nombre.
      - Los tipos `LineaLeidaObra` y `LecturaDeRequisicionObra`, sin fecha de solicitud ni «Autorizado».
      Hecho cuando hay casos en verde para:
      - el texto trae solo los materiales vigentes;
      - una obra sin Almacén no manda materiales;
      - las opciones salen con su etiqueta;
      - `LineaLeidaObra` no tiene campos de fecha de solicitud ni de respuesta;
      - los tres comandos están en verde.

- [x] T6. `propuestaDeLaLecturaObra`, primera parte: filas, texto, cantidad, unidad, valor y proveedor. (RF-8 a RF-16, RF-22, RF-24, RF-53 a RF-56, RF-60, RF-61)
      Hecho cuando, con las 14 filas de la plantilla real armadas a mano como lectura, hay casos en verde para:
      - títulos, total y `FALSO` fuera, y quedan 14;
      - la descripción es concepto y especificaciones;
      - sin cantidad, 1 marcada; sin unidad, «global» marcada, cada una por separado;
      - `684829.21` da `684829` marcado; `-5000` da vacío y marcado; un valor con texto sale marcado; un valor que no está en la fila da vacío;
      - sin proveedor, «por cotizar»;
      - beneficiario distinto de proveedor va a la nota; «Jaime Arbelaez Correa» contra «jaime arbeláez  correa» no va;
      - hotel y lavado salen marcados como pago o servicio cuando la IA lo dice;
      - la caja menor sale quitada con su motivo, aunque la IA no lo diga;
      - una lectura sin filas da `SIN_RENGLONES_EN_EL_ARCHIVO`;
      - los tres comandos están en verde.

- [x] T7. `propuestaDeLaLecturaObra`, segunda parte: imputación, material y para qué. (RF-17 a RF-20, RF-57 a RF-59)
      Hecho cuando hay casos en verde para:
      - un código directo con una sola opción `item`, que queda propuesto;
      - un código que no existe, que da vacío con el código a la vista;
      - un número repetido en dos frentes, que da vacío con las dos etiquetas;
      - código directo e indirecto distintos, que da vacío con los dos;
      - un código indirecto igual al nombre de un renglón indirecto, que queda propuesto;
      - sin planificación aprobada, que da «Sin planificación aprobada»;
      - un `materialId` que no está entre los vigentes, que queda como texto libre;
      - uno vigente, que queda propuesto y marcado;
      - un para qué propuesto por la IA, que sale marcado;
      - la fecha en que se necesita, que siempre sale vacía;
      - los tres comandos están en verde.

### El proveedor por renglón en lo que ya existe

- [x] T8. El contrato. (RF-29, RF-42, RF-71, RF-72)
      - En `panel/requisiciones.ts`, `renglonDeRequisicion` gana `proveedor`, `porCotizar` y `nota`, con sus valores por defecto.
      - `RequisicionEnLaLista` gana `porCotizar`.
      - El detalle de la solicitud gana `proveedor`, `porCotizar`, `estuvoPorCotizar` y `nota` por renglón, e `importada`.
      Hecho cuando:
      - un pedido de antes, sin los campos nuevos, sigue pasando el contrato;
      - los tres comandos están en verde.

- [x] T9. Crear con proveedor por renglón. (RF-30, RF-42, RF-79)
      - `crearRequisicion` pide `proveedorPorRenglon` en las de obra, guarda los tres campos en los renglones y guarda `proveedor_sugerido = ''`.
      - GeoLab queda igual.
      Hecho cuando, en `neondb`:
      - un `POST /api/panel/requisiciones?obraId=` con un renglón sin proveedor ni «por cotizar» da 422 con esa falta;
      - con «por cotizar» da 201 y el renglón queda `por_cotizar = true`;
      - una de GeoLab sin proveedor sigue dando 201;
      - los tres comandos están en verde.

- [x] T10. Corregir y leer. (RF-38, RF-75, RF-78, RF-80, RF-81)
      - `corregirSolicitud` lleva y valida los tres campos.
      - `solicitudDe` devuelve el proveedor que se ve, `porCotizar` y `estuvoPorCotizar` con `estaPorCotizar`.
      - La lista y la bandeja cuentan `porCotizar`.
      - `registrarCompra` anota en el evento qué renglones estaban por cotizar.
      Hecho cuando, en `neondb`:
      - al corregir la RQ de T9 se conserva su «por cotizar»;
      - al registrar una compra que la cubre, el detalle muestra el proveedor de la compra y `porCotizar = false`, `estuvoPorCotizar = true`;
      - al anular esa compra, `porCotizar = true` otra vez;
      - una SC de antes devuelve el proveedor de la cabecera;
      - la lista de la obra trae `porCotizar` correcto;
      - los tres comandos están en verde.

- [x] T11. Formulario a mano. (RF-78, RF-79, RF-81)
      - En `formulario-de-solicitud.tsx`, para RQ de compra de obra: proveedor o la casilla «Por cotizar» por renglón, la nota si la trae, y sin «Proveedor sugerido» en la cabecera.
      - GeoLab queda igual.
      Hecho cuando, en el panel:
      - una RQ de obra no se puede enviar con un renglón sin las dos cosas, y lo dice junto al renglón;
      - la de GeoLab sigue mostrando «Proveedor sugerido»;
      - al corregir una devuelta, cada renglón trae lo que tenía;
      - los tres comandos están en verde.

- [x] T12. Vista, lista, bandeja y compra. (RF-38, RF-71 a RF-75, RF-80)
      - En `vista-de-la-solicitud.tsx`: proveedor o «Por cotizar» por renglón, «Estuvo por cotizar» en los comprados, y «Proveedor sugerido» solo en las anteriores.
      - «N por cotizar» en la lista de la obra y en la bandeja.
      - En `pasos-de-gerencia.tsx`, el proveedor propuesto es el común de los renglones escogidos.
      Hecho cuando, en el panel, con la RQ de T9:
      - la lista y la bandeja de la Administradora dicen «1 por cotizar»;
      - al registrar la compra, la vista muestra su proveedor y la cifra desaparece;
      - al anularla, la cifra vuelve;
      - una SC anterior se ve como antes;
      - los tres comandos están en verde.

### Importar en el servidor

- [x] T13. Leer con IA y subir. (RF-1 a RF-7, RF-48 a RF-52)
      - `con-ia-obra.ts`, con el esquema zod y la comprobación de que coincide con el tipo.
      - `importar-obra.ts`, con `iniciarImportacionObra` y `correrLectura`: lugar y permiso, archivo, hoja, tope de filas, media `requisicion_obra` con sha256, fila `en_curso` y lectura por detrás que termina `lista` o `fallida`.
      Hecho cuando:
      - los tres comandos están en verde;
      - el compilador rechaza un campo de más en el esquema (se prueba y se quita).

- [x] T14. Detalle, descarte y archivo repetido. (RF-36, RF-44, RF-46, RF-47, RF-68 a RF-70)
      - `detalleDeImportacionObra`, que vence la lectura perdida y la propuesta de más de 24 h, devuelve `repetida` por sha256 en la misma obra y quita los valores si es el Almacenista.
      - `descartarImportacionObra`, que conserva el archivo.
      - `importacionPendienteDeLaObra`, para retomar.
      Hecho cuando:
      - los tres comandos están en verde;
      - en `neondb`, una fila con `vence_propuesta_en` pasado se lee como vencida y su `media` sigue ahí.

- [x] T15. Confirmar. (RF-5, RF-33 a RF-35, RF-37, RF-43, RF-64 a RF-67)
      - `crearRequisicion` acepta `{ importacion }`: escribe `importacion_id`, el evento `enviada` con el archivo, y la importación `confirmada`, todo en el mismo `batch`.
      - Si choca con el índice único, responde 409 con la RQ ya creada.
      - `confirmarImportacionObra` arma el pedido con los renglones no quitados.
      Hecho cuando:
      - los tres comandos están en verde;
      - el detalle de una RQ importada trae `importada` con su archivo.

- [x] T16. Las rutas. (RF-1, RF-2, RF-25, RF-33, RF-36, RF-66)
      - `requisiciones/importaciones+api.ts` con `POST` y `GET ?obraId=`.
      - `requisiciones/importaciones/[id]+api.ts` con `GET`, `POST` y `DELETE`.
      - Todas con `requerirPermiso('solicitudes', …)` y `lugarDeRequisiciones`.
      Hecho cuando, en `neondb` y con `npm run web` reiniciado:
      - subir `assets/Formato requisiciones pagos OCC.xlsx` a una obra da 202 y, al rato, el `GET` da `lista` con 14 renglones, la caja menor quitada, y tarda menos de 2 minutos;
      - en GeoLab da 422;
      - un PDF da 422;
      - confirmar dos veces a la vez da una RQ y un 409;
      - subir el mismo archivo otra vez trae `repetida` con la fecha y la RQ;
      - los tres comandos están en verde.

- [x] T17. El archivo en `/api/panel/media/[id]`. (RF-7, RF-41, RF-77, RF-83)
      - Rama `requisicion_obra`: confirmada, a quien alcanza la solicitud; sin confirmar, solo a quien la subió; nunca al Almacenista.
      Hecho cuando, en `neondb`:
      - el Residente descarga el archivo de la RQ de T16;
      - el Almacenista de la misma obra recibe 404 aunque la haya subido él;
      - alguien de otra obra recibe 404;
      - los tres comandos están en verde.

### Pantallas

- [x] T18. La ventana de importar: subir y esperar. (RF-1, RF-2, RF-4, RF-6, RF-23, RF-24, RF-48 a RF-50)
      - `importar-planilla-obra.tsx`, primera parte.
      - El botón «Importar planilla» en `pantalla-requisiciones.tsx`, solo en obras y para quien puede crear.
      - Esperar la lectura, retomarla al volver, y mostrar los errores con «volver a subir» o «crear a mano».
      Hecho cuando, en el panel:
      - el botón no sale en GeoLab ni en Elemental;
      - se sube la planilla, se sale de la pantalla, se vuelve, y la lectura sigue o ya está lista;
      - un archivo de 101 filas muestra el máximo;
      - los tres comandos están en verde.

- [x] T19. La vista previa: los renglones. (RF-25 a RF-29, RF-31, RF-44, RF-60 a RF-63)
      - Cada renglón con su fila de origen y sus marcas: fecha, para qué (propuesto y marcado), imputación con `campo-de-imputacion.tsx` y la explicación para «Fuera de lo planeado», material, proveedor o «por cotizar» y nota.
      - Quitar y volver a incluir, también la caja menor.
      - Sin valores para el Almacenista.
      Hecho cuando, en el panel, con la planilla real:
      - se ven los 14 renglones con su fila;
      - la caja menor viene quitada con su motivo y se puede volver a incluir;
      - el hotel y el lavado están marcados;
      - el Almacenista no ve ninguna cifra;
      - los tres comandos están en verde.

- [x] T20. La vista previa: confirmar. (RF-32 a RF-36, RF-46, RF-47, RF-64 a RF-69)
      - Urgencia y nota general.
      - El aviso de archivo repetido.
      - Confirmar, con el botón deshabilitado mientras tanto.
      - Las faltas junto a su renglón.
      - Descartar.
      - Lectura vencida, que pide volver a subir.
      - Al crear, ir a la RQ.
      Hecho cuando, en el panel:
      - confirmar con un renglón sin fecha deja la vista previa abierta con la falta en ese renglón;
      - completado, crea una RQ enviada al Director de Obra;
      - descartar no crea nada;
      - el mismo archivo otra vez muestra la fecha y la RQ anteriores;
      - los tres comandos están en verde.

- [x] T21. La RQ importada en su vista. (RF-41, RF-77, RF-83)
      - «Importada de <archivo>», con enlace para abrirlo, y sin enlace para el Almacenista.
      Hecho cuando, en el panel:
      - el Residente abre el Excel desde la RQ;
      - el Almacenista ve el nombre pero no el enlace;
      - los tres comandos están en verde.

- [x] T23. Los valores del Almacenista al confirmar. (RF-45, D10) — *agregada el 2026-12-07 a pedido de Diego: ninguna tarea cubría el RF-45. Va antes de la T22.*
      - Regla pura en `requisicion-obra-ia.ts`: los valores de la planilla para los renglones que se confirman, emparejados por su fila (`cita`) con la propuesta guardada; una fila que no está, o sin valor, queda sin valor.
      - La confirmación lleva la `cita` de cada renglón (opcional en el contrato). El servidor, si quien confirma no ve valores, toma los valores de la propuesta guardada y nunca del navegador, y `crearRequisicion` los guarda por renglón y su suma en la cabecera, aunque `imputarLaCompra` los deje en blanco para el Almacenista.
      - Quien ve valores sigue mandando los suyos, como hasta ahora.
      Hecho cuando:
      - `verificar` tiene la prueba de la regla (filas que casan, que no están, sin valor y quitadas);
      - en `neondb`, una importación del Almacenista confirmada crea la RQ con el valor estimado de cada renglón igual al de la planilla y la cabecera con su suma, y el Almacenista sigue sin ver ninguna cifra;
      - los tres comandos están en verde.

- [x] T24. El material perdido dice su renglón. (RF-65, RF-35) — *agregada el 2026-12-07 a pedido de Diego: la validación (T22) encontró que el 422 decía «Uno de los materiales…» sin el renglón.*
      - Regla pura `faltasDeMaterialesPerdidos` en `rules/compras.ts`: con el material de cada renglón y los que siguen vivos en el catálogo de la obra, una falta por renglón que perdió el suyo, con su número.
      - `faltasDeLosMateriales` (servidor, la usan crear y corregir) la usa en vez de la frase de conjunto. Cambia también el mensaje de la requisición a mano, que ahora dice el renglón.
      Hecho cuando:
      - `verificar` tiene la prueba de la regla (ninguno perdido, uno, dos, el mismo material en dos renglones, renglones sin material);
      - en `neondb`, confirmar con un material que ya no está da 422 con el número del renglón, y la vista previa lo dice por su fila;
      - los tres comandos están en verde.

### Validación

- [x] T22. Validación final: recorrido RF por RF de la spec, más la demo manual de los 8 pasos de «Criterios de finalización». (Todos)
      Además:
      - `npx expo export --platform web` y `grep` de `DATABASE_URL` y de la llave de la IA en `dist/client`, que deben salir vacíos; luego `rm -rf dist`.
      Hecho cuando:
      - `validacion.md` tiene cada RF con su comprobación y su resultado;
      - los tres comandos están en verde;
      - la spec queda marcada como Cumplida.

## Notas de ejecución

- **T1 (2026-12-04):**
  - La migración es `0053_loud_psylocke.sql`, con el `ADD VALUE 'requisicion_obra'` solo y al principio. Está aplicada en `neondb`: los 59 renglones que ya había quedaron con las tres columnas nuevas en nulo, y el enum quedó con el valor nuevo. **En `preoperaocc` todavía no**: se aplica al desplegar, con `scripts/migrar-produccion.ts`.
  - El valor nuevo del enum obligó a darle una rama en `/api/panel/media/[id]`. Por ahora responde 404 a todos, para no abrir nada antes de tiempo. La T17 la reemplaza por la regla real.
  - La columna `propuesta` de la tabla nueva quedó tipada como `unknown`. La T13 la convierte con el tipo de la regla, en vez de amarrar la base a un archivo que todavía no existe.
  - El `check` de la importación exige que una confirmada tenga `solicitud_id`. Por eso, en la T15, el `update` a `confirmada` tiene que ir en el mismo `batch` que la solicitud, y después de ella.
- **T2 (2026-12-04):**
  - La regla vive en `faltasPorCampo` con la opción `proveedorPorRenglon`. Da dos faltas distintas: «no dice proveedor ni está por cotizar» y «tiene proveedor y está por cotizar». La segunda impide lo que la base rechazaría con su `check`.
  - El caso de la 036 que compara el objeto entero de `faltasPorCampo` tuvo que agregar `proveedor: null` a lo que espera, porque el objeto tiene un campo más. Lo que comprueba no cambió.
  - Nadie pasa todavía la opción `proveedorPorRenglon`. La T9 la enciende al crear y la T10 al corregir. El formulario (`formulario-de-solicitud.tsx:201`) aún no mira `faltas.porRenglon[i].proveedor`: lo hace la T11.
- **T3 (2026-12-04):**
  - `estaPorCotizar`, `proveedorQueSeVe` y `porCotizarDeLaRequisicion` están en `rules/requisiciones.ts`, con los tipos `RenglonConProveedor` y `CompraQueCubre`.
  - «Estuvo por cotizar» no necesita función: es `renglon.porCotizar === true`, que nunca se borra.
  - Un renglón de antes con compra vigente muestra el proveedor de la compra, no el de la cabecera, porque es lo que se compró de verdad. La T10 y la T12 lo consumen.
- **T4 (2026-12-04):**
  - `requisicion-obra-ia.ts` nació con `esExcelParaImportarObra`, `NO_ES_EXCEL_OBRA`, `NO_ES_LA_PLANILLA`, `hojaDeLaRequisicion` (que devuelve la hoja, su índice y su fila de títulos), `filasConDatos`, `MAXIMO_DE_FILAS_DE_LA_PLANILLA` y `faltaDeTamanoDeLaPlanilla`.
  - De `requisicion-occ-ia.ts` se exportaron `comparable`, `limpio`, `esTituloOTotal`, `estaVacia` y `filaCitada`, con su lógica intacta. Los dos últimos aceptan ahora un `Pick` de la línea, para servir también a la de obra.
  - Una hoja oculta no se escoge, igual que `textoDelExcelParaImportar` solo manda las hojas a la vista.
  - Lo que sí es nuevo: una casilla `FALSO`, `false`, `VERDADERO` o `true` no cuenta como dato. El servidor de la T13 debe mandarle a la IA **solo** la hoja escogida, y comprobar los valores contra esa hoja.
- **T5 (2026-12-04):**
  - **Cambio frente al plan y a la línea «Hecho cuando»: las opciones para imputar no se le mandan a la IA.** La IA copia el código de COSTO DIRECTO y COSTO INDIRECTO tal cual, y la regla lo compara (T7). Con las opciones a la vista, la IA tendería a «corregir» un código para que coincida, y eso sería inventar (RF-22). Además ahorra los tokens de la lista. Es un cambio del CÓMO, no del comportamiento, y la prueba comprueba que el texto no habla de la planificación.
  - `LineaLeidaObra` trae `cita`, los cuatro textos, `costoDirecto`, `costoIndirecto`, `valor`, `valorConTexto`, `cantidad`, `unidad`, `materialId`, `paraQue`, `esPagoOServicio` y `esCajaMenor`. Lo vacío es `''`, `0` o `false`, sin nulos, como en OCC. No trae ni fecha de solicitud ni observaciones, y lo comprueba el compilador en la prueba.
  - En `textoParaLeerObra`, `materiales: null` significa «la obra no lleva Almacén», y `[]` significa «lleva Almacén pero aún no tiene materiales». Las dos dejan el `materialId` vacío.
- **T6 (2026-12-04):**
  - `RenglonPropuestoObra` ya tiene la forma completa, con `imputacion`, `codigos`, `coincidencias`, `materialId` y `paraQue`. Por ahora salen vacíos: los llena `completarConLaObra` en la T7, que recibe las opciones y los materiales de la obra.
  - Decisiones menores tomadas sobre la marcha:
    - Si las especificaciones repiten el concepto («Caja menor / Caja menor»), la descripción lo lleva una sola vez.
    - Una descripción de más de 300 caracteres se recorta y se marca.
    - Una cantidad con más de dos decimales no se toma: queda 1, marcada.
    - La unidad se pasa a minúscula.
  - Para el valor con texto (RF-55), solo en esa fila la celda se reduce a sus cifras antes de buscarla. Así «$350.000 aprox.» cuadra con 350000, y una placa como «TAY 076» no se toma por una cifra en las demás filas.
  - Las filas de la planilla real que usan las pruebas están en `FILAS_REALES_056` y `HOJA_REAL_056`. La T7 y la T16 las reutilizan.
- **T7 (2026-12-04):**
  - No hay una `completarConLaObra` aparte: la imputación, el material y el para qué se resuelven dentro de `propuestaDeLaLecturaObra`. Su contexto ahora **exige** `opciones` y `materiales`: `null` significa «no tiene planificación aprobada» o «no lleva Almacén». Las llamadas de las pruebas de la T6 pasan `null` en los dos.
  - Los códigos se comparan con `codigoComparable`, que quita tildes, mayúsculas y espacios pero **conserva los puntos**. Con `comparable`, «1.01» y «10.1» darían lo mismo, y hay una prueba que lo cubre.
  - Imputación:
    - Un código indirecto se busca por el nombre o la etiqueta de los rubros, de los renglones indirectos y de la mano de obra indirecta. Si no coincide ninguno, también se busca como número de ítem.
    - El mismo código en las dos columnas cuenta como uno solo.
    - Si no hay planificación aprobada, la propuesta trae `sinPlanificacion: true` y su aviso, y no se marca ninguna imputación. El servidor guarda «Sin planificación aprobada» (048, RF-8).
  - Los avisos por renglón dicen qué hacer: dos códigos distintos, un código que no existe o varias coincidencias.
- **T8 (2026-12-04):**
  - Los tres campos (`proveedor`, `porCotizar` y `nota`) viven en `proveedorDelRenglon`, en `panel/requisiciones.ts`, y los usan tanto crear (`renglonDeRequisicion`) como corregir (`solicitudPedida`). Sus valores por defecto son `''`, `false` y `''`.
  - `RequisicionEnLaLista.porCotizar` es opcional: las de pago no lo llevan.
  - En `SolicitudDetallada`, `proveedor`, `porCotizar`, `estuvoPorCotizar` y `nota` de cada renglón, y la cabecera `importada`, quedaron **opcionales** hasta que el servidor los llene. **La T10 debe volverlos obligatorios** al llenarlos en `solicitudDe`, para que la vista (T12) no tenga que adivinar.
  - En la regla (`RenglonPedido`), los tres campos dejaron de aceptar `null`, para coincidir con lo que entrega el contrato.
  - El contrato de confirmar la importación y los tipos de su detalle quedan para la T15 y la T16, que son quienes los usan.
- **T9 (2026-12-04):**
  - `crearRequisicion` pasa `proveedorPorRenglon: deObra` a la regla. `datosDeLaCompra` recibe `deObra` y `delAlmacenista`, y en las de obra deja vacío el proveedor sugerido de la cabecera.
  - `proveedorDelRenglonQueSeGuarda` está exportada para que la T10 (corregir) guarde igual.
  - Comprobado en `neondb` con un script del scratchpad (`t9.mts`) que llama a `crearRequisicion`, con la sesión de `admin`, en la obra PRUEBA-046 Requisiciones:
    - un renglón sin proveedor da **422** «El renglón 2 no dice proveedor ni está por cotizar.»;
    - con «por cotizar» y con proveedor se crea **RQ-0030**, con `proveedor_sugerido = ''`, el renglón 1 `por_cotizar = true` con nota y el renglón 2 `proveedor = 'Navitrans'`, recortado;
    - en GeoLab se crea **RQ-0031** sin proveedor por renglón (los dos nulos) y con su proveedor sugerido en la cabecera.
  - RQ-0030 y RQ-0031 quedan en `neondb` como datos de prueba, junto a los de la PRUEBA-046.
  - **Mientras no esté la T11, el formulario del panel no puede crear requisiciones de compra en una obra**: todavía no manda proveedor ni «por cotizar» por renglón y recibe el 422. Solo afecta a desarrollo y se arregla en la T11. No se despliega a medias.
- **T10 (2026-12-04):**
  - `proveedorDelRenglonQueSeGuarda` se movió de `requisiciones/servidor/requisiciones.ts` a la regla pura `rules/compras.ts`. Así crear y corregir la usan sin que los dos módulos del servidor se importen el uno al otro.
  - **Corregir:** `corregirSolicitud` pide `proveedorPorRenglon: deObra`, guarda los tres campos y deja vacía la cabecera en las de obra.
  - **Detalle:** `solicitudDe` llena `proveedor`, `porCotizar`, `estuvoPorCotizar` y `nota`, que ahora son **obligatorios** en `SolicitudDetallada`, e `importada`, que el Almacenista recibe sin `mediaId`.
  - **Lista y bandeja:** `filasDeRequisiciones` trae `porCotizar` de cada requisición de compra, con una consulta más (los renglones que cubre una compra vigente). La bandeja usa la misma función.
  - **Evento de la compra:** `registrar_compra` anota `porCotizar`, con el número de los renglones cubiertos que lo estaban.
  - Comprobado en `neondb` con los scripts del scratchpad `t10.mts`, `t10b.mts` y `t10c.mts`, sobre la RQ-0030:
    - la Administradora PRUEBA-046 devolvió; la Gerencia corrigió;
    - los renglones nuevos conservaron `por_cotizar`, la nota y el proveedor, los viejos quedaron reemplazados y la cabecera quedó en `''`;
    - la Administradora aprobó;
    - la compra del renglón 1 a «Lubricantes la 14» hizo que se viera ese proveedor, con `porCotizar` en false, `estuvoPorCotizar` en true y la lista en 0; el evento quedó con `porCotizar: [1]`;
    - al anular la compra, volvió a estar por cotizar y la lista a 1;
    - la RQ-0001 de antes muestra el proveedor de su compra vigente, «Ferretería La Ye (PRUEBA-046)».
  - La primera corrida falló por un error del script: `await ok(...).version` leía `.version` de la promesa y no del resultado. No era del código.
  - La regla «nadie decide la que pidió él mismo» (046) obliga a probar con dos personas. Queda la RQ-0030 aprobada, con una compra anulada, como dato de prueba.
- **T11 (2026-12-04):**
  - `formulario-de-solicitud.tsx`: en una RQ de compra de obra, cada renglón lleva «Proveedor» (obligatorio mientras no esté marcado «Por cotizar») y la casilla «Por cotizar». La «Nota del renglón» solo aparece si el renglón ya la traía (`conNota`). La cabecera ya no muestra «Proveedor sugerido» y envía `''`. Las faltas usan `proveedorPorRenglon: deObra`.
  - `vista-de-la-solicitud.tsx` le pasa al formulario de corrección el proveedor, «por cotizar» y la nota de cada renglón. Es el único cambio en ese archivo: lo demás de la vista es de la T12.
  - Comprobado en el panel de desarrollo, con sesión de Gerencia, en PRUEBA-046:
    - un renglón sin proveedor ni «Por cotizar» no deja enviar y dice «Diga el proveedor o marque «Por cotizar».» junto al renglón;
    - se creó la RQ-0032: renglón 1 por cotizar, renglón 2 con Navitrans, cabecera `''`, 420.000;
    - la Administradora PRUEBA-046 la devolvió por script; «Corregir» trajo el renglón 1 marcado y el 2 con Navitrans; al reenviarla, los renglones nuevos quedaron iguales;
    - el formulario de GeoLab sigue con «Proveedor sugerido» y valor en la cabecera.
  - Con esto el panel vuelve a crear RQ de compra de obra. El aviso de la T9 («no desplegar») sigue en pie por las tareas pendientes, no por el formulario.
  - Anotado para la T12: la vista de la RQ-0032 todavía muestra «Proveedor sugerido —» en la cabecera y no muestra el proveedor por renglón.
- **T12 (2026-12-04):**
  - **Regla nueva** `proveedorPropuestoParaLaCompra` en `rules/requisiciones.ts`: devuelve el proveedor común de los renglones escogidos y, si no hay uno común, el de la cabecera. Su caso en `verificar-reglas.ts` se escribió antes y falló como debía (1225 verificaciones).
  - **Detalle:** cada renglón trae `conProveedorPropio` (`por_cotizar` no nulo). La vista decide con él si la requisición es de la 056, porque no había otra forma de distinguir una de antes (RF-80).
  - **Pantalla de la requisición:**
    - con proveedor por renglón, la columna «Proveedor» dice «Por cotizar» como etiqueta, o el proveedor más «Estuvo por cotizar» debajo, y no aparece «Proveedor sugerido»;
    - las de antes conservan «Comprado a» y «Proveedor sugerido»;
    - la columna sigue midiendo 180, así que la tabla cabe igual.
  - **Lista y bandeja:** la etiqueta «N por cotizar» va en la columna de estado. Las dos usan la misma tabla.
  - **Registrar compra:** se propone el proveedor común de los renglones escogidos y cambia al cambiar la elección, hasta que alguien escribe uno.
  - Comprobado en el panel de desarrollo con la sesión de Gerencia:
    - la lista de PRUEBA-046 y la bandeja de Elemental dicen «1 por cotizar» en la RQ-0030 y la RQ-0032;
    - en la RQ-0030, con los dos renglones escogidos el proveedor queda vacío; con solo el 2, propone «Navitrans»;
    - la compra del renglón 1 a «Lubricantes la 14» dejó en la vista «Lubricantes la 14 · Estuvo por cotizar» y quitó la cifra de la bandeja;
    - al anular la compra («PRUEBA-056 T12»), el renglón volvió a «Por cotizar» y la cifra volvió;
    - la SC-0577 se ve como antes.
  - Hubo que reiniciar el servidor de desarrollo, porque cambió un módulo que usan las rutas `+api.ts`. Al detener el servidor desde Claude Code, el proceso de Node seguía vivo y hubo que cerrarlo aparte.
  - Fuera de la tarea, anotado: la vista no muestra la nota del renglón («Beneficiario: …»). Solo se ve al corregir, si el renglón la trae. Decidir en la T18–T21 o en la validación si debe verse.
- **T13 (2026-12-04):**
  - **`con-ia-obra.ts`:** esquema zod igual a `LecturaDeRequisicionObra`, con la comprobación `Iguales`, y `leerRequisicionObra` con esfuerzo `low`. Reutiliza los mensajes `FALLOS_DE_LA_REQUISICION_OCC`, que hablan de «la planilla» y sirven igual.
    - Prueba del compilador: un `fechaSolicitud` de más dio `TS2322: Type 'true' is not assignable to type 'false'` en la línea de `coincide`; se quitó.
  - **`importar-obra.ts`:**
    - `iniciarImportacionObra(sesion, lugar, archivo)`. Comprueba el permiso `solicitudes:escribir` con `alcanza`, que el lugar sea una obra (422 si no) y que esté activa (409).
    - La revisión del archivo es local, porque la de OCC no se exporta: extensión, vacío, 20 MB, ZIP, que abra, `hojaDeLaRequisicion` y el tope de 100 filas. Después `textoDelExcelParaImportar` recibe **solo esa hoja**.
    - Guarda en un `batch` el `media` con dueño `requisicion_obra` y su sha256, y la importación `en_curso`.
    - `correrLectura` arma el pedido con `obraParaLeer`: los materiales solo si la obra lleva Almacén, y las opciones solo si hay planificación. Termina `lista` (versión 2, vence a las 24 h) o `fallida`.
    - Exporta las dos vigencias para la T14.
  - Prueba en seco con `assets/Formato requisiciones pagos OCC.xlsx`, sin IA (script `t13.mts` del scratchpad): escoge REQUISICIONES (títulos en la fila 7), cuenta 14 filas con datos, no topa, y el texto solo cita «H1»; ITEMS D e ITEMS I no van.
  - La lectura con la IA de verdad y la comprobación de que no se filtran secretos al cliente quedan para la T15, cuando haya ruta. Hoy ningún archivo importa estos módulos.
- **T14 (2026-12-04):**
  - **Cambio a la regla de la T6:** `PropuestaDeRequisicionObra` tiene `avisosDeValor` aparte, con los cuatro avisos del valor: negativo, no está en la fila, centavos y texto en la celda. Así `propuestaSinValores` se los quita al Almacenista sin buscarlos por su texto (RF-44).
    - El caso de la T6 se ajustó: los centavos ya no salen en `avisos` sino en `avisosDeValor`.
    - Caso nuevo de la T14, escrito antes y visto fallar: 1226 verificaciones.
  - **Contrato:** `ImportacionObraDetalle` e `ImportacionRepetida` en `panel/requisiciones.ts`.
  - **`importar-obra.ts`:**
    - `detalleDeImportacionObra` da por perdida la lectura en curso que se pasó de tiempo. Una lista de más de un día se lee como `fallida` con «La lectura venció…», sin propuesta y sin escribir nada.
    - Al Almacenista le llega `propuestaSinValores`.
    - `repetida` lista las confirmadas de la misma obra con el mismo sha256, con su fecha y su RQ.
    - `importacionPendienteDeLaObra` devuelve la última en curso o lista sin vencer de quien pregunta, o `null`.
    - `descartarImportacionObra` deja la importación `descartada` por versión y no toca `media`.
    - `propuestaVencida` se exporta para la T15.
  - Comprobado en `neondb` con el script `t14.mts` del scratchpad, en PRUEBA-046:
    - una confirmada de prueba, apuntando a la RQ-0032 y con el mismo sha256, aparece como `repetida: [RQ-0032]`;
    - la importación de Gerencia no la ve el Almacenista (404);
    - la pendiente se encuentra;
    - la del Almacenista le llega con el valor en `null`, sin la marca y sin `avisosDeValor`;
    - con `vence_propuesta_en` pasado se lee vencida, deja de ser pendiente y su `media` sigue (1 fila);
    - descartar sirve una vez, la segunda da 409, y `media` sigue.
  - Quedan en `neondb`, como datos de prueba, tres importaciones «PRUEBA-056 T14.xlsx», con sus `media` sin archivo en R2: la confirmada apunta a la RQ-0032 y las otras dos están descartadas.
- **T15 (2026-12-04):**
  - **Contrato:** `confirmacionDeImportacionObra` en `panel/requisiciones.ts`, con versión, urgencia, nota y los renglones como quedaron, sin los quitados.
  - **`crearRequisicion`** recibe `opciones.importacion { id, version, nombreArchivo }`. Solo sirve para una de compra de obra; si no, 422. En el mismo `batch` van:
    - `importacion_id` en la solicitud;
    - el evento `enviada` con `importacionId` y `nombreArchivo`;
    - el `update` de la importación a `confirmada`, filtrado por estado `lista` y por versión;
    - una **guarda**: `select 1 / (count de la importación confirmada con esta solicitud)`. Si el `update` no tocó nada, divide por cero (22012) y Postgres revierte el lote entero, porque Neon por HTTP no da transacciones interactivas.
  - **`choqueAlConfirmar`** traduce el índice único `ux_solicitud_compra_importacion` en un 409 con la RQ que ya quedó, y el 22012 en un 409 «cambió». Para eso se exportó `codigoPostgres` de `servidor/respuestas.ts`.
  - **`confirmarImportacionObra(sesion, id, confirmacion)`**:
    - antes de crear, 404 si la importación no es de quien pregunta, 409 si ya está confirmada (con su RQ), si no está lista, si venció o si cambió la versión;
    - comprueba otra vez el permiso y el lugar de la obra, hoy y no al subir (RF-66);
    - llama a `crearRequisicion`, que valida todo lo demás.
  - Comprobado en `neondb` con el script `t15.mts` del scratchpad:
    - un renglón sin para qué da 422 «Diga para qué es el renglón 1.», no crea nada y la importación sigue `lista`;
    - bien confirmada, crea la RQ-0033 en el paso de la Administradora, con la importación `confirmada` en versión 3 y con su RQ. El detalle trae `importada` con el archivo y su `mediaId`, los dos renglones «por cotizar» con su nota, y el evento con el archivo;
    - confirmarla otra vez da 409 «Esta lectura ya creó la RQ-0033.»;
    - dos confirmaciones a la vez crean una sola RQ (la RQ-0035) y la otra recibe 409 con ella;
    - la guarda: con la importación descartada a mitad, 409 «cambió», ninguna RQ nueva.
  - **Anotado:** la confirmación que pierde gasta un número de la secuencia, así que la RQ-0034 no existe. Postgres no devuelve los números de una secuencia al revertir, y pasa igual con cualquier creación que falla a mitad. Si OCC necesita la numeración sin huecos, es otra spec.
  - Quedan en `neondb`, como datos de prueba, la RQ-0033 y la RQ-0035, y tres importaciones «PRUEBA-056 T15.xlsx».
  - La revisión de que no se filtran secretos al cliente sigue para la T16, que crea las rutas.
- **T16 (2026-12-04):**
  - **Rutas:**
    - `api/panel/requisiciones/importaciones+api.ts`: `POST ?obraId=` responde 202 con `importacionId`; `GET ?obraId=` devuelve la pendiente o `null`.
    - `api/panel/requisiciones/importaciones/[id]+api.ts`: `GET` (detalle), `POST` (confirmar, 201) y `DELETE` (descartar).
    - Todas con `requerirPermiso('solicitudes', 'escribir')`. Las de `?obraId=` pasan además por `lugarDeRequisiciones`; las de `[id]` miran el lugar dentro de `confirmarImportacionObra` (RF-66).
  - **Desviación del plan:** el archivo llega en el cuerpo, con su nombre en `X-Nombre-Archivo`, y **no en multipart**, igual que la importación de OCC y la del Almacén. La T18 lo manda así.
  - Comprobado con `npm run web` reiniciado y la sesión de Gerencia de Chrome, haciendo las peticiones desde la página. El Excel y un PDF falso se copiaron un momento a `public/` y se borraron al terminar.
    - En GeoLab da 422 «La planilla de requisición solo se importa en una obra.»; el PDF da 422 con el mensaje de qué se espera.
    - El Excel real da 202. **Primera lectura con la IA de verdad: `lista` en 31 s**, con 14 renglones, la caja menor (H1F20) quitada, el aviso de «Sin planificación aprobada» y el de centavos del renglón 13 en `avisosDeValor`. La muestra coincide con la planilla: proveedores, la nota del beneficiario y el para qué «Volqueta TAY 076».
    - Dos confirmaciones a la vez con los 13 renglones no quitados dan 201 RQ-0037 y 409 «Esta lectura ya creó la RQ-0037.».
    - El mismo archivo otra vez queda `lista` en 27 s con `repetida: [{ fecha, RQ-0037 }]`. El `GET ?obraId=` la encuentra como pendiente, el `DELETE` la descarta (200) y una inexistente da 404.
  - **Secretos:** `npx expo export --platform web`. `DATABASE_URL` no aparece en `dist/client`, y ningún valor `sk-ant-…` tampoco.
    - El texto `ANTHROPIC_API_KEY` sí aparece, pero es solo el nombre, dentro del mensaje «Falta ANTHROPIC_API_KEY: los correos esperan su redacción…» de la pantalla de Correo (spec 053), de antes de esta spec. Anotado para que alguien decida si ese mensaje debe nombrar la variable.
  - Quedan en `neondb`, como datos de prueba, la RQ-0037 (13 renglones) y dos importaciones de la planilla real, una confirmada y una descartada.
- **T17 (2026-12-04):**
  - **`planillaImportadaAlAlcance(sesion, importacionId)`** en `importar-obra.ts`. Devuelve el nombre del archivo, o `null`, y en ese caso la ruta responde 404:
    - al rol `almacenista`, siempre `null`, aunque la haya subido él (RF-83);
    - si está confirmada, sale a quien alcanza su solicitud, con `solicitudAlAlcance`, la misma regla del detalle (RF-77);
    - si no está confirmada, sale solo a quien la subió y mientras siga entrando a la obra.
  - En la rama `requisicion_obra` de `/api/panel/media/[id]`, el «cerrado a todos» que había puesto en la T3 se cambió por esta regla, y el archivo sale con su nombre.
  - **Comprobado en `neondb`** con el script `t17.mts` del scratchpad y personas armadas como sesiones reales: prueba046.residente, prueba047.residente, prueba046.almacenista, residente2 (de la PRUEBA-018) y Gerencia.
    - **RQ-0037 (de la T16):** al Residente le sale y el archivo está en R2 (36.962 bytes); a Gerencia también; al Almacenista de la misma obra, 404; al Residente de otra obra, 404.
    - **Sin confirmar:** al Almacenista, la que subió él da 404. La que subió un Residente sale a él, y da 404 al otro Residente de la obra y a Gerencia.
    - **Ruta real**, con `npm run web` reiniciado y la sesión de Gerencia en Chrome: `GET /api/panel/media/<media de la RQ-0037>` da 200, con 36.962 bytes, un zip (el .xlsx) y el nombre «Formato…» en la cabecera. Un id inexistente da 404.
  - **Anotado:** la cabecera sale `inline` y no `attachment`, como los demás archivos con nombre (lo decide `disposicionDelArchivo`). Un .xlsx el navegador lo descarga igual. Si en la T21 el enlace no descarga, se revisa ahí.
  - Quedan en `neondb` dos importaciones «PRUEBA-056 T17.xlsx», descartadas y sin archivo en R2.
- **T18 (2026-12-04):**
  - **`requisiciones/importar-planilla-obra.tsx`, primera parte:** escoger el .xlsx, esperar la lectura (pregunta cada 2,5 s) y mostrar el fallo con «Volver a subir» y «Crear a mano». Arranca en el estado de la importación que recibe en `inicial`, para retomarla. Cerrar una `lista` la descarta, como en OCC; una `en_curso` sigue.
  - Mientras falte la T19, el estado `lista` solo dice cuántos renglones quedaron para revisar.
  - **Cliente:** `api.requisiciones.importaciones` con `subir`, `pendiente`, `de`, `confirmar` y `descartar`, sobre las rutas de la T16.
  - **`pantalla-requisiciones.tsx`:**
    - el botón «Importar planilla» solo sale con `obraId` en el lugar y `sePuedePedir`, así que no sale en GeoLab, en OCC ni en la bandeja de Elemental;
    - al entrar, y al cerrar la ventana, busca la importación pendiente de quien pregunta. Si hay una, muestra «La IA sigue leyendo «…»» o ««…» ya está leída y espera su revisión», con el botón «Seguir con la planilla»;
    - «Crear a mano» abre el formulario de la requisición de compra.
  - **`verificar-reglas.ts`:** la prueba de la 050 (RF-57, T40) que lista los `setError(mensajeDe(…))` permitidos suma `importar-planilla-obra.tsx`, porque consultar la lectura es cargar, igual que en OCC.
  - **Comprobado en el panel**, con `npm run web` reiniciado y la sesión de Gerencia en Chrome. El selector de archivos se respondió desde la página con un archivo servido un momento desde `public/`, y luego se borró.
    - En GeoLab y en la bandeja de Elemental no está «Importar planilla»; en PRUEBA-046 sí.
    - Con 101 filas, el aviso dice «La planilla tiene 101 filas con datos; el máximo es 100. Pártala y súbala por partes.».
    - La planilla real muestra «Leyendo…». Al ir a Bitácoras y volver, aparece «La IA sigue leyendo…»; «Seguir con la planilla» retoma la espera, y queda lista con 13 renglones para revisar. Al salir y volver otra vez, aparece «ya está leída y espera su revisión».
    - Con la importación pasada a mano en la base a `en_curso` y luego a `fallida`, la ventana muestra el error con sus dos salidas: «Volver a subir» regresa a escoger el archivo, y «Crear a mano» abre «Nueva requisición de compra».
  - **Anotado:** la primera copia de 101 filas, guardada con openpyxl conservando los logos del formato, no la abre `libroConNombres` (`Cannot read properties of undefined (reading 'anchors')`), y la pantalla dice que no se pudo abrir como Excel. Es por cómo openpyxl reescribe los dibujos, no por un archivo de la obra; la copia sin imágenes sí se leyó. Si una planilla real llega a fallar así, se revisa en el lector compartido, que también usan OCC y el Almacén.
  - Quedan en `neondb` una importación de la planilla real, descartada al final, y la del archivo de 101 filas no se creó.
- **T19 (2026-12-04), primera parte:**
  - Escrita la vista previa en `importar-planilla-obra.tsx`. Cada renglón es una tarjeta con:
    - su fila de origen y las marcas «Revisar…»;
    - la etiqueta «Parece un pago o un servicio a una persona»;
    - material, qué se necesita, cantidad y unidad;
    - la fecha (obligatoria) y el para qué;
    - el valor, solo para quien ve valores;
    - el proveedor o «Por cotizar», y la nota;
    - la imputación, con `CampoDeImputacion` y la explicación de los códigos que no casaron.
  - Quitar deja el renglón apagado con «Volver a incluir». Los avisos de valor solo salen para quien ve valores.
  - `typecheck` y `lint` en verde. **`verificar` no se corrió después de este cambio.**
  - **Visto en el panel con Gerencia:** «14 filas leídas, 13 van a la requisición», los avisos de planificación y de centavos, y la fila 8 con sus marcas.
  - **Falta comprobar:** recorrer los 14 renglones; volver a incluir la caja menor; ver el hotel y el lavado marcados; y la vista del Almacenista, por la ruta real con una sesión de prueba suya.
  - **Ojo:** la fila 8 («Soldadura tanque de combustible») salió marcada como pago o servicio a una persona. Hay que revisar si la IA marca de más.
  - Queda en `neondb` una importación `lista` de Gerencia en PRUEBA-046.
- **T19, continuación (2026-12-07):**
  - `verificar` fallaba en la prueba de la 050 (RF-57, T40): la T19 sumó un segundo `setError(mensajeDe(…))` en `importar-planilla-obra.tsx`, el de traer las opciones para imputar al abrir. Es de carga, así que entra en la lista permitida (dos veces ese archivo). Con eso, 1226 verificaciones correctas; `typecheck` y `lint` en verde.
  - La importación del 4-dic ya había vencido (24 h). Se subió otra vez la planilla real (`assets/Formato requisiciones pagos OCC.xlsx`, copiada un momento a `public/`) con la sesión de Gerencia:
    - «14 filas leídas, 13 van a la requisición»: filas 8 a 21, cada una con su fila de origen y sus marcas;
    - la fila 20 «Caja menor» viene quitada con «La caja menor no es una compra.»; «Volver a incluir» la trae con «Revisar la cantidad, la unidad, el valor» y el valor 684829;
    - marcadas «Parece un pago o un servicio a una persona»: 8 (soldadura), 11 (hotel), 12 (lavado), 13 a 16 (sensores, luces, baterías). **No es de más:** son mano de obra, servicios según D13. El hotel y el lavado están marcados;
    - proveedor, «Por cotizar», nota («Beneficiario: Eduardo Parra») y «Sin planificación aprobada» a la vista.
  - **Almacenista, en el panel:** con una sesión de prueba de `prueba046.almacenista` (abierta con `abrirSesion` desde un script del scratchpad, en `127.0.0.1:8081` para no cerrar la de Gerencia), subió la misma planilla: 14 filas, la caja menor quitada, y **ninguna cifra**: ni el campo de valor, ni el aviso de centavos, ni un «$», ni un número de 4 cifras en los campos. Con la caja menor incluida tampoco, y su marca dice «Revisar la cantidad, la unidad», sin «el valor». La sesión se cerró con «Cerrar sesión».
  - Quedan en `neondb` dos importaciones nuevas de la planilla real en PRUEBA-046: la de Gerencia, `lista` (sirve para la T20 mientras no venza), y la del Almacenista, descartada al cerrar la ventana. La copia en `public/` se borró.
- **T20 (2026-12-07):**
  - **`importar-planilla-obra.tsx`:**
    - «Urgencia y nota» al pie, como al pedir a mano (RF-32), y el botón «Crear la requisición (N)», deshabilitado mientras confirma, igual que «Descartar» (RF-33, RF-67).
    - Antes de mandar, `faltasPorCampo` sobre los renglones incluidos, más la imputación como en el formulario a mano. Cada falta sale debajo de su campo, y un aviso abajo dice que hay renglones por completar; la vista previa no se cierra (RF-34, RF-35).
    - «el renglón N», de las reglas o del servidor, se dice por su fila de la planilla («Diga para cuándo se necesita la fila 8.»), con el artículo ajustado. Lo que solo sabe el servidor (RF-64, RF-65, RF-66) llega al aviso de abajo traducido igual.
    - Un 409 con `id` (la lectura ya creó su RQ) abre esa RQ. Cualquier otro 409 vuelve a pedir el detalle: una vencida llega como fallida, con «Volver a subir» (RF-47, RF-69).
    - El archivo repetido se avisa arriba con la fecha y la RQ de cada importación anterior (RF-46, RF-68).
  - **`pantalla-requisiciones.tsx`:** `alCrear` cierra la ventana, avisa y abre la RQ (`compra:<id>`).
  - **Comprobado en el panel** con la sesión de Gerencia y la planilla real:
    - crear sin fechas deja la vista previa abierta, con 22 faltas en sus tarjetas, de la fila 8 a la 21;
    - completadas las fechas y los «para qué», se crea la **RQ-0039**, urgente, con la nota general y 13 renglones, y la pantalla la abre;
    - el mismo archivo otra vez avisa «el 4 de dic de 2026, como RQ-0037; el 7 de dic de 2026, como RQ-0039»;
    - descartar cierra la ventana y la lista sigue en 15 registros, sin nada pendiente.
  - **Desviación aceptada por Diego:** la RQ-0039 quedó en el paso de la Administradora y no del Director de Obra, porque la pidió Gerencia. Es la regla de la 046 (`pasoInicial`), y la importación usa la misma `crearRequisicion` que crear a mano. El caso del Residente se mira en la demo de la T22.
  - **Anotado, fuera de la tarea:**
    - **RF-45 no lo cubre ninguna tarea.** Cuando el Almacenista confirma una planilla con valores, deben guardarse como valor estimado sin mostrárselos. Hoy el servidor se los quita del detalle (`propuestaSinValores`) y `confirmarImportacionObra` crea con lo que manda la vista previa, sin valores, así que la RQ queda sin ellos. Hace falta que el servidor los tome de la propuesta guardada al confirmar si quien confirma no ve valores. Decidirlo antes de la T22.
    - El aviso de centavos dice «Renglón 13» contado entre **todas** las filas leídas (es la fila 20, la caja menor), mientras las tarjetas dicen «Fila N». Viene del servidor (T13/T14); convendría que dijera la fila.
  - Quedan en `neondb` la RQ-0039 (13 renglones, PRUEBA-046) y una importación más de la planilla real, descartada. La copia en `public/` se borró.
- **T21 (2026-12-07):**
  - **`compras/vista-de-la-solicitud.tsx`:** en la cabecera, el dato «Importada de» con el nombre del archivo. Si hay `mediaId`, el nombre es un enlace subrayado que abre `/api/panel/media/<id>` en otra pestaña (RF-41, RF-77). Sin `mediaId`, que es lo que recibe el Almacenista, va solo el nombre (RF-83). Una RQ tecleada no lo muestra.
  - **Comprobado en el panel:**
    - **Gerencia**, en la RQ-0039: «Importada de / Formato requisiciones pagos OCC.xlsx» como enlace. Con `window.open` interceptado para no descargar, la dirección es de `/api/panel/media/` y responde 200, con 36.962 bytes que empiezan por «PK» (el .xlsx original).
    - **RQ-0022**, hecha a mano: sin «Importada de».
    - **Almacenista** (sesión de prueba en `127.0.0.1:8081`, cerrada al terminar): en la RQ-0039 ve el nombre del archivo, sin enlace y sin ninguna cifra.
  - **Desviación:** la tarea pide que el Residente abra el Excel. Se probó con Gerencia, porque la regla de quién abre el archivo es la de quien alcanza la solicitud (T17, probada allí con el Residente). La demo de la T22 lo repite con el Residente.
  - El servidor de desarrollo se cayó por falta de memoria (4 GB, «JavaScript heap out of memory») a los ~45 min. Se relanzó con `NODE_OPTIONS=--max-old-space-size=8192`. Es la falta de memoria ya anotada en la 045, sin relación con esta tarea.
- **T23 (2026-12-07), agregada a pedido de Diego para el RF-45:**
  - **Prueba primero:** `056/RF-45 (T23)` en `verificar-reglas.ts`. Empareja por fila en otro orden, deja sin valor una fila que no está, una sin fila y una sin valor, y trae el valor de la caja menor si se vuelve a incluir. Falló («no es una función») antes de escribir la regla; con ella, 1227 verificaciones correctas.
  - **Regla:** `valoresDeLaPlanilla(citas, propuesta)` en `requisicion-obra-ia.ts`.
  - **Contrato:** cada renglón de `confirmacionDeImportacionObra` gana `cita`, opcional. La vista previa la manda.
  - **Servidor:**
    - `confirmarImportacionObra`, si quien confirma no ve valores, saca los valores de la propuesta **guardada** por la `cita` y los pasa en `importacion.valoresDeLaPlanilla`. Lo que mande el navegador como valor no cuenta.
    - `crearRequisicion` los pone en los renglones después de `imputarLaCompra`, que para el Almacenista los deja en blanco (048, RF-12), y la cabecera queda con su suma.
    - Quien ve valores sigue igual.
  - **Comprobado en el panel**, con `npm run web` reiniciado. El servidor viejo había quedado vivo en el 8081 y se detuvo.
    - Con una sesión de prueba de `prueba046.almacenista` en `127.0.0.1:8081`, cerrada al terminar, se subió la planilla real, se llenaron fechas y «para qué» y se creó la **RQ-0040**, sin ver ninguna cifra.
    - Con Gerencia, la RQ-0040 tiene los 13 valores de la planilla, los mismos de la RQ-0039 (350.000 … 900.000), y la cabecera en $ 4.690.712. Quedó en el paso del Residente.
  - **Anotado:** el primer paso puede seguir corrigiendo esos valores como cualquier valor del Almacenista (048, RF-14); ahora llegan llenos en vez de vacíos.
  - Quedan en `neondb` la RQ-0040 (13 renglones, del Almacenista de PRUEBA-046) y su importación confirmada. La copia en `public/` se borró.
- **T22 (2026-12-07), validación, SIN MARCAR. Veredicto: no cumplida, por el RF-65:**
  - `verificar` (1227, con las 12 pruebas de la 056), `typecheck` y `lint` en verde.
  - **Demo del lado del servidor** en PRUEBA-043 Magdalena (planificación vigente, Almacén con 6 materiales), con el script `t22-demo.mts` del scratchpad y sesiones armadas desde la base: `prueba-044-res`, `prueba-044-do`, `prueba-044-dp` y `prueba046.administradora`.
    - **Lectura:** `lista` en 22 s, 14 filas, la caja menor quitada y 7 servicios marcados (8, 11 a 16).
    - **Rechazos al confirmar:**
      - «Fuera de lo planeado» sin porqué da 422 «Explique por qué el renglón 3…» (RF-62);
      - una imputación perdida da 422 «Lo que tenía el renglón 4 ya no está…» (RF-64);
      - **un material perdido da 422 «Uno de los materiales no está en el catálogo del Almacén de esta obra.», que no dice qué renglón (RF-65, ROJO)**;
      - el Residente sin la obra recibe 403 (RF-66), y la lectura sigue `lista`.
    - **Doble confirmación:** 201 **RQ-0041** y 409 «Esta lectura ya creó la RQ-0041.». La RQ queda en el paso del Director de Obra, con 13 renglones, 2 por cotizar e «importada».
    - **Cadena:** el Director de Obra y el Director de Proyectos aprueban. La bandeja y la lista dicen 2 por cotizar (RF-71, RF-72). La Administradora aprueba recortando el último renglón a 0 (RF-43, RF-39).
    - **Compra:** la que cubre los 2 por cotizar les pone «Cotizado PRUEBA-056 T22», con `porCotizar` en false y `estuvoPorCotizar` en true, y la lista queda en 0 (RF-73 a RF-75). Al anularla vuelven a «por cotizar» (RF-76). La compra y el recibo del renglón 3 dejan la RQ `recibida_en_parte` (RF-82).
    - **A mano:** un renglón sin proveedor da 422 «El renglón 1 no dice proveedor ni está por cotizar.» (RF-30).
  - **Lectura vencida en el panel** (`t22-vencida.mts`): una lectura `lista` de Gerencia, con la propuesta copiada, abierta con «Seguir con la planilla». Se hizo vencer en la base y se pulsó «Crear»: la ventana pasa a «La lectura venció… Vuelva a subir la planilla.», con «Volver a subir» y «Crear a mano» (RF-47, RF-69). El `media` sigue (RF-70).
  - **No visto en vivo:** la imputación propuesta por código y la elección de una parte de la planificación en la vista previa. La planilla real no trae códigos de costo, así que en PRUEBA-043 todos los renglones llegaron sin imputación. Lo cubre la prueba de la T7 (RF-17, RF-18, RF-57, RF-58).
  - **Para cerrar:** que el fallo del material diga el renglón. Viene de `faltasDeLosMateriales`, que es de la 046 y también usa la requisición a mano.
  - Quedan en `neondb`: la RQ-0041 (aprobada, con una compra anulada y otra recibida en parte), su importación, y la lectura «PRUEBA-056 T22 vencida.xlsx».
- **T24 (2026-12-07), hecha:**
  - Regla `faltasDeMaterialesPerdidos` en `rules/compras.ts`, con su prueba (056/RF-65, RF-35 (T24)). `faltasDeLosMateriales` la usa, así que la requisición a mano también dice ahora el renglón.
  - En el panel, en PRUEBA-043 (`t24.mts`): una lectura de Gerencia con «Alambre negro cal. 18» en la fila 9. Se dio de baja ese material con la ventana abierta y se pulsó «Crear»: el aviso dice «El material de la fila 9 ya no está en el catálogo del Almacén de esta obra.» y no se creó ninguna RQ.
  - Al terminar se devolvió el material, que no quedó de baja, y se descartó esa lectura.
  - Comandos: `verificar` 1228 en verde, `typecheck` y `lint` limpios.
- **T22 (2026-12-07), cerrada tras la T24:** el único rojo (RF-65) pasó a verde, y la spec queda **Cumplida**.
