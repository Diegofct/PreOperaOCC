# Plan técnico — Spec 055

> Lee antes `docs/constitucion.md` y el `spec.md` de esta carpeta.
> Aquí va el CÓMO. Si algo de esto cambia el comportamiento acordado, no se resuelve
> en el plan: se vuelve a la spec.
>
> Estado: Borrador · 2026-12-01. Al planificar apareció el caso de los meses marcados como
> cumplidos (043/RF-121), que la spec no cubría: se resolvió con Diego y entró a la spec como
> RF-95 a RF-97 (D14) antes de escribir este plan.

## Módulos y archivos

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `src/shared/rules/cumplimiento-de-obra.ts` | Exporta lo que hoy es privado y la 055 necesita, sin cambiar su cuenta: `esDiaDeReparto`, `llaveDeActividad`, y una `ejecutadoPorDiaYLlave(partes)` que es `sumarPorLlave` partida por fecha (la de siempre pasa a sumar ese mapa). | RF-55, RF-70, RF-93 |
| `src/shared/rules/curva-s.ts` (nuevo) | Puro. La serie diaria (programado cosido, línea base, ejecutado), los puntos por mes o semana, la diferencia a hoy, su estado, los avisos y `curvaSinPlata`. | RF-1, RF-2, RF-5, RF-7, RF-10 a RF-22, RF-24, RF-61 a RF-67, RF-70 a RF-76, RF-94 a RF-96 |
| `src/shared/rules/gantt.ts` (nuevo) | Puro. El Gantt mensual de una versión (barras, avance, atraso, rubros) y el Gantt semanal de un plan (celdas por día, frentes del mismo ítem, días fuera del plan, % de cumplimiento). | RF-28 a RF-34, RF-43 a RF-50, RF-77 a RF-91, RF-97 |
| `src/features/planificacion/servidor/cumplimiento.ts` | `versionesDeLaObra` devuelve también el estado de cada versión (para hallar la línea base y la vigente). Nueva `curvaDeLaObra(obraId, tipo)` y `curvaParaLaPersona(sesion, …)`, junto al informe y con los mismos datos. | RF-8 a RF-25, RF-57, RF-58, RF-67, RF-93 |
| `src/features/planificacion/servidor/gantt.ts` (nuevo) | `ganttDeLaPlanificacion(p)`: la versión que se mira, partes hasta hoy y meses cumplidos de la obra. | RF-28 a RF-36, RF-77 a RF-80, RF-97 |
| `src/features/plan-semanal/servidor/gantt.ts` (nuevo) | `ganttDeLasSemanas(obraId)` (en curso + 4) y `ganttDelPlan(p)`: planes, partes de esas semanas y cruce con la planificación del plan. | RF-37, RF-40, RF-41, RF-43 a RF-50, RF-81 a RF-91 |
| `src/app/api/panel/cumplimiento/curva+api.ts` (nuevo) | `GET` de la curva. | RF-8 a RF-25, RF-59, RF-67, RF-69 |
| `src/app/api/panel/planificaciones/[id]/gantt+api.ts` (nuevo) | `GET` del Gantt mensual de una versión. | RF-28 a RF-36, RF-59 |
| `src/app/api/panel/planes-semanales/gantt+api.ts` (nuevo) | `GET` del Gantt semanal: cinco semanas, o un plan con `plan=`. | RF-37 a RF-50, RF-59, RF-81 |
| `src/features/panel/planificacion.ts`, `src/features/panel/plan-semanal.ts` | Tipos de respuesta (`CurvaRespuesta`, `GanttMensual`, `GanttSemanal`) y el esquema Zod del pedido. | — |
| `src/features/panel/cliente-api.ts` | `api.cumplimiento.curva`, `api.planificaciones.gantt`, `api.planesSemanales.gantt`. | — |
| `src/features/planificacion/grafica-curva-s.tsx` (nuevo) | El dibujo en SVG, siguiendo `laboratorio/curva-granulometrica.tsx`: ejes, rejilla, tres `Polyline` con trazo distinto, raya de hoy, leyenda, estado vacío y detalle de un punto. | RF-9, RF-10, RF-13, RF-24, RF-76, RF-92 |
| `src/features/planificacion/seccion-curva-s.tsx` (nuevo) | La sección de Cumplimiento: selector % / pesos, diferencia con su estado, avisos y hora del cálculo. | RF-14 a RF-17, RF-21, RF-22, RF-69, RF-71 a RF-75, RF-7, RF-94, RF-96 |
| `src/features/planificacion/pantalla-cumplimiento.tsx` | Monta la sección arriba del informe; la periodicidad es la del selector Semana / Mes que ya existe. | RF-14 |
| `src/features/planificacion/resumen-curva-s.tsx` (nuevo) | Curva mensual en %, pequeña, con la diferencia y un enlace a Cumplimiento. | RF-26, RF-27 |
| `src/features/planificacion/gantt-mensual.tsx` (nuevo) | Cuadrícula de meses con la columna del ítem fija, barras, % escrito, mes en curso, atrasados y rubros. | RF-28 a RF-36, RF-77 a RF-80 |
| `src/features/planificacion/detalle-planificacion.tsx` | Monta el Gantt de la versión que se mira y, si es la vigente, el resumen de la curva (como hoy `ResumenComprometido`). | RF-26, RF-28 |
| `src/features/plan-semanal/gantt-semanal.tsx` (nuevo) | Filas por actividad, celdas de lunes a sábado (y domingo si hubo trabajo), programado / ejecutado, marcas y % de cumplimiento. | RF-37 a RF-50, RF-81 a RF-91 |
| `src/features/plan-semanal/pantalla-plan-semanal.tsx` | Monta el Gantt: cinco semanas por defecto; el del plan cuando el plan viene elegido en la dirección; botón para volver. | RF-37, RF-81, RF-82 |
| `src/features/planificacion/exportar.ts`, `servidor/descargas.ts` | `hojaDeLaCurva(curva)`; el Excel del cumplimiento la agrega. El PDF no cambia. | RF-51 a RF-53, RF-68 |
| `scripts/verificar-reglas.ts` | Casos de `curva-s.ts`, `gantt.ts` y del mapa diario del cumplimiento. | Todos los de reglas |

