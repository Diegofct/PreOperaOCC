# Tareas — Spec 055, Gantt y curva S de la obra

Tareas de menos de 30 minutos, ordenadas por dependencia. Cada una lleva los RF que
cubre y una línea `Hecho cuando:` que se pueda comprobar sin interpretar.

**Se implementa una tarea cada vez** (`/sdd:implementar T1`), y al terminarla se para.
Ninguna tarea se marca sin `npm run verificar`, `npm run typecheck` y `npm run lint`
en verde.

Sin esquema ni migraciones. El orden: primero las reglas puras con sus casos (T1–T7), luego el
servidor y las rutas (T8–T10) y al final las pantallas y el Excel (T11–T18). Las pruebas con datos van
en `neondb` (desarrollo), nunca en `preoperaocc`.

### Reglas puras

- [x] T1. En `cumplimiento-de-obra.ts`, exportar `esDiaDeReparto` y `llaveDeActividad` y agregar
      `ejecutadoPorDiaYLlave(partes)`. `sumarPorLlave` pasa a sumar ese mapa, sin cambiar su resultado.
      (RF-55, RF-93)
      Hecho cuando:
      - `verificar-reglas.ts` tiene un caso con partes de varios días, uno anulado y una actividad sin
        capítulo, donde el mapa diario sumado da lo mismo que `sumarPorLlave`, y el anulado no aparece;
      - los casos existentes del cumplimiento siguen pasando sin tocarlos;
      - los tres comandos están en verde.
- [x] T2. `src/shared/rules/curva-s.ts`, primera parte: elegir la vigente y la línea base, el eje de días,
      el programado cosido día a día y el de la línea base. (RF-10 a RF-12, RF-19, RF-20, RF-57, RF-65,
      RF-66, RF-70, RF-76)
      Hecho cuando hay casos en verde para:
      - la v1 anulada, donde la base es la v2;
      - base y vigente iguales, que da `mismaLinea`;
      - sin vigente, que da `sinPlanificacion`;
      - una v2 que reescribe un mes pasado: el cosido conserva lo de la v1 en los días en que regía;
      - un plan semanal aprobado que manda en sus días en el cosido y no en la base;
      - domingo y festivo, sin programado;
      - el eje desde el primer mes de cualquiera de las dos versiones;
      - una obra pasada de plazo, cuyo eje llega hasta hoy;

      y los tres comandos están en verde.
- [x] T3. `curva-s.ts`, segunda parte: el ejecutado día a día valorado con el precio contractual del día,
      lo de fuera, los ítems sin peso y los meses marcados como cumplidos. (RF-1, RF-2, RF-7, RF-55,
      RF-56, RF-61, RF-64, RF-94 a RF-96)
      Hecho cuando hay casos en verde para:
      - un precio que cambia de la v1 a la v2, donde cada parte vale con el de su día;
      - un ítem que no estaba en la versión del día, que no suma y queda en `fuera`;
      - un ítem con contractual 0 o nulo, que no pesa y queda contado en `sinPeso`;
      - un parte anulado, que no cuenta;
      - un parte abierto, que cuenta y aparece en `diasAbiertos`;
      - un mes marcado, donde el ejecutado es igual al programado cosido de sus días, ignora sus
        partes y queda anotado;

      y los tres comandos están en verde.
- [x] T4. `curva-s.ts`, tercera parte: total de la vigente, %, puntos por mes y por semana, diferencia a
      hoy y su estado, y `curvaSinPlata`. (RF-14, RF-15, RF-17, RF-21, RF-22, RF-58, RF-62, RF-63,
      RF-67, RF-71 a RF-75)
      Hecho cuando hay casos en verde para:
      - una obra que creció, donde la base termina por debajo de 100;
      - una que se redujo, donde la base termina por encima de 100;
      - puntos mensuales y semanales con una semana partida entre dos meses, más el punto de hoy;
      - el ejecutado sin puntos después de hoy;
      - sin partes, el ejecutado en 0;
      - los bordes de atraso 4,9 (al día), 5 y 15 (alerta) y 15,1 (crítico), y un adelanto, que es «al
        día»;
      - `curvaSinPlata`, que no trae las claves `pesos` ni `base`;
      - el control del plan: el programado de un mes de la curva sin planes es igual al programado
        mensual del informe de cumplimiento pasado a pesos;

      y los tres comandos están en verde.
- [x] T5. `src/shared/rules/gantt.ts`, Gantt mensual: filas por capítulo, meses de la barra, avance del
      ítem (con los meses marcados), programado a hoy, atraso y rubros. (RF-28 a RF-34, RF-77 a RF-80,
      RF-97)
      Hecho cuando hay casos en verde para:
      - la barra de `mesInicio` + `tiempoEjecucion`;
      - un avance mayor que 100;
      - un ítem sin `medidaReal`, que va sin avance;
      - un atraso de 4,9 (sin marca) y de 5 (atrasado);
      - un mes marcado, que suma su programado al avance;
      - un rubro con meses y uno sin ellos, que da `sinMeses`;
      - las columnas y el `mesActual`;

      y los tres comandos están en verde.
