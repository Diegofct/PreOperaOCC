# Validación — Spec 055, Gantt y curva S de la obra

> Fecha: 2026-12-02 · Fase 7 del flujo SDD · Tarea T20

Recorrido RF por RF de la spec, con lo que de verdad se ejecutó. Los 16 RF sustituidos el 2026-12-01
(RF-3, 4, 6, 8, 9, 18, 21, 23, 25, 31, 35, 36, 38, 39, 42 y 60) no se validan: los cubren los que los
reemplazaron. Quedan **81 RF vigentes**.

## Lo que se ejecutó

| Comando | Resultado |
| --- | --- |
| `npm run verificar` | **1215 verificaciones correctas**, 38 de la spec 055 |
| `npm run typecheck` | sin errores (salida 0) |
| `npm run lint` | sin hallazgos (salida 0) |

No se tocó el esquema, ni la base del teléfono, ni ningún secreto: no hacía falta `db:generate` ni
`expo export`.

Demo manual (T19, 2026-12-02) en `neondb`, con dos obras sembradas y borradas al final:
**PRUEBA-055** (41 ítems, v1 reemplazada con un mes marcado como cumplido, v2 vigente con +10 % de
precio, partes en oct, nov y dic, planes semanales) y **PRUEBA-055-G** (300 ítems × 24 meses, 284 partes).
Las comprobaciones de pantalla de T11 a T17 se hicieron en Chrome sobre PRUEBA-043, y las de permisos
de T8 a T10 con `curl`. El detalle de cada paso está en las notas de `tareas.md`.

## RF por RF

«Caso» es `scripts/verificar-reglas.ts:línea`. «Demo» es el paso de la T19 o la comprobación en Chrome
de la tarea indicada.

### Peso de cada ítem en el avance

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-1 | Caso 24825 (cantidad × precio) y 24913 (el total pondera por valor) | verde |
| RF-2 | Caso 24825 | verde |
| RF-5 | Por construcción: `curva-s.ts` solo lee los ítems, nunca rubros ni indirectos. Demo: PRUEBA-055 tenía 5 rubros fuera de la curva | verde (sin caso propio) |
| RF-7 | Caso 24839 | verde |
| RF-61 | Caso 24825 | verde |
| RF-62 | Caso 24913 | verde |
| RF-63 | Caso 24913. Demo: la base terminó en 90,91 % con la v2 un 10 % más cara | verde |
| RF-64 | Caso 24839 | verde |
| RF-94 | Caso 24858. Demo: «1 ítem de la planificación no tiene precio contractual» | verde |
| RF-95 | Caso 24878. Demo: sep-2026 con ejecutado = programado | verde |
| RF-96 | Caso 24878. Demo: el aviso del mes de septiembre | verde |

### Curva S en Cumplimiento

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-10 | Caso 24762. Demo: línea base aparte | verde |
| RF-11 | Caso 24747 | verde |
| RF-12 | Caso 24747 y 24913. Demo T11 y T19: la leyenda dice «la línea base es la misma versión» | verde |
| RF-13 | Caso 24938. Demo | verde |
| RF-14 | Caso 24938. Demo: Semana y Mes | verde |
| RF-15 | Demo T13 y T19: abre en % | verde |
| RF-16 | Demo T13 y T19: el botón «Pesos» con gerencia | verde |
| RF-17 | Caso 24980 y 25278. Demo: el Residente no tiene «Pesos» ni «$», y la red no trae `pesos` | verde |
| RF-19 | Caso 24786 | verde |
| RF-20 | Caso 24786 | verde |
| RF-22 | Demo: «Vamos 0,8 puntos atrasados», «Vamos 9 puntos atrasados» | verde |
| RF-24 | Demo T11: las tres líneas se distinguen en escala de grises (continua, rayas y la del ejecutado) | verde |
| RF-65 | Caso 24807 | verde |
| RF-66 | Caso 24762 | verde |
| RF-67 | Caso 24980. Demo: sin «Línea base» para el Residente | verde |
| RF-70 | Caso 24725 y 24786 | verde |
| RF-71 | Caso 24938. Demo: «contando los partes registrados hoy» | verde |
| RF-72 | Caso 24971. Demo: «Al día» en PRUEBA-055 | verde |
| RF-73 | Caso 24971. Demo: «Alerta» en PRUEBA-055-G (−9) | verde |
| RF-74 | Caso 24971. Demo: «Crítico» en PRUEBA-055-G (−21,6) | verde |
| RF-75 | Demo: el estado va escrito («Al día», «Alerta», «Crítico») | verde |
| RF-76 | Caso 24807 | verde |
| RF-92 | Demo T12: al pasar el puntero y al tocar sale el periodo con las tres cifras | verde |

