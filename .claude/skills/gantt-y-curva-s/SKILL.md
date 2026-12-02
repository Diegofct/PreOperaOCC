---
name: gantt-y-curva-s
description: Conocimiento de obra y de Kontrola para el diagrama de Gantt (programa de obra mensual y lookahead semanal) y la curva S (avance programado acumulado contra ejecutado acumulado). Úsala cuando se hable de Gantt, cronograma, programa de obra, curva S, avance físico o financiero, atraso o adelanto de la obra, lookahead, PPC o Last Planner, y al escribir la spec, el plan o el código de esas vistas en Planificación, Cumplimiento o Plan semanal.
---

# Gantt y curva S — Kontrola

Lo pidió la gerencia el 1-dic-2026: que la **Planificación mensual** y el **Plan semanal** de cada
obra se lean con un diagrama de Gantt y una curva S. Esta skill reúne qué son esas herramientas en
la obra civil colombiana, de dónde sale cada dato en Kontrola y cómo se dibujan aquí. **No sustituye
a la spec**: lo que se construya pasa por `/sdd:spec` → `/sdd:plan` → `/sdd:tareas` como siempre.

## 1. Las herramientas, en palabras de obra

**Diagrama de Gantt.** Una fila por actividad (ítem del presupuesto) y una barra que va de cuándo
empieza a cuándo termina, sobre un eje de tiempo. Responde «¿qué se hace cuándo?». El INVIAS (manual
de interventoría MSE-MN-01) exige que el **programa de obra** se presente en Gantt y que se vuelva a
presentar en cada reprogramación. Es lo que la interventoría espera ver.

**Curva S.** Dos líneas acumuladas en el tiempo: lo **programado** y lo **ejecutado**. Se llama «S»
porque la obra arranca lenta, acelera en el medio y frena al cierre. La distancia vertical entre
las dos líneas es el atraso (ejecutado por debajo) o el adelanto (por encima) a la fecha. En los
contratos del Estado la piden semanal y mensualmente, junto con el avance físico y financiero.

**Índice de avance** (SPI en la literatura): ejecutado acumulado ÷ programado acumulado a la misma
fecha. 1,00 = al día; 0,90 = va el 90 % de lo que debía. Umbrales usuales: ≥ 0,95 bien, 0,85–0,95
alerta, < 0,85 crítico. En pantalla se dice en palabras: «vamos 8 % atrasados».

**Last Planner (lean construction).** Programa maestro (la planificación mensual) → lookahead de
4–6 semanas (lo que viene, con sus restricciones) → plan semanal (compromisos) → **PPC**, el % de
compromisos de la semana que se cumplieron. El Plan semanal de Kontrola (semana en curso + 4
siguientes) ya tiene esa forma.

## 2. Reglas que no se rompen

1. **Nunca se compara % físico contra pesos** en la misma curva: las dos series van en la misma
   unidad. Kontrola muestra la curva en **% por defecto** y deja cambiar a **pesos a precio
   contractual** (decisión de Diego, 1-dic).
2. **Pesos con pesos del mismo tipo.** Programado a precio contractual contra «A cobrar» (contractual),
   o programado a costo contra «Valor ejecutado» (costo). Nunca contractual contra costo.
3. **Dos curvas programadas**: la de la **versión vigente** de la planificación y la de la **línea
   base** (la primera versión aprobada). La distancia entre ellas es cuánto se ha corrido la obra
   (decisión de Diego, 1-dic). Ojo: cada día se mide con la versión que regía ese día
   (`versionQueRige`, `src/shared/rules/cumplimiento-de-obra.ts:103`).
4. **El Residente no ve plata.** La curva en pesos sigue la misma regla que el informe de
   cumplimiento: al Residente el servidor le arma un informe solo con cantidades y porcentajes
   (`src/shared/rules/permisos.ts`, comentario de `cumplimiento`, spec 043 RF-87/88/90).
5. **Rubros e indirectos** tienen programado mensual pero **no tienen ejecutado** (spec 045,
   RF-134): fuera de la curva, o solo como programado y dicho así.
6. **Ítems sin precio de costo** (costo < $1, `sinPrecioDeCosto`) se excluyen de los totales a
   costo; en una curva a costo eso la subestima. Avisarlo, no esconderlo.
7. **El % de avance de un ítem no se guarda: se deriva** = ejecutado acumulado ÷ cantidad planeada
   (`medidaReal`). Las reglas de cálculo se escriben **una vez** en `src/shared/rules/`, puras, con su
   prueba en `scripts/verificar-reglas.ts`.
8. **Solo lectura.** Gantt y curva S muestran; no editan la planificación ni el plan (eso ya tiene
   sus pantallas, aprobaciones y versiones).

## 3. De dónde sale cada dato en Kontrola