## Modelo de datos

- **Local** (`src/db/local/schema.ts`): sin cambios.
- **Servidor** (`src/db/servidor/esquema.ts`): sin cambios.
- **Migraciones**: ninguna.
- **Compatibilidad**: el teléfono no se entera; no hay APK nuevo.

**Sin cambios de esquema.** Todo sale de `planificaciones` (estructura, estado, `rige_desde`,
`rige_hasta`, `meses_cumplidos`), `planes_semanales` y `partes_de_obra`.

## Algoritmo / reglas

### Curva S (`curva-s.ts`)

Entrada: las versiones aprobadas (`VersionMedible` + estado + ítems), los planes semanales que
alguna vez se aprobaron, los partes de la obra, los meses cumplidos, `hoy` y el tipo (mes | semana).

1. **Vigente y línea base.** Vigente = la de estado `vigente`. Línea base = la primera aprobada
   (por `rigeDesde`, luego `numeroVersion`) con estado distinto de `anulada` (RF-11). Si no hay
   vigente → `sinPlanificacion` (RF-57). Si base = vigente → `mismaLinea: true` (RF-12).
2. **Eje.** Del día 1 del primer mes con programado de la base o la vigente, al último día del último
   mes con programado de cualquiera, o hasta `hoy` si es posterior (RF-65, RF-76).
3. **Programado cosido, día a día** (RF-66, RF-19, RF-70, RF-61):
   - `version = versionQueRige(dia, versiones)`: la misma función del informe. Para días futuros
     devuelve la vigente, que es lo que pide el RF-66.
   - si `planQueRige(dia, planes)` → la cantidad del día de cada llave es la del plan;
   - si no, en días de reparto → cantidad del mes ÷ días de reparto del mes (`diasDeReparto`);
   - pesos del día = Σ cantidad × precio contractual de esa versión; una llave sin contractual (o 0)
     no suma y se cuenta para el aviso del RF-94.
4. **Línea base, día a día** (RF-10, RF-20): igual que el paso 3, solo con la versión base y sin planes.
5. **Ejecutado, día a día** (RF-61, RF-64, RF-55, RF-56):
   - `ejecutadoPorDiaYLlave(partes)` (sin anulados);
   - por cada día ≤ hoy: precio contractual de `versionQueRige(dia)`; lo que no está en esa versión
     no suma y va a la lista de fuera (RF-7);
   - **meses marcados** (RF-95): en un día de un mes marcado, el ejecutado del día es el programado
     cosido del paso 3 de ese día, y los partes de ese día no se suman. Se anotan los meses (RF-96).
6. **Total** (RF-62): Σ de cada llave de la vigente de Σ meses cantidad × contractual. Las tres
   series en % = acumulado ÷ total × 100. La base puede pasar de 100 o no llegar (RF-63).
7. **Puntos** (RF-14): acumulados al último día de cada mes o de cada semana de lunes a domingo
   (`periodoDe`, `diasDe` de `periodos.ts`). El ejecutado solo tiene puntos hasta hoy. El periodo
   en curso lleva además un punto en hoy.
