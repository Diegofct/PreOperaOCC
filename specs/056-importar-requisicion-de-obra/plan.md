# Plan técnico — Spec 056

> Lee antes `docs/constitucion.md` y el `spec.md` de esta carpeta.
> Aquí va el CÓMO. Si algo de esto cambia el comportamiento acordado, no se resuelve
> en el plan: se vuelve a la spec.

## La idea en una línea

Se copia el camino de la importación de OCC (047), que se sube, se lee por detrás, se propone, se confirma o se descarta. La diferencia es que **al confirmar no se arma una línea de OCC**: se llama a `crearRequisicion` de la 046/048 con renglones de compra ya completados. Así, lo importado pasa por las mismas validaciones, la misma cadena y la misma imputación que lo tecleado (RF-34, RF-37, RF-43).

El renglón de compra gana dos datos, **proveedor** y **por cotizar**, y una nota. Lo que se ve después («ya tiene proveedor», «ya no está por cotizar») **no se escribe**: se deduce de la compra vigente que cubre el renglón. Por eso anular la compra lo devuelve todo solo (RF-74 a RF-76).

## Módulos y archivos

### Reglas puras (`src/shared/rules/`)

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `requisicion-obra-ia.ts` (nuevo) | Instrucciones para la IA y texto del pedido (obra, materiales vigentes, opciones para imputar con su código). `hojaDeLaRequisicion`: escoge la hoja por su fila de títulos («Beneficiario», «Concepto», «Valor») y no por su nombre. `filasConDatos` con el tope de 100. `propuestaDeLaLecturaObra`: descarta títulos, total y vacías; arma la descripción con el concepto y las especificaciones; cantidad y unidad por defecto marcadas; valor comprobado contra su fila, con redondeo, texto y negativo; proveedor o «por cotizar»; beneficiario distinto a la nota; imputación por código único, ambigua o con dos códigos; material solo si su id está entre los vigentes; para qué propuesto; marca de pago o servicio; caja menor quitada; nada de Autorizado ni fecha de solicitud. | RF-8 a RF-24, RF-48, RF-51, RF-52, RF-53 a RF-61 |
| `requisicion-occ-ia.ts` | Se **exportan**, sin cambiarlos, los ayudantes que la 056 reutiliza: `esTituloOTotal`, `estaVacia`, `filaCitada`, `limpio` y `comparable`. La regla de OCC no cambia (spec, «Fuera de alcance»). | — |
| `compras.ts` | `faltasPorCampo` gana la opción `proveedorPorRenglon`: cada renglón tiene un proveedor no vacío o está «por cotizar» (no las dos cosas). En una requisición de obra nueva, la cabecera no lleva proveedor sugerido. | RF-30, RF-42, RF-79 |
| `requisiciones.ts` | `estaPorCotizar(renglon, compraVigente)` y `proveedorQueSeVe(renglon, compraVigente, cabecera)`: dicen qué mostrar sin escribir nada. `porCotizarDeLaRequisicion` cuenta los pendientes. | RF-38, RF-71 a RF-76, RF-80 |
| `archivos-subidos.ts` | Sin cambios: se reutilizan `esZip` y `BYTES_MAXIMOS_PARA_IMPORTAR`. | RF-3, RF-4 |

