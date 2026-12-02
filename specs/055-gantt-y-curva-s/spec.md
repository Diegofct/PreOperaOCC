# Spec 055 — Gantt y curva S de la obra

> Estado: **Cumplida el 2026-12-02** (`validacion.md`: 81/81 RF vigentes en verde; los 3 s en producción, por medir al desplegar) · Aprobada el 2026-12-01 · **Cambio del 2026-12-01** tras la clarificación (RF-3, RF-4, RF-6, RF-8, RF-9, RF-18, RF-21, RF-23, RF-25, RF-31, RF-35, RF-36, RF-38, RF-39, RF-42 y RF-60 sustituidos; RF-61 a RF-94; al planificar, RF-95 a RF-97) · Fecha: 2026-12-01 · Pedido de la gerencia. Depende de la 043 (planificación y cumplimiento), la 044 (plan semanal) y la 045 (planificación en pantalla). Conocimiento de apoyo en la skill `gantt-y-curva-s`.

## Contexto y objetivo

La gerencia quiere que la Planificación mensual y el Plan semanal de cada obra se lean con las dos
herramientas que usa la obra civil: el **diagrama de Gantt** (qué se hace cuándo) y la **curva S**
(avance programado acumulado contra ejecutado acumulado). La interventoría las pide: el INVIAS exige
el programa de obra en Gantt, y la curva S es la forma corriente de mostrar si la obra va al día.
Hoy Kontrola tiene los datos —la planificación reparte cada ítem mes a mes, el plan semanal reparte
cada actividad día a día y los partes de obra dicen qué se ejecutó—, pero solo los muestra como
tablas de un periodo a la vez. Nadie puede ver de un vistazo cómo está planeada la obra completa ni
cuánto se ha desviado. Esta spec agrega esas vistas, de solo lectura, sobre los datos que ya existen.

## Usuarios / actores

- **Gerencia** y **Director de Proyectos** (panel web): ven el Gantt mensual y el resumen de la curva S en Planificación, la curva S completa en Cumplimiento (en % y en pesos) y el Gantt semanal en Plan semanal.
- **Director de Obra** (panel web): lo mismo, en sus obras.
- **Residente** (panel web): ve la curva S en Cumplimiento **solo en %**, sin ninguna cifra de plata, y el Gantt semanal en Plan semanal. No tiene acceso a Planificación, así que no ve el Gantt mensual.
- **Operador** (móvil): no cambia nada para él.
- **Demás cargos**: no tienen acceso a estos módulos y no cambia nada para ellos.

## Historias de usuario

- H1: Como gerente quiero ver el programa de obra como un Gantt, para saber qué ítems se ejecutan en cada mes y cuánto lleva cada uno.
- H2: Como gerente quiero ver la curva S de la obra, para saber de un vistazo si vamos adelantados o atrasados y cuánto.
- H3: Como director de proyectos quiero ver en la misma curva la línea base y la versión vigente, para saber cuánto se ha corrido la obra con las reprogramaciones.
- H4: Como director de obra quiero ver las próximas semanas como un Gantt día a día y compararlas con lo ejecutado, para planear y para ver en qué se falló.
- H5: Como gerente quiero el % de cumplimiento de cada plan semanal, para saber si los planes se están cumpliendo.
- H6: Como director de proyectos quiero las cifras de la curva S en el Excel del cumplimiento, para entregarlas a la interventoría.

## Requisitos funcionales (criterios de aceptación en EARS)

### Peso de cada ítem en el avance (H2, D1)

