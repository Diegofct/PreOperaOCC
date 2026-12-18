# Tareas — Spec 061

Tareas de menos de 30 minutos, ordenadas por dependencia. Cada una lleva los RF que
cubre y una línea `Hecho cuando:` que se pueda comprobar sin interpretar.

**Se implementa una tarea cada vez** (`/sdd:implementar T1`), y al terminarla se para.
Ninguna tarea se marca sin `npm run verificar`, `npm run typecheck` y `npm run lint`
en verde.

Todo se prueba en la base de desarrollo (`neondb`). Producción solo se toca en T21 y T22, con el sí de Diego. Primero se aprende a
leer y mostrar un segundo reporte (T10, T11), y solo después se empieza a marcarlo (T12).

## Reglas puras, con su caso en `verificar-reglas.ts`
- [x] T1. Qué es un reporte diario y cuándo dos son idénticos (RF-1, RF-61).
      Hecho cuando: pasa el caso del 8 de octubre, con una máquina primero y el completo después.
- [x] T2. La tabla de decisiones: entra, reemplaza, se omite o por revisar (RF-15, RF-17 a RF-19, RF-67 a RF-73).
      Hecho cuando: hay un caso por sección y decisión.
- [x] T3. La fusión como corrección (RF-15, RF-17).
      Hecho cuando: repetir el reporte entero no duplica actividades ni ensayos, y lo que falta en el segundo se conserva.
- [x] T4. Nombres en plural y singular (RF-28, RF-29, RF-31 a RF-33).
      Hecho cuando: «Montacargas a Diesel» se reconoce y los casos de la 038 y la 060 siguen pasando.
- [x] T5. Placa incompleta, en la obra y en las demás (RF-30 a RF-35, RF-65, RF-66).
      Hecho cuando: «429» se reconoce; «GD 555», «429 km» y «K1+429» no.
- [x] T6. Máquinas sin lectura (RF-37 a RF-44).
      Hecho cuando: la varada con operador no entra, y los renglones con lectura conservan su número.

## Nombres, máquinas y correctivos, en el servidor
- [x] T7. Equipos de otras obras en el catálogo, y no crear equipos sin lectura (RF-43, RF-66).
      Hecho cuando: un mensaje de prueba no registra ningún equipo nuevo.
- [x] T8. Correctivos por su texto (RF-45 a RF-50).
      Hecho cuando: dos distintos quedan dos, uno igual no se repite y el anulado no vuelve.

## Segundo reporte
- [x] T9. Esquema y migración `0057` (RF-1, RF-24, RF-25).
      Hecho cuando: solo agrega dos columnas y están en `neondb`.
- [x] T10. Leer los segundos reportes con su día, y bloquear sus renglones sueltos (RF-5 a RF-7, RF-9, RF-27).
      Hecho cuando: uno marcado a mano sale agrupado y completar un renglón da 409.
- [x] T11. Mostrarlo en la bitácora y en el aviso de cierre (RF-5 a RF-7, RF-26).
      Hecho cuando: se ve aparte en Chrome, con su fecha escrita y la de envío.
- [x] T12. Detectarlo al llegar, con el día abierto (RF-1 a RF-4, RF-59 a RF-61).
      Hecho cuando: el primero, medidores, Cantera, inventario y día siguiente no cambian.
- [x] T13. Detectarlo con el día cerrado y con dos a la vez (RF-1, RF-62 a RF-64).
      Hecho cuando: va entero al anexo, sin registrar viajes ni almacén.
- [x] T14. Vista previa de la decisión, sin escribir (RF-8, RF-22).
      Hecho cuando: da 404 fuera de alcance y lista cada renglón con su acción.
- [x] T15. «Es de otro día» y «descartar» (RF-10 a RF-14, RF-20, RF-21, RF-24, RF-25).
      Hecho cuando: pasan el día libre, ocupado, cerrado y futuro.