- [x] T6. `gantt.ts`, Gantt semanal de un plan: días, celdas, frentes del mismo ítem, días no cumplidos,
      trabajo fuera del plan y actividades que no se miden. (RF-43 a RF-45, RF-83 a RF-86, RF-89, RF-90)
      Hecho cuando hay casos en verde para:
      - un día no marcado, que da `noSeTrabaja`;
      - trabajo en domingo, que agrega el domingo con `fueraDelPlan`;
      - trabajo en un día no marcado, con `fueraDelPlan`;
      - dos frentes del mismo ítem, comparados contra la suma y con `compartido`;
      - un día pasado con menos de lo programado, que da `noCumplida`;
      - hoy con menos de lo programado, que no se marca todavía;
      - un día futuro, sin ejecutado;
      - una actividad `fuera`, con `noSeMide`;

      y los tres comandos están en verde.
- [x] T7. `gantt.ts`, las cinco semanas y el % de cumplimiento: qué plan toca a cada semana, borrador «sin
      aprobar», semana vacía, aprobado a mitad de semana y el % de cumplimiento. (RF-37, RF-40, RF-41,
      RF-46 a RF-50, RF-87, RF-88, RF-91)
      Hecho cuando hay casos en verde para:
      - cinco semanas desde el lunes de hoy;
      - una vigente, un borrador con `sinAprobar` y una vacía;
      - un plan aprobado un miércoles, que lleva su fecha;
      - el % de un plan terminado con 7 de 10 cumplidas, sin contar las de `fuera` ni los rubros;
      - dos frentes del mismo ítem, que cuentan como uno;
      - un anulado, un borrador y una semana en curso, sin %;

      y los tres comandos están en verde.

### Servidor y rutas

- [x] T8. La curva en el servidor y su ruta: `versionesDeLaObra` con el estado; `curvaDeLaObra` y
      `curvaParaLaPersona` en `servidor/cumplimiento.ts`; `CurvaRespuesta` y el esquema del pedido en
      `panel/planificacion.ts`; `GET /api/panel/cumplimiento/curva`; `api.cumplimiento.curva`. (RF-8 a
      RF-25, RF-59, RF-67, RF-69, RF-93)
      Hecho cuando:
      - con `npm run web` reiniciado, en una obra de prueba de `neondb` con una planificación aprobada y
        partes, `curl` con la sesión de gerencia da 200 con puntos, `hoy`, `avisos` y `calculadoEn`;
      - con la del Residente da 200 sin `pesos` ni `base` en el JSON crudo;
      - sin cookie da 401, un almacenista da 403 y una obra fuera de alcance da 404;
      - el informe existente de `GET /cumplimiento` responde igual que antes;
      - los tres comandos están en verde.
- [x] T9. El Gantt mensual en el servidor y su ruta: `servidor/gantt.ts` de la planificación, `GanttMensual`,
      `GET /api/panel/planificaciones/[id]/gantt` y `api.planificaciones.gantt`. (RF-28 a RF-36, RF-59,
      RF-77 a RF-80, RF-97)
      Hecho cuando:
      - `curl` como Director de Obra sobre la vigente de la obra de prueba da 200 con capítulos, meses,
        avances y `mesActual`, y sobre un borrador también;
      - el Residente da 403 y una planificación de otra obra da 404;
      - los tres comandos están en verde.
- [x] T10. El Gantt semanal en el servidor y su ruta: `plan-semanal/servidor/gantt.ts`, `GanttSemanal`,
      `GET /api/panel/planes-semanales/gantt` con `plan=` opcional y `api.planesSemanales.gantt`. (RF-37 a
      RF-50, RF-59, RF-81, RF-87, RF-88)
      Hecho cuando:
      - `curl` sin `plan` da 200 con cinco semanas;
      - con el `plan` de una semana pasada da 200 con su comparación y su %;
      - el Residente da 200 sin ninguna cifra de plata;
      - un plan de otra obra da 404 y un almacenista da 403;
      - los tres comandos están en verde.

### Pantallas y Excel

- [x] T11. La gráfica `grafica-curva-s.tsx` en SVG: ejes, rejilla, las tres líneas con trazo distinto, la
      raya de hoy, la leyenda y el estado vacío, siguiendo `curva-granulometrica.tsx` y los tokens del
      tema. (RF-9, RF-10, RF-12, RF-13, RF-24, RF-76)
      Hecho cuando:
      - montada provisionalmente en Cumplimiento con la respuesta de T8, en Chrome se ven las tres
        líneas distinguibles en escala de grises, la leyenda dice cuál es cuál y con `mismaLinea` dice
        que es una sola;
      - sin planificación muestra el aviso;
      - `grep` no encuentra colores ni tamaños escritos a mano en el archivo;
      - los tres comandos están en verde.