- RF-1: EL SISTEMA calcula el avance de la obra ponderando cada ítem por su valor a precio contractual.
- RF-2: EL SISTEMA calcula el valor programado de un ítem en un periodo como su cantidad programada en ese periodo por su precio contractual.
- ~~RF-3: EL SISTEMA calcula el valor ejecutado de un ítem en un periodo como la cantidad registrada en los partes de obra de ese periodo por su precio contractual.~~ **Sustituido por RF-61 (2026-12-01).**
- RF-61: EL SISTEMA calcula el valor ejecutado de un ítem en un día como la cantidad registrada en los partes de obra de ese día por el precio contractual de la versión de la planificación que regía ese día. (Cambio del 2026-12-01.)
- ~~RF-4: EL SISTEMA expresa el avance en % como el valor acumulado dividido por el valor total a precio contractual de los ítems de la planificación.~~ **Sustituido por RF-62 y RF-63 (2026-12-01).**
- RF-62: EL SISTEMA expresa en % las tres líneas de la curva S sobre un mismo total: el valor a precio contractual de los ítems de la versión vigente. (Cambio del 2026-12-01.)
- RF-63: CUANDO el total de la línea base es distinto del total de la versión vigente, EL SISTEMA deja que la línea base termine por debajo o por encima de 100 %. (Cambio del 2026-12-01.)
- RF-5: EL SISTEMA deja fuera de la curva S los rubros y los renglones indirectos.
- ~~RF-6: EL SISTEMA deja fuera de la curva S lo ejecutado en ítems que no están en la planificación.~~ **Sustituido por RF-64 (2026-12-01).**
- RF-64: EL SISTEMA deja fuera de la curva S lo ejecutado en un ítem que no estaba en la versión que regía el día del parte. (Cambio del 2026-12-01.)
- RF-7: CUANDO hay ejecutado en ítems que no están en la planificación, EL SISTEMA avisa junto a la curva cuántos ítems quedaron fuera.
- RF-95: MIENTRAS un mes está marcado como cumplido desde la primera planificación de la obra, EL SISTEMA cuenta en la curva S como ejecutado de ese mes lo que tenía programado, en lugar de lo de los partes de ese mes. (Cambio del 2026-12-01, al planificar.)
- RF-96: CUANDO la curva S cuenta meses marcados como cumplidos, EL SISTEMA avisa junto a ella cuáles meses se contaron así. (Cambio del 2026-12-01, al planificar.)
- RF-94: SI un ítem de la planificación no tiene precio contractual o lo tiene en cero, ENTONCES EL SISTEMA avisa junto a la curva cuántos ítems quedaron sin peso en el avance. (Cambio del 2026-12-01.)

### Curva S en Cumplimiento (H2, H3, D2, D5)