- [x] T16. «Corrige» y «complementa» (RF-15 a RF-19, RF-23, RF-67 a RF-73).
      Hecho cuando: el resultado es igual a la vista previa y decidir dos veces da 409.
- [x] T17. Las cuatro decisiones en pantalla (RF-8, RF-9, RF-20, RF-22).
      Hecho cuando: el residente las usa en Chrome, también a 390 px.

## Lo anterior y cierre
- [x] T18. Conteo de la recuperación y lista de reemplazos (RF-53 a RF-57).
      Hecho cuando: cuenta por grupo y tema sin escribir nada.
- [x] T19. Aplicar la recuperación en desarrollo (RF-51, RF-52, RF-58).
      Hecho cuando: el conteo siguiente da 0.
- [x] T20. Demo completa de la spec y revisión de secretos en `dist/client`.
      Hecho cuando: sus cinco pasos están en verde y los datos de prueba, borrados.
- [x] T21. Contar en producción los días con dos reportes, migrar y desplegar, con tu sí.
      Hecho cuando: alguien inicia sesión y la cookie inventada da 401.
- [x] T22. Recuperar en producción, con tu sí tras ver el conteo (RF-51 a RF-58).
      Hecho cuando: el conteo siguiente da 0 y ninguna bitácora cerrada cambió.
- [x] T23. Validación final, RF por RF.
      Hecho cuando: los 73 tienen resultado y la spec queda Cumplida.

## Notas de ejecución

- T1: `mismoReporte` compara dos lecturas **recién hechas** de `propuesta_ia`, con los mismos catálogos, y no el reporte guardado: ese ya
  trae iniciales, horas y personas que puso el sistema. La T12 tiene que volver a leer el primero para comparar.
- T1: una foto reenviada o un archivo sin secciones no es reporte diario, así que nunca llega a esta comparación.
- T2: `decidirRenglones` recibe el día con la forma de un reporte (`LoQueHay`) y no el mensaje del primero. La T14 tiene que armarlo desde la
  bitácora, Control Cantera, el almacén y Mantenimientos.
- T2: lo idéntico se empareja primero, uno a uno. Un dato que el segundo no trae no cuenta como distinto, y tampoco el conductor que supuso
  el sistema.
- T2: un tramo de clima corregido que cruza varios del primero queda por revisar (RF-70). El plan decía que los reemplazaba; se ajustó.
- T2: `claveDelCorrectivo` ya quedó en `rules/mantenimiento.ts`, porque hacía falta aquí. La T8 solo la usa.
- T3: `fusionarReporteEnParte` recibe los ids de las filas reemplazadas; sin ellos hace lo de siempre. La T16 solo puede pasar una fila si su
  reemplazo entra de verdad: si el renglón nuevo queda por revisar, la vieja se tiene que quedar.
- T3: de una máquina corregida se conservan las lecturas, el operador y la observación que la corrección no trae. Una persona se reemplaza
  entera: mezclar sus horas viejas con una novedad nueva daría un registro imposible.
- T4: en `neondb` el montacargas está registrado con «Montacarga a Diesel» en el **modelo**, no en sus nombres de WhatsApp. El plural se mira en
  los dos. Un modelo de una sola palabra, sin plural, solo vale si es todo lo escrito: suele ser el tipo.
- T4, fuera de la tarea: la regla anterior del modelo (026/RF-49) sí busca dentro del texto un modelo de una palabra. Un equipo registrado con
  el modelo «Volqueta» se quedaría con cualquier «Volqueta de…». No se tocó; en `neondb` no hay ninguno así.
- T5: las tres cifras se miran después del nombre y del modelo, y antes del tipo y la marca, también en las demás obras: con «Volqueta Foton
  600», la única Foton de la obra no es la 600. Se ajustó el orden en el plan.