### Servidor (`src/features/`)

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `requisiciones/servidor/con-ia-obra.ts` (nuevo) | Esquema zod de la lectura y `leerRequisicionObra` con `llamarConEsquema` (esfuerzo `low`, como OCC). Lleva la comprobación del compilador de que el esquema coincide con el tipo de la regla. | RF-6, RF-23 |
| `requisiciones/servidor/importar-obra.ts` (nuevo) | Copia de la estructura de `importar-occ.ts`: `iniciarImportacionObra` (permiso del lugar, archivo, tope de 100 filas, media, fila `en_curso`, lectura por detrás), `detalleDeImportacionObra` (vencimientos y aviso de archivo repetido), `confirmarImportacionObra` (llama a `crearRequisicion` con la importación) y `descartarImportacionObra`. | RF-1 a RF-7, RF-24, RF-36, RF-46 a RF-50, RF-66 a RF-70 |
| `requisiciones/servidor/requisiciones.ts` | `crearRequisicion` recibe como opción `importacion: { id, version, mediaId }`: escribe `importacion_id` en la solicitud y deja la importación `confirmada` **en el mismo `batch`**. Las de obra exigen proveedor o «por cotizar» por renglón y guardan `proveedor_sugerido = ''`. Graba `proveedor`, `por_cotizar` y `nota` en los renglones. La lista y la bandeja cuentan `porCotizar`. | RF-5, RF-30, RF-37, RF-42, RF-67, RF-71, RF-72, RF-79 |
| `compras/servidor/solicitudes.ts` | `corregirSolicitud` lleva `proveedor`, `por_cotizar` y `nota` a los renglones nuevos y los valida igual. `solicitudDe` devuelve por renglón el proveedor que se ve, si está por cotizar ahora, si lo estuvo y su nota, más la importación (nombre del archivo y `mediaId`, este último **nunca** al Almacenista). | RF-38, RF-41, RF-75, RF-77, RF-78, RF-80, RF-81, RF-83 |
| `compras/servidor/compras.ts` | Sin cambio de escritura: la compra ya guarda su proveedor y qué renglones cubre. Solo cambia el evento `registrar_compra`, que anota cuáles de los renglones cubiertos estaban por cotizar, para la historia. | RF-73 a RF-76 |
| `panel/requisiciones.ts` (contrato) | En `renglonDeRequisicion` entran `proveedor` (texto, por defecto `''`), `porCotizar` (booleano, por defecto `false`) y `nota` (texto, por defecto `''`). Se agregan el contrato de confirmar la importación (versión, urgencia, nota y renglones) y los tipos `ImportacionObraDetalle` y `RenglonPropuestoObra`. `RequisicionEnLaLista` gana `porCotizar: number`. | RF-29, RF-32, RF-71, RF-72 |
| `media` (guardia de `/api/panel/media/[id]`) | Nueva rama `requisicion_obra`. Si la importación está confirmada, el archivo sale a quien alcanza la solicitud. Si no, solo a quien la subió. **Nunca** sale al rol `almacenista`. | RF-7, RF-77, RF-83 |

### Rutas de la API (`src/app/api/panel/`)

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `requisiciones/importaciones+api.ts` (nuevo) | `POST ?obraId=` con el archivo en multipart: responde **202** con `importacionId`. | RF-1 a RF-4, RF-48 |
| `requisiciones/importaciones/[id]+api.ts` (nuevo) | `GET` devuelve el detalle. `POST` confirma y `DELETE` descarta. | RF-25, RF-33 a RF-36, RF-46, RF-47, RF-64 a RF-70 |