- ~~RF-8: EL SISTEMA muestra en Cumplimiento la curva S de la obra desde el arranque hasta el fin del plazo de la planificación vigente.~~ **Sustituido por RF-65 (2026-12-01).**
- RF-65: EL SISTEMA dibuja la curva S desde el primer mes con programado de la línea base o de la versión vigente hasta el último mes con programado de cualquiera de las dos. (Cambio del 2026-12-01.)
- ~~RF-9: EL SISTEMA dibuja en la curva S la línea del programado acumulado de la versión vigente.~~ **Sustituido por RF-66 (2026-12-01).**
- RF-66: EL SISTEMA dibuja la línea programada con el programado de la versión que regía cada día hasta hoy, y con el de la versión vigente desde mañana hasta el fin del plazo. (Cambio del 2026-12-01.)
- RF-10: EL SISTEMA dibuja en la curva S la línea del programado acumulado de la línea base.
- RF-11: EL SISTEMA toma como línea base la primera versión aprobada de la planificación que no esté anulada.
- RF-12: SI la línea base es la misma versión que la vigente, ENTONCES EL SISTEMA dibuja una sola línea programada y lo dice en la leyenda.
- RF-13: EL SISTEMA dibuja en la curva S la línea del ejecutado acumulado hasta el día de hoy.
- RF-14: EL SISTEMA permite elegir entre un punto por mes y un punto por semana de lunes a domingo.
- RF-15: EL SISTEMA muestra la curva S en % de avance al abrirla.
- RF-16: DONDE quien mira tiene permiso para ver cifras de plata del cumplimiento, EL SISTEMA permite cambiar la curva a pesos a precio contractual.
- RF-17: MIENTRAS quien mira es el Residente, EL SISTEMA no muestra ninguna cifra de plata en la curva S.
- RF-67: MIENTRAS quien mira es el Residente, EL SISTEMA no le muestra la línea base. (Cambio del 2026-12-01.)
- ~~RF-18: EL SISTEMA reparte el programado de un mes entre sus días hábiles para calcular el programado de una semana o de una fecha dentro del mes.~~ **Sustituido por RF-70 (2026-12-01).**
- RF-70: EL SISTEMA reparte el programado de un mes entre sus días de lunes a sábado que no sean festivos, como el informe de cumplimiento, para calcular el programado de una semana o de un día. (Cambio del 2026-12-01.)
- RF-19: MIENTRAS rige un plan semanal aprobado para una semana, EL SISTEMA toma su meta de cada día como el programado de la versión vigente para esa semana.
- RF-20: EL SISTEMA calcula el programado de la línea base solo con la línea base, sin los planes semanales.
- ~~RF-21: EL SISTEMA muestra junto a la curva la diferencia en puntos porcentuales entre el ejecutado acumulado y el programado acumulado de la versión vigente a la fecha de hoy.~~ **Sustituido por RF-71 (2026-12-01).**
- RF-71: EL SISTEMA muestra junto a la curva la diferencia en puntos porcentuales entre el ejecutado acumulado y el programado acumulado hasta el día de hoy en la hora de Colombia, contando los partes de hoy registrados hasta ese momento. (Cambio del 2026-12-01.)
- RF-22: EL SISTEMA dice esa diferencia en palabras, como «vamos 8 puntos atrasados» o «vamos 3 puntos adelantados».
- RF-72: MIENTRAS la obra va adelantada o atrasada menos de 5 puntos, EL SISTEMA muestra la diferencia con el estado «al día». (Cambio del 2026-12-01.)
- RF-73: MIENTRAS la obra va atrasada entre 5 y 15 puntos, EL SISTEMA muestra la diferencia con el estado «alerta». (Cambio del 2026-12-01.)
- RF-74: MIENTRAS la obra va atrasada más de 15 puntos, EL SISTEMA muestra la diferencia con el estado «crítico». (Cambio del 2026-12-01.)
- RF-75: EL SISTEMA escribe el nombre del estado además de marcarlo con su color. (Cambio del 2026-12-01.)
- ~~RF-23: EL SISTEMA muestra en cada punto de la curva, al señalarlo, el periodo, el programado acumulado de cada versión y el ejecutado acumulado.~~ **Sustituido por RF-92 (2026-12-01).**
- RF-92: CUANDO se pasa el puntero sobre un punto de la curva o se toca, EL SISTEMA muestra el periodo, el programado acumulado de cada línea y el ejecutado acumulado. (Cambio del 2026-12-01.)
- RF-24: EL SISTEMA distingue las tres líneas por su trazo además de por su color.
- ~~RF-25: CUANDO hoy es posterior al fin del plazo, EL SISTEMA extiende el eje del tiempo hasta hoy con el programado en su total.~~ **Sustituido por RF-76 (2026-12-01).**
- RF-76: CUANDO hoy es posterior al último mes con programado, EL SISTEMA extiende el eje del tiempo hasta hoy con cada línea programada en su valor final. (Cambio del 2026-12-01.)

### Resumen de la curva en Planificación (H2)

- RF-26: EL SISTEMA muestra en Planificación un resumen de la curva S mensual en % con la diferencia del RF-21.
- RF-27: EL SISTEMA ofrece desde ese resumen ir a la curva S completa en Cumplimiento.

### Gantt mensual en Planificación (H1)

