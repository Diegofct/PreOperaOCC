# Plan técnico — Spec 061

> Lee antes `docs/constitucion.md` y el `spec.md` de esta carpeta.
> Aquí va el CÓMO. Si algo de esto cambia el comportamiento acordado, no se resuelve
> en el plan: se vuelve a la spec.

## Idea general

La 060 ya dejó casi todo lo que hace falta. `reporteDeUnDiaPosterior` y `dejarPorRevisar` guardan un mensaje **entero** «por
revisar» sin crear ni registrar nada, y `traerElAnexo` sabe devolver un mensaje a `pendiente` para que se procese como recién
llegado. Un segundo reporte se guarda con lo primero, y su decisión se aplica con lo segundo.

La detección va en `procesarMensaje`, **antes** de mantenimientos y viajes: los dos se escriben al llegar el mensaje, no al armar
el día.

## Módulos y archivos

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `src/shared/rules/segundo-reporte.ts` (nuevo) | Reglas puras: `esReporteDiario` (dos de cuatro secciones), `mismoReporte`, `decidirRenglones` (qué entra, reemplaza, se omite o queda por revisar) y los textos de las decisiones. | RF-1, RF-9, RF-15 a RF-19, RF-22, RF-61, RF-67 a RF-73 |
| `src/shared/rules/whatsapp-automatico.ts` | `reporteDeUnDiaPosterior` separa su parte común, `todoPorRevisar(reporte, motivo)`, que usa también el segundo reporte. | RF-1 |
| `src/shared/rules/whatsapp.ts` | `candidatosPorPlacaIncompleta` y la comparación sin plural, dentro de `reconocerMaquina`, `reconocerVolqueta` y `reconocerEquipoDeEmpresa`. `resolverPropuesta` deja pasar máquinas sin lectura y `faltasDelReporte` las marca. `fusionarReporteEnParte` reemplaza por tramo, actividad y ensayo cuando es una corrección. | RF-15, RF-17, RF-28 a RF-44, RF-65 a RF-70 |
| `src/shared/rules/mantenimiento.ts` | `claveDelCorrectivo`: el texto sin mayúsculas, tildes, puntuación ni espacios. | RF-46, RF-47 |
| `src/features/whatsapp/servidor/segundo-reporte.ts` (nuevo) | `primeroDelDia`, `dejarComoSegundo`, `verDecision` (lo que pasaría) y `aplicarDecision`. | RF-1 a RF-27, RF-60 a RF-64 |
| `src/features/whatsapp/servidor/automatico.ts` | `procesarMensaje` pregunta si es un segundo reporte, y lee con la decisión ya tomada si la hay. | RF-1 a RF-4, RF-10 a RF-19, RF-23, RF-62 a RF-64 |
| `src/features/whatsapp/servidor/dias.ts` | Vuelve a mirar si es un segundo reporte antes de escribir el día. Con el día cerrado, el segundo va al anexo con todas sus secciones. No registra como nueva una máquina sin lectura. | RF-1, RF-13, RF-43, RF-62 a RF-64 |
| `src/features/whatsapp/servidor/aprobacion.ts` | `guardarEnBitacora` recibe si es una corrección y lo pasa a la fusión. | RF-15 a RF-17 |
| `src/features/whatsapp/servidor/catalogos.ts` | Los equipos de las demás obras, aparte, solo para la placa incompleta. | RF-65, RF-66 |
| `src/features/whatsapp/servidor/mantenimientos.ts` | Un correctivo se compara por su texto con los de esa máquina y ese día, anulados incluidos. | RF-45 a RF-50 |
| `src/features/whatsapp/servidor/excepciones.ts`, `reevaluar.ts`, `reevaluar-obras.ts` | Un renglón de un segundo reporte sin decidir no se identifica, completa ni descarta por separado. | RF-9, RF-27 |
| `src/features/whatsapp/servidor/por-confirmar.ts`, `src/shared/rules/por-confirmar.ts` | Cada renglón dice de qué segundo reporte es. El aviso de cierre lo nombra. | RF-5, RF-26 |
| `src/app/api/panel/whatsapp/segundos/[id]+api.ts` (nuevo) | Ver qué haría una decisión, y aplicarla. | RF-8 a RF-25 |
| `src/features/panel/whatsapp/segundo-reporte.tsx` (nuevo), `src/features/panel/pantalla-partes.tsx` | Un marco aparte en la bitácora: fechas, renglones con la tarjeta de hoy, y las cuatro decisiones con su vista previa. | RF-5 a RF-9, RF-20, RF-22, RF-26 |
| `src/features/panel/contratos.ts`, `cliente-api.ts` | Las formas nuevas. | — |
| `scripts/recuperar-061.ts`, `src/features/whatsapp/servidor/recuperar-061.ts` (nuevos) | La recuperación, con conteo previo, y la lista de reemplazos. | RF-51 a RF-58 |