- [x] T12. El detalle de un punto: franjas `Pressable` por periodo con `onHoverIn` y `onPress`. (RF-92)
      Hecho cuando:
      - en Chrome, pasar el ratón por un periodo muestra el periodo, el programado de cada línea y el
        ejecutado;
      - a 390 px, tocarlo muestra lo mismo;
      - los tres comandos están en verde.
      Notas de ejecución (2026-12-02): el detalle vive dentro de `GraficaCurvaS` (no por `children`, que
      se quitó junto con `EscalaDeLaCurva`), así Cumplimiento y Planificación lo muestran igual. Probado
      en PRUEBA-043 por semana: con el ratón, las cifras coinciden con la API (23–29 nov: 7,61 / 10,45 /
      4,93 %) y el detalle se va al salir; a 390 px, con un toque (puntero táctil), sale lo mismo y la
      tarjeta se pone a la izquierda. En el periodo en curso la nota dice «Programado al cierre de la
      semana; ejecutado hasta hoy», porque el programado no es a hoy. Para la T13: a 390 px la curva
      semanal deja franjas de ~3 px (contiguas, así que el dedo siempre cae en una semana, pero es poco
      preciso), y la tarjeta tapa el rótulo «Hoy» mientras está abierta.
- [x] T13. La sección de la curva en Cumplimiento (`seccion-curva-s.tsx`): usa el selector Semana / Mes
      que ya existe; tiene un selector % / pesos que solo aparece si la respuesta trae pesos; muestra la
      diferencia en palabras con su estado escrito, los avisos (fuera, sin peso, meses contados, partes
      abiertos), la nota de los planes semanales y la hora del cálculo. (RF-7, RF-14 a RF-17, RF-19,
      RF-21, RF-22, RF-56, RF-69, RF-71 a RF-75, RF-94, RF-96)
      Hecho cuando:
      - en Chrome, como gerencia, cambiar a «Mes» y a «Pesos» redibuja la curva;
      - la frase dice «vamos N puntos atrasados» con «al día», «alerta» o «crítico» escrito;
      - como Residente no aparece el selector de pesos ni la línea base;
      - el informe de abajo sigue igual;
      - los tres comandos están en verde.
      Notas de ejecución (2026-12-02): reemplaza a `CurvaProvisional`. Probado en PRUEBA-043: como
      gerencia, «Pesos» y «Mes» redibujan (88 semanas → 20 meses, los pesos se mantienen); la frase dice
      «Vamos 3,5 puntos atrasados» con «Al día» escrito; salen los cuatro avisos (1 fuera, 1 sin peso,
      octubre de 2026 contado, 1 parte abierto), la nota de los planes semanales y «Calculada el 2 de
      diciembre de 2026 a las 11:29»; el informe de abajo sigue. Como Residente: sin selector de pesos,
      sin línea base y sin ningún «$» en la sección. Los textos de «Alerta» y «Crítico» solo se vieron en
      el código (la obra de prueba está al día); se ven en la demo (T19) con una obra atrasada. La curva
      no sigue la fecha elegida, solo Semana / Mes: es la obra entera y la diferencia es siempre a hoy.
      En periodos futuros el detalle dice «Aún no llega» en el ejecutado.
- [x] T14. El resumen de la curva en Planificación (`resumen-curva-s.tsx`): la curva mensual en %, la
      diferencia y el enlace a Cumplimiento, solo en la versión vigente. (RF-26, RF-27)
      Hecho cuando:
      - en Chrome el detalle de la vigente muestra el resumen, y el enlace abre Cumplimiento con la curva
        mensual;
      - un borrador no lo muestra;
      - los tres comandos están en verde.
      Notas de ejecución (2026-12-02): la frase de la diferencia es la misma de Cumplimiento
      (`DiferenciaDeLaCurva`, exportada de `seccion-curva-s.tsx`). El resumen va antes de lo comprometido.
      Probado en PRUEBA-043 v9: curva de 20 meses en %, «Vamos 3,5 puntos atrasados · Al día» y el botón
      «Ver la curva completa en Cumplimiento». FALLA ENCONTRADA Y ARREGLADA: el enlace llegaba con
      `?periodo=mes` pero Cumplimiento abría en «Semana», porque `useParametroDeDireccion` lee
      `window.location` al montarse y con `router.push` la dirección todavía no cambió (lo mismo que
      Requisiciones en la 048). `pantalla-cumplimiento.tsx` ahora toma también `periodo` de
      `useLocalSearchParams`, solo cuando llega un enlace nuevo; probado: abre en «Mes» y el selector
      «Semana» sigue funcionando. El borrador v2 de PRUEBA-043-C no muestra el resumen. Fuera de esta
      tarea: cualquier otra pantalla con `useParametroDeDireccion` tiene la misma falla si algún día se
      le enlaza desde dentro de la app; quizá convenga arreglarlo en el propio ayudante.