### Panel (`src/features/`)

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `requisiciones/importar-planilla-obra.tsx` (nuevo) | Ventana de subir, esperar y revisar, sobre el patrón de `occ/importar-planilla-occ.tsx`. Cada renglón muestra su fila de origen, sus marcas, la fecha, el para qué, la imputación (con `campo-de-imputacion.tsx`, y la explicación si es «Fuera de lo planeado»), el material, el proveedor o «por cotizar» y la nota. Se puede quitar y volver a incluir un renglón. Hay urgencia y nota general, y el aviso de archivo repetido. Al Almacenista no le muestra los valores. El botón «Crear requisición» se deshabilita mientras confirma. | RF-25 a RF-29, RF-31 a RF-33, RF-35, RF-44, RF-46, RF-60 a RF-63, RF-68 |
| `requisiciones/pantalla-requisiciones.tsx` | Botón «Importar planilla» **solo en una obra** y solo para quien puede crear. Al volver, retoma la importación en curso de quien pregunta. En la lista, la cifra «N por cotizar». | RF-1, RF-2, RF-72 |
| `compras/formulario-de-solicitud.tsx` | En una RQ de compra de obra: cada renglón pide proveedor o la casilla «Por cotizar», y la nota del renglón si la tiene; la cabecera pierde «Proveedor sugerido». GeoLab y las SC anteriores quedan como están. | RF-78, RF-79, RF-81 |
| `compras/vista-de-la-solicitud.tsx` | Proveedor o «Por cotizar» por renglón, con la marca de «estuvo por cotizar» en la historia. «Importada de <archivo>», con enlace salvo para el Almacenista. Las anteriores muestran «Proveedor sugerido» de cabecera. | RF-38, RF-41, RF-75, RF-77, RF-80 |
| `compras/pasos-de-gerencia.tsx` | Al registrar la compra, el proveedor propuesto es el de los renglones escogidos si todos dicen el mismo; si no, el de la cabecera, como hoy. | RF-73, RF-74 |
| Bandeja de la Administradora (`requisiciones/pantalla-requisiciones.tsx`, vista de bandeja) | La cifra «N por cotizar» por requisición. | RF-71 |

## Modelo de datos

- **Local** (`src/db/local/schema.ts`): **sin cambios**. La requisición no va al celular.
- **Servidor** (`src/db/servidor/esquema.ts`):
  - `solicitud_compra_renglones`, tres columnas nuevas:
    - `proveedor text null`
    - `por_cotizar boolean null`
    - `nota text null`
  - Un `check` para esas columnas: si `por_cotizar` es nulo, `proveedor` también lo es (renglón anterior, de GeoLab o de SC). Si `por_cotizar` es verdadero, `proveedor` es nulo. Si es falso, `proveedor` trae texto. Se deja escrito «uno y solo uno» como restricción de la base, y no solo como regla.
  - `solicitudes_compra.importacion_id text null`, referenciando a `requisicion_obra_importaciones.id`, con **índice único parcial** `where importacion_id is not null`. Es lo que impide crear dos RQ con una lectura (RF-67).
  - La tabla nueva `requisicion_obra_importaciones` es la misma forma que `requisicion_occ_importaciones`, con `obra_id` (no nulo) en lugar de `requisicion_id` y con `solicitud_id` nula hasta confirmar. Reutiliza el enum `estado_importacion_almacen` y se crea con índices `(creado_por, estado)` y `(obra_id, estado)`.
  - Se añade el valor `requisicion_obra` al enum `media_dueno_tipo`. El `sha256` que ya guarda `media` sirve para reconocer el archivo repetido (RF-46, RF-68), así que no hace falta una columna nueva.
- **Migraciones**: `npm run db:generate:servidor` debe dejar `drizzle/servidor/0053_*.sql`. Todo es aditivo y nulo: ninguna fila existente cambia, lo que cubre RF-80. Para producción: `npx tsx --env-file=.env scripts/migrar-produccion.ts` **antes** de encender la imagen nueva.
- **Compatibilidad**: sin impacto en los teléfonos. Un renglón de antes trae `por_cotizar` nulo, y la pantalla sabe por eso que es «de antes»: muestra el proveedor de la cabecera (RF-80).

## Algoritmo / reglas

**Subir** (`iniciarImportacionObra`):