8. **Diferencia** (RF-71): ejecutado acumulado a hoy − programado cosido acumulado a hoy, en puntos de
   %, con un decimal. Estado (RF-72 a RF-74): `atraso = −diferencia`; `atraso < 5` → al día;
   `5 ≤ atraso ≤ 15` → alerta; `atraso > 15` → crítico.
9. **Sin plata** (RF-17, RF-67): `curvaSinPlata` arma un objeto nuevo campo por campo (como
   `sinPlata` del informe): solo % de la línea programada y del ejecutado, la diferencia y los avisos.
   Sin pesos ni línea base.

### Gantt mensual (`gantt.ts`)

1. Filas: los ítems de la versión que se mira, agrupados por capítulo en el orden de la estructura
   (RF-29). Meses de la barra = `mesesDelPeriodo({ mesInicio, tiempoEjecucion })` (RF-30).
2. Avance del ítem (RF-77, RF-97): (acumulado de los partes hasta hoy, sin los días de meses marcados
   + cantidad programada de la versión que se mira en esos meses marcados) ÷ `medidaReal` × 100.
   Puede pasar de 100 (RF-34). Sin `medidaReal` → sin avance.
3. Programado a hoy del ítem: Σ de su cantidad en los meses anteriores al actual + la del mes actual
   × (días de reparto hasta hoy ÷ días de reparto del mes), ÷ `medidaReal` × 100. Atrasado si
   programado − avance ≥ 5 (RF-78).
4. Rubros (RF-79, RF-80): con `mesInicio` → barra sin avance; sin él → `sinMeses: true`.
5. Columnas = del primer mes al último de cualquier barra; `mesActual = hoy.slice(0, 7)` (RF-33).

### Gantt semanal (`gantt.ts`)

1. Semanas (RF-37, RF-87, RF-40, RF-41): de `lunesDe(hoy)` y las 4 siguientes. Por semana: el plan
   `vigente` cuya semana es esa; si no, su borrador (marcado «sin aprobar»); si no, vacía.
2. Días: lunes a sábado; el domingo solo si algún parte del domingo tiene una llave del plan
   (RF-83, RF-86). Un día fuera de `estructura.dias` → «no se trabaja» (RF-85).
3. Celda (RF-84, RF-43): programado = `cantidades[dia]` de la actividad. Si `dia ≤ hoy` y la
   actividad es de ítem, ejecutado = lo de los partes ese día para su llave.
4. Mismo ítem (RF-89, RF-90): se agrupan las actividades de ítem por llave; si son dos o más, la
   comparación del día es ejecutado de la llave contra Σ programado del día del grupo, y cada
   actividad del grupo lleva `compartido: true`.
5. No cumplida (RF-44): `dia < hoy`, día marcado y ejecutado < programado (del grupo si comparte).
6. «Fuera del plan» (RF-86): ejecutado > 0 en un día no marcado o en domingo.
7. «No se mide» (RF-45): actividades `fuera`; rubros sin ejecutado.
8. % de cumplimiento (RF-46 a RF-50, RF-91): solo plan `vigente` y domingo de su semana < hoy.
   Unidades = las llaves de las actividades de ítem (un grupo cuenta una vez). Cumplida si
   ejecutado de la llave en la semana ≥ Σ `metaSemana` del grupo. Resultado
   `{ cumplidas, total, porcentaje }`; sin unidades → `null`.

## Decisiones técnicas

- **Dos archivos de reglas nuevos que llaman a las del cumplimiento** (`versionQueRige`,
  `planQueRige`, `diasDeReparto`, `ejecutadoPorDiaYLlave`) → se descartó calcular la curva llamando
  `informeDeCumplimiento` periodo por periodo, porque son 24–104 llamadas que recorren todos los
  partes cada una, y se descartó copiar la cuenta, porque sería una segunda regla (principio 3). El
  riesgo de diferir se controla con un caso de verificación que compara la suma de un mes de la curva
  con la meta mensual del informe, convertida a pesos.
- **Una sola serie diaria para la curva mensual y la semanal** → se descartó calcular la mensual sin
  planes semanales (como el informe mensual, 044/RF-74), porque las dos vistas tendrían acumulados
  distintos para el mismo día y el selector parecería cambiar la obra. Lo dice el RF-19 sin distinguir
  periodicidad. Consecuencia que se documenta en la pantalla: el punto de un mes puede diferir de la
  meta del informe mensual en lo que los planes semanales movieron.