- [x] T15. El Gantt mensual en pantalla (`gantt-mensual.tsx`), montado en `detalle-planificacion.tsx`:
      capítulos, barras, % escrito, mes en curso, «atrasado», rubros y «sin meses», con la columna del
      ítem fija y desplazamiento a lo ancho dentro del marco. (RF-28 a RF-36, RF-77 a RF-80)
      Hecho cuando:
      - en Chrome, en la obra de prueba, se ve el Gantt de la versión elegida;
      - al desplazarlo a lo ancho la columna del ítem no se mueve;
      - un ítem atrasado lleva la palabra «atrasado»;
      - a 390 px la página no se desplaza a lo ancho;
      - los tres comandos están en verde.
      Notas de ejecución (2026-12-02): vistas, no `Tabla`, porque `Tabla tipo="cuadricula"` no tiene
      columna fija ni filas de capítulo; la celda del ítem se pega con `position: sticky` (solo web). Va
      después del resumen de la versión, en cualquier estado, con llave `${id}-${version}` para que se
      vuelva a pedir al guardar un borrador. `momentoDelCalculo` se exportó de `seccion-curva-s.tsx`
      para escribir la hora igual en la curva y en los Gantt. Probado en PRUEBA-043 v9: capítulos,
      barras, «Avance 5,6 % · programado a hoy 33,8 %» con «Atrasado» (20 atrasados), «Sin medida» en
      los que no tienen, «dic 26 en curso»; desplazado 440 px a lo ancho, la columna del ítem se queda;
      a 390 px la página mide 390. El borrador v2 de PRUEBA-043-C dice que aún no tiene meses. Dos
      ajustes durante la prueba: (1) dos filas del mismo capítulo traen la misma `llave` (un ítem sin
      número): las llaves de React llevan ahora la posición; (2) el mes en curso iba relleno de azul en
      todas las filas y la barra gris casi no se veía: ahora solo la cabecera va rellena y las filas
      llevan dos rayas azules. No se vio un rubro «sin meses» en pantalla: la obra de prueba no tiene
      ninguno; se revisa en la demo (T19). Ojo: la captura completa de Chrome no dibujaba la barra en la
      columna del mes en curso, pero el acercamiento 1:1 sí; el DOM confirma que la barra está.
- [x] T16. El Gantt semanal en pantalla (`gantt-semanal.tsx`): filas por actividad, celdas con programado
      y ejecutado, «no se trabaja», «fuera del plan», «no se mide», la nota de frentes compartidos, la
      marca de incumplido con texto y el % de cumplimiento como «7 de 10». (RF-38, RF-43 a RF-46, RF-49,
      RF-83 a RF-86, RF-89, RF-90)
      Hecho cuando:
      - montado con la respuesta de T10 de un plan pasado de la obra de prueba, en Chrome se ven todas
        esas marcas escritas y el %;
      - los tres comandos están en verde.
      Notas de ejecución (2026-12-02): `GanttDeLaSemana` dibuja una `SemanaDelGantt` (cumplimiento + días);
      lo que es de la semana —«sin plan», «sin aprobar», aprobado tarde, elegir— queda para la T17. La
      columna de la actividad usa el `PEGADA_A_LA_IZQUIERDA` que ahora exporta `gantt-mensual.tsx`.
      Montado PROVISIONALMENTE en `pantalla-plan-semanal.tsx` (`GanttProvisional`, sección «Gantt semanal
      (provisional)»): la T17 lo reemplaza. Probado en PRUEBA-043 con el plan vigente del 16-nov
      (`01a1cba2-6f95-7148-a173-5aca7a6ccf3a`), el único que reúne casi todo: «Cumplimiento de la semana:
      0 % (0 de 1 actividad cumplida)», «No se trabaja» el lunes, «Prog. 4 / Ejec. 0» con «No cumplida»,
      la nota de frentes compartidos en las dos actividades del 4.1.8 y «No se mide» en la X-99. NO se vio
      «Fuera del plan» ni la columna del domingo: ningún plan de la obra de prueba lo tiene; va en la demo
      (T19), sembrando un parte en un día no marcado.
- [x] T17. Montar el Gantt semanal en `pantalla-plan-semanal.tsx`: las cinco semanas al entrar, el del plan
      cuando `plan` viene en la dirección, el botón para volver, «sin aprobar», «sin plan» y la fecha de
      aprobación tardía. (RF-37, RF-40, RF-41, RF-81, RF-82, RF-88)
      Hecho cuando:
      - en Chrome, al entrar se ven las cinco semanas;
      - al elegir un plan de la lista se ve el suyo, y «Ver las cinco semanas» vuelve;
      - recargar con `?plan=` deja el del plan;
      - la lista y el editor del plan siguen funcionando igual;
      - los tres comandos están en verde.
      Notas de ejecución (2026-12-02): `seccion-gantt-semanal.tsx` reemplaza a `GanttProvisional`; va
      encima de la lista. Usa el mismo `plan` de la dirección que el editor, así que «Ver las cinco
      semanas» borra `plan` y el editor vuelve a abrir el plan que abre sin elegir. Probado en PRUEBA-043:
      al entrar, 30-nov «Sin aprobar», 7-dic «Aprobado», 14-dic «Sin aprobar», 21 y 28-dic «Sin plan» con
      «Esta semana todavía no tiene plan», y «Calculado el …»; con «Ver» del 9-nov sale «Gantt del plan
      elegido», «Aprobado el 12-nov, con la semana ya empezada» y su %; recargar con `?plan=` lo deja; «Ver
      las cinco semanas» vuelve y limpia la dirección; la lista y el editor siguen («Viendo»). Para la
      validación: (1) en el plan aprobado tarde, los días antes de aprobarlo (lun–mié) también salen «No
      cumplida» — la regla de T6 compara todos los días marcados; RF-88 solo pide la fecha, pero conviene
      que Diego lo mire; (2) un borrador de la semana en curso también marca «No cumplida» en los días
      pasados; (3) al aprobar un plan abierto sin elegir, el editor fija `plan` (spec 044) y el Gantt pasa
      a mostrar ese plan solo.