1. El lugar es una obra activa y quien sube puede crear ahí (`lugarDeRequisiciones` + permiso `solicitudes:escribir`). GeoLab y Elemental responden 422 (RF-1, RF-2).
2. Se valida el archivo con el mismo `textoDeLaPlanilla` de OCC: extensión, que no esté vacío, el tope de 20 MB, que sea ZIP y que abra. Luego `hojaDeLaRequisicion`: si no hay hoja con esos títulos, 422 «no es la planilla de requisición». Se cuentan sus filas con datos: si son más de 100, 422 (RF-3, RF-4, RF-48, RF-51).
3. Solo esa hoja se pasa por `textoDelExcelParaImportar`, con las citas `H1F<n>`. Las hojas «ITEMS D» e «ITEMS I» no se mandan (RF-52).
4. Se guarda el archivo en el almacén con dueño `requisicion_obra`, con su sha256, y la importación `en_curso`, en un `batch`. Se responde 202 y la lectura sigue en el mismo proceso (RF-7).
5. La lectura (`correrLectura`) arma el pedido con el texto citado, los materiales vigentes del almacén de la obra (solo si la obra lleva Almacén) y las opciones para imputar, cada una con su llave y su código. Llama a la IA y pasa la respuesta por `propuestaDeLaLecturaObra`. Termina `lista`, con vencimiento a 24 h, o `fallida` con su motivo (RF-6, RF-23, RF-24, RF-49).

**`propuestaDeLaLecturaObra`**, por cada línea leída:

1. Se descartan las vacías, los títulos y el total con los ayudantes de OCC (RF-8).
2. La descripción es `concepto — especificaciones`, recortada a 300 caracteres. Si no cabe, se marca (RF-9).
3. Cantidad: la de la IA si es mayor que cero y tiene dos decimales a lo más; si no, 1 y marcada. Unidad: la de la IA; si viene vacía, «global» y marcada. Cada una por su lado (RF-10, RF-11, RF-53, RF-54).
4. Valor: se toma la cifra que la IA lee de la celda, y `valorConTexto` dice si la celda traía texto (RF-55). Se comprueba contra la fila citada con `estaEnLaFila`. Si es negativo, cero o no está en la fila, queda vacío y marcado. Si trae centavos, se redondea y se marca (RF-12, RF-13, RF-22, RF-56).
5. Proveedor: si no viene, «por cotizar» (RF-14, RF-15). Si el beneficiario no es igual al proveedor (`comparable`: sin mayúsculas, tildes ni espacios), la nota del renglón es «Beneficiario: …» (RF-16).
6. Imputación (RF-17, RF-18, RF-57, RF-58):
   - Se toman los códigos de costo directo e indirecto que trae la fila. Si son dos y distintos, queda vacía y muestra los dos códigos.
   - Un código **directo** se compara con `numero` de las opciones `item`.
   - Un código **indirecto** se compara con la `descripcion` y la `etiqueta` de las opciones `rubro`, `indirecto` y `mano_obra_indirecta`, porque la planificación no les da número (ver «Decisiones»).
   - Todo se compara con `comparable`. Si coincide una sola opción, la propone; si coinciden varias, queda vacía y muestra las etiquetas; si no coincide ninguna, queda vacía y muestra el código.
   - Si la obra no tiene planificación aprobada, propone «Sin planificación aprobada» (048, RF-8).
7. Material: solo si el `materialId` que devuelve la IA está entre los vigentes que se le mandaron. Si no, queda como texto libre (RF-19, RF-20).
8. Para qué: el que propone la IA queda marcado como propuesto; si no hay, vacío (RF-27, RF-28, RF-59). La fecha en que se necesita siempre queda vacía.
9. `esPagoOServicio` lo da la IA y solo se usa como marca (RF-60). `esCajaMenor` se da cuando la IA lo dice **o** cuando el concepto o las especificaciones contienen «caja menor» (`comparable`): esa línea va con `quitada: true` y su motivo (RF-61).
10. La fecha de solicitud y el «Autorizado» no se leen: el esquema de la IA ni siquiera los pide (RF-21).
11. Si no queda ninguna línea, `SIN_RENGLONES_EN_EL_ARCHIVO` (RF-24).

**Confirmar** (`confirmarImportacionObra`):

