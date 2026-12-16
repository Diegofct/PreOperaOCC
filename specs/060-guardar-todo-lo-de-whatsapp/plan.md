# Plan técnico — Spec 060

> Lee antes `docs/constitucion.md` y el `spec.md` de esta carpeta.
> Aquí va el CÓMO. Si algo de esto cambia el comportamiento acordado, no se resuelve
> en el plan: se vuelve a la spec.

## Idea general

Lo que hoy se aparta **ya está guardado completo**: `whatsapp_excepciones` tiene la sección, el renglón, el motivo, los
datos y el mensaje, y del mensaje salen la obra o la empresa y el día. Lo que falta es que la bitácora, los reportes y el
asistente lo lean.

Por eso los renglones sin confirmar **no se meten en las secciones de la bitácora**. Se quedan en su tabla, con una marca
que dice «esto es de la bitácora», y se muestran dentro de su sección al leerla. Así, todo lo que hoy suma
`maquinaria`, `personal`, `actividades` o `trabajos` (horómetros, mantenimientos, avance, inventario, Control Cantera)
sigue viendo solo lo confirmado **sin tocar una línea** (RF-23 a RF-27).

Un renglón sin confirmar pasa a confirmado por el camino que ya existe, «completar un renglón» (024/RF-61, 038/RF-11).

Conteo en producción, solo lectura, del 2026-12-15: 557 pendientes sin Berrio.

| Grupo | Día con bitácora abierta | Cerrada | Sin bitácora |
| --- | --- | --- | --- |
| OCC | 310 | 0 | 1 |
| Magdalena | 165 | 10 | 0 |
| Cartagena | 71 | 0 | 0 |

## Módulos y archivos

### Etapa 1 — OCC

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `src/shared/rules/por-confirmar.ts` (nuevo) | Las reglas puras: los estados y sus nombres, `claseDeLaFalta`, `posibleRepetido`, `totales` (confirmado y reportado), `conteoPorClase`, `esDelAnexo` y `nombreRecordable`. Sin I/O. | RF-4, RF-6, RF-9, RF-16 a RF-22, RF-29 a RF-33, RF-41, RF-49, RF-68 |
| `src/shared/rules/bitacora-occ.ts` | `leerMensajeDeEmpresa` pone `clase` y `candidatos` en cada apartado, y acepta un `vehiculoId` ya elegido **sin perder lo escrito**. `diaDeEmpresa` trata la fecha posterior a la del envío, salvo en la lista. `resumenDeOcc`: el resumen de un periodo. | RF-5 a RF-7, RF-28 a RF-33, RF-46, RF-63 |
| `src/features/whatsapp/servidor/apartados.ts` | `apartar` recibe si el renglón va a la bitácora y su clase. Un renglón ya identificado o decidido no vuelve atrás al reprocesar. | RF-1, RF-13, RF-14 |
| `src/features/whatsapp/servidor/por-confirmar.ts` (nuevo) | Lee los renglones de un dueño (obra o empresa) y un rango de días, y los separa en «de la bitácora» y «anexo». También `fijarAlCerrar`, `reevaluar` (RF-39, RF-44) y `traerElAnexo` (RF-66). | RF-1 a RF-5, RF-39, RF-44, RF-51 a RF-55, RF-66 |
| `src/features/whatsapp/servidor/empresa.ts` | Mira si el día está cerrado **antes** de escribir mantenimientos (hoy los escribe primero). Abre el día aunque todo venga sin confirmar. Lo tardío va al anexo con lo leído del mensaje. `completarRenglonDeEmpresa` conserva el texto original y deja lo identificado aunque aún falte algo. | RF-1, RF-7, RF-24, RF-42, RF-43, RF-46, RF-52, RF-56, RF-63, RF-67 |
| `src/features/whatsapp/servidor/excepciones.ts` | La lista de «No se pudo guardar» solo trae lo que no es de la bitácora. Guardar, descartar y decidir un repetido se rechazan si el día está cerrado. Al identificar, recuerda el nombre si se puede. | RF-19 a RF-22, RF-37 a RF-43, RF-45 a RF-48, RF-51, RF-65 |
| `src/app/api/panel/whatsapp/excepciones/[id]/repetido+api.ts` (nuevo) | Decir si un posible repetido lo es o no. | RF-19 a RF-22 |
| `src/app/api/panel/vehiculos+api.ts`, `vehiculos/[id]+api.ts` | Al crear un equipo o cambiar sus nombres, placa, marca, modelo o tipo, llaman a `reevaluar`. | RF-39, RF-44 |
| `src/features/empresas/servidor/bitacora-occ.ts` | `verDia` y `listarDias` traen lo sin confirmar y el anexo. `cerrarDia` comprueba el aviso y fija lo sin confirmar; `anularDia` también lo fija. | RF-1 a RF-5, RF-49 a RF-54 |
| `src/features/empresas/bitacora-occ-dia.tsx`, `pantalla-bitacora-occ.tsx` | Los renglones con su marca dentro de cada sección, un bloque para las lecturas sin equipo, el aviso al cerrar y el anexo aparte. | RF-2 a RF-5, RF-17, RF-49, RF-52 a RF-54 |
| `src/features/panel/whatsapp/renglon-por-confirmar.tsx` (nuevo) | El renglón con su texto, su marca y sus acciones: identificar, completar, no es repetido, sí es repetido, descartar. Reutiliza `completar-de-empresa.tsx`. | RF-2 a RF-5, RF-17, RF-19, RF-21, RF-37, RF-47, RF-48 |
| `src/features/reportes/servidor/occ.ts` (nuevo), `src/app/api/panel/empresas/[id]/resumen+api.ts` (nuevo) | El resumen de la Bitácora de OCC de un periodo, con `resumenDeOcc`. | RF-29 a RF-33, RF-35, RF-55 |
| `src/features/reportes/pantalla-reportes.tsx`, `exportar.ts`, `src/shared/rules/empresas.ts` | En OCC, una pestaña «Bitácora de OCC» que no pide obra, con su impresión y su Excel. | RF-29 a RF-35 |
| `src/features/asistente/servidor/herramientas.ts` | `bitacora_de_empresa` acepta un periodo para OCC (hoy solo un día) y usa la misma función que Reportes. Las listas y los totales separan lo confirmado. | RF-28 a RF-33, RF-35, RF-36, RF-55 |
| `src/features/asistente/servidor/archivos/generar.ts` | Si una consulta usada en el archivo trae renglones sin confirmar, agrega su tabla aunque la IA no la pida. | RF-34 |
| `src/features/asistente/servidor/conversacion.ts` | Las instrucciones: dar siempre los dos totales y lo que quedó fuera. «Sin registrar» queda solo para lo que sigue en «No se pudo guardar». | RF-28 a RF-32 |
| `src/features/panel/contratos.ts`, `cliente-api.ts` | Las formas nuevas. | — |
| `scripts/recuperar-por-confirmar.ts` (nuevo) | La recuperación, con conteo previo. `--etapa=occ` u `--etapa=obras`. | RF-58 a RF-62 |