- [x] T18. La hoja «Curva S» del Excel del cumplimiento: `hojaDeLaCurva` en `exportar.ts` y su uso en
      `excelDelInforme`, con la periodicidad del `tipo`. El PDF no cambia. (RF-51 a RF-53, RF-68)
      Hecho cuando:
      - el Excel descargado como gerencia trae la hoja con periodo, programado, línea base y ejecutado
        en % y en pesos;
      - el del Residente trae solo periodo, programado y ejecutado en %;
      - el PDF es igual que antes;
      - los tres comandos están en verde.
      Notas de ejecución (2026-12-02): cuatro casos nuevos en `verificar-reglas.ts` (1215 en verde),
      escritos antes de la función. `hojaDeLaCurva` decide por lo que trae la curva, no por el rol:
      sin `total` (la de `curvaSinPlata`) solo van periodo, programado y ejecutado en %. Con la línea
      base igual a la vigente (RF-12), su columna repite la programada. Un periodo sin ejecutado va en
      blanco, no en cero. Sin planificación, la hoja lleva una fila que lo dice. El periodo se escribe
      «Noviembre de 2026» o «Semana del 23-nov al 29-nov». La hoja va al final del libro, con subtítulo
      propio («Curva S de la obra, por mes · generada el …»), porque es de la obra entera hasta hoy y no
      del periodo del informe. No entra en `hojasDelInforme`, que es de donde sale el PDF: así el PDF
      no cambia (su código no se tocó). Probado bajando el Excel de PRUEBA-043 contra el servidor: como
      gerencia, la hoja trae 7 columnas (mayo-2026 a dic-2027 por mes, 88 semanas por semana); como
      Residente, 3 columnas y sin ninguna hoja de plata; el PDF de los dos sigue bajando.

### Cierre

- [x] T19. Demo de la spec en `neondb`, con una obra de prueba sembrada:
      - v1 con un mes marcado como cumplido, y una v2 con otro precio;
      - partes en tres meses, con dos frentes del mismo ítem y un domingo;
      - una obra grande de 300 ítems y 24 meses para medir;

      Se recorren los 8 pasos de la spec más el tiempo y los 390 px, y se limpia todo al final. (RF-1 a
      RF-97 en pantalla)
      Hecho cuando:
      - cada paso de la demo está anotado con su resultado en las notas de ejecución;
      - la curva, el Gantt mensual y el semanal abren en menos de 3 s en la obra grande (medido en la
        pestaña de red, en desarrollo; el requisito habla del panel de producción, así que se vuelve a
        medir al desplegar, con una obra real);
      - los datos de prueba se borraron de `neondb` y de nada más;
      - los tres comandos están en verde.
      Notas de ejecución (2026-12-02): sembradas con un script del scratchpad, clonando de PRUEBA-043:
      **PRUEBA-055** (41 ítems, programación corrida a sep-2026 → abr-2028; v1 reemplazada que rige
      oct-2026 con sep-2026 marcado como cumplido; v2 vigente desde nov-2026 con precio contractual
      +10 %; 14 partes en oct, nov y dic, uno con el mismo ítem en dos filas, uno el domingo 29-nov y uno
      anulado; planes: 23-nov aprobado a tiempo con 5.1.7 en dos frentes, 30-nov aprobado tarde el 1-dic,
      14-dic borrador) y **PRUEBA-055-G** (300 ítems × 24 meses, 284 partes de 30 actividades, un plan
      de 40 actividades). El Residente de prueba se pasó a PRUEBA-055 mientras duró el paso 5 y se
      devolvió a PRUEBA-043 (su obra sale de `usuarios.obra_id`, no de `usuarios_obras`).
      1. v1 con mes cumplido y v2 con otro precio: en la curva, sep-2026 tiene ejecutado = programado
         (0,01 %), y la línea base va aparte de la vigente (`mismaLinea: false`).
      2. Partes en tres meses, dos filas del mismo ítem, domingo y anulado: sembrados; el anulado no cuenta.
      3. Gantt mensual de la v2: «Versión 2», meses ago-2026 a jul-2028, «en curso» en dic-2026, 3
         «Atrasado», «Calculado el …». En la obra grande, 300 filas y 25 «Atrasado».
      4. Curva mensual y semanal, % y pesos: «Al día» (−0,8 puntos) en PRUEBA-055. «Alerta» (−9) y
         «Crítico» (−21,6) se vieron en PRUEBA-055-G anulando a prueba sus partes desde oct y desde jul, y
         se restituyeron. Avisos: mes cumplido, ítem sin precio contractual, planes semanales.
      5. Residente: sin botón «Pesos», sin línea base y sin «$» en pantalla; la respuesta de red no trae
         `pesos`, `base` ni `total`; su Excel trae «Curva S» con 3 columnas y ninguna hoja de plata.
      6. Plan semanal: 30-nov «Aprobado» + «Aprobado el 1-dic, con la semana ya empezada»; 7, 21 y 28-dic
         «Sin plan»; 14-dic «Sin aprobar». Con «Ver» del 23-nov: los frentes «1. Norte» y «2. Sur»
         muestran el ejecutado del ítem (500) con la nota de frentes; lun y mar no quedan «No cumplida»
         (500 ≥ 250 + 250); mié a sáb sí; aparece la columna «dom 29 nov» con «Fuera del plan»; el % cuenta
         los dos frentes como una actividad (0 de 1). Primero salió «Ejec. 0»: error del sembrado (el 5.1.7
         está en tres capítulos y el script tomó bordillos); se corrigió el capítulo en los partes.
      7. Excel con «Curva S»: gerencia 7 columnas, sep-2026 a abr-2028; el PDF sigue bajando.
      8. Tiempos en PRUEBA-055-G, en desarrollo. Con curl, ya compilada la ruta: curva mes 1,5 s, curva
         semana 1,5–1,6 s, Gantt mensual 0,9 s, Gantt semanal 0,85–0,9 s (la primera llamada de cada ruta
         tarda hasta 6,4 s porque el servidor de desarrollo la compila). En la red de Chrome: Gantt mensual
         2,0 s, Gantt semanal 1,7 s, curva 1,7–2,7 s; una vez la curva semanal dio 3,9 s, cargando a la vez
         que el informe del periodo. Hay que volver a medir al desplegar.
      9. 390 px: Planificación, Cumplimiento y Plan semanal miden 390 de ancho, sin desplazamiento lateral.
      10. Limpieza: 4 planes, 298 partes, 3 planificaciones, 2 presupuestos y las 2 obras borradas, más la
          fila de `usuarios_obras`; ninguna tabla con `obra_id` quedó con filas de esas obras; sesiones
          revocadas.
      Para la validación (T20), sin tocar en esta tarea:
      - **En Cumplimiento la curva espera al informe**: `MarcoPantalla` no pinta el cuerpo hasta que carga
        el informe del periodo, y la curva va adentro, así que su petición empieza cuando el informe
        termina (≈4,8 s después de entrar, en desarrollo). Cada petición está bajo 3 s, pero en pantalla la
        curva sale a los ≈6,5 s. En Planificación pasa algo parecido (la curva empieza después del Gantt).
      - **La línea programada puede pasar de 100 %**: en PRUEBA-055 terminó en 101,38 %, porque los planes
        semanales (clonados con sus cantidades) programan más que el mes, y RF-19 manda la meta del plan.
        Es lo que dice la spec, pero conviene que Diego lo vea. La línea base terminó en 90,91 % por RF-63.
      - **El Residente ve el aviso «1 ítem no tiene precio contractual»**: no muestra ninguna cifra, pero
        habla de precio.
      - **«Sin meses» en un rubro no se vio en pantalla**: los rubros de PRUEBA-043 tienen todos meses.
      - **Fluidez del desplazamiento**: no se pudo medir. Ese Chrome daba ≈2 s por cuadro en cualquier
        pantalla, también en Bitácoras con 300 elementos (frena la pestaña), y las capturas con el Gantt
        a la vista fallaban por lo mismo. Hay que revisar a ojo el Gantt de 300 ítems.