- RF-28: EL SISTEMA muestra en Planificación el Gantt de la versión que se está mirando.
- RF-29: EL SISTEMA dibuja una fila por ítem de la planificación, agrupadas por capítulo.
- RF-30: EL SISTEMA dibuja la barra de cada ítem desde su mes de inicio hasta su último mes de ejecución.
- ~~RF-31: EL SISTEMA marca en la barra de cada ítem su avance, como la cantidad ejecutada acumulada a hoy dividida por la cantidad planeada del ítem.~~ **Sustituido por RF-77 (2026-12-01).**
- RF-77: EL SISTEMA marca en la barra de cada ítem su avance, como la cantidad ejecutada acumulada a hoy dividida por la medida real del ítem en la versión que se está mirando. (Cambio del 2026-12-01.)
- RF-97: EL SISTEMA suma al avance de cada ítem en el Gantt lo programado en los meses marcados como cumplidos, en lugar de lo de los partes de esos meses. (Cambio del 2026-12-01, al planificar.)
- RF-32: EL SISTEMA escribe el % de avance de cada ítem además de marcarlo en la barra.
- RF-33: EL SISTEMA marca en el Gantt el mes en curso.
- RF-34: CUANDO un ítem lleva ejecutado más que su cantidad planeada, EL SISTEMA muestra su avance con el % real, mayor que 100.
- ~~RF-35: CUANDO un ítem del Gantt tiene en el mes en curso o antes un avance menor que su programado acumulado a hoy, EL SISTEMA lo marca como atrasado con texto además de color.~~ **Sustituido por RF-78 (2026-12-01).**
- RF-78: CUANDO el avance de un ítem a hoy es 5 o más puntos menor que su programado acumulado a hoy, EL SISTEMA lo marca como atrasado con texto además de color. (Cambio del 2026-12-01.)
- ~~RF-36: EL SISTEMA muestra en el Gantt los rubros con su barra de meses, sin avance.~~ **Sustituido por RF-79 y RF-80 (2026-12-01).**
- RF-79: DONDE un rubro tiene mes de inicio y duración, EL SISTEMA lo muestra en el Gantt con su barra de meses y sin avance. (Cambio del 2026-12-01.)
- RF-80: SI un rubro no tiene mes de inicio, ENTONCES EL SISTEMA lo lista en el Gantt sin barra con el aviso «sin meses». (Cambio del 2026-12-01.)

### Gantt semanal en Plan semanal (H4, D3)

- RF-37: EL SISTEMA muestra en Plan semanal un Gantt de la semana en curso y de las 4 siguientes.
- ~~RF-38: EL SISTEMA dibuja en ese Gantt una fila por actividad, con una celda por día de lunes a sábado que lleva la cantidad programada de ese día.~~ **Sustituido por RF-83 a RF-86 (2026-12-01).**
- RF-83: EL SISTEMA dibuja en el Gantt semanal una fila por actividad con una celda por día de lunes a sábado. (Cambio del 2026-12-01.)
- RF-84: EL SISTEMA muestra en la celda de cada día marcado la cantidad programada de ese día. (Cambio del 2026-12-01.)
- RF-85: EL SISTEMA muestra los días no marcados del plan con el aviso «no se trabaja». (Cambio del 2026-12-01.)
- RF-86: CUANDO hay ejecutado en un día no marcado o en un domingo, EL SISTEMA lo muestra en ese día con el aviso «fuera del plan». (Cambio del 2026-12-01.)
- ~~RF-39: EL SISTEMA toma para cada semana el plan aprobado que rige.~~ **Sustituido por RF-87 y RF-88 (2026-12-01).**
- RF-87: EL SISTEMA toma para cada semana el plan aprobado que rige en ella. (Cambio del 2026-12-01.)
- RF-88: CUANDO un plan se aprobó después del lunes de su semana, EL SISTEMA muestra junto a él la fecha en que se aprobó. (Cambio del 2026-12-01.)
- RF-40: SI una semana solo tiene un plan en borrador, ENTONCES EL SISTEMA muestra ese borrador marcado «sin aprobar».
- RF-41: SI una semana no tiene plan, ENTONCES EL SISTEMA la muestra vacía con el aviso «sin plan».
- ~~RF-42: EL SISTEMA muestra también el Gantt del plan que se está mirando, aunque sea de una semana pasada.~~ **Sustituido por RF-81 y RF-82 (2026-12-01).**
- RF-81: CUANDO se elige un plan de la lista, EL SISTEMA muestra el Gantt de ese plan en lugar del de las cinco semanas, aunque sea de una semana pasada. (Cambio del 2026-12-01.)
- RF-82: EL SISTEMA permite volver desde el Gantt de un plan al de las cinco semanas. (Cambio del 2026-12-01.)
- RF-43: MIENTRAS un día ya pasó o es hoy, EL SISTEMA muestra en su celda lo programado y lo ejecutado según los partes de obra de ese día.
- RF-44: CUANDO lo ejecutado en un día pasado es menor que lo programado, EL SISTEMA marca la celda como no cumplida con texto además de color.
- RF-45: EL SISTEMA muestra las actividades que no corresponden a un ítem con lo programado, sin ejecutado, y con el aviso «no se mide».
- RF-89: CUANDO dos o más actividades de un plan son del mismo ítem, EL SISTEMA compara lo ejecutado del ítem en cada día con la suma de sus metas de ese día. (Cambio del 2026-12-01.)
- RF-90: EL SISTEMA muestra en las actividades que comparten ítem una nota que dice que lo ejecutado es del ítem entre todos sus frentes. (Cambio del 2026-12-01.)