- T5: antes del número solo puede ir el tipo, la marca de ese equipo o un enlace («placa», «la», «No.»); después, nunca una unidad.
- T5: quitar la cantidad del comienzo («1 Volqueta») se limitó a una o dos cifras, o «429 volqueta» perdía la placa.
- T5: al volver a leer lo que estaba sin identificar, solo se miran los equipos de la obra. El de otra obra se reconoce, pero no se confirma.
- T5: el freno de los equipos de otra obra está en el servidor (`equiposDeOtraObra` y `eleccionesAjenas`), no en `faltasDelReporte`. Hoy el
  catálogo solo trae los de la obra; la T7 trae los demás y tiene que probar que ninguno entra confirmado.
- T6: `trabajoSinLectura` decide. La propuesta no trae una casilla de horas: se leen de la observación, y de una varada solo valen las que
  dicen que trabajó u operó, en su propia frase. «Varada 3 horas» no entra; «trabajó 4 horas y se varó», sí.
- T6: «Sin novedad», «ninguna», «N/A» y «sin operador» no cuentan como operador ni como observación de trabajo.
- T6: las sin lectura se resuelven aparte, para que no le quiten el equipo a una que sí trae lectura.
- T6: el renglón sin lectura guarda su equipo en `candidatos`; sin eso, la fila que llegó en otro mensaje no lo marcaba repetido (RF-44).
- T6: el conductor de un viaje sigue saliendo solo de las máquinas con lectura, como antes. La spec no pide cambiarlo.
- T6: hasta la T7, una máquina sin lectura que no se reconoce todavía se registraría como equipo nuevo (RF-43). No desplegar entre las dos.
- T7: los equipos de las demás obras van en `catalogos.vehiculos`, pero no en las listas de donde se elige ni entre los candidatos.
- T7: los mantenimientos no revisaban la obra del equipo: con esos equipos en el catálogo, un correctivo de otra obra se habría registrado
  solo. Ahora quedan «sin identificar», al leer el mensaje, en el anexo, en la bandeja y al completar el renglón.
- T7: una máquina sin lectura no se registra, ni con placa completa ni con tipo y marca. Las que traen lectura se registran como antes.
- T7: probado en `neondb` con dos obras propias (`prueba-061-t7-…`), ya borradas: 1 máquina confirmada, 5 renglones sin confirmar, 0 equipos
  nuevos y 0 mantenimientos. Los viajes no entraron en esa prueba: su freno (`eleccionesAjenas`) no cambió. Incluirlos en la demo.
- T8: el id del correctivo lleva su texto, y antes de escribir se comparan los de esa máquina y ese día: también los anulados, los de antes
  de la 061 (id sin texto) y los que alguien registró a mano en el panel.
- T8: las cuentas de la recuperación (`recuperar.ts` y `recuperar-obras.ts`) usan la misma función, `conSuRegistro`. El caso de la 060 que
  comparaba esa cuenta se actualizó: ahora trae el texto.
- T8: el mismo daño contado con otras palabras queda dos veces, y alguien anula uno (D5). Pasa también con «quedó reparada la manguera» si
  la IA lo manda como correctivo: se registra y se resuelve, junto con el pendiente.
- T8: probado en `neondb` con una obra propia (`prueba-061-t8-…`), ya borrada.
- T9: la migración es `0057_classy_rocket_racer.sql`, aplicada en `neondb` el 2026-12-18 (205 mensajes antes y después). Falta en producción
  (T21). Además de las dos columnas agrega la referencia de `segundo_de` a su mensaje.
- T9: la forma de cada decisión es `DecisionDeSegundo`, en `rules/segundo-reporte.ts`.
- T10: los segundos salen en `GET /api/panel/partes?fecha=`, que es la ruta que trae el día (no hay un GET por id). `segundos[].renglones`
  son ids: los renglones siguen en `sinConfirmar` y en `anexo`, para que el cierre y los reportes los cuenten una sola vez.