### Etapa 2 — Obras

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `src/shared/rules/whatsapp.ts` | `faltasDelReporte` pone `clase` en cada falta. Una máquina de otra obra es falta **de su renglón**: hoy rechaza el mensaje entero (7 casos). | RF-4 a RF-9 |
| `src/shared/rules/whatsapp-automatico.ts` | `separarRenglones` lleva la clase. Una sección que falla entera (el clima que se cruza) se aparta renglón por renglón. | RF-1, RF-9 |
| `src/features/whatsapp/servidor/automatico.ts` | Viajes y almacén incompletos, y los de una obra sin el módulo, van a la bitácora sin confirmar. Los completos siguen entrando a su módulo aunque el día esté cerrado. Con el día cerrado no se escriben mantenimientos. | RF-10, RF-11, RF-18, RF-26, RF-27, RF-56, RF-57, RF-64, RF-69 |
| `src/features/whatsapp/servidor/dias.ts` | Lo tardío va al anexo con su reporte. La fecha futura se guarda en el día del envío. Un día solo con renglones sin confirmar abre su bitácora. | RF-52, RF-63, RF-67 |
| `src/features/whatsapp/servidor/aprobacion.ts`, `src/app/api/panel/partes+api.ts` | Al abrir una bitácora nueva de un día con anexo, `traerElAnexo`. | RF-66 |
| `src/app/api/panel/partes/[id]+api.ts`, `cerrar+api.ts`, `anular+api.ts` | Lo mismo que en OCC: mostrar, avisar, fijar. | RF-49 a RF-54 |
| `src/shared/rules/parte.ts` | `bloqueosDelCierre` recibe cuántos renglones sin confirmar tiene cada sección y la cuenta como llena, igual que hoy con los ensayos del módulo. | RF-50 |
| `src/features/panel/pantalla-partes.tsx` y las secciones de la bitácora | El mismo `renglon-por-confirmar.tsx`, el bloque de almacén por completar y el anexo. | RF-2 a RF-5, RF-10, RF-11, RF-49 a RF-54 |
| `src/features/reportes/servidor/reportes.ts`, `exportar.ts`, pestañas | Cada pestaña agrega `sinConfirmar` y los dos totales. Lo que hoy calcula no cambia: es el total confirmado. | RF-28 a RF-35 |
| `src/features/empresas/servidor/maquinaria.ts`, `laboratorio.ts` | «En las obras» de OCC y la Bitácora de Geolab muestran también lo sin confirmar. | RF-28, RF-36 |
| `src/features/asistente/servidor/herramientas.ts` | `reporte` y `bitacora_del_dia` traen lo sin confirmar. `mensajes_de_whatsapp` deja de repetirlo como «sin registrar». | RF-28 a RF-33, RF-55 |