Sin cambios de código, pero con su comprobación: la fecha escrita sigue mandando (RF-59), y la marca «Escribieron «…»» de la 060
ya muestra el nombre original en OCC (RF-36). En las obras no existía: se añadió en la T20, en el `origen` de la fila de la máquina.

## Modelo de datos

- **Local** (`src/db/local/schema.ts`): sin cambios.
- **Servidor** (`src/db/servidor/esquema.ts`), en `whatsapp_mensajes`:

  | Columna | Para qué |
  | --- | --- |
  | `segundo_de text` → `whatsapp_mensajes.id`, nula | El primer reporte de ese día. Con valor, espera una decisión; al decidir vuelve a nula. |
  | `decisiones_de_segundo jsonb`, nula | La historia: `{ decision, primero, dia?, motivo?, por, en }[]`. La última manda si se vuelve a leer el mensaje. Un idéntico queda aquí como `identico`, del sistema (RF-61). |

- **Migraciones**: `npm run db:generate:servidor`; debe aparecer `drizzle/servidor/0057_*.sql`, solo con las dos columnas.
- **Compatibilidad**: los teléfonos no se enteran. La imagen anterior funciona con las columnas nuevas.
- Lo reemplazado queda en el historial sin tabla nueva: el mensaje del primero conserva su reporte completo, y la decisión dice
  cuál lo corrigió (RF-16).

## Algoritmo / reglas

### 1 · ¿Es un segundo reporte? (RF-1, RF-60 a RF-62, D13)

1. El mensaje es un reporte diario: categoría `reporte_diario` o `reporte_actividades`, y al menos dos de clima, maquinaria,
   personal y actividades con algún renglón.
2. Otro mensaje de la misma obra y la misma `fecha_hecho` también lo es, y sigue contando: está en espera, en la bitácora
   vigente o en su anexo, y no es a su vez un segundo sin decidir, descartado o idéntico. Si hay varios, el primero enviado.
3. Si los dos dicen lo mismo, sección por sección y sin mirar mayúsculas ni espacios, queda como `identico` y no escribe nada.
4. Si no, se guarda con `todoPorRevisar` y `segundo_de`. Con el día cerrado va al anexo con todas sus secciones, también viajes y
   almacén. No cuenta como reporte esperado del día.
5. `llevarABitacora` repite la pregunta: si dos reportes se procesaron a la vez, el que se envió después se queda por revisar.

### 2 · La decisión (RF-9 a RF-25, RF-67 a RF-73)

`decidirRenglones(decision, segundo, loQueHay)` devuelve por renglón `entra`, `reemplaza`, `omite` o `por_revisar`. La usan la
vista previa y la escritura, para que no digan cosas distintas.

| Sección | Coincide si | Corrige | Complementa |
| --- | --- | --- | --- |
| Maquinaria | mismo equipo | reemplaza | por revisar |
| Personal | misma persona | reemplaza | por revisar |
| Clima | los tramos se cruzan | reemplaza; si cruza varios, por revisar (RF-70) | por revisar |
| Actividades | mismo ítem y capítulo; sin ítem, mismo texto | reemplaza | por revisar |
| Ensayos | mismo tipo y lugar | reemplaza | por revisar |
| Viajes | mismo vale; sin vale, misma volqueta y hora | igual se omite, distinto por revisar | igual |
| Almacén | mismo tipo y material | igual se omite, distinto por revisar | igual |
| Mantenimientos | misma máquina, clase y día (correctivo: mismo texto) | igual se omite, distinto por revisar | igual |
| Notas | — | se añaden | se añaden |

Lo que no coincide, entra. Si coincide con varios, por revisar (RF-70). Un renglón idéntico se omite en las dos decisiones.

Aplicar, en una sola sentencia condicionada a la versión y a que el día siga abierto: agrega la decisión a la historia, deja
`segundo_de` en nula y devuelve el mensaje a `pendiente`. Después lo procesa ahí mismo; si falla, lo retoma el pulso.

- **Es de otro día**: se lee con el día elegido en vez del escrito, y vuelve a pasar por el paso 1 en ese día (RF-11 a RF-13).
- **Descartar**: marca sus renglones `descartada` con el motivo, y el mensaje sigue guardado. No se vuelve a leer.

### 3 · Nombres (RF-28 a RF-36, RF-65, RF-66)