- **Gantt con `View` y no con SVG; curva con SVG** → para el Gantt se descartó SVG porque son celdas
  de texto que deben poder leerse, cortarse y desplazarse con la columna fija (spec 050, cuadrícula),
  y eso ya lo hace el panel con vistas. La curva es una gráfica de líneas: ahí SVG es lo natural y ya
  hay un patrón probado.
- **Sin librería de gráficas ni de Gantt** → se descartaron ApexGantt (de pago, marca de agua, solo
  DOM) y librerías de gráficas (dependencia nueva, principio 8). `react-native-svg` ya está.
- **El detalle de un punto con `Pressable` (`onHoverIn` / `onPress`) sobre franjas transparentes por
  periodo** → se descartaron eventos sobre los nodos SVG, porque `react-native-svg` en web no da
  hover de forma uniforme; las franjas funcionan igual con el ratón y con el dedo (RF-92).
- **La periodicidad de la curva es el selector Semana / Mes que ya tiene Cumplimiento** → se
  descartó un segundo selector, porque el Excel exporta «en la periodicidad elegida» (RF-51) y con
  dos selectores habría que decir cuál manda.
- **Lo del Residente se quita en el servidor** (`curvaSinPlata`, objeto armado campo por campo) → se
  descartó esconderlo en la pantalla; es el mismo criterio de `informeSegunRol` (043/RF-89).
- **Tres rutas nuevas de solo lectura** en vez de engordar las existentes → se descartó meter la curva
  en `GET /cumplimiento`, porque esa respuesta es de un periodo y la curva de toda la obra; juntarlas
  haría más lenta cada flecha de «semana anterior».
- **El Gantt de cinco semanas y el de un plan, una sola ruta con `plan=` opcional** → se descartó
  `planes-semanales/[id]/gantt`, porque las cinco semanas no tienen id y serían dos formas de lo mismo.
- **El Gantt del plan se muestra solo cuando `plan` viene en la dirección** → la pantalla ya elige
  sola un plan cuando no hay ninguno; ese plan elegido solo no cuenta como «elegido de la lista»
  (RF-81), y así al entrar se ven las cinco semanas (RF-37).

## Impacto en la sincronización

Sin impacto en la sincronización. Nada nuevo en el pull, en el outbox ni en lo que el servidor
reevalúa al ingerir.

## Contrato de API

Las tres rutas siguen el patrón de `GET /api/panel/cumplimiento`: `requerirPermiso` (que abre con la
sesión), la obra con `obraDelContrato` o la fila con `…AlAlcance` (filtro de `alcance.ts`), Zod para
los parámetros y `responder`. Solo leen: no hay escrituras ni transacciones.

- `GET /api/panel/cumplimiento/curva?obraId=&tipo=semana|mes`
  - Permiso `cumplimiento.listar`. Sin `tipo` → `mes`.
  - 200: `CurvaRespuesta` = `{ calculadoEn, tipo, sinPlanificacion, mismaLinea, puntos: [{ periodo,
    hasta, programado: {porcentaje, pesos?}, base?: {…}, ejecutado?: {…} }], hoy: {programado,
    ejecutado, diferencia, estado}, avisos: {fuera, sinPeso, mesesContados, diasAbiertos} }`.
    Al Residente sin `pesos` ni `base` (no vienen vacíos: no existen).
  - 400 parámetros, 401 sin sesión, 403 sin permiso, 404 obra fuera de alcance.
- `GET /api/panel/planificaciones/[id]/gantt`
  - Permiso `planificacion.ver`; la fila con `planificacionAlAlcance`.
  - 200: `GanttMensual` = `{ calculadoEn, meses, mesActual, capitulos: [{ nombre, filas: [{ llave,
    item, descripcion, unidad, meses, avance, atrasado }] }], rubros: [{ nombre, meses | sinMeses }],
    mesesContados }`.
  - 401, 403, 404.
- `GET /api/panel/planes-semanales/gantt?obraId=&plan=`
  - Permiso `plan_semanal.listar`; con `plan`, la fila con `planAlAlcance` (otra obra → 404).
  - 200: `GanttSemanal` = `{ calculadoEn, semanas: [{ semana, plan: {id, estado, aprobadoEn} | null,
    sinAprobar, dias: [{ fecha, marcado }], filas: [{ actividad, compartido, noSeMide, celdas: [{
    fecha, programado, ejecutado?, noCumplida, fueraDelPlan, noSeTrabaja }] }], cumplimiento }] }`.
    Sin plata para nadie: solo cantidades.
  - 400, 401, 403, 404.
- `GET /api/panel/cumplimiento/exportar` (existente): el Excel suma la hoja «Curva S» con la
  periodicidad del `tipo`; al Residente solo programado y ejecutado en %. El PDF no cambia.