Sin cambios de código, pero con su comprobación: no se registran equipos nuevos por un renglón sin identificar (RF-12), y
las conversaciones siguen sin armar renglones (RF-15).

## Modelo de datos

- **Local** (`src/db/local/schema.ts`): sin cambios.
- **Servidor** (`src/db/servidor/esquema.ts`), una sola migración para las dos etapas:

  | Tabla | Columna | Para qué |
  | --- | --- | --- |
  | `whatsapp_excepciones` | `en_bitacora boolean not null default false` | El renglón es de la bitácora de su día. En `false` sigue en «No se pudo guardar» (RF-14, RF-59, RF-60). |
  | `whatsapp_excepciones` | `clase text` con `check` | `sin_identificar`, `por_completar`, `por_revisar` o `posible_repetido`. Nula en lo viejo. |
  | `whatsapp_excepciones` | `repetido boolean` | Nula: nadie lo ha decidido. `true`: sí es repetido. `false`: no lo es (RF-19 a RF-22). |
  | `bitacoras_empresa`, `partes_de_obra` | `sin_confirmar jsonb` | Lo que había sin confirmar al cerrar o anular. Nula mientras está abierta. |

- **Migraciones**: `npm run db:generate:servidor`; debe aparecer `drizzle/servidor/0056_*.sql`, solo con columnas nuevas.
- **Compatibilidad**: los teléfonos no se enteran. La imagen anterior funciona con las columnas nuevas, así que se puede
  volver atrás sin deshacer la migración.

## Algoritmo / reglas

### 1 · Qué clase lleva un renglón (RF-4 a RF-9)

1. Cada falta sale de la regla con su clase, en el mismo sitio donde se escribe el motivo. No se deduce del texto.
2. Con varias faltas gana la más grave: `por_revisar` > `posible_repetido` > `sin_identificar` > `por_completar`.
   Una cifra imposible no se suma aunque tampoco se sepa de qué equipo es.
3. Una placa parecida (038/RF-12a) ya está en la bitácora: se queda donde está y `totales` la cuenta como sin identificar.

### 2 · El posible repetido (RF-16, RF-17, RF-68)

Se calcula al leer, porque depende de lo que llegue después ese día:

1. solo en el estado de los equipos (etapa 1) y en maquinaria (etapa 2), nunca en trabajos (D12);
2. si alguno de los `candidatos` del renglón ya tiene renglón confirmado en esa sección ese día, es posible repetido, y
   se nombra cuál;
3. si alguien ya lo decidió, manda su decisión.

Un equipo que no está registrado no tiene candidatos, así que nunca se marca por esto.

### 3 · Los dos totales (RF-29 a RF-33)

`totales(confirmados, sinConfirmar)`: el confirmado es el de hoy; el reportado le suma lo `sin_identificar`, lo
`por_completar` y lo del anexo que tenga cantidad legible. Devuelve además cuántos quedaron fuera por revisar, por
repetidos y por no traer cantidad. En OCC lo que se cuenta son trabajos y equipos, porque ese grupo casi no trae horas.

### 4 · Cerrar, y lo que llega después (RF-49 a RF-56)

1. El panel muestra los conteos y manda el que vio la persona. Si ya no coincide, 409 y se vuelve a mostrar.
2. Al cerrar se fija la lista en `sin_confirmar`. Desde ahí la bitácora se lee de esa copia.
3. **Es anexo todo renglón `en_bitacora` del día que no esté en esa copia.** No hace falta marcarlo: si uno entra en el
   mismo instante del cierre, aparece en el anexo en vez de perderse.
4. Un mensaje entero que llega tarde queda como una fila sin renglón, con lo leído en `datos`, para poder mostrarlo e
   incluirlo en los informes.

### 5 · Identificar y recordar (RF-37 a RF-46, RF-65)