1. La importación es de quien pregunta, está `lista`, en la misma versión y sin vencer. Si no, 409 (RF-47, RF-69).
2. Se construye un `RequisicionDeCompraPedida` con los renglones no quitados y se llama a `crearRequisicion(sesion, lugar, pedido, { importacion })`. Ahí se vuelve a comprobar todo (RF-34, RF-64 a RF-66): que la obra siga activa, que quien confirma siga pudiendo crear (la guardia, en la ruta), las faltas de la 036 y la 046, la imputación contra las planificaciones vigentes **de hoy** (`imputarLaCompra`, 048 RF-55), los materiales vigentes (`faltasDeLosMateriales`) y el proveedor o «por cotizar».
3. Si algo falla, 422 con `faltas`. Cada falta nombra su renglón con el número que tiene en la vista previa, porque se arma en ese orden (RF-35).
4. Va un solo `batch`: la solicitud con su `importacion_id`, los renglones, los eventos (`enviada` con `{ importacionId, nombreArchivo }`, más los saltos) y el `update` de la importación a `confirmada` con `solicitud_id`. Si una segunda confirmación choca con el índice único de `importacion_id`, el `batch` entero se revierte y se responde 409 con la RQ ya creada (RF-67).

**Archivo repetido** (RF-46, RF-68): en `detalleDeImportacionObra` se buscan importaciones `confirmada` de la **misma obra** cuyo archivo tenga el mismo `sha256`, con su `confirmada_en` y el código RQ de su solicitud.

**Por cotizar** (RF-74 a RF-76): un renglón está por cotizar ahora si `por_cotizar` es verdadero y ninguna compra vigente lo cubre. El proveedor que se ve es el de la compra vigente que lo cubre; si no hay, el del renglón; si el renglón es de antes, el de la cabecera.

## Decisiones técnicas

- **El proveedor y lo «por cotizar» que se ven se deducen de la compra vigente; no se escriben en el renglón al comprar.** Se descartó copiar el proveedor de la compra al renglón y apagar `por_cotizar` al registrar, porque al anular habría que deshacerlo (RF-76) y se perdería lo que el renglón decía antes (principio 4: nada se sobrescribe). La compra ya guarda su proveedor y qué renglones cubre, así que deducir sale gratis.
- **Confirmar crea la RQ con `crearRequisicion`, no con una copia propia.** Se descartó un insertador propio, como el de OCC, porque la spec exige que lo importado se valide, se impute y se encadene igual que lo tecleado (RF-34, RF-43). Dos caminos acabarían diferenciándose.
- **Contra la doble confirmación, índice único en `solicitudes_compra.importacion_id` dentro del mismo `batch`.** Se descartó el orden de OCC (tomar la versión de la importación y luego insertar), porque son dos viajes sin transacción: si el proceso muere entre los dos, la importación queda `confirmada` sin requisición, y el reintento ya no puede. Con el índice, el `batch` de Neon es atómico y el segundo falla entero.
- **Una tabla de importaciones nueva para la obra, no reutilizar `requisicion_occ_importaciones`.** Esa tabla apunta a `requisiciones_occ` con su llave foránea y su propuesta tipada de OCC. Generalizarla obligaría a volver nulas y polimórficas sus columnas y a tocar la 047, que está fuera de alcance.
- **Dueño de media `requisicion_obra`, no `requisicion_occ`.** La guardia de `/api/panel/media/[id]` decide por el tipo de dueño, y las reglas son otras: el alcance de una obra y la restricción del Almacenista. Si se mezclaran, un error en una rama abriría la otra.
- **La hoja se escoge por su fila de títulos, no por el nombre «REQUISICIONES».** Las planillas se copian y se renombran semana a semana (047, D7). Se descartó «la primera hoja», porque un libro reordenado haría leer «ITEMS D».
- **Un código indirecto se compara con la descripción del renglón indirecto, rubro o mano de obra indirecta.** La planificación no numera esos renglones (`numero: ''`), y la hoja «ITEMS I» de la plantilla está vacía. Se descartó inventarles un código o pedir uno nuevo a la planificación: eso es un cambio a la 043/048. Si OCC empieza a escribir otra cosa en esa columna, el renglón queda sin imputar y muestra el código (RF-18): falla hacia lo seguro.
- **La caja menor se reconoce por la IA o por el texto «caja menor».** Se descartó confiar solo en la IA: es la única regla de la spec que quita algo por defecto, y debe ser reproducible en `verificar-reglas.ts`.
- **La nota del renglón es una columna, no texto añadido al «para qué».** Se descartó añadirla al «para qué», porque mezclaría lo que dijo la IA con lo que escribe la persona, y la corrección (RF-81) no podría separarlos.
- **El Almacenista no recibe el `mediaId` del archivo y la guardia de media lo rechaza por rol.** Se descartó esconder solo el enlace en la pantalla: el archivo trae valores (046, RF-52) y el id se podría pedir a mano.