- T10: hasta la T11 la pantalla los muestra mezclados con lo demás sin confirmar.
- T10: el bloqueo cubre completar, descartar y decidir si es repetido (409), y la corrección automática al identificar un equipo (RF-27).
  `reevaluar.ts` no cambió: es de la bitácora de OCC, donde no hay segundos reportes.
- T10: cada renglón lleva `segundoDe`, también en la copia del cierre. La T13 tiene que mirar un segundo que quedó en un día cerrado.
- T10: probado en `neondb` con una obra propia (`prueba-061-t10-…`), ya borrada, llamando a las funciones del servidor y no por la ruta.
- T11: el segundo reporte sale de primero en la bitácora, en su propio marco, y sus renglones ya no salen también en las
  secciones. Con el día cerrado sale igual dentro del anexo. Todavía sin botones: las decisiones son de tareas siguientes.
- T11: una sección que solo tiene renglones del segundo reporte cuenta como llena al cerrar, por 060/RF-50, que la 061 no
  cambia. El índice lo dice: «1 en el segundo reporte».
- T11: visto en Chrome contra `neondb` (día abierto, aviso de cierre y anexo), con datos y cuenta propios ya borrados.
  No se vio impreso, ni con dos segundos reportes el mismo día.
- T12: la regla es `queReporteEs`; buscar los otros reportes del día y marcar el mensaje, `buscarElPrimero` y `marcarLoQueEs`
  en `servidor/segundo-reporte.ts`. La marca se escribe antes de apartar los renglones: si el proceso se corta, ninguno queda
  suelto sin el freno de los segundos.
- T12: el primero es el que está en la bitácora vigente o en espera, aunque el otro se haya enviado antes: manda el que llegó.
- T12: un reporte igual a otro segundo sin decidir, o a uno descartado, también queda solo en el historial. La bandeja lo dice.
- T12: un mensaje que ya está en esa bitácora no se vuelve segundo al releerlo. La T16 tiene que cuidar el que se releerá
  después de «corrige» o «complementa», que todavía no está en ella.
- T12: con el día cerrado no se busca nada todavía: es de la T13. También le toca el primero que vuelve del anexo y está
  `pendiente`, que hoy no cuenta mientras el pulso no lo procese.
- T12: probado en `neondb` con una obra propia (`prueba-061-t12-…`), ya borrada, con `recibirMensaje` y `procesarMensaje` y no por la
  ruta de la integración. Tampoco se probó con fotos.
- T13: cuál cuenta como primero lo decide `puedeSerElPrimero`: el de la bitácora vigente, el del anexo, el que espera y el que
  vuelve del anexo. Uno que se quedó en una bitácora anulada no cuenta.
- T13: los renglones de un segundo en el anexo van sueltos, sin la fila del mensaje entero. Por eso, al abrir otra bitácora, no se vuelve
  a leer: sigue por revisar, y entra el primero.
- T13: `llevarABitacora` repite la pregunta antes de escribir el día. Si los dos llegaron a la vez, los viajes y los mantenimientos del
  segundo ya se registraron (riesgo aceptado en el plan): no se apartan otra vez, y si sobran se anulan en su módulo.
- T13: en un día cerrado sin ningún reporte diario, el que llega es el primero y sigue la 060: sus viajes sí se registran.
- T13: un segundo que ya estaba por revisar al cerrar queda en la copia del cierre. La T15 tiene que decidir qué se ve ahí después de
  resolverlo: la copia no cambia, pero el mensaje deja de ser un segundo.
- T13: probado en `neondb` con una obra propia (`prueba-061-t13-…`), ya borrada: cerrada, anulada y vuelta a abrir, los dos en espera, y
  cinco pares entregados a la vez.
- T14: `verDecision` y `prepararDecision`, en `servidor/decidir-segundo.ts`. La T16 escribe lo que devuelve `prepararDecision`. Va aparte
  de `segundo-reporte.ts` para no importarse en círculo con `automatico.ts`.