### % de cumplimiento del plan semanal (H5, D6)

- RF-46: CUANDO la semana de un plan aprobado ya terminó, EL SISTEMA muestra en su Gantt el % de actividades cumplidas.
- RF-47: EL SISTEMA cuenta una actividad como cumplida si lo ejecutado en la semana es igual o mayor que su meta de la semana.
- RF-48: EL SISTEMA deja fuera del % de cumplimiento las actividades que no corresponden a un ítem y los rubros.
- RF-49: EL SISTEMA muestra el % de cumplimiento junto a cuántas actividades se cumplieron de cuántas, como «7 de 10».
- RF-91: EL SISTEMA cuenta las actividades de un plan que comparten ítem como una sola actividad del % de cumplimiento, cumplida si lo ejecutado del ítem en la semana alcanza la suma de sus metas. (Cambio del 2026-12-01.)
- RF-50: SI un plan anulado o un borrador tiene su semana terminada, ENTONCES EL SISTEMA no le calcula % de cumplimiento.

### Excel del cumplimiento (H6, D4)

- RF-51: CUANDO se exporta el cumplimiento a Excel, EL SISTEMA agrega una hoja con la tabla de la curva S en la periodicidad elegida.
- RF-52: EL SISTEMA pone en esa hoja una fila por periodo con el programado acumulado de la versión vigente, el de la línea base y el ejecutado acumulado, en %.
- RF-53: DONDE quien exporta tiene permiso para ver cifras de plata, EL SISTEMA agrega en esa hoja las mismas columnas en pesos a precio contractual.
- RF-68: SI quien exporta es el Residente, ENTONCES EL SISTEMA deja en la hoja de la curva solo la línea programada y el ejecutado, en %. (Cambio del 2026-12-01.)

### Reglas transversales

- RF-54: EL SISTEMA no permite editar nada desde el Gantt ni desde la curva S.
- RF-55: EL SISTEMA no cuenta como ejecutado lo de los partes de obra anulados.
- RF-56: CUANDO hay partes de obra abiertos en el periodo, EL SISTEMA los cuenta como ejecutado y lo avisa junto a la vista, igual que el informe de cumplimiento.
- RF-57: SI la obra no tiene planificación aprobada vigente, ENTONCES EL SISTEMA muestra en lugar de la curva y del Gantt mensual el aviso de que primero hay que aprobar una planificación.
- RF-58: SI la obra no tiene partes de obra, ENTONCES EL SISTEMA dibuja el ejecutado en cero hasta hoy.
- RF-59: EL SISTEMA muestra cada vista solo a quien tiene acceso al módulo donde vive, Planificación, Cumplimiento o Plan semanal, y solo para las obras que le tocan.
- ~~RF-60: EL SISTEMA calcula el avance, la diferencia y el % de cumplimiento en el servidor con las mismas reglas que el informe de cumplimiento.~~ **Sustituido por RF-93 (2026-12-01).**
- RF-93: EL SISTEMA calcula el avance, la diferencia y el % de cumplimiento con las mismas reglas que el informe de cumplimiento. (Cambio del 2026-12-01.)
- RF-69: EL SISTEMA muestra en cada vista la fecha y la hora en que se calcularon sus cifras. (Cambio del 2026-12-01.)