- [x] T20. Validación final: recorrido RF por RF de la spec + demo manual. (Todos)
      Notas de ejecución (2026-12-02): en `validacion.md`. 81 de 81 RF vigentes en verde (RF-80 en verde por
      su caso, sin verse en pantalla); 1215 verificaciones, typecheck y lint en verde. Pendiente: medir los
      3 s en producción. Cinco observaciones para Diego, con la de la curva que espera al informe primero.
      Hecho cuando: cada RF tiene su comprobación con resultado en `validacion.md`, los tres comandos
      están en verde y la spec queda marcada como Cumplida.
- [x] T21. Observaciones 1 y 4 de la validación (decididas por Diego el 2026-12-02). (Req. no funcional
      de 3 s, RF-17, RF-94)
      - En Cumplimiento la curva se pide a la vez que el informe y se pinta en cuanto llega: el marco ya no
        espera al informe para mostrar la página (`pantalla-cumplimiento.tsx`).
      - Al Residente, el aviso de RF-94 dice que el ítem «no entra en el avance de la curva» y que lo
        completa la Gerencia, sin nombrar el precio (`seccion-curva-s.tsx`). A quien ve la plata, igual que antes.
      No cambia la spec: los 3 s ya estaban, y RF-94 no fija el texto del aviso.
      Hecho cuando: en Chrome, la curva aparece sin esperar al informe, y el Residente ve el aviso nuevo
      mientras la Gerencia ve el de siempre; los tres comandos en verde.
      Notas de ejecución (2026-12-02): datos de la demo resembrados en `neondb` y borrados al final;
      sesiones revocadas; el Residente, devuelto a PRUEBA-043.
      - PRUEBA-055-G (300 ítems), por mes, en desarrollo: la curva y el informe se piden en el mismo
        instante (1,8 s tras cargar la página, contando el arranque del panel). La curva llega a los 4,1 s
        y el informe a los 4,6 s. Antes la curva esperaba al informe y salía a los ≈6,5 s.
      - PRUEBA-055 como Gerencia: «1 ítem de la planificación no tiene precio contractual: no pesa en el
        avance.»
      - Como Residente: «1 ítem de la planificación no entra en el avance de la curva: la Gerencia tiene
        que completarlo.» Ninguna otra línea de la pantalla dice «precio», y no hay botón de pesos.
      - 1215 verificaciones, typecheck y lint en verde.

## Notas de ejecución