Orden en `reconocerMaquina`: placa o código → nombre en WhatsApp → modelo → **nombre o modelo sin plural** → **placa incompleta en
la obra** → **placa incompleta en las demás obras** → tipo y marca. Las demás obras van antes que el tipo y la marca: con «Volqueta
Foton 600», la única Foton de la obra no es la 600 (RF-66).

- Sin plural: se quita la «s» o «es» final de cada palabra de más de tres letras, a los dos lados. Solo se prueba si lo exacto no
  encontró nada (RF-33).
- Placa incompleta: un número suelto de tres cifras, igual a las de una placa `AAA999`. No vale si va pegado a una unidad, a un
  signo de abscisa, decimal o fecha, ni si lo que lo acompaña no es el tipo, la marca o una palabra de enlace: «GD 555» es un
  modelo, no la placa 555 (RF-35).
- Si el tipo escrito no es el del equipo, no se reconoce (RF-34). Dos equipos son ninguno (RF-32).
- Un equipo de otra obra queda «sin identificar» con el motivo que ya existe: «está registrada, pero no en esta obra». Es lo mismo
  que pasa hoy con una placa completa.
- `reconocerEquipoDeEmpresa` quita la cantidad de adelante («1 Vibrocompactador»): solo si es de una o dos cifras, o se comería
  «429 volqueta».

### 4 · Máquinas sin lectura (RF-37 a RF-44)

1. Pasa la que trae operador, horas en su observación, o una observación de trabajo.
2. No pasa la que solo está nombrada. La que dice «varada», «parada», «estacionada», «en taller», «dañada» o «sin operar» tampoco,
   salvo que traiga horas trabajadas (D12).
3. Van **después** de las que traen lectura. Los ids de los renglones salen de su posición, y meterlas en medio correría los de los
   mensajes ya guardados.
4. La falta es `por_completar`, «Falta la lectura de la máquina». Si no se reconoce, `sin_identificar`, y no se registra como equipo
   nuevo. Si el equipo ya tiene su fila ese día, sale «posible repetido» con `candidatos`.

### 5 · Correctivos (RF-45 a RF-50)

El id de un correctivo nuevo sale de máquina, día y `claveDelCorrectivo`. Antes de escribir se leen los de esa máquina y ese día,
también los anulados: si uno tiene la misma clave, se omite. Eso cubre los viejos, que llevan el id sin texto. Aceite y preventivo
conservan su id de hoy.

### 6 · Recuperación (RF-51 a RF-58)

1. Nombres: `reevaluarTodo`, que ya confirma lo que ahora se reconoce en bitácoras abiertas.
2. Máquinas sin lectura: se buscan en `propuesta_ia` de los mensajes guardados en bitácoras abiertas, y solo se apartan las suyas.
   El mensaje no se vuelve a leer.
3. Correctivos: los del reporte guardado que no tienen registro con su texto.
4. Reemplazos: pares de reportes diarios de la misma obra y fecha, con obra, fecha escrita y fecha de envío. Solo lista.

Berrio se excluye como en la 060. El conteo sale por grupo y por tema, y no escribe.

## Decisiones técnicas

- **Detectar al procesar** → se descartó hacerlo al armar el día, porque los viajes y los mantenimientos ya se habrían escrito.
- **Columnas en `whatsapp_mensajes`** → se descartó una tabla de segundos reportes: es un mensaje, y con la marca en la misma fila la
  decisión y el paso a `pendiente` son una sola sentencia. Neon por HTTP no da transacciones. También se descartó `resultado`,
  que se reescribe cada vez que el mensaje se procesa.
- **Volver a procesar el mensaje** → se descartó escribir la decisión directo en la bitácora: sería un segundo camino con sus propias
  validaciones, y RF-23 pide las mismas.
- **Comparar contra la bitácora del día** → se descartó comparar contra el mensaje del primero, porque alguien pudo corregirlo a mano.
- **Placa incompleta solo con palabras conocidas alrededor** → se descartó aceptar cualquier número de tres cifras: «GD 555» o «CAT
  320» irían a una volqueta.
- **Buscar en otras obras con un catálogo aparte** → se descartó ampliar el de siempre: alimenta las listas para elegir equipo.
- **Id del correctivo con su texto** → se descartó usar el id del mensaje: el mismo daño copiado en dos mensajes quedaría dos veces
  (RF-46).
- **Sin cambios en n8n** → se descartó pedirle a la IA un campo de horas por máquina: está fuera de alcance. Las horas se leen de la
  observación.

## Impacto en la sincronización