### Resumen de la curva en Planificación

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-26 | Demo T14 y T19: resumen mensual en % con la diferencia, en la vigente | verde |
| RF-27 | Demo T14: «Ver la curva completa en Cumplimiento» abre Mes | verde |

### Gantt mensual en Planificación

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-28 | Demo T15 y T19: el Gantt de la versión que se mira (v2; también en un borrador) | verde |
| RF-29 | Caso 25027. Demo | verde |
| RF-30 | Caso 25027. Demo T15 | verde |
| RF-32 | Demo: «Avance 10 % · programado a hoy 11,6 %» | verde |
| RF-33 | Caso 25027. Demo: «en curso» en dic-2026 | verde |
| RF-34 | Caso 25046 | verde |
| RF-77 | Caso 25046 | verde |
| RF-78 | Caso 25057. Demo: 3 «Atrasado» en PRUEBA-055 y 25 en PRUEBA-055-G | verde |
| RF-79 | Caso 25074. Demo: los 5 rubros con «Sin avance: es un rubro» | verde |
| RF-80 | Caso 25074. En pantalla no se vio: ningún rubro de prueba carecía de meses | verde en la regla; pantalla sin ver |
| RF-97 | Caso 25068 | verde |

### Gantt semanal en Plan semanal

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-37 | Caso 25208. Demo T17 y T19: las cinco semanas | verde |
| RF-40 | Caso 25208. Demo: 14-dic «Sin aprobar» | verde |
| RF-41 | Caso 25208. Demo: 7, 21 y 28-dic «Sin plan» | verde |
| RF-43 | Caso 25155 y 25176. Demo: «Prog.» y «Ejec.» por día | verde |
| RF-44 | Caso 25155. Demo: mié a sáb «No cumplida» | verde |
| RF-45 | Caso 25187. Demo: «No se mide» en lo que no es ítem | verde |
| RF-81 | Demo T17 y T19: «Ver» del 23-nov muestra su Gantt aunque ya pasó | verde |
| RF-82 | Demo T17: «Ver las cinco semanas» vuelve y limpia la dirección | verde |
| RF-83 | Caso 25129. Demo | verde |
| RF-84 | Caso 25129. Demo | verde |
| RF-85 | Caso 25129. Demo T16: «No se trabaja» | verde |
| RF-86 | Caso 25129. Demo: columna «dom 29 nov» con «Fuera del plan» | verde |
| RF-87 | Caso 25208 | verde |
| RF-88 | Caso 25208. Demo: «Aprobado el 1-dic, con la semana ya empezada» | verde |
| RF-89 | Caso 25155. Demo: lun y mar sin «No cumplida» (500 ≥ 250 + 250) | verde |
| RF-90 | Caso 25155. Demo: la nota en «1. Norte» y «2. Sur» | verde |

### % de cumplimiento del plan semanal

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-46 | Caso 25236. Demo: «Cumplimiento de la semana: 0 % …» en el 23-nov | verde |
| RF-47 | Caso 25236 | verde |
| RF-48 | Caso 25236 | verde |
| RF-49 | Caso 25236. Demo: «(0 de 1 actividad cumplida)» | verde |
| RF-50 | Caso 25264 | verde |
| RF-91 | Caso 25256. Demo: los dos frentes cuentan como 1 actividad | verde |

### Excel del cumplimiento

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-51 | Caso 25302 y 25349. Demo T18 y T19: la hoja «Curva S» por mes y por semana | verde |
| RF-52 | Caso 25302 y 25333 | verde |
| RF-53 | Caso 25302. Demo: 7 columnas para gerencia | verde |
| RF-68 | Caso 25341. Demo: 3 columnas para el Residente, sin hojas de plata | verde |

### Reglas transversales

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-54 | Por construcción: las tres rutas nuevas son solo `GET` y las vistas no tienen controles de edición | verde |
| RF-55 | Caso 24701 y 24839. Demo: el parte anulado de 99 999 no contó | verde |
| RF-56 | Caso 24839 | verde |
| RF-57 | Caso 24747 y 24908. Demo T11 y T15: el aviso sin planificación | verde |
| RF-58 | Caso 24938 | verde |
| RF-59 | Demo T8 a T10 con `curl`: sin cookie 401, almacenista 403, otra obra 404, Residente 403 en el Gantt mensual. Las rutas abren con `requerirPermiso` del módulo | verde |
| RF-69 | Demo: «Calculado el …» en las tres vistas y «generada el …» en el Excel | verde |
| RF-93 | Caso 24701 y 25004 | verde |