1. Se valida el renglón con el equipo elegido. Si pasa, se escribe en la bitácora y, si le toca, en medidores y
   mantenimientos. Si no pasa, guarda lo elegido y se queda con su clase nueva.
2. El nombre se recuerda en los nombres en WhatsApp del equipo (038/D11) solo si se cumple todo: lo hace quien puede
   escribir Vehículos (gerencia o Encargado de OCC); el renglón no tenía varios candidatos; el nombre no lo tiene otro
   equipo; y `nombreRecordable` lo acepta.
3. `nombreRecordable` rechaza un nombre que solo dice el tipo («motoniveladora», «volqueta») y uno que, recordado,
   cambiaría el equipo de otro nombre ya reconocido. El reconocimiento busca el nombre **dentro** de lo escrito: guardar
   «motoniveladora» mandaría ahí todas las motoniveladoras.
4. `reevaluar` vuelve a leer los renglones de equipo pendientes en bitácoras abiertas. Cada uno se marca resuelto solo si
   sigue pendiente, y su id es fijo: repetirlo no duplica.

### 6 · La fecha posterior a la del envío (RF-63)

El mensaje va al día del envío y **todos sus renglones quedan «por revisar»**, con el motivo «El mensaje dice el
20-dic, posterior al día en que se envió». Suelen ser planes: la spec 029 (RF-33, RF-34) los frenó para no registrar
como hecho lo que apenas se iba a hacer, y así siguen sin contar. Tampoco registran personas ni máquinas.

### 7 · Anular y abrir otra (RF-66)

Los renglones sueltos del día pasan solos a la bitácora nueva, porque se buscan por dueño y fecha. Los mensajes enteros
del anexo vuelven a `pendiente` al abrirse la nueva, y el pulso los procesa en menos de 15 minutos. La anulada conserva
su copia.

## Decisiones técnicas

- **Los renglones sin confirmar siguen en `whatsapp_excepciones`** → se descartó meterlos en los `jsonb` de la bitácora
  con el equipo vacío: más de veinte lectores dan por hecho que `vehiculoId` existe, y olvidar uno movería un horómetro
  o un avance con un dato dudoso. Además, lo acumulado ya está en esa tabla.
- **Copia fija al cerrar** → se descartó leerlos siempre en vivo, porque registrar después un equipo cambiaría lo que
  muestra un documento cerrado (constitución, 4). Es lo mismo que ya se hace con los viajes y las granulometrías.
- **El anexo se deduce** → se descartó una marca `anexo`: entre leer «abierta» y escribir puede cerrarse la bitácora, y
  Neon por HTTP no da transacciones. Con la marca, ese renglón no saldría en ningún lado.
- **El nombre se recuerda en el equipo** → se descartó una tabla de alias: ya existe ese campo, lo usa el reconocimiento
  y se corrige en la ficha del vehículo.
- **Reevaluar al identificar o al guardar un vehículo** → se descartó hacerlo en cada pulso: serían cientos de renglones
  cada 15 minutos para algo que solo cambia cuando alguien toca un equipo.
- **El asistente y Reportes llaman a la misma función** → se descartó que la IA junte las listas: RF-35 pide las mismas
  cifras, y la IA tiene prohibido sumar por su cuenta.
- **El archivo agrega solo la tabla de lo sin confirmar** → se descartó pedírselo a la IA en las instrucciones: bastaría
  una vez que se le olvide para entregar un informe incompleto.
- **Sin variable de entorno para activar las etapas** → se descartó porque cada etapa es un despliegue, y volver atrás es
  poner la imagen anterior.

## Impacto en la sincronización

Sin impacto en la sincronización del celular: no cambian ni el pull ni la cola de subida.

En la integración de WhatsApp no cambia el contrato con n8n. La idempotencia sigue siendo el id fijo por mensaje, sección
y renglón.

## Contrato de API

Todas abren con la guardia del panel y responden 404 a lo que está fuera del alcance.