- **T1 (2026-12-01).** `ejecutadoPorDiaYLlave` es ahora la única cuenta de lo ejecutado: `sumarPorLlave`
  suma su mapa. Se exportan `esDiaDeReparto` y `llaveDeActividad` sin cambiarlas. Los casos que ya
  existían del cumplimiento (043, 044, 045) pasan sin tocarlos; se sumaron dos casos de la 055.
- **T2 (2026-12-01).** `curva-s.ts` con `lineasDeLaCurva`, `ejeDeLaCurva`, `programadoCosido` y
  `programadoDeLaBase`, en pesos a precio contractual. Lo programado de un día sin plan se guarda por
  versión y mes, porque se repite en cada día del mes (pensando en el límite de 3 s). Un ítem sin
  contractual no pesa; el aviso de cuántos quedan así (RF-94) va con la T3. Al escribir los casos me
  equivoqué contando días de reparto de noviembre (el 2 y el 16 son festivos): la regla estaba bien y se
  corrigió el caso.
- **T3 (2026-12-01).** `ejecutadoDeLaCurva` e `itemsSinPeso`. Dos detalles que la spec no dice con
  palabras y se resolvieron sin cambiar su sentido:
  - Un parte anterior al primer mes con programado suma en el primer día del eje, para no perder
    avance. Es raro, porque los partes empiezan cuando la obra usa Kontrola.
  - En un mes marcado, sus partes no cuentan para «fuera» ni para «partes abiertos», porque ese mes
    entero se contó con lo programado.

  `fuera` cuenta ítems distintos (RF-7 dice «cuántos ítems»), y `itemsSinPeso` mira la versión que se le
  pase; en el servidor será la vigente.
- **T4 (2026-12-01).** `curvaDeLaObra` junta todo y es lo que llamará el servidor; `curvaSinPlata` y
  `estadoDeLaObra` (cortes en 5 y 15 puntos). Lo de «hoy» va en un campo aparte (`hoy`) y no como un punto
  más: en el periodo en curso, el punto lleva el ejecutado acumulado hasta hoy y la gráfica (T11) lo
  dibujará en la fecha de hoy. La diferencia se calcula con los pesos y se redondea a un decimal; el %
  de cada punto, a dos. El caso de control contra la meta mensual del informe quedó en verde.
- **T5 (2026-12-01).** `ganttMensual` en `gantt.ts`. El ítem y el capítulo que se muestran son los del
  presupuesto cuando hay cruce, como en el plan semanal. Una versión de la 043 sin mes de inicio dibuja
  la barra con los meses que tienen programado. Una medida real en 0 se trata como sin medida, porque no
  hay con qué dividir. Se quitó `mesesContados` del Gantt, que el plan había puesto en el contrato: el
  RF-97 no pide aviso en el Gantt, y el aviso de los meses contados ya sale en la curva (RF-96).
- **T6 (2026-12-01).** `ganttDelPlan` en `gantt.ts`. Sobre la marcha se decidió:
  - un día marcado en el que la actividad no programa nada no es «no cumplido», aunque el ítem no se
    haya trabajado;
  - el trabajo del sábado o del domingo que todavía no pasa no se muestra, como cualquier día futuro;
  - la fila lleva la actividad entera, para que la pantalla muestre su frente, su ítem y su meta sin
    pedirlos aparte.
- **T7 (2026-12-01).** `cincoSemanas`, `semanaDelGantt` y `cumplimientoDelPlan`. Las reglas puras de la
  055 quedan completas (T1–T7). Sobre la marcha se decidió:
  - Lo del domingo de la semana cuenta para la meta semanal: la meta es de la semana, no de los días
    marcados.
  - Un ítem con meta cero no entra al % de cumplimiento, porque no es un compromiso. Un plan sin
    ninguna actividad de ítem con meta no tiene %.
  - «Aprobado tarde» compara el día de aprobación (`rige_desde`) con el lunes.
  - El % se redondea a entero.
- **T8 (2026-12-01).** `curvaDeLaObraCompleta` y `curvaParaLaPersona` en `servidor/cumplimiento.ts`,
  `GET /api/panel/cumplimiento/curva`, `CurvaRespuesta`, `curvaConPlata` y `api.cumplimiento.curva`.
  `planesAprobados` acepta `null` para traer todos los planes de la obra; el informe la sigue llamando
  igual. Probado en `neondb` con PRUEBA-043 (9 versiones, 2 partes, 17 planes):
  - gerencia: 200 por mes (20 puntos) y por semana (88);
  - Residente: 200 sin `pesos`, `base` ni `total` en el JSON crudo;
  - tipo inválido: 400; almacenista: 403; otra obra: 404; sin cookie: 401;
  - el informe semanal y el mensual de siempre: 200;
  - «hoy» da lo mismo por mes y por semana (−3,2 puntos, al día);
  - `expo export` + `grep DATABASE_URL dist/client`: vacío.

  Sesiones de prueba abiertas con un script del scratchpad y revocadas al final.

  **Para la pantalla (T11/T13):** en PRUEBA-043 la curva arranca en mayo con cinco meses en cero. Esos
  meses los programa la vigente, pero cuando corrieron regía la primera versión, que no tenía nada ahí
  (D7, igual que el informe). Es correcto. En una obra real con su primera versión aprobada al
  arrancar no debería pasar, pero si pasa, la pantalla no debe hacerlo parecer un error.