## Impacto en la sincronización

Sin impacto en la sincronización. Ni el pull ni el outbox cambian, y el celular no lleva requisiciones.

## Contrato de API

Todas las rutas abren con `requerirPermiso(peticion, 'solicitudes', …)`, que incluye `requerirSesion`. El alcance por obra sale de `lugarDeRequisiciones` (`alcance.ts`). Sin transacciones interactivas: cada escritura es un `batch`, y lo concurrente va en la condición del `update` o en el índice único.

| Método y ruta | Petición | Respuesta |
| --- | --- | --- |
| `POST /api/panel/requisiciones/importaciones?obraId=` | multipart con `archivo` | **202** `{ importacionId }`. **403** sin permiso o lugar ajeno. **404** obra que no se alcanza. **409** obra inactiva. **413** más de 20 MB. **422** no es Excel, no abre, no es la planilla, más de 100 filas, GeoLab o empresa. |
| `GET /api/panel/requisiciones/importaciones?obraId=` | — | **200** la importación `en_curso` o `lista` de quien pregunta en esa obra, o `null` (para retomarla al volver). |
| `GET /api/panel/requisiciones/importaciones/[id]` | — | **200** `ImportacionObraDetalle`: estado, error, propuesta (sin valores si es del Almacenista), versión, `repetida: { fecha, codigo }[]`. **404** si no es de quien pregunta. |
| `POST /api/panel/requisiciones/importaciones/[id]` | `{ version, urgente, nota, renglones: RenglonDeRequisicion[] }` | **201** `RequisicionCreada`. **409** ya confirmada, descartada, vencida o cambiada, o doble confirmación (con el código de la RQ que ya existe). **422** `{ error, faltas[] }`. **403** si se perdió el permiso. |
| `DELETE /api/panel/requisiciones/importaciones/[id]` | — | **200** `{ id }`. **409** ya confirmada o descartada. |
| `POST /api/panel/requisiciones?obraId=` (existente) | Los renglones ganan `proveedor`, `porCotizar` y `nota`. | Igual. **422** nuevo: «El renglón n no dice proveedor ni está por cotizar». |
| `PATCH /api/panel/solicitudes-compra/[id]` (corregir, existente) | Igual que crear. | Igual. |
| `GET /api/panel/solicitudes-compra/[id]` (existente) | — | Cada renglón gana `proveedor`, `porCotizar`, `estuvoPorCotizar` y `nota`. La solicitud gana `importada: { nombreArchivo, mediaId \| null }`, con `mediaId` nulo para el Almacenista. |
| `GET /api/panel/media/[id]` (existente) | — | Rama `requisicion_obra`. **404** al Almacenista y a quien no alcanza la solicitud. Una importación sin confirmar solo sale a quien la subió. |

## Estrategia de verificación