## Estrategia de verificación

- **`scripts/verificar-reglas.ts`**:
  - Mapa diario: la suma de `ejecutadoPorDiaYLlave` da lo mismo que el acumulado de siempre
    (RF-55, RF-93).
  - Curva:
    - ponderación por valor contractual (RF-1, RF-2);
    - línea base con la v1 anulada → la v2 (RF-11) y misma línea (RF-12);
    - cosido con una v2 que reescribe meses pasados (RF-66);
    - precio del día del parte (RF-61);
    - ítem que no estaba en la versión del día → fuera (RF-64, RF-7);
    - plan semanal manda en su semana (RF-19) y no toca la base (RF-20);
    - reparto lunes a sábado sin festivos (RF-70);
    - total de la vigente y base por encima de 100 (RF-62, RF-63);
    - mes marcado como cumplido (RF-95, RF-96);
    - ítem sin contractual (RF-94);
    - puntos mensuales y semanales con una semana entre dos meses (RF-14);
    - diferencia y bordes 4,9 / 5 / 15 / 15,1 (RF-71 a RF-74);
    - obra pasada de plazo (RF-76);
    - sin partes → cero (RF-58);
    - `curvaSinPlata` sin `pesos` ni `base` (RF-17, RF-67);
    - el mes de la curva igual al programado del informe mensual sin planes (control del principio 3).
  - Gantt mensual: barra de `mesInicio` + duración (RF-30); avance > 100 (RF-34); atraso en 4,9 y 5
    (RF-78); mes marcado (RF-97); rubro sin meses (RF-80).
  - Gantt semanal:
    - días no marcados (RF-85);
    - domingo con trabajo (RF-86);
    - dos frentes del mismo ítem (RF-89 a RF-91);
    - no cumplida (RF-44);
    - % de cumplimiento con fuera y rubros excluidos (RF-48), «7 de 10» (RF-49);
    - plan anulado o borrador sin % (RF-50);
    - borrador «sin aprobar» y semana vacía (RF-40, RF-41).
- **Demo manual** (la de la spec), en `neondb` con una obra de prueba:
  1. v1 aprobada con un mes marcado como cumplido, después una v2 con un precio distinto.
  2. Partes en tres meses, uno con dos frentes del mismo ítem y uno en domingo.
  3. Gantt mensual de la v2.
  4. Curva mensual y semanal en % y en pesos; diferencia con su estado.
  5. Como Residente: sin pesos ni línea base, en pantalla y en el Excel.
  6. Plan semanal: las cinco semanas, con un borrador y una vacía; elegir un plan pasado, su
     comparación y su %.
  7. Excel con la hoja «Curva S».
  8. Medir el tiempo de la curva con una obra grande sembrada a mano (300 ítems, 24 meses): menos de
     3 s.
  9. 390 px en el navegador (iframe, como en la 052).
  10. Limpiar los datos de prueba al final.
- **Comprobaciones extra**: no se lee ningún secreto nuevo ni se agrega ruta al operador; no hace
  falta `expo export`.

## Riesgos

- **La curva y el informe dan cifras distintas para el mismo mes.** Se detecta con el caso de
  verificación que los compara. Si difieren por los planes semanales, es lo acordado (RF-19) y la
  pantalla lo explica; si difieren por otra cosa, es un error de la regla y se corrige ahí, no en la
  pantalla.
- **Lentitud en obras grandes** (cientos de partes y días × ítems). Se mide en la demo (paso 8). Si
  pasa de 3 s, primero se precalcula el mapa de cantidades por día una sola vez por versión. No se
  agrega caché persistente sin volver a la spec, porque cambiaría cuándo se ponen al día las cifras
  (RF-69).
- **Fuga de plata o de la línea base al Residente.** Se detecta con el caso de `curvaSinPlata` y en la
  demo leyendo la respuesta cruda de la red. Si pasara, se retira la ruta: son vistas nuevas y nada
  más depende de ellas.
- **Gantt mensual ilegible en obras de 36 meses o con 300 ítems.** Se revisa en la demo; la columna
  fija y el desplazamiento dentro del marco son la salida (spec 050). Si una obra lo hace inmanejable,
  el arreglo es de presentación (plegar capítulos), sin tocar las reglas.
- **El hover de `Pressable` en web se comporta distinto según el navegador.** Se prueba en Chrome; la
  salida de respaldo es tocar o hacer clic, que es lo mismo que en el teléfono (RF-92).
- **Reversión**: no hay migraciones ni datos nuevos. Volver atrás es desplegar la imagen anterior.