- T14: cada renglón pasa por las faltas del mensaje que llega. Lo que se crearía (personas, volquetas, sitios, materiales) se mira con
  un id provisional (`SIN_CREAR`) y no se crea. `revisarLosViajes` salió de `guardarEnCantera`, y la usan los dos.
- T14: la vista también da 409 si el primero está en espera o pendiente: el día se vería vacío, y al entrar el primero reemplazaría la
  corrección. Con la bitácora cerrada, 409 en las cuatro decisiones.
- T14: `otro_dia` a un día libre usa `decidirComoPrimero`, la mezcla de siempre (RF-11).
- T14: hoy el almacén de un reporte diario no se registra por el camino normal, solo el de un reporte de almacén. La vista dice que
  entra: la T15 y la T16 tienen que escribirlo.
- T14: una corrección que baja la lectura queda por revisar solo si el medidor registrado es de ese día o anterior (026/RF-43). Si
  ya hay una lectura de un día posterior, entra.
- T14: probado en `neondb` con una obra propia (`prueba-061-t14-…`), ya borrada. La ruta solo se probó sin sesión (401); con sesión se
  probó la función. En el navegador se verá en la T17.
- T15: `aplicarDecision`, con `POST /api/panel/whatsapp/segundos/:id`. La decisión y sus renglones cambian en una sola sentencia,
  condicionada a la versión y a que el día siga abierto. El contrato solo acepta `otro_dia` y `descarta`: la T16 agrega las otras dos.
- T15: el día elegido sale de la historia (`diaDecidido`) cada vez que el mensaje se vuelve a leer, y vale más que el escrito.
- T15: a un día cerrado sin reporte va entero al anexo, en una sola fila. Si se abre otra bitácora, se vuelve a leer y entra.
- T15: el almacén de un reporte diario pasado de día sí se registra, como dice la vista previa. La T16 tiene que hacer lo mismo.
- T15: sus fotos se quitan del día anterior, con el motivo y quién lo pasó, y entran al nuevo. Si después vuelve al primer día, las
  fotos quitadas no regresan solas (027). Las de un reporte descartado se quedan en el día.
- T15: la duda de la T13 sobre la copia del cierre no se da: con la bitácora cerrada no se puede decidir, hay que anularla primero.
- T15: si dos reportes llegaron a la vez, los viajes y mantenimientos que el segundo alcanzó a registrar conservan su fecha al pasarlo
  de día (RF-71). Se anulan en su módulo.
- T15: probado en `neondb` con una obra propia (`prueba-061-t15-…`), ya borrada. Sin probar: que la lectura falle justo después de
  decidir (queda `enProceso` y lo retoma el pulso), y la ruta con sesión.
- T16: `mezclarSegundo` (`mezclar-segundo.ts`) escribe lo que dice `prepararDecision`, que ahora vive ahí y también usa la vista
  previa. Se vuelve a preparar justo antes de escribir: si el día cambió desde la vista, vale lo que hay ahora, y la respuesta dice
  lo que de verdad se hizo.
- T16: lo que comparten la lectura normal y la decisión sobre viajes y almacén pasó de `automatico.ts` a `modulos.ts`.
- T16: no hay transacciones. Si se corta a medias, el pulso repite todo: lo que el mensaje ya escribió se reconoce y se omite.
- T16: los renglones por revisar quedan sueltos en el día, ya sin el freno de los segundos.
- T16: si cierran la bitácora entre la decisión y la escritura, no cambia, y el reporte vuelve a esperar una decisión.
- T16: una placa que ya es de un equipo de otra obra se busca también en la vista previa (`placaSinCrear`), para no anunciar que entra.
- T16: probado en `neondb` con una obra propia (`prueba-061-t16-…`), ya borrada. Sin probar: la placa de otra obra, y la ruta con
  sesión, que se ve en la T17.