Sin impacto en la sincronización del celular.

En la integración no cambia el contrato con n8n. Un mensaje entregado otra vez se reconoce por su id, como hoy (RF-60).

## Contrato de API

La guardia es `requerirSesion` y el alcance es el de completar renglones de esa obra (024/RF-64). Fuera de alcance, 404.

| Ruta | Qué hace | Códigos |
| --- | --- | --- |
| `GET /api/panel/whatsapp/segundos/:id?decision&dia` | Lo que haría: `{ version, renglones: [{ seccion, titulo, accion, sobre }] }`. No escribe. | 200, 400, 404, 409 |
| `POST /api/panel/whatsapp/segundos/:id` | `{ decision, dia?, motivo?, version }`. Responde cuántos entraron, reemplazaron, se omitieron y quedaron por revisar. | 200, 400 sin motivo, sin día o con un día posterior a hoy, 404, 409 |
| `GET /api/panel/partes/:id` | Agrega `segundos[]`: `{ id, fechaEscrita, enviadoEn, reportadoPor, version, renglones[] }`. | igual |
| `POST /api/panel/whatsapp/excepciones/:id/*` | Rechaza un renglón de un segundo reporte sin decidir. | 409 |

409 es que alguien ya decidió, o que cerraron la bitácora. La respuesta dice cuál.

## Estrategia de verificación

- **`scripts/verificar-reglas.ts`**:
  - qué es reporte diario: completo, una sola máquina, foto, archivo de horas y el caso del 8 de octubre (RF-1);
  - idéntico y casi idéntico (RF-61);
  - la tabla de decisiones, celda por celda, y la coincidencia con varios (RF-15 a RF-19, RF-67 a RF-73);
  - la fusión con corrección no duplica una actividad y conserva lo que el segundo no trae (RF-17);
  - «Montacargas a Diesel», «429», «Volqueta 429», «GD 555», «429 km», «K1+429», dos equipos con 429, otro tipo, y otra obra
    (RF-28 a RF-35, RF-65, RF-66);
  - máquinas sin lectura: con operador, con horas, con observación, solo nombrada, varada con operador y varada con horas; y que los
    renglones con lectura conservan su número (RF-37 a RF-44);
  - la clave del correctivo (RF-45 a RF-47);
  - los casos de la 038 y la 060 siguen en verde, sobre todo `nombreRecordable` y la placa parecida.
- **Demo manual**: la de la spec, en `neondb`, con una obra propia que se borra al final. Antes y después de cada paso se comparan el
  primer reporte, los medidores, Mantenimientos, Control Cantera, el inventario y la inicial del día siguiente.
- **Dos a la vez**: dos decisiones sobre el mismo reporte, y dos reportes entregados en paralelo.
- **Recuperación**: conteo, aplicar y otra vez conteo en 0, primero en desarrollo.
- **Comprobaciones extra**: `npx expo export --platform web` y el `grep` de secretos sobre `dist/client`.

## Despliegue

1. Contar en producción, sin escribir, cuántos días de los últimos 60 tienen dos reportes diarios, para saber cuánto habrá por
   revisar.
2. Migrar producción (`scripts/migrar-produccion.ts`), encender la imagen con `up -d` e iniciar sesión.
3. Correr la recuperación en modo conteo y aplicarla con el sí de Diego.

Cada paso sobre producción espera su autorización.

## Riesgos

- **Una corrección que baja una lectura** queda por revisar: el horómetro ya subió con la del primero y nunca retrocede (026). Es lo que
  pasa hoy con una lectura corregida. La vista previa lo dice, y el medidor se corrige en Vehículos.
- **Un reporte partido en dos mensajes grandes** se toma como segundo, y la mitad espera revisión. Se ve en el conteo previo. Se
  resuelve con «complementa al primero».
- **«429» de un equipo sin registrar** se le carga a TFO429. Es el riesgo aceptado en D3. Se detecta porque se ve lo que escribieron.
- **Las fotos del segundo reporte** salen en el día escrito mientras se decide, como cualquier foto. Al pasarlo a otro día se
  sincronizan los dos.
- **La lista de palabras de «varada»** no las cubre todas. Si falta una, la máquina entra «por completar» y alguien la descarta: no
  mueve nada.
- **Dos reportes procesados en el mismo instante**: los viajes y mantenimientos del que debía esperar ya pueden estar escritos. El pulso
  va de a uno, así que solo pasa entre una entrega y el pulso. Se ven en sus módulos y se anulan con motivo.
- **Volver atrás**: se pone la imagen anterior. Los segundos sin decidir se ven como renglones por revisar, uno por uno.