- **T9 (2026-12-01).** `servidor/gantt.ts` (`ganttDeLaPlanificacion`), `GET
  /api/panel/planificaciones/[id]/gantt`, `GanttMensualRespuesta` y `api.planificaciones.gantt`. En
  `servidor/cumplimiento.ts` se exportan `partesHasta` y la nueva `mesesCumplidosDeLaObra`, para que el
  Gantt lea los mismos partes y meses que el informe y la curva. La estructura pasa por
  `normalizarLegada`, como en el detalle. Probado en `neondb`:
  - Director de Obra sobre la vigente de PRUEBA-043 (v9): 200, con 8 capítulos, 41 ítems, 24 meses
    (abr 2026 → mar 2028), 7 con avance, 19 atrasados y 5 rubros;
  - sobre la reemplazada v8: 200;
  - gerencia sobre el borrador de PRUEBA-043-C: 200;
  - un director que solo tiene PRUEBA-043, sobre ese borrador: 404;
  - Residente: 403; sin cookie: 401; id inexistente: 404;
  - la respuesta no trae precios, pesos, valores ni costos;
  - `expo export` + `grep`: vacío.

  Un tropiezo de la prueba, no del código: el primer director elegido también tiene PRUEBA-043-C, y por
  eso su 200 era correcto. Se repitió con otro director.

  **Para la pantalla (T15):** el borrador de PRUEBA-043-C no tiene meses en ningún ítem (sin mes de
  inicio ni programación). El Gantt llega con `meses: []`, y la pantalla tiene que decir que esa versión
  todavía no tiene meses en lugar de dibujar una cuadrícula vacía.
- **T10 (2026-12-01).** `plan-semanal/servidor/gantt.ts` (`ganttDeLasSemanas`, `ganttDelPlanElegido`),
  `GET /api/panel/planes-semanales/gantt?obraId=&plan=`, `GanttSemanalRespuesta` y
  `api.planesSemanales.gantt`.

  **Corrección en la regla de la T6.** Cada fila del Gantt llevaba la actividad entera, con el
  `valorRubro` en pesos. Ahora `ganttDelPlan` arma la actividad campo por campo (`ActividadEnElGantt`:
  tipo, frente, ítem, descripción, unidad y meta), sin plata para nadie, y lo exige un caso nuevo.

  Probado en `neondb` con PRUEBA-043:
  - Gerencia, cinco semanas: 200, con el 30-nov como borrador «sin aprobar» (el anulado de esa semana
    no se muestra), el 7-dic vigente, el 14-dic borrador y el 21 y 28-dic vacías.
  - Director de Obra, plan pasado del 23-nov: 200, con su comparación y «0 de 1».
  - Director de Obra, plan del 9-nov aprobado el 12: 200, «aprobado 2026-11-12».
  - Residente, cinco semanas y plan pasado: 200, sin `valorRubro`, pesos, costos ni precios.
  - Director de PRUEBA-046, sobre un plan de PRUEBA-043: 404, y sobre las cinco semanas de esa obra:
    404.
  - Almacenista: 403; sin cookie: 401.
  - `GET /planes-semanales/:id` sigue respondiendo: la ruta fija `gantt` no le hace sombra.
  - `expo export` + `grep`: vacío.

  **Para la pantalla (T16/T17):** en un plan aprobado a mitad de semana, los días anteriores a la
  aprobación salen con su comparación como cualquier otro, y pueden quedar «no cumplidos». Es lo que
  dicen los RF-43, RF-44 y RF-88 (solo piden mostrar la fecha de aprobación), pero la pantalla debe
  dejar la fecha bien a la vista para que se entienda.
- **T11 (2026-12-01).** `grafica-curva-s.tsx`. Mide su ancho con `onLayout`, para caber en 1280 y en
  390 px. La línea programada va negra y continua; la base, azul a rayas; lo ejecutado, verde con un
  punto por periodo; la raya de «Hoy», ámbar punteada. Lo ejecutado del periodo en curso se dibuja en la
  raya de hoy y no al final del periodo. Unos ocho rótulos en el eje horizontal. La gráfica acepta
  `children(escala)` para que la T12 dibuje encima el detalle de un punto.

  Quedó montada **provisionalmente** en Cumplimiento (`CurvaProvisional`, solo en %); la T13 la
  reemplaza por la sección completa.

  Revisada en Chrome con una sesión de gerencia de prueba en `neondb`, puesta en la pestaña y revocada
  al final:
  - PRUEBA-043 por mes: las tres líneas, «Hoy» y la leyenda;
  - PRUEBA-043 por semana: 88 puntos legibles;
  - PRUEBA-043-C, sin vigente: el aviso «La curva S aparece cuando la obra tenga una planificación
    aprobada».

  `grep` sin colores ni tamaños de letra a mano.

  **No revisado en pantalla:** la leyenda con `mismaLinea`, porque no hay obra de prueba con una sola
  versión; lo cubre el caso de la regla y queda para la demo (T19).

  **Tropiezo con Chrome:** la extensión no navegaba a `localhost:8081` hasta que Diego dio el permiso.