## Superficies afectadas

- [ ] **Móvil** — sin cambios.
- [x] **Panel web** — Planificación (Gantt mensual y resumen de la curva), Cumplimiento (curva S), Plan semanal (Gantt semanal y % de cumplimiento).
- [x] **API** — consultas de solo lectura del panel para las series de la curva, el Gantt y el % de cumplimiento; exportación del cumplimiento.
- [ ] **Sincronización** — sin cambios.
- [ ] **Datos** — sin cambios de esquema: todo sale de la planificación, los planes semanales y los partes de obra que ya existen.
- [x] **Reglas** — avance ponderado, series acumuladas, línea base, diferencia, avance por ítem y % de cumplimiento semanal; con casos nuevos en `verificar-reglas.ts`.

## Requisitos no funcionales

- Idioma: toda la interfaz en español, con meses y semanas en formato local («ene 2027», «sem. del 4 ene»).
- Cada vista abre en menos de 3 segundos en el panel de producción para una obra de 24 meses con 300 ítems y 2 años de partes.
- El color nunca es la única señal: trazos distintos en las líneas y texto en los atrasos y los incumplimientos.
- En una obra de 36 meses el Gantt mensual se desplaza a lo ancho dentro de su marco con la columna del ítem fija.
- La curva S cabe sin desplazar la página a lo ancho en una pantalla de 1280 px y en una de 390 px (spec 050).

## Casos límite

- **Sin señal**: no aplica. El operador no tiene ninguna de estas vistas, y el panel es de escritorio con conexión.
- **Evidencia firmada**: nada se modifica. Los partes anulados no cuentan (RF-55). Una planificación anulada no es línea base (RF-11). Un plan semanal anulado no rige ni tiene % de cumplimiento (RF-50).
- **Primer arranque**: una obra sin planificación aprobada muestra el aviso (RF-57). Una obra con planificación y sin partes dibuja el ejecutado en cero (RF-58).
- Ítems ejecutados que no están en la planificación: quedan fuera con aviso (RF-6, RF-7).
- Un ítem ejecutado por encima de lo planeado: se muestra con más de 100 % (RF-34).
- Una obra pasada de plazo: el eje llega hasta hoy (RF-25).
- La v1 anulada: la línea base pasa a la siguiente aprobada no anulada (RF-11).
- Una sola versión aprobada: una sola línea programada (RF-12).
- Una semana sin plan o con solo un borrador (RF-40, RF-41).
- Partes de obra abiertos: cuentan, con aviso (RF-56).
- Ítems sin precio de costo: no afectan, porque la curva va a precio contractual.
- Obra que empezó antes de Kontrola: los meses marcados como cumplidos cuentan como ejecutados con su programado, con aviso (RF-95 a RF-97).
- Ítems sin precio contractual: no pesan y se avisa (RF-94).
- Una versión nueva reescribe meses pasados: la línea programada conserva lo que regía cada día (RF-66).
- El precio contractual cambia entre versiones: lo ejecutado vale con el precio de su día (RF-61).
- La obra creció o se redujo entre versiones: la línea base termina por debajo o por encima de 100 % (RF-63).
- Dos frentes del mismo ítem en un plan semanal: se comparan juntos, con nota (RF-89 a RF-91).
- Trabajo en domingo o en un día no marcado: se muestra como «fuera del plan» (RF-86).
- Un plan aprobado a mitad de semana: se dice cuándo se aprobó (RF-88).
- Alguien aprueba una versión o cierra un parte mientras otro mira la vista: la vista dice cuándo se calcularon sus cifras y se pone al día al volver a abrirla (RF-69).