- T17: `decisiones-de-segundo.tsx`. Cuatro botones en el marco del segundo reporte; cada uno abre una ventana con la vista previa,
  agrupada por lo que pasaría con cada renglón, y solo desde ahí se aplica. «Es de otro día» propone el día en que lo enviaron.
- T17: al decidir se vuelven a montar todas las secciones del día, porque una corrección las puede cambiar todas. Lo escrito sin
  guardar se pierde: la ventana lo avisa en «corrige» y «complementa».
- T17: con el día cerrado no hay botones, y el anexo dice que hay que anular la bitácora y abrir otra.
- T17: visto en Chrome contra `neondb` con la cuenta de un residente de prueba. A lo ancho: «corrige», «es de otro día» (libre,
  ocupado, el mismo día y sin día) y el día cerrado. A 390 px, en un marco de ese ancho: «complementa» y «descartar» con motivo.
  Datos y cuenta ya borrados. Sin ver en pantalla: el aviso cuando otra persona se adelanta, y uno «en proceso».
- T18: `scripts/recuperar-061.ts` solo cuenta; `--aplicar` llega con la T19 y hoy se rechaza como opción desconocida. La consulta está en
  `servidor/recuperar-061.ts` (`planDeLa061`, `reemplazosYaHechos`) y las reglas en `rules/recuperar-061.ts`.
- T18: lo que busca renglones que ahora se reconocen se separó de lo que los corrige (`porCorregirEnEmpresa`, `porCorregirEnObras`),
  para que el conteo y la corrección partan de lo mismo.
- T18: la lista de reemplazos sí trae los de Berrio y los de bitácoras cerradas: RF-57 y RF-56 prohíben cambiarlos, no verlos. Solo
  trae los que cambiaron algo (una máquina, una persona o el clima); el que solo sumó o es el mismo reenviado no sale.
- T18: un correctivo se cuenta solo si ese equipo ya tiene otro ese día. Si no tiene ninguno, faltó por otra razón.
- T18: `reevaluarTodo` no excluye a Berrio. La T19 no puede llamarlo tal cual (RF-57).
- T18: probado en `neondb` con datos propios, en obra y en OCC: los tres temas, Berrio, día cerrado y los reemplazos. Contar no cambió
  ninguna de 10 tablas. Los datos reales de desarrollo dan 0 renglones y 2 reemplazos de una obra de pruebas.
- T19: `scripts/recuperar-061.ts --aplicar` (`aplicarLa061`). Al terminar cuenta otra vez, y sale con error si queda algo.
- T19: cada cosa comprueba al escribir que su día siga abierto. El mensaje no se vuelve a leer: lo que el día ya tenía queda igual.
- T19: un correctivo recuperado toma la lectura y la obra del que ya estaba ese día. Si un mensaje posterior dio la máquina por
  reparada, entra resuelto con esa fecha (030/RF-41); si lo cerró una persona, entra pendiente, porque esa persona cerró solo ese.
- T19: Berrio se excluye con un filtro en `reevaluarDeEmpresa` y `reevaluarDeObras`. Fuera de la recuperación nada cambia:
  guardar un vehículo en el panel sigue corrigiendo lo pendiente de todas las bitácoras abiertas, también las de Berrio (060/RF-39).
- T19: para la T21 y la T22: con la imagen nueva encendida, ese guardado ya reconoce los nombres con las reglas de la 061. El conteo
  de producción se hace apenas se despliegue, o una parte de los nombres ya estará confirmada.
- T19: una máquina de un mensaje que se ve en otro día que su bitácora (aprobado a mano antes de la 024) no se toca, y se dice cuántas.
- T19: ensayado en `neondb` con datos propios, en obra y en OCC: aplicar, contar 0, repetir con el plan viejo, un corte a medias, un día
  cerrado después de contar, Berrio, y lo descartado o anulado, que no vuelve. Los datos reales de desarrollo daban 0 desde antes.