| Ruta | Cambio | Códigos |
| --- | --- | --- |
| `GET /api/panel/empresas/:id/bitacora/:fecha` | Agrega `sinConfirmar[]` y `anexo[]`: `{ id, seccion, clase, motivo, texto, datos, reportadoPor, enviadoEn, recibidoEn, puedeRepetirA }`. | 200, 404 |
| `POST …/bitacora/:fecha/cerrar` | Agrega `sinConfirmar: number`, lo que vio quien cierra. | 200, 409 si cambió la cuenta o la versión |
| `GET /api/panel/empresas/:id/resumen?desde&hasta` | Nueva. Los dos totales, por equipo y tipo, y lo que quedó fuera. Máximo 3 meses. Guardia `empresaAlAlcance`. | 200, 400, 404 |
| `POST /api/panel/whatsapp/excepciones/:id/guardar` | Con faltas en un renglón de bitácora ya no es 400: responde `{ guardado: 'sin_confirmar', clase, motivo }`. Al confirmar, `{ guardado, recordado, tambien }` dice si recordó el nombre y cuántos renglones más corrigió. | 200, 403, 404, 409 si ya se resolvió o el día está cerrado |
| `POST /api/panel/whatsapp/excepciones/:id/repetido` | Nueva. `{ repetido: boolean }`. Mismo permiso que guardar. | 200, 403, 404, 409 |
| `POST /api/panel/whatsapp/excepciones/:id/descartar` | Rechaza con el día cerrado. | 200, 409 |
| `GET /api/panel/whatsapp/excepciones` | Solo `en_bitacora = false`. | 200 |
| `GET`/`POST …/partes/:id` y `/cerrar` (etapa 2) | Lo mismo que en OCC. | igual |

Cada operación escribe primero el registro, con id fijo, y marca después el renglón: un corte en medio se repara
repitiendo. Si dos personas resuelven el mismo, la segunda recibe 409.

## Estrategia de verificación

- **`scripts/verificar-reglas.ts`**:
  - cada falta con su clase, y la más grave cuando hay varias (RF-4, RF-6, RF-7, RF-9);
  - el posible repetido: con candidato presente, sin candidatos, en trabajos no, y con la decisión tomada (RF-16, RF-19,
    RF-22, RF-68);
  - los dos totales con los cuatro estados, sin cantidad, con placa parecida y con anexo (RF-29 a RF-33, RF-55);
  - el anexo: antes, en el instante y después del cierre (RF-52);
  - `nombreRecordable`: «Pajarita Case vía» sí; «motoniveladora», un nombre de dos equipos y uno que cambia otro, no
    (RF-39, RF-41);
  - la fecha posterior en un informe y en la lista de la noche (RF-63);
  - el texto original después de identificar (RF-46);
  - etapa 2: el cierre con una sección que solo tiene renglones sin confirmar (RF-50).
- **Demo manual en desarrollo**: los seis pasos de OCC de la spec, con mensajes mandados al endpoint de la integración.
  Se mira en la ficha del vehículo que el horómetro no cambió, y en Mantenimientos que no apareció nada antes de
  identificar.
- **Recuperación**: conteo, aplicar, y otra vez conteo en 0. En producción se espera cerca de 311 en OCC, y 10 cerrados
  más Berrio sin tocar en las obras.
- **Asistente**: la misma pregunta desde Elemental y desde OCC, comparada con la pestaña de Reportes; y un PDF con su
  tabla de lo sin confirmar.
- **Comprobaciones extra**: `npx expo export --platform web` y el `grep` de secretos sobre `dist/client`.

## Despliegue de cada etapa

1. Migrar producción (`scripts/migrar-produccion.ts`), solo en la etapa 1.
2. Encender la imagen nueva con `up -d`, e iniciar sesión para comprobar.
3. Correr la recuperación en modo conteo, mostrarle las cifras a Diego, y aplicar cuando las confirme (RF-61).

Hace falta la llave SSH del VPS, que hoy no está en este equipo.

## Riesgos

- **Un nombre recordado mal reparte trabajos a la máquina equivocada.** Se detecta porque la bitácora muestra el texto
  original junto al equipo. Se corrige quitando el nombre en la ficha; lo ya confirmado se corrige a mano en la bitácora
  abierta.
- **La recuperación confirma de golpe renglones viejos** si el equipo ya se registró, y con ellos mantenimientos de
  semanas atrás. El conteo previo dice cuántos. Los medidores no retroceden.
- **El total reportado sube de un día para otro** al desplegar, por lo recuperado. Hay que avisarle a la gerencia; el
  confirmado solo cambia por lo que se identifique.
- **Una pantalla o consulta que lea la bitácora y no lo sin confirmar** mostraría menos. El daño es que falta, no que
  se suma mal, y la comparación entre Reportes y el asistente lo destapa.
- **La consulta de un periodo largo de OCC puede ser grande** para la IA. Va resumida por equipo y tipo, con el tope de
  80.000 caracteres que ya existe.
- **Volver atrás**: se pone la imagen anterior. Los renglones recuperados vuelven a verse en «No se pudo guardar»,
  porque siguen pendientes en la misma tabla.