## Fuera de alcance

- Editar la planificación o el plan semanal desde el Gantt (arrastrar barras, cambiar fechas).
- Dependencias entre actividades y ruta crítica.
- Fechas por día en la planificación mensual: el Gantt mensual va por meses.
- Valor ganado completo con costos reales (índice de costo, proyección del costo final).
- Descargar el Gantt o la curva S como PDF o imagen (se puede imprimir desde el navegador).
- La gráfica de la evolución del % de cumplimiento semana a semana, y el análisis de causas de incumplimiento de Last Planner.
- Marcar a mano qué versión es la línea base.
- Una curva S de rubros o de indirectos.
- Registrar el frente de trabajo en el parte de obra, y repartir lo ejecutado de un ítem entre sus frentes.
- Que la vista se actualice sola mientras está abierta.
- Cualquier cambio en la app móvil.

## Criterios de finalización

- Cada RF tiene cómo comprobarse: caso en `scripts/verificar-reglas.ts` para el avance ponderado, las series, la línea base, la diferencia, el avance por ítem y el % de cumplimiento; paso de demo manual para lo de pantalla y el Excel.
- `npm run verificar`, `npm run typecheck` y `npm run lint` en verde.
- Demo manual del flujo principal, en una obra de prueba en la base de desarrollo:
  1. Aprobar una v1 y después una v2.
  2. Registrar partes en varios meses.
  3. Ver el Gantt mensual con su avance.
  4. Ver la curva S mensual y semanal, en % y en pesos, con las dos líneas programadas y la diferencia.
  5. Entrar como Residente y comprobar que no hay plata.
  6. Ver el Gantt semanal de las 5 semanas, con un borrador y una semana vacía.
  7. Ver un plan pasado con lo ejecutado y su % de cumplimiento.
  8. Exportar el Excel y revisar la hoja de la curva.

## Decisiones de Diego (2026-12-01)

- D1: el avance de la obra pondera cada ítem por su valor a precio contractual (como la interventoría).
- D2: la curva S tiene un punto por mes y un punto por semana, con selector.
- D3: el Gantt semanal muestra la semana en curso y las 4 siguientes, y compara con lo ejecutado.
- D4: solo en pantalla, y la tabla de la curva S en el Excel del cumplimiento; el PDF queda fuera.
- D5: la línea base es la primera versión aprobada que no esté anulada.
- D6: el plan semanal muestra el % de actividades cumplidas de cada semana terminada.
- D7: la línea programada muestra lo que regía cada día y, de hoy en adelante, la versión vigente (RF-66).
- D8: lo ejecutado vale con el precio contractual de la versión de su día (RF-61).
- D9: las actividades del mismo ítem se comparan y se cuentan juntas (RF-89 a RF-91).
- D10: el Residente ve la línea programada y el ejecutado en %, sin la línea base (RF-67, RF-68).
- D11: las tres líneas en % van sobre el total de la versión vigente (RF-62, RF-63).
- D12: un ítem se marca atrasado desde 5 puntos (RF-78).
- D13: la diferencia de la obra tiene estados: al día por debajo de 5 puntos de atraso, alerta de 5 a 15 y crítico por encima de 15 (RF-72 a RF-75).
- D14 (al planificar): los meses marcados como cumplidos al aprobar la primera planificación cuentan como ejecutados con lo que tenían programado (RF-95 a RF-97).
- Previas: curva en % por defecto con selector a pesos (el Residente solo %); dos líneas programadas, vigente y línea base; solo lectura.

## Dudas abiertas

Sin dudas abiertas: las tres de la redacción y las cuatro de la clarificación se resolvieron el 2026-12-01 (D7 a D13); la de los meses ya cumplidos, al planificar (D14).