| Dato | Fuente |
| --- | --- |
| Ítems con capítulo y grupo (filas del Gantt, agrupadas) | `ItemDeLaPlanificacion` en `src/shared/rules/planificacion.ts:107` (`capitulo`, `grupo`, `item`, `descripcion`, `unidad`) |
| Inicio y duración de cada ítem (mensual) | `mesInicio` ('YYYY-MM') y `tiempoEjecucion` (meses); meses con `mesesDelPeriodo` (`planificacion-reparto.ts:65`) |
| Programado por mes de un ítem | `programacion[]` `{mes, valor, cantidad}`, `valor` a precio contractual |
| Programado por mes de la obra | `sumaPorMes` (`planificacion-reparto.ts:109`) sobre los ítems; a costo, `repartirCosto` (`:136`) |
| Total de la obra (para pasar a %) | `resumenDeLaPlanificacion` (`planificacion.ts:718`) |
| Plazo de la obra | `estructura.plazo {meses, arranque}` (spec 045) |
| Versiones | tabla `planificaciones` (`numero_version`, `estado`, `rige_desde`, `rige_hasta`); la línea base es la primera aprobada |
| Ejecutado | **solo** los partes de obra (`partes_de_obra.actividades`, sin anulados), sumados por llave (`sumarPorLlave`, `cumplimiento-de-obra.ts:392`). La llave del ítem: `llaveDelItem` / `llaveDeItemPlanificado` (`planificacion.ts:429,437`) |
| Ejecutado en pesos | `valoresDelPeriodo` (`cumplimiento-de-obra.ts:553`): valor ejecutado (costo) y a cobrar (contractual) |
| Lectura de partes en el servidor | `partesHasta` e `informeDeLaObra` (`src/features/planificacion/servidor/cumplimiento.ts:73,125`) |
| Actividades de la semana y su cantidad por día | `ActividadDelPlan` (`plan-semanal.ts:194`): `llave`, `metaSemana`, `cantidades` por fecha; días con `diasDeLaSemana`, `lunesDe`; metas con `metasPorDiaDelPlan` (`:616`) |
| Plan que rige un día | `planQueRige` (`plan-semanal.ts:433`) |

**Lo que hoy NO existe** (si la spec lo pide, es trabajo nuevo y hay que decirlo): dependencias
entre actividades y ruta crítica, fechas por día en la planificación mensual, responsable por ítem,
y una serie mes a mes del ejecutado (el informe se calcula de a un periodo; la curva necesita una
función pura nueva que agrupe los partes por mes en una sola pasada). La spec 043 dejó «Gantt y
valor ganado» fuera de alcance a propósito (`specs/043-planificacion-y-cumplimiento/spec.md:261`).

## 4. Dónde va cada vista (propuesta aprobada por Diego el 1-dic)

| Vista | Pantalla | Qué muestra |
| --- | --- | --- |
| **Gantt mensual** («programa de obra») | Planificación | Una barra por ítem, agrupadas por capítulo, del mes de inicio al último mes; relleno con el % ejecutado acumulado; raya de «hoy». |
| **Curva S** | Cumplimiento (resumen en Planificación) | Programado acumulado (vigente y línea base) contra ejecutado acumulado, mes a mes; % o pesos; frase de atraso o adelanto. |
| **Gantt semanal** («lookahead») | Plan semanal | Actividades × días lunes a sábado con la cantidad de cada día; las 4 semanas siguientes. Base para un PPC más adelante. |

Rutas: `/panel/proyectos/<obra>/planificacion`, `/cumplimiento`, `/plan-semanal`, montadas en
`src/features/empresas/paginas-de-empresa.tsx`.

## 5. Cómo se dibuja aquí

- **Sin librerías de gráficas ni de Gantt.** Las que hay son de pago (ApexGantt: sin versión gratis,
  marca de agua) o solo DOM. `react-native-svg` ya está en el proyecto; una dependencia nueva se
  pregunta antes (AGENTS.md).
- **Patrón a copiar:** `src/features/laboratorio/curva-granulometrica.tsx`. Márgenes y funciones de
  escala `x()`/`y()`, rejilla con `Line`, rótulos con `Text` de SVG, el eje vertical rotado con
  `transform="rotate(-90 …)"` escrito a mano (`rotation` falla en web), cada serie un `Polyline`,
  leyenda en un `View`, `accessibilityLabel` y estado vacío.
- **El color nunca es la única señal:** programado vigente en trazo continuo, línea base en rayas,
  ejecutado con marcadores; en el Gantt, el % escrito en la barra además del relleno.
- **Tokens del tema** (`@/constants/theme`: `Panel`, `TextoPanel`, `FuentePanel`, `Estado`,
  `Spacing`); nada de colores ni tamaños a mano. Atraso con `Estado` + texto.
- **Ancho:** el panel se mide contra `MaxContentWidthPanel` (1280). El Gantt es una **cuadrícula**
  (se desplaza a lo ancho dentro de su marco, como el cronograma de la planificación); la curva se
  adapta al ancho. Para obras largas, el Gantt mensual puede tener muchas columnas: la columna de
  ítems queda fija a la izquierda.
- **El cálculo va en el servidor** o en `src/shared/rules/`, nunca en la pantalla: la pantalla
  recibe las series listas, como hace `pantalla-cumplimiento.tsx`.

## 6. Fuentes

- INVIAS, Manual de interventoría de obra pública MSE-MN-01: programa de obra en Gantt; formato
  MSE-FR-22-10 de ejecución mensual física y financiera.
- Apéndices e informes de interventoría en SECOP: curva S como avance programado contra real,
  revisión semanal.
- Guía «Curva S de obra» (obrah.pro): no mezclar % con dinero; la curva programada cambia con cada
  modificación contractual.
- Last Planner System (tesis PUCP, UDEP, Uninorte): programa maestro, lookahead, plan semanal, PPC.
- Se revisaron y descartaron como skill: `alexgrebeshok-coder/ai-pmo-skills` (en ruso, genera
  Excel; su `progress-tracker` inspiró los umbrales del índice), `constructelligence-lab/construction-agent-skills`
  (sin Gantt ni curva S), `apexcharts/apexgantt-skill` (librería de pago).