- **`scripts/verificar-reglas.ts`** (`propuestaDeLaLecturaObra` y `faltasPorCampo`). Con la lectura de las 14 filas de la plantilla real, armada a mano como si fuera la de la IA:
  - Fila de títulos, total y filas con `FALSO` fuera; quedan 14 (RF-8).
  - «Caja menor» propuesta quitada, con su motivo (RF-61).
  - Hotel y lavado marcados como pago o servicio cuando la IA lo dice (RF-60).
  - `684829.21` → `684829`, marcado (RF-13). `-5000` → vacío y marcado (RF-56). Un valor con texto, marcado (RF-55). Un valor que no está en la fila → vacío (RF-22).
  - Sin cantidad → 1 marcada. Sin unidad → «global» marcada, cada una por separado (RF-11, RF-54).
  - Sin proveedor → por cotizar (RF-15). Beneficiario «Johan David Cristiano» con proveedor «Lubricantes…» → nota; «Jaime Arbelaez Correa» con «jaime arbeláez  correa» → sin nota (RF-16).
  - Imputación:
    - el código `1.01`, con una sola opción `item` → propuesta (RF-17);
    - un código que no existe → vacía, con el código (RF-18);
    - un número repetido en dos frentes → vacía, con las dos etiquetas (RF-57);
    - código directo e indirecto distintos → vacía, con los dos códigos (RF-58);
    - un código indirecto igual a la descripción de un renglón indirecto → propuesta.
  - Un `materialId` que no está entre los vigentes → texto libre (RF-19, RF-20).
  - `hojaDeLaRequisicion` escoge REQUISICIONES aunque vaya de segunda, y no toma ITEMS D (RF-51, RF-52). 101 filas con datos → rechazo (RF-48). Ninguna línea → error (RF-24).
  - `faltasPorCampo` con `proveedorPorRenglon`: un renglón sin proveedor ni por cotizar → falta; con las dos cosas → falta; GeoLab sin la opción → no la pide (RF-30).
  - `estaPorCotizar`: por cotizar sin compra → sí; con compra vigente → no; con compra anulada → sí (RF-75, RF-76).
- **Demo manual**: la de la spec, con los 8 pasos, en desarrollo (`neondb`, `npm run web`, reiniciando tras tocar `+api.ts`), con `assets/Formato requisiciones pagos OCC.xlsx` en una obra con planificación aprobada y Almacén. Además:
  - el tiempo de lectura de las 14 filas, que debe estar por debajo de 2 minutos;
  - una importación en GeoLab que no ofrezca el botón;
  - pedir el `mediaId` a mano con la sesión del Almacenista (404);
  - una RQ anterior que siga mostrando su «Proveedor sugerido».
- **Comprobaciones extra**: `npx expo export --platform web`, más `grep` de `DATABASE_URL` y de la llave de la IA en `dist/client`, porque la lectura llama a la IA desde el servidor. No hay rutas nuevas del operador.

## Riesgos

- **La IA lee mal la planilla**: celdas corridas, el concepto en especificaciones, el valor en otra columna. Se detecta con la cita de la fila en la vista previa y con la comprobación del valor contra su fila. Nada entra sin confirmar. No hay nada que revertir.
- **El enum de `media_dueno_tipo` en la migración**: `ALTER TYPE … ADD VALUE` no se puede usar dentro de la misma transacción en que se agrega. Se detecta si la migración falla en `neondb`. Se evita con la sentencia sola, al principio del archivo, como en la 052 y la 053.
- **El formulario a mano deja de pedir el proveedor sugerido** y alguien echa de menos la cabecera. Se detecta en la demo con el Residente. Se revierte quitando la opción `proveedorPorRenglon`; las columnas nulas no estorban.
- **Un código indirecto nunca coincide**, por el formato de OCC. Se detecta en la demo con un código indirecto real. Sin daño: el renglón queda sin imputar y se escoge a mano (RF-18). Si pasa siempre, es un `/sdd:cambio`, no un parche.
- **El proceso muere a mitad de la lectura**: la importación queda `en_curso`. La cubre `venceLecturaEn`, como en OCC.
- **Un despliegue sin migrar**: en producción, «Algo falló» en Requisiciones. Se detecta con la comprobación de AGENTS.md: iniciar sesión y abrir una obra. Se previene migrando `preoperaocc` con `scripts/migrar-produccion.ts` antes de `up -d`.