**81 de 81 RF vigentes en verde.** RF-80 está en verde por su caso, pero no se vio en pantalla.

## Requisitos no funcionales

| Requisito | Resultado |
| --- | --- |
| Interfaz en español, meses locales | verde: «may 26», «lun 23 nov», «Noviembre de 2026» |
| Menos de 3 s en **producción**, obra de 24 meses y 300 ítems | **pendiente**: en desarrollo cada petición tarda 0,9–2 s (una vez 3,9 s); hay que medir en el VPS al desplegar. Ver la observación 1 |
| El color nunca solo | verde: trazos distintos y texto en «Atrasado», «No cumplida», «Fuera del plan» y los estados |
| Gantt mensual con columna fija y desplazamiento dentro del marco | verde (T15) |
| La curva cabe en 1280 y 390 px | verde (T13, T19) |

## Alcance

- **No se hizo nada fuera de la spec**: tres rutas `GET`, las vistas y la hoja del Excel. La única
  decisión de presentación de más es que, cuando la línea base es la misma versión, su columna del Excel
  repite la programada en lugar de quedar vacía.
- **Lo declarado fuera de alcance sigue fuera**: no se edita desde el Gantt, no hay dependencias ni
  ruta crítica, el Gantt mensual va por meses, no hay valor ganado, no se descarga el Gantt ni la curva
  como PDF o imagen, no hay gráfica del cumplimiento semana a semana, no se elige la línea base a mano,
  no hay curva de rubros, el parte no registra frentes, la vista no se actualiza sola y el móvil no
  cambió.

## Constitución

| Principio | Resultado |
| --- | --- |
| 1. Local-first | no aplica: el móvil no cambió |
| 2. La spec manda | se cumple (ver Alcance) |
| 3. Una regla, un solo sitio | se cumple: `shared/rules/curva-s.ts` y `gantt.ts`, puros; el ejecutado sale de la misma cuenta que el informe (caso 24701) |
| 4. Nada se borra | se cumple: solo lectura. Los datos de prueba se borraron solo de `neondb`, como pide la T19 |
| 5. Puerta de calidad | se cumple: los tres comandos en verde en cada tarea |
| 6. Fronteras duras | se cumple: no se importa la base local ni se lee ningún secreto nuevo |
| 7. Español y diseño | se cumple: sin colores ni tamaños escritos a mano en los seis componentes nuevos |
| 8. Sin dependencias nuevas | se cumple: `package.json` no cambió |

## Observaciones para Diego

No contradicen la spec, pero conviene decidirlas:

1. **En Cumplimiento la curva espera al informe.** La pantalla no pinta nada debajo del encabezado
   hasta que carga el informe del periodo, y la curva está ahí. Su petición empieza cuando el informe
   termina: en desarrollo, la curva sale ≈6,5 s después de entrar. Es lo más probable que rompa el
   requisito de 3 s en producción. El arreglo es sacar la curva de esa espera, como un cambio pequeño.
2. **La línea programada puede pasar de 100 %.** RF-19 manda la meta del plan semanal en su semana; si
   el plan programa más que el mes, la curva termina por encima (101,38 % en la demo).
3. **Plan aprobado tarde.** Los días de la semana anteriores a la aprobación también se marcan «No
   cumplida» (T17). RF-88 solo pide decir la fecha.
4. **El Residente ve el aviso de precio contractual.** No lleva ninguna cifra (RF-17 se cumple), pero
   habla de precio.
5. **Sin comprobar**: la fluidez al desplazar el Gantt de 300 ítems. El Chrome de las pruebas frenaba
   la pestaña en cualquier pantalla (también en Bitácoras), así que no se pudo medir.

**Decisión de Diego (2026-12-02):** las observaciones 1 y 4 se arreglaron en la **T21**, sin tocar la
spec. La curva ya no espera al informe: en la obra grande llega a los 4,1 s de cargar la página, contando
el arranque del panel, en vez de ≈6,5 s. Al Residente el aviso ya no menciona el precio. La 2 se deja
así, porque es información real. La 3 se consulta con OCC antes de cambiar la regla. La 5 la revisa
Diego en producción, con una obra real.

## Veredicto

**Sí, la spec está cumplida: 81 de 81 RF vigentes en verde.** Queda pendiente medir los 3 s en
producción al desplegar, con la observación 1 como riesgo concreto.