- T20: los cinco pasos de la demo, en verde en `neondb`. Los mensajes entraron por la ruta de la integración y las decisiones por la
  del panel, con la sesión de un residente de prueba. Dos decisiones a la vez: una 200 y la otra 409. Datos y cuenta, borrados.
- T20: los viajes entraron en la demo: «918» en un viaje se confirma con la volqueta ZZD918.
- T20: los pasos 3 a 5 se vieron en Chrome con la cuenta de prueba. Las decisiones, en la T17.
- T20: **RF-36 no se cumplía en las obras**: la marca «Escribieron «…»» solo existía en OCC. Ahora la fila de la máquina guarda en su
  `origen` lo que escribieron, y la bitácora lo muestra si no era la placa completa (`escritoDistinto`). Sobrevive a guardar a mano.
- T20: queda sin esa marca un viaje o un mantenimiento reconocido por placa incompleta: sus tablas no guardan lo escrito, y añadirlo
  pide otra columna en cada una. Tampoco la tienen las máquinas guardadas antes de este cambio.
- T20: en `dist/client` no hay secretos: se buscaron los nombres y los valores del `.env`. Salen dos textos que no lo son: el nombre
  del bucket, igual al de la app, y «ANTHROPIC_API_KEY» dentro de un aviso de `rules/correo.ts`, sin su valor.
- T21 (en curso): conteo de producción hecho el 2026-12-18, sin escribir. Del 19-oct al 18-dic, 60 días con reporte diario y 4 con más de
  uno: 5 segundos reportes, ninguno idéntico. Cartagena, 26-nov (dos, bitácora abierta); Magdalena, 27-oct, 29-oct y 13-nov
  (cerradas). 3 de los 5 se enviaron al día siguiente o después. Falta migrar (solo la 0057) y desplegar.
- T21: desplegada el 2026-12-18 (commit `f673b89`, imagen `92401eef962f`, reserva `1098b69ee36c`). Migración 0057 aplicada. Vecino y
  panel 200; cookie inventada y entrega sin token, 401. **Falta que alguien inicie sesión** para marcarla.
- T22: conteo tras desplegar, sin aplicar: 141 renglones. OCC: 52 nombres y 48 correctivos (37 ya resueltos). BQ 3730: 32 máquinas sin
  lectura, todas sin identificar. Magdalena: 7 máquinas sin lectura y 2 correctivos. Hay 6 reemplazos ya hechos, que no se deshacen.
- T22: las 32 de BQ 3730 (Consorcio Cartagena) son 3 equipos repetidos: «RETROEXCAVADORA LIUGONG 922D» (11, horómetro dañado),
  «Minicompactador alquilado» (11) y «Benitin manual» (10). Los alquilados no están registrados. La única LiuGong del sistema es EXC-01,
  registrada como de oruga y modelo 2013. 9 de las 32 son del 26-nov, donde hay tres reportes con esa fecha.
- T22: aplicada en producción el 2026-12-18 con `--sin="BQ- CONTRATO 3730 INVIAS"` (opción nueva, probada antes en `neondb`): 52 nombres,
  7 máquinas y 50 correctivos; quedan 0. BQ 3730, Berrio, los partes de Cartagena y los cerrados, idénticos antes y después.
- T22: entraron 54 mantenimientos y no 50, porque 4 de los nombres confirmados registraron su correctivo. El conteo no los anunciaba. A
  esos 4 no se les buscó un cierre posterior: VOL-MAG-03 (26-nov) y VOL-MAG-07 (2-dic) pueden estar ya reparados.
- T22: BQ 3730 queda sin recuperar, por decisión de Diego, hasta un cambio de spec para las máquinas sin horómetro.
- T21: cerrada el 2026-12-18: Diego inició sesión en producción y la bitácora cargó bien.
- T23: los 73 tienen resultado en `validacion.md`. Se repitieron en `neondb` las pruebas de T12 a T16 y T18. RF-36 estaba a medias y se
  limitó con D15. No se repitió hoy lo visto en pantalla.
