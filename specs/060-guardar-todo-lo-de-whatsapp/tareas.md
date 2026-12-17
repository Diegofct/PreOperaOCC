# Tareas — Spec 060

Tareas de menos de 30 minutos, ordenadas por dependencia. Cada una lleva los RF que
cubre y una línea `Hecho cuando:` que se pueda comprobar sin interpretar.

**Se implementa una tarea cada vez** (`/sdd:implementar T1`), y al terminarla se para.
Ninguna tarea se marca sin `npm run verificar`, `npm run typecheck` y `npm run lint`
en verde («los tres comandos»).

El orden lo da un riesgo: un renglón marcado «de la bitácora» sale de «No se pudo guardar». Por eso primero se aprende a
**leerlo y mostrarlo** (T7 a T11) y solo después se empieza a **marcarlo** (T12 en adelante). Todo se prueba en la base de
desarrollo (`neondb`); producción solo se toca en T27 y T40.

## Etapa 1 — OCC

### Reglas puras

- [x] T1. Las clases, su gravedad y el conteo, en `src/shared/rules/por-confirmar.ts` (nuevo). (RF-4, RF-9, RF-49)
      - Las cuatro clases con su nombre en español; `claseMasGrave`; `conteoPorClase`.
      Hecho cuando: hay casos en `verificar-reglas.ts` para cada clase, para varias faltas a la vez (gana «por revisar») y
      para el conteo vacío, y los tres comandos están en verde.
- [x] T2. El posible repetido y el anexo, en el mismo archivo. (RF-16 a RF-20, RF-22, RF-52, RF-68)
      - `posibleRepetido` con candidatos, sección y decisión tomada; `esDelAnexo` contra la copia del cierre.
      Hecho cuando: pasan los casos: candidato presente (dice con cuál), sin candidatos, en trabajos nunca, «no es
      repetido», «sí es repetido», y un renglón anterior, simultáneo y posterior al cierre.
- [x] T3. Los dos totales, en el mismo archivo. (RF-29 a RF-33, RF-55)
      Hecho cuando: pasan los casos con las cuatro clases, sin cantidad legible, con placa parecida y con anexo; y el
      confirmado es igual al de hoy cuando no hay nada sin confirmar.
- [x] T4. Qué nombre se puede recordar: `nombreRecordable`. (RF-39, RF-41)
      Hecho cuando: «Pajarita Case vía» se acepta; «motoniveladora», un nombre con dos candidatos, uno que ya es de otro
      equipo y uno que cambiaría el equipo de otro nombre se rechazan, cada uno con su caso.
- [x] T5. `leerMensajeDeEmpresa` pone clase y candidatos, y acepta el equipo elegido sin perder lo escrito. (RF-5 a RF-7, RF-46)
      Hecho cuando: hay casos para equipo desconocido, ambiguo, sin indicar, sin tipo de trabajo, y un renglón con equipo
      elegido que sale ligado y conserva su texto original; los casos de la 038 siguen pasando.
- [x] T6. La fecha posterior a la del envío en `diaDeEmpresa`. (RF-63)
      Hecho cuando: un informe con fecha futura queda en el día del envío y marcado para «por revisar», y la lista de la
      noche «para mañana» sigue en mañana.

### Datos

- [x] T7. Esquema y migración `0056`. (RF-1, RF-4, RF-19, RF-51)
      - `whatsapp_excepciones`: `en_bitacora`, `clase` con su `check`, `repetido`.
      - `sin_confirmar` en `bitacoras_empresa` y en `partes_de_obra`.
      - `npm run db:generate:servidor` y aplicarla a `neondb`, no a `preoperaocc`.
      Hecho cuando: `drizzle/servidor/0056_*.sql` solo agrega columnas, una consulta confirma que están en `neondb` y los
      tres comandos están en verde.

### Leer y mostrar

- [x] T8. Leer lo sin confirmar de un dueño y un rango, en `whatsapp/servidor/por-confirmar.ts` (nuevo). (RF-2, RF-3, RF-5, RF-52, RF-53)
      - Día abierto: en vivo. Día cerrado: la copia, y lo demás al anexo.
      - Los de una lista reemplazada no salen en el día.
      Hecho cuando: con tres filas marcadas a mano en `neondb` (día abierto, cerrado y lista reemplazada), la función
      devuelve cada una donde le toca.
- [x] T9. `verDia` y `listarDias` de OCC traen `sinConfirmar` y `anexo`. (RF-1, RF-36)
      Hecho cuando: la respuesta del día trae los renglones de T8 con los campos del contrato, y un residente recibe 404.
- [x] T10. El renglón sin confirmar en la pantalla del día de OCC. (RF-2 a RF-5, RF-17)
      - `renglon-por-confirmar.tsx` (nuevo), dentro de cada sección, y un bloque para lecturas sin equipo.
      Hecho cuando: en Chrome se ve cada renglón en su sección con texto original, quién lo reportó, marca con texto y
      motivo, a 1280 px y a 390 px.
- [x] T11. El anexo en la pantalla del día de OCC. (RF-52 a RF-54)
      Hecho cuando: un día cerrado muestra el anexo en un bloque aparte, con fecha y hora de llegada, y en la vista de
      impresión sale después del documento y con su título.

### Guardar

- [x] T12. `apartar` marca los renglones de OCC como de la bitácora, con su clase. (RF-1, RF-13 a RF-15)
      - «No se pudo guardar» deja de listarlos; lo técnico y lo de las obras sigue ahí.
      Hecho cuando: un mensaje de prueba con un equipo desconocido queda en la bitácora y no en «No se pudo guardar»;
      mandarlo otra vez no lo repite; una conversación no crea nada; y no se registró ningún equipo (RF-12).
- [x] T13. Abrir el día aunque todo venga sin confirmar, y la fecha futura «por revisar». (RF-63, RF-67)
      Hecho cuando: un mensaje con un solo renglón desconocido abre la bitácora de su día, y un informe con fecha futura
      queda en el día del envío con todo «por revisar».
- [x] T14. Lo que llega a un día cerrado va al anexo, sin tocar nada más. (RF-23, RF-24, RF-52, RF-56)
      - Mirar el cierre antes de escribir mantenimientos y medidores.
      Hecho cuando: un preventivo de un equipo reconocido mandado a un día cerrado sale en el anexo, la bitácora no cambia
      de versión, y ni Mantenimientos ni el horómetro cambian.

### Cerrar y anular

- [x] T15. Cerrar con aviso y con copia fija; anular también la fija. (RF-49 a RF-51)
      - El servidor compara la cuenta que vio la persona; si cambió, 409.
      Hecho cuando: el panel avisa cuántos hay de cada clase y deja cerrar; con una cuenta vieja responde 409; y después
      de cerrar, registrar el equipo no cambia lo que muestra el día.
- [x] T16. Al abrir otra bitácora de un día anulado, traer lo del anexo. (RF-66)
      Hecho cuando: anular el día de T14 y mandar un mensaje nuevo abre otra bitácora, y después de un pulso el trabajo del
      anexo está en ella una sola vez.

### Identificar

- [x] T17. Identificar un renglón, conservando su texto, y dejarlo a medias si aún falta algo. (RF-37, RF-38, RF-42, RF-43, RF-45 a RF-47)
      Hecho cuando: identificar un preventivo lo pasa a confirmado, conserva lo escrito, guarda quién lo hizo y crea su
      mantenimiento; uno sin tipo de trabajo queda «por completar» con el equipo puesto; con el día cerrado da 409.
- [x] T18. Recordar el nombre y corregir los demás: `reevaluar`. (RF-39 a RF-41, RF-65)
      Hecho cuando: con tres renglones iguales en dos días abiertos y uno cerrado, identificar uno corrige los de los días
      abiertos y no el cerrado; un mensaje nuevo con ese nombre llega confirmado; y un nombre ambiguo corrige solo el suyo.
- [x] T19. `reevaluar` al crear o editar un equipo en Vehículos. (RF-44)
      Hecho cuando: agregar «Montacargas a Diesel» como nombre de un equipo confirma sus renglones de días abiertos, y
      guardar un vehículo sin cambiar su identificación no lanza nada.
- [x] T20. Decidir un repetido y descartar. (RF-19 a RF-22, RF-48)
      - `repetido+api.ts` (nuevo); descartar con motivo, rechazado en día cerrado.
      Hecho cuando: «no es repetido» lo devuelve a su clase, «sí es repetido» lo deja visible y fuera de los totales, y
      descartar sin motivo da 400.
- [x] T21. Las acciones en la pantalla. (RF-19, RF-21, RF-37, RF-47, RF-48)
      Hecho cuando: desde el renglón se puede identificar, completar, decidir un repetido y descartar; el panel dice
      cuántos renglones más corrigió; y con el día cerrado no hay botones.

### Informes

- [x] T22. El resumen de un periodo de OCC: `resumenDeOcc`, su lectura y su ruta. (RF-29 a RF-33, RF-35, RF-55)
      Hecho cuando: hay casos de la regla en `verificar-reglas.ts`, y la ruta da los dos totales, lo que quedó fuera, 400
      con más de 3 meses y 404 a un residente.
- [x] T23. La pestaña «Bitácora de OCC» en Reportes, con su impresión y su Excel. (RF-29 a RF-35)
      Hecho cuando: en OCC se ve sin elegir obra, lo sin identificar va en renglones propios, el Excel trae las mismas
      cifras, y en una obra la pestaña no aparece.
- [x] T24. El asistente consulta OCC por periodo, y sus archivos llevan lo sin confirmar. (RF-28 a RF-36, RF-55)
      - La consulta usa la función de T22; las instrucciones cambian; `generar.ts` agrega la tabla.
      Hecho cuando: desde Elemental, «informe de los trabajos de maquinaria de OCC de esta semana» da los dos totales
      iguales a los de Reportes; el PDF trae la tabla de lo sin confirmar; y un residente recibe que no está a su alcance.

### Recuperar y desplegar

- [x] T25. El script de recuperación con conteo previo. (RF-58 a RF-62)
      - `scripts/recuperar-por-confirmar.ts --etapa=occ`; sin `--aplicar` solo cuenta.
      - Dice por grupo cuántos lleva, cuántos confirma de una vez, cuántos mantenimientos crearía y cuántos deja.
      Hecho cuando: en `neondb` la primera pasada cuenta sin escribir, la segunda aplica y la tercera cuenta 0; y los de
      Berrio y los de días cerrados quedan iguales.
- [x] T26. Validación de OCC en desarrollo: los seis pasos de la demo y la etapa RF por RF. (Los de la etapa 1)
      Hecho cuando: `validacion.md` tiene cada RF de OCC con su resultado, los tres comandos están en verde, y
      `npx expo export --platform web` sale bien sin `DATABASE_URL` en `dist/client`.
- [x] T27. Desplegar la etapa 1 y recuperar lo de OCC. (RF-58, RF-61)
      - **Necesita la llave SSH del VPS y la confirmación de Diego** antes de migrar, desplegar y aplicar.
      - Migrar `preoperaocc`, encender la imagen, iniciar sesión, contar (se esperan cerca de 311), confirmar y aplicar.
      Hecho cuando: `/api/panel/resumen` con cookie inventada da 401, la Bitácora de OCC muestra lo recuperado, y el conteo
      siguiente da 0.

**Aquí se para.** La etapa 2 empieza cuando OCC esté validada en producción. Sus tareas se revisan antes de empezar, con lo
que enseñe la etapa 1.

## Etapa 2 — Obras (Magdalena y Cartagena)

- [x] T28. `faltasDelReporte` con clase, y la máquina de otra obra como falta de su renglón. (RF-4 a RF-9)
      Hecho cuando: cada falta tiene su caso con su clase, y un reporte con una máquina ajena conserva los demás renglones.
- [x] T29. `separarRenglones` con clase, y el clima que se cruza renglón por renglón. (RF-1, RF-9)
      Hecho cuando: hay casos para los dos y los de la 024 siguen pasando.
- [x] T30. Los viajes incompletos, con vale repetido o sin módulo, a la bitácora. (RF-10, RF-18, RF-27, RF-57, RF-64)
      Hecho cuando: cada uno queda sin confirmar y no aparece en Control Cantera, y uno completo entra aunque el día esté
      cerrado.
- [x] T31. El almacén incompleto o sin módulo, a la bitácora. (RF-11, RF-26, RF-64, RF-69)
      Hecho cuando: uno sin unidad queda «por completar» y el saldo no cambia, y uno completo entra al inventario aunque el
      día esté cerrado.
- [x] T32. Maquinaria, personal, actividades, ensayos, clima y mantenimientos sin confirmar; día que se abre con ellos y fecha futura. (RF-1, RF-8, RF-24, RF-25, RF-63, RF-67)
      Hecho cuando: un ítem fuera del presupuesto queda en la bitácora y no en Cumplimiento, y un reporte con fecha futura
      queda «por revisar» sin registrar personas ni máquinas.
- [x] T33. El anexo de una obra, y traerlo al abrir otra bitácora. (RF-52, RF-56, RF-66)
      Hecho cuando: pasan las mismas comprobaciones de T14 y T16 en una obra, abriendo la nueva desde el panel y desde un
      mensaje.
- [x] T34. Cerrar una obra con aviso; una sección solo con renglones sin confirmar cuenta como llena. (RF-49 a RF-51)
      Hecho cuando: hay caso en `verificar-reglas.ts` para `bloqueosDelCierre`, y el cierre cumple lo de T15.
- [x] T35. La bitácora de la obra en el panel: renglones, almacén por completar y anexo. (RF-2 a RF-5, RF-10, RF-11, RF-52 a RF-54)
      Hecho cuando: cada sección muestra los suyos a 1280 px y a 390 px, con sus acciones.
- [x] T36. Identificar, completar, decidir y descartar en una obra. (RF-19 a RF-22, RF-37 a RF-48, RF-65)
      Hecho cuando: el residente corrige solo su renglón y el nombre no se recuerda; la gerencia sí lo enseña.
- [x] T37. Los reportes de la obra con los dos totales: máquinas y personal. (RF-29 a RF-35, RF-55)
      Hecho cuando: el confirmado es igual al de antes del cambio y lo sin confirmar sale aparte, también en el Excel.
- [x] T38. Los reportes de actividades, cantera, calidad y clima; «En las obras» de OCC y la Bitácora de Geolab. (RF-28 a RF-36, RF-55)
      Hecho cuando: lo mismo que T37 en cada uno.
- [x] T39. El asistente en las obras, y la recuperación con `--etapa=obras`. (RF-28 a RF-36, RF-55, RF-58 a RF-62)
      Hecho cuando: «informe de la maquinaria de Magdalena» da las cifras de Reportes, `mensajes_de_whatsapp` ya no repite
      esos renglones, y la recuperación cumple lo de T25.
- [x] T40. Desplegar la etapa 2 y recuperar Magdalena y Cartagena. (RF-58 a RF-61)
      - **Necesita la confirmación de Diego.** Se esperan cerca de 236 recuperados, 10 de días cerrados y Berrio sin tocar.
      Hecho cuando: se cumple lo de T27 en las dos obras.
- [x] T41. Validación final: recorrido RF por RF de la spec + demo manual de una obra. (Todos)
      Hecho cuando: cada RF tiene su comprobación con resultado en `validacion.md`, los tres comandos están en verde y la
      spec queda marcada como Cumplida.

## Notas de ejecución

- 2026-12-15: las cifras de producción (311 de OCC, 236 y 10 de las obras) son de ese día y van a cambiar: los grupos
  siguen reportando. Manda el conteo del script al momento de aplicar.
- T4: además de lo que decía el plan, `nombreRecordable` no recuerda dos clases de nombre que pueden ser de varios equipos
  (RF-41): un apodo suelto («Pajarita», «Pajarita Case») si hay otro equipo del mismo tipo —y de la misma marca, si la
  dice—, y uno que termina en un número de una o dos cifras («Volqueta 1» está dentro de «Volqueta 12»). Esos se pueden
  escribir a mano en Vehículos.
- T4: `por-confirmar.ts` importa de `whatsapp.ts`. Si en la T28 `whatsapp.ts` necesita las clases, que importe solo el
  tipo, para no cerrar un ciclo.
- T5: había tres clases de renglón que se perdían sin aviso y ahora quedan sin confirmar (RF-1): un cambio de estado sin
  equipo pero con texto, un equipo de la lista sin nombre pero con motivo, y una lectura con números que no se entiende.
  Hasta la T12 salen en «No se pudo guardar», como los demás.
- T5: el equipo elegido entra a `leerMensajeDeEmpresa` por un parámetro aparte y no dentro del renglón: lo que manda la IA
  admite campos de más, y no puede elegir un equipo. `completarRenglonDeEmpresa` todavía reemplaza lo escrito por la
  placa; pasa a usar el parámetro en la T17.
- T6: `diaDeEmpresa` ya deja el mensaje con fecha futura en el día del envío y dice por qué (`porRevisar`), pero
  `procesarMensajeDeEmpresa` todavía no usa esa marca: hasta la T13, sus renglones entrarían ese día como confirmados.
  **La T6 no se puede desplegar sin la T13.**
- T7: la migración es `0056_silent_blob.sql`, aplicada en `neondb` el 2026-12-15 (45 excepciones y 45 partes antes y
  después). En `preoperaocc` no: eso es la T27. La base de desarrollo no tiene ninguna bitácora de OCC, así que desde la
  T8 hay que crear datos de prueba allí.
- T8: datos de prueba en `neondb`, todos con id `prueba-060-…` y en el grupo «PRUEBA 060 Maquinaria OCC»: el 2026-12-10
  abierto (seis renglones, uno posible repetido), el 2026-12-09 cerrado (uno en la copia y uno en el anexo) y el
  2026-12-11 con una lista reemplazada. Los mensajes están «guardado»: el pulso no los toca.
- T8: un renglón del anexo puede no tener clase (`estado: null`): es el de un mensaje que se reconoció entero y llegó
  tarde (T14).
- T9: el renglón lleva además `recibidoEn`, que estaba en el contrato del plan y faltaba en la T7: un mensaje escrito sin
  señal llega después de su hora de envío, y el anexo muestra la hora en que llegó (RF-53). La copia del cierre (T15)
  también lo guarda.
- T9: lo sin confirmar y el anexo van enteros aunque se filtre el día por equipo o por estado: aún no se sabe de qué
  equipo son. La lista de días trae solo cuántos hay de cada uno.
- T10: lo sin confirmar va debajo de la tabla de su sección y no entre sus filas: la tabla sigue siendo solo lo confirmado.
  El renglón todavía no tiene botones; llegan con las tareas de identificar.
- T10: un mensaje largo se ve cortado a dos líneas con «Ver el mensaje completo»: una lista de equipos sale una vez por cada
  equipo sin reconocer. En la impresión (T11) no hay qué pulsar: hay que decidir si sale entero.
- T10: la lista de días todavía no muestra cuántos renglones hay sin confirmar, aunque el servidor ya los manda (T9). Ninguna
  tarea lo pide.
- T10: para verla en Chrome se usa la cuenta de prueba `prueba060` (Encargado de OCC) de `neondb`. Queda desactivada y sin
  contraseña entre una tarea y otra.
- T11: el día de OCC no tenía impresión: el navegador solo sacaba lo que cabía en la ventana, con el menú. Se agregó una hoja
  de estilos (`hoja-de-impresion-occ.ts`) y el botón «Imprimir». El anexo empieza en página nueva y los mensajes salen
  enteros. Si hay un filtro puesto, el papel lo dice.
- T11: el título de un mensaje entero que llegó tarde (T14) depende de lo que esa tarea deje en `datos`: hoy, sin `escrito`,
  diría «Equipo sin indicar». Revisarlo en la T14.
- T12: un renglón va a la bitácora si trae clase; los de las obras no la traen hasta la T28 y siguen en «No se pudo guardar».
  La lista deja de mostrar solo los pendientes que están en la bitácora: los ya guardados o descartados siguen en sus listas.
- T12: el historial de WhatsApp dice ahora «3 renglones sin confirmar en la bitácora» (`sinConfirmar` en el resultado).
- T12: **no se puede desplegar sin la T13.** Un mensaje con todo sin confirmar no abre la bitácora de su día, y sus renglones
  no se verían ni ahí ni en «No se pudo guardar».
- T12: si un mensaje se procesa otra vez y un renglón que estaba sin confirmar ya se reconoce, queda confirmado y el viejo
  sigue pendiente: saldría dos veces. Ya pasaba en la lista; hoy solo puede ocurrir al reintentar un mensaje de un día cerrado.
  Se resuelve en la T16, que es la que reprocesa el anexo.
- T12: el mensaje de prueba es `prueba-060-t12`, del 2026-12-14, en `neondb`.
- T13: con ella quedan resueltos los avisos de la T6 y la T12: ya no se pierde nada por desplegarlas. La T14 sigue haciendo falta
  para lo que llega a un día cerrado.
- T13: con una fecha posterior también se apartan las actividades del informe y los pendientes, que hasta ahora nunca se
  apartaban. Son dos secciones nuevas (`actividades`, `pendientes`) que la T17 y la T20 tienen que saber confirmar:
  `completarRenglonDeEmpresa` todavía no las acepta.
- T13: cambia un caso de la 038: una lectura que no se pudo llevar a un medidor ahora sí abre la bitácora del día (RF-67).
- T13: un mensaje para un día cerrado que solo trae renglones sin confirmar ya va al anexo y no a «No se pudo guardar». En el
  historial dice «No trajo nada para la bitácora»: corregirlo en la T14.
- T13: los mensajes de prueba son `prueba-060-t13-…`, de los días 2026-12-07, 08 y 13.
- T14: lo reconocido de un mensaje tardío queda en una sola fila del anexo (sección `bitacora_empresa`, sin renglón y sin
  clase), con cada renglón en `datos.renglones` (`loReconocido`): su sección, su equipo y sus datos. De ahí lo leen los informes
  (T22). Lo que no se reconoció sigue en su propia fila.
- T14: primero se escribe el día y después Mantenimientos y los medidores. Un mensaje que solo trae lecturas no abre el día,
  así que pregunta aparte si está cerrado.
- T14: las fotos de un mensaje tardío van a «No se pudo guardar», porque el anexo no muestra fotos. Antes no se avisaban aparte:
  bastaba el aviso del mensaje entero. La T16 debe contar con ellas.
- T14: `completarRenglonDeEmpresa` todavía escribe en el medidor una lectura completada a mano aunque el día esté cerrado. Es de
  la T17 (409 con el día cerrado).
- T14: los avisos viejos de «bitácora cerrada» siguen en «No se pudo guardar» (RF-59).
- T14: la prueba limpia sus mensajes (`prueba-060-t14-…`); la T16 tiene que mandar los suyos.
- T15: cerrar compara primero la cuenta de renglones sin confirmar y después la versión, para que el 409 diga qué cambió. En el
  panel la ventana sigue abierta con la cuenta nueva y se puede volver a cerrar. Visto en Chrome el 2026-12-16: de 2 a 3 renglones.
- T15: se compara el número, no cuáles son. Si sale uno y entra otro, la cuenta es igual y solo lo detiene la versión del día.
- T15: después de ese 409, el aviso rojo sigue en pantalla aunque el segundo intento cierre bien: los errores se quedan hasta que
  alguien los cierra, en todo el panel (050/RF-57). Cambiarlo sería de la 050.
- T15: que nada cambie un día cerrado se probó alterando sus renglones en la base. Registrar el equipo de verdad se prueba en la T19.
- T15: la prueba limpia sus mensajes (`prueba-060-t15-…`, del 2026-12-06) y su script temporal ya no está.
- T16: lo del anexo se trae al abrir la bitácora nueva (`traerElAnexo`) y entra con el pulso siguiente. El pulso repite la búsqueda,
  por si se cortó. El mensaje y su fila del anexo cambian en una sola sentencia.
- T16: resuelve el aviso de la T12. Al volver a procesar un mensaje, el renglón que ya se reconoce se retira: queda `guardada` sin
  persona (`resuelta_por` nula). Uno así puede volver a aparecer si deja de reconocerse; el que resolvió alguien, no.
- T16: cambia un caso de la 038 (RF-9b) que el plan no preveía. Una lista de equipos del anexo se procesa después de la que abrió la
  bitácora nueva y la habría reemplazado, siendo más vieja. Ahora manda la última que **llegó** (`recibidoEn` en `lista`), y la otra
  va al historial. Las listas de antes de la 060 no traen esa hora y siguen como estaban.
- T16: las fotos de un mensaje tardío entran a la bitácora nueva y salen de «No se pudo guardar». Solo en OCC: en las obras es de
  la T33, que también tiene que ampliar `traerElAnexo` a `partes_de_obra`.
- T16: se probó procesando solo el mensaje de prueba, no con el pulso entero: en `neondb` hay 13 mensajes viejos de otras pruebas
  que el pulso también tomaría. La prueba limpia lo suyo (`prueba-060-t16-…`, del 2026-12-05).
- T17: la regla es `corregirApartado`: lo que no viene en la corrección se queda como estaba, así que basta con mandar el equipo. Lo
  escrito sale siempre de lo guardado. Un renglón que sigue incompleto guarda en `datos` el equipo (`vehiculoId`), quién lo
  identificó (`identificadoPor`, `identificadoEn`) y cómo estaba antes (`original`). Si se confirma, quién queda en `resuelta_por`.
- T17: un renglón que el sistema reconoció pero quedó por completar guarda también su equipo. La ventana de la T21 debe traerlo puesto.
- T17: ya se pueden confirmar las secciones `actividades` y `pendientes` (aviso de la T13). La ventana todavía no las ofrece: T21.
- T17: mientras el mensaje de un renglón espera al pulso (T16), identificarlo da 409: se va a leer otra vez y entraría dos veces.
- T17: resuelve el aviso de la T14: con el día cerrado, una lectura completada a mano ya no llega al medidor.
- T17: lo apartado de antes de la 060 (`en_bitacora` en falso) sigue respondiendo 400 con las faltas, hasta la recuperación (T25).
- T17: en un renglón ya confirmado la tabla del día muestra solo el equipo. Lo escrito está guardado (`escrito`), pero falta
  mostrarlo al lado: hacerlo en la T21 (RF-46).
- T17: la prueba limpia lo suyo (`prueba-060-t17-…`, del 2026-12-04).
- T18: `recordarNombre` y `reevaluarDeEmpresa` van en un archivo propio (`whatsapp/servidor/reevaluar.ts`) y no en
  `por-confirmar.ts` como decía el plan: usan `empresa.ts`, que ya importa el otro.
- T18: `guardarExcepcion` responde además `recordado` (el nombre, o `null`) y `tambien` (cuántos más se confirmaron). La T21 lo dice.
- T18: un nombre se recuerda sin el artículo del comienzo: «la Pajarita vía» no se encontraría dentro de «Pajarita vía».
- T18: se vuelve a leer todo lo pendiente de los días abiertos, no solo el nombre recién aprendido, así que también recoge lo que haya
  quedado a medias. Si corregir los demás falla, el renglón de la persona queda guardado y no se le responde un error.
- T18: no se corrige solo lo «por revisar», lo marcado repetido, ni el estado de un equipo que ya tiene el suyo ese día: ese queda
  «posible repetido» con su equipo puesto, y lo decide alguien (T20). En los corregidos queda como autor quien identificó el nombre.
- T18: si una persona identifica a mano el estado de un equipo que ya lo tiene ese día, sí lo reemplaza, como desde la 038. Revisarlo
  en la T20, junto con los repetidos.
- T18: la T19 solo tiene que llamar a `reevaluarDeEmpresa('occ', sesion)` al crear o editar un equipo.
- T18: la prueba limpia lo suyo (`prueba-060-t18-…`, del 2026-12-01 al 03).
- T19: `PATCH` compara cómo se reconoce el equipo antes y después (`cambiaComoSeReconoce`: placa, códigos, marca, modelo, tipo y
  nombres). Guardar igual, o cambiar la obra, el estado o el medidor, no vuelve a leer nada. Al registrar uno, siempre.
- T19: la persona espera a que se corrijan los renglones. Si eso falla, el equipo queda guardado y no se le responde un error.
- T19: los equipos que WhatsApp registra solo en una obra (`creacion.ts`) no lo lanzan: RF-44 habla de Vehículos. Sus renglones se
  corrigen la siguiente vez que alguien identifique o edite algo.
- T19: comprobado lo que faltaba de la T15: registrar un equipo de verdad no cambia un día cerrado.
- T19: **fallo anterior a la 060, corregido a pedido de Diego (2026-12-16).** `PATCH /vehiculos/:id` sin `estado` lo devolvía a
  «operativo»: `vehiculoEditado` heredaba el valor por defecto de `vehiculoNuevo`. Un `PATCH` sin cambios ahora da 400.
- T19: se probó por las rutas con la cuenta `prueba060`, que estaba activa. La prueba limpia lo suyo (`prueba-060-t19-…`).
- T20: se puede decidir sobre un «posible repetido» y sobre uno ya decidido, para corregirse. En cualquier otro, 409.
- T20: cambia lo anotado en la T18. Identificar a mano el estado de un equipo que ya tiene el suyo ese día **no lo reemplaza**: queda
  «posible repetido» con su equipo (`faltaPorRepetido`). Para reemplazarlo: «no es repetido» y guardar. Si después se elige otro
  equipo que también tiene estado, se vuelve a preguntar.
- T20: un renglón marcado como repetido no se puede guardar sin decir antes que no lo es (409). Sí se puede descartar.
- T20: decidir y descartar también se rechazan mientras el mensaje espera al pulso, como guardar.
- T20: no se guarda quién decidió el repetido: la spec solo lo pide para la identificación (RF-45) y el descarte.
- T20: la T21 usa `api.whatsapp.excepciones.repetido(id, repetido)`, que responde el estado en que quedó.
- T20: probado por las rutas con `prueba060`. La prueba limpia lo suyo (`prueba-060-t20-…`, 2026-12-01 y 02).
- T21: los botones van en `acciones-por-confirmar.tsx`, y cuáles salen lo decide `accionesDelRenglon`. El posible repetido también se
  puede identificar. Solo los ve quien puede escribir la bitácora: el laboratorista la consulta sin ellos.
- T21: desde la bitácora se puede guardar a medias (RF-43); en «No se pudo guardar» siguen siendo obligatorios todos los campos.
- T21: la ventana trae puesto el equipo ya reconocido, pone primero los candidatos («Puede ser este»), ofrece `actividades` y
  `pendientes` (ahí el equipo es opcional), y avisa si el equipo ya tiene su estado ese día y qué pasará al guardar.
- T21: en las tablas, «Escribieron «…»» sale solo si el nombre del equipo no lo dice ya. Al reemplazar el estado de la lista se
  conserva lo que escribió la lista; lo del otro renglón queda en su registro de WhatsApp.
- T21: `VentanaDescartar` pasó a su propio archivo, compartida con «No se pudo guardar». Su botón se activa al escribir el motivo.
- T21: visto en Chrome con gerencia: identificar, completar a medias, sí y no es repetido, reemplazar, descartar y el día cerrado. No
  se vieron en Chrome las ventanas de `cambios`, `lecturas`, `actividades` y `pendientes`, ni la pantalla con otro rol.
- T21: la prueba limpia lo suyo (`prueba-060-t21-…`, 2026-12-01 y 02, y los equipos PRUT21A y PRUT21B).
- T22: la regla va en su archivo, `src/shared/rules/resumen-occ.ts`, y no en `bitacora-occ.ts` como decía el plan: ya pasa de mil líneas.
- T22: qué se cuenta, que el plan dejaba en «trabajos y equipos»: cada trabajo es uno, y cada equipo es uno por día, operativo o
  inoperativo según cómo quedó. Las lecturas, las actividades y los pendientes no se suman; se nombran.
- T22: un cambio de estado corrige el renglón de su mismo equipo y día, no suma otro. Dos renglones de una lista con el mismo nombre
  sin reconocer son dos equipos. Lo del anexo no corrige lo del día cerrado: suma aparte, y solo si ese equipo no estaba.
- T22: un mensaje entero del anexo (T14) se abre en sus renglones, cada uno con su total.
- T22: una placa mal escrita (038/RF-12a) está en la bitácora pero cuenta como sin identificar, con su propia fila.
- T22: `listaSinConfirmar` dice en `suma` a qué total entró cada renglón; `fuera` cuenta los que no entraron y por qué.
- T22: la T23 usa `api.bitacoraDeEmpresa.resumen('occ', rango)`; la T24, `leerResumenDeOcc({ desde, hasta })` después de mirar el alcance.
- T22: la prueba limpia lo suyo (`prueba-060-t22-…`, del 2026-12-01 al 03).
- T23: la pestaña sale al final, después de Máquinas y Mantenimiento: Reportes sigue abriendo en Máquinas (030/RF-5). No pide obra.
  Solo la ve quien alcanza la Bitácora de la empresa.
- T23: las hojas van en `src/features/reportes/exportar-occ.ts` y las usan el Excel y la impresión. El Excel baja por
  `GET /api/panel/empresas/occ/resumen/exportar?desde&hasta`, con el alcance y los límites del resumen.
- T23: la pantalla ofrece día, semana y mes, como las demás pestañas. Los 3 meses que admite la ruta son para el asistente (T24).
- T23: `NOMBRE_DE_SECCION_DE_EMPRESA` pasó a `bitacora-occ.ts`: la necesita el servidor para el Excel. La T24 la puede usar.
- T23: se arregló `useParametroDeDireccion`: al llegar por un enlace del propio panel leía la dirección de la página anterior. «Ver el
  día» abría la lista, y lo mismo les pasaba a los demás enlaces con datos hacia pantallas que lo usan. Al recargar no cambia nada.
- T23: los renglones apartados antes de guardar el equipo reconocido no lo traen y salen «sin identificar», con su propia fila («TFO
  427» en `neondb`). Tenerlo en cuenta en la T25, que trae los viejos.
- T24: `bitacora_de_empresa` usa para OCC los `desde` y `hasta` que ya tenía: la entrada no crece (el modo estricto está cerca de su tope).
- T24: lo que lee la IA sale de `occParaElAsistente` (`src/features/asistente/occ-para-el-asistente.ts`), con los totales ya sumados. Cómo
  quedó cada equipo va solo si se pide un día; en un periodo va la cuenta por equipo.
- T24: si el periodo es muy grande, la IA recibe `cifras` (totales, por equipo y por tipo) y las listas solo sirven para un archivo. No se
  probó con datos: en `neondb` no hay tantos.
- T24: un archivo hecho con esa consulta lleva siempre los totales, lo que quedó fuera y los renglones sin confirmar, con todas sus
  columnas (`tablasQueFaltan`). La etapa 2 puede usar los mismos nombres de lista en las obras.
- T24: el enlace de la fuente a un día de OCC llevaba `?fecha=` y la página lee `?dia=`: abría la lista. Corregido.
- T24: probado con dos preguntas reales (informe, 21 s; Excel, 29 s) y con los tres formatos; los archivos se borraron. Falta, en la T26,
  hacerlo desde el panel, en Elemental y en OCC.
- T25: las reglas están en `src/shared/rules/recuperar-occ.ts` y lo que lee y escribe en `whatsapp/servidor/recuperar.ts`; el script solo
  imprime. Para producción se agrega `--produccion` (T27). La T39 suma ahí `--etapa=obras`.
- T25: cada renglón viejo se vuelve a leer con los equipos de hoy: queda con su clase y, si le faltaba otra cosa, con su equipo. Los que ya
  se reconocen los confirma `reevaluarDeEmpresa`, a nombre de «IA WhatsApp»; también mueven el medidor, que no retrocede.
- T25: probado en `neondb` con 10 renglones propios (ya borrados): la primera pasada no escribió, la segunda hizo justo lo que había
  contado, la tercera contó 0, y Berrio, las obras y los días cerrados quedaron iguales. También se llevó «TFO 427» del 10-dic (T23).
- T25: un pendiente cuyo día **no tiene bitácora** se deja y se cuenta aparte: la RF-58 solo habla de días con bitácora abierta. Antes de
  la 060, un mensaje sin nada reconocido no abría el día, así que en producción puede haber. Mirar ese número en la T27 y decidir.
- T26: la demo de OCC pasó en sus seis pasos; el recorrido está en `validacion.md`. La RF-9 salió en rojo y se corrigió el mismo día, a
  pedido de Diego: una lectura absurda de un equipo reconocido iba al medidor, y una en cero o negativa se perdía.
- T26: la integración se probó con un token temporal puesto solo en el proceso del servidor; el `.env` no cambió. La demo se borró entera,
  con sus dos conversaciones del asistente y su PDF.
- T26: en este equipo no está la carpeta `.ssh`: la llave del VPS hace falta para la T27.
- T26: `equiposConocidos` trae ahora lo que marca cada medidor (`medidores`) y `leerMensajeDeEmpresa` recibe el día del mensaje, para usar
  `faltaContraElVehiculo`. Cambia un caso de la 038: una lectura menor que la registrada, del mismo día o después, ya no se ignora en
  silencio; queda «por revisar».
- T26: revisado además en Chrome el 2026-12-16, en `neondb`: con la sesión del Encargado de OCC (identificar confirmó también el renglón
  de otro día abierto), «No es repetido», «Descargar Excel» (mismas cifras que la pantalla) y el ancho de celular, sin botones por fuera.
- T26: menor, sin corregir: un equipo nombrado solo por su tipo («retrocargador») dice «no está registrado», aunque haya varios.
- T27: desplegada el 2026-12-16 (commit `8428b75`, migración 0056 en `preoperaocc`, versión anterior en `preoperaocc:anterior`). Con cookie
  inventada, 401; LicitApp, 200. La recuperación llevó 328 renglones de OCC de 50 días, todos «sin identificar»; medidores y Mantenimientos
  quedaron idénticos, los demás grupos no se tocaron y el conteo siguiente dio 0. Quedó 1 fuera: el 7-nov no tiene bitácora.
- T27: Diego inició sesión en producción el 2026-12-16 y vio los renglones sin confirmar en la Bitácora de OCC.
- T27: la llave del VPS se creó de nuevo tras formatear el PC; la pública dice `pc-nuevo`.
- T28: `faltasDelReporte` pone la clase en cada falta. Cuatro decisiones que no estaban en el plan:
  - En un viaje, lo que el mensaje nombró y no se reconoció queda «sin identificar»; lo que no dijo, «por completar» (RF-10).
  - Una máquina o una persona repetida en el mismo reporte queda «posible repetido».
  - En el almacén quedan «por revisar» la salida que no alcanza y la cantidad en otra unidad: sumarlas falsearía la cifra.
  - Una máquina de otra obra queda «sin identificar» y se mide con su propio medidor. El motivo dice que está registrada,
    pero no en esta obra.
  Para distinguir un dato que falta de uno imposible sin leer el texto, `FaltaDeViaje` y `FaltaDeEnsayo` llevan `imposible`.
  Las faltas todavía van a «No se pudo guardar»: pasarlas a la bitácora es de T29 a T32.
- T28: probado en `neondb` con datos propios, ya borrados: un reporte con una máquina de la obra y otra de otra obra dejó en
  la bitácora la propia, el clima y la nota, y apartó solo la ajena, sin tocar su medidor. Antes se rechazaba entero.
- T28: los siete reportes de Magdalena rechazados enteros (30-nov a 9-dic) tienen hoy todas sus máquinas en la obra, y las
  bitácoras de esos días están abiertas y sin maquinaria ni personal. Lo más probable es que una máquina estuviera en otra
  obra ese día. Al recuperar (T39, T40) hay que volver a leer el mensaje entero, no un renglón.
- T29: `separarRenglones` deja en cada renglón apartado la clase más grave de sus faltas. Dos tramos de clima que se cruzan
  quedan «por revisar» los dos, porque no se sabe cuál está mal, y los demás tramos se guardan. El motivo dice las horas del
  otro tramo.
- T29: defecto corregido. La regla del clima avisaba solo del primer tramo malo; los otros pasaban como buenos y la bitácora
  rechazaba el reporte entero. `erroresDeFranjas` los da todos; `validarFranjas`, la del formulario, sigue dando el primero.
- T29: las secciones de obra siguen yendo a «No se pudo guardar». `aNoSePudoGuardar`, en `apartados.ts`, les quita la clase al
  escribir. T30 a T32 quitan cada llamada, y con la última se borra la función.
- T30: «con otros datos» (RF-18) es otro día, volqueta, material, origen, destino o abscisa. La hora y el conductor no
  cuentan: dos fotos del mismo vale se leen con horas distintas, y el conductor casi siempre lo propone el sistema. El vale
  se busca en todos los días de la obra; antes, uno de otro día entraba otra vez a Control Cantera y contaba doble.
- T30: el mismo vale con los mismos datos sigue sin guardarse de nuevo (024/RF-11), también si viene dos veces en el mismo
  mensaje. A un viaje incompleto se le marca la repetición siempre, porque no se puede asegurar que sea el mismo.
- T30: en una obra sin Control Cantera el viaje queda «por completar», y no se le piden los datos que solo usa ese módulo.
- T30: probado en `neondb` con datos propios, ya borrados: incompleto, vale repetido, la misma foto otra vez, obra sin el
  módulo, completo con el día cerrado, y un vale corregido que al volver a leerse deja de estar sin confirmar.
- T30: falta para verlos: un día que solo trae vales incompletos no abre bitácora hasta T32, y la bitácora de la obra los
  muestra desde T35. Por eso esta etapa no se despliega a medias.
- T31: cada movimiento sin confirmar queda en su renglón, también en una obra sin Almacén: antes era una sola fila con el
  reporte entero. Como en los viajes, ahí no se pide lo que solo usa el módulo.
- T31: una salida que no alcanza queda «por revisar» si el material está registrado, y «sin identificar» si no lo está.
- T31: defecto corregido. Al volver a leer un mensaje ya guardado a medias, la base veía que un movimiento ya estaba y no
  escribía ninguno: un renglón que ahora sí se entendía se habría perdido. `renglonesEnElInventario` quita de la lectura los
  que ya entraron, también los que completó una persona, y el id de cada uno sale ahora de su renglón original. Los ids
  viejos no cambian: producción no tiene ningún renglón de almacén apartado.
- T31: probado en `neondb` con datos propios, ya borrados: sin unidad, salida que no alcanza, leído otra vez, completado a
  mano y leído otra vez (no se duplica), obra sin el módulo, y completo con el día cerrado.
- T32: clima, actividades, maquinaria, personal, ensayos y mantenimientos quedan sin confirmar en la bitácora de su día. Lo
  que no entra no suma en Cumplimiento ni registra un mantenimiento.
- T32: `aNoSePudoGuardar` no se borró, como decía T29. Queda en dos casos sin bitácora a la que ir: un reporte sin fecha, y
  un mantenimiento del grupo de OCC, que ya pasó por la bitácora de OCC.
- T32: un reporte con fecha posterior a la de su envío queda entero «por revisar» en el día del envío, también sus notas. Se
  mira antes de crear nada. No cuenta como reporte recibido de ese día: armaría la bitácora sin el de verdad.
- T32: un día que solo trae vales o movimientos sin confirmar abre su bitácora, pero sigue «en espera» de sus reportes. Un
  vale completo sigue sin abrirla (024/RF-49).
- T32: el mensaje se guarda ahora con el reporte entero y no solo con lo que entró. Al volver a leerlo, los renglones
  conservan su número y los que faltaban siguen ahí.
- T32: una máquina sin confirmar lleva los equipos que puede ser; el posible repetido se calcula al mostrarla, como en OCC.
- T32: probado en `neondb` con datos propios, ya borrados: un reporte con una falta en cinco secciones y un mantenimiento, el
  mismo leído otra vez, uno con todo sin confirmar, un vale incompleto solo, y uno con fecha futura leído dos veces.
- T32, por decidir: una máquina listada sin ninguna lectura no entra a la bitácora, porque se entiende que no trabajó
  (021/RF-69). En producción, contado el 2026-12-16: 36 renglones de reportes diarios (30 de Cartagena y 6 de Magdalena), 27
  de ellos con operador. No se cambió: es una regla acordada.
- T33: lo reconocido de un mensaje tardío queda en una sola fila del anexo (sección `bitacora`, sin renglón y sin clase), con
  cada renglón en `datos.renglones` (`loReconocidoDeObra`), y lo que no se reconoció, cada uno en la suya. Es la forma de OCC
  (T14); `lecturaDelApartado` todavía no sabe leer las secciones de una obra: es de la T35.
- T33: con el día cerrado no se crean personas, volquetas ni máquinas, y los mantenimientos no se registran. Antes sí: el
  mantenimiento se escribía al llegar, sin mirar el cierre. Se crean y registran al entrar a la bitácora nueva.
- T33: los viajes y el almacén completos entran a su módulo con el día cerrado (RF-57, RF-69) y por eso no salen en el anexo.
- T33: el mensaje del anexo se guarda entero, con sus viajes y mantenimientos, para poder leerlo otra vez.
- T33: `traerElAnexo` sirve para OCC y para las obras. En una obra solo toma la fila de la sección `bitacora`: otra fila sin
  renglón y con clase haría volver el mensaje en cada pulso.
- T33: un día que ya tuvo bitácora cerrada deja de estar «en espera» de reportes: lo que llega a la nueva entra ya.
- T33: las fotos tardías van a «No se pudo guardar» y salen de ahí cuando entran a la bitácora nueva, como en OCC.
- T33: los avisos viejos de «ya está cerrada» de las obras siguen en «No se pudo guardar»; se recuperan en T39 y T40.
- T33: probado en `neondb` con datos propios, ya borrados: un reporte y una foto tardíos, un vale incompleto con un
  mantenimiento, anular por la ruta del panel, y abrir la nueva por esa ruta y con un mensaje. Nada quedó dos veces. Los
  mensajes se procesaron uno por uno y no con el pulso entero, como en T16.
- T34: una sección con solo renglones sin confirmar cuenta como llena, en el cierre y en el índice, que dice «1 sin confirmar».
  El repetido que confirmó una persona no la llena. Viajes, almacén y mantenimientos no son de ninguna sección del cierre.
- T34: la ventana de cerrar sale solo si hay algo sin confirmar; sin eso, la obra cierra de una vez como antes. Si la cuenta
  cambió, 409: la ventana sigue abierta con la cuenta nueva, como en T15. El aviso rojo también se queda (050/RF-57).
- T34: cerrar una obra ahora falla con 409 si alguien guardó la bitácora mientras se cerraba (`actualizado_en`); antes no se
  miraba. Sin eso, un renglón confirmado entre medias saldría en su sección y en la copia.
- T34: anular una abierta fija lo que tenía sin confirmar; anular una cerrada conserva la copia del cierre.
- T34: el listado del día ya trae `sinConfirmar` y `anexo` (`sinConfirmarDeObra`). Mostrarlos en cada sección es de la T35. Una
  anulada solo trae su copia: lo demás es de la que se abrió después.
- T34: un panel abierto desde antes del despliegue no manda la cuenta y recibe «Recargue la página».
- T34: probado en `neondb` con datos propios, ya borrados: por las rutas, sin cuenta, con cuenta vieja, cerrar, cambiar sus
  renglones, un mensaje tardío, anular y reabrir; y en Chrome, el aviso, la cuenta que cambia y el cierre.
- T35: los renglones van al pie de su sección. Almacén y Mantenimientos no tienen sección en la bitácora: llevan una propia que
  solo sale si hay renglones. Control Cantera sale también en una obra sin el módulo si reportaron viajes. El índice las trae.
- T35: lo que dice cada renglón está en `apartados-de-obra.ts` (`lecturaDelApartadoDeObra`), para usarlo igual en los reportes y
  el asistente (T37 a T39). Ojo: la cantidad de un movimiento de almacén va en **centésimas**.
- T35: completar un renglón vuelve a cargar su sección. Cada sección guarda entera la lista que tiene en pantalla, y con la
  vieja el siguiente «Guardar» borraba lo recién confirmado. Lo que se esté escribiendo en las demás no se pierde.
- T35: defecto corregido, de antes de esta spec. Completar un tramo de clima borraba los demás tramos del día, porque el
  clima de un reporte reemplaza al del día (021/RF-92). Un tramo completado ahora se suma, y si se cruza con otro se avisa.
- T35: los botones salen con el día abierto y a quien aprueba en WhatsApp. Completar y Descartar ya funcionan; faltan para la
  T36: «Sí es repetido» y «No es repetido» (el servidor responde que no está marcado), guardar a medias, el bloqueo con el día
  cerrado, la nota «por revisar» (solo se descarta), y cantidad y unidad en la ventana de almacén.
- T35: la bitácora de la obra no tiene impresión propia en el panel; el anexo queda en su banda, después del cierre.
- T35: visto en Chrome con datos propios en `neondb`, ya borrados, a 1536, 1280 y 390 px: nada queda por fuera.
- T36: completar un renglón de obra va en `whatsapp/servidor/completar-de-obra.ts` y sus reglas en
  `shared/rules/completar-de-obra.ts`. La usan la persona y la corrección de los demás renglones.
- T36: con la bitácora cerrada, o el mensaje esperando al pulso, tampoco se guarda, decide ni descarta en una obra (409).
- T36: el nombre que enseñan la gerencia o el Encargado de OCC se corrige en OCC **y** en las obras (`reevaluarTodo`), también al
  registrar un equipo. El residente solo corrige su renglón. Las obras no miraban los nombres en WhatsApp: ahora sí (RF-40).
- T36: una máquina que ya tiene su fila ese día se reemplazaba en silencio. Ahora queda «posible repetido» y solo se reemplaza después
  de «No es repetido». Lo mismo con una persona, aunque la RF-16 solo habla de equipos.
- T36: un vale que ya está en otro viaje se vuelve a mirar al completarlo, también si está en el mismo mensaje.
- T36: la ventana ganó cantidad, unidad y material nuevo en el almacén, «Guardar sin operador», «Otra actividad» con su nombre y
  unidad, y la nota de un día posterior. En una obra sin el módulo, el viaje y el movimiento solo se descartan.
- T36: probado en `neondb` por las rutas, como residente y como gerencia, y visto en Chrome como gerencia (máquina y almacén). No se
  vieron en Chrome las demás ventanas ni la sesión del residente. Los datos de prueba se borraron.
- T36: un nombre se busca dentro de lo escrito: enseñar «Pinta Negra» también reconoce «Pinta Negra chica», como en OCC.
- T36: sin tocar, viene de la 024 (RF-30): en un **viaje**, lo escrito como placa que no se reconoce registra una volqueta aunque no
  tenga forma de placa («La Pinta Negra» creó una). Ese apodo no llega a preguntarse.
- T37: los dos totales salen de `shared/rules/reportes-sin-confirmar.ts` y van en `sinConfirmar` de cada reporte. Lo de antes
  (`cifras`, `maquinas`, `personas`) no cambió: es lo confirmado. Sirve de base para la T38 (`conDosTotales`).
- T37: una máquina o una persona suma una vez por día, porque la bitácora lleva una sola fila de cada una. Si ya está
  confirmada ese día, o ya la sumó otro renglón, queda fuera como «Ya se contó». Es un motivo más que los de la spec.
  Con un nombre sin identificar: dos iguales del mismo mensaje son dos; de mensajes distintos, uno.
- T37: el reportado no se lleva a «Trabajaron», «Días trabajados», «Personas» ni a los avisos de horas extra: siguen siendo de lo
  confirmado.
- T37: una máquina conocida suma en la medida de su medidor. Una sin identificar, en la que diga el mensaje o la de su tipo; si no
  se sabe si son horas o kilómetros, se nombra y no suma. La entrada y la salida de una persona no son horas (039/RF-9).
- T37: en el Excel, «Total» de Máquinas pasó a «Total confirmado». La hoja «Totales» va siempre; las de lo sin confirmar, solo si
  hay algo. La versión para imprimir lleva las mismas hojas.
- T37: todo cargo que ve Reportes alcanza la bitácora de obra (RF-36); hay una prueba que lo vigila. Al Encargado de OCC, que no
  entra a las obras, no le sale «Ver el día».
- T37: el `reporte` del asistente ya trae `sinConfirmar`, pero sus instrucciones no lo explican: es de la T39.
- T37: probado en `neondb` con datos propios, ya borrados, y visto en Chrome como gerencia a 1536, 1280 y 390 px. En las obras de
  desarrollo, el confirmado de ago a nov dio igual. La versión para imprimir no se abrió.
- T38: los cuatro reportes usan la misma regla de la T37. Actividades, viajes y ensayos sí se repiten en un día y suman todos; de
  dos viajes sin confirmar con el mismo vale suma uno. El motivo se llama ahora «Ya se contó», también en Máquinas y Personal.
- T38: Actividades no tiene un total, porque no se suman m³ con metros: los dos totales van por ítem. «Otra actividad» se junta por
  su nombre y su unidad. El acumulado y el % contra lo contratado siguen siendo solo de lo confirmado (RF-25).
- T38: en Clima lo que se cuenta son los días con lluvia. Los demás tramos y las notas se nombran, pero no suman.
- T38: «En las obras» de OCC y la Bitácora de Geolab son listas sin totales: lo sin confirmar va en su propia tabla y solo con su
  sección (maquinaria o ensayos). Al laboratorista no le llegan ni los demás renglones ni el mensaje (RF-36).
- T38: Laboratorio › «Ensayos de obra» no está en esta tarea y sigue mostrando solo lo confirmado.
- T38: probado en `neondb` con datos propios, ya borrados, y visto en Chrome como gerencia a 1280 y 390 px. En las obras de
  desarrollo, lo confirmado de ago a dic dio igual al código anterior. No se abrieron el Excel descargado, la versión para
  imprimir ni las sesiones del laboratorista y del Encargado de OCC.
- T39: el asistente recibe cada reporte de obra con `totales`, `confirmadoYReportado`, `fueraDeLosTotales` y `renglonesSinConfirmar` (`asistente/obra-para-el-asistente.ts`), los mismos números de Reportes; un archivo lleva esas tablas siempre (RF-34). `bitacora_del_dia` y `ensayos` traen los renglones sin confirmar, y `mensajes_de_whatsapp` solo los cuenta. Mantenimiento no separa, como en Reportes (T38).
- T39: la recuperación (`--etapa=obras`, `servidor/recuperar-obras.ts`) lleva los renglones a su día y confirma los que hoy no tienen falta; contar usa `mirarRenglonDeObra`, la misma lectura de `completarRenglonDeObra` sin escribir. Un reporte rechazado entero se vuelve a leer **solo si su día no tiene clima, máquinas ni personal** (los reemplazaría) y si el reporte guardado todavía trae todos sus renglones apartados (al releer se retiran los que falten: se perderían). Los de «fecha» van al día del envío, por revisar (RF-63).
- T39: conteo en producción el 2026-12-16, sin escribir: Cartagena lleva 76; Magdalena lleva 154 (15 confirmados, 7 posibles repetidos), relee 11 mensajes (7 reportes enteros y 4 de otra fecha) y deja 10 de días cerrados; Berrio, 205 sin tocar. Los 7 reportes confirmarían 476 renglones. Hay que volver a contar el día del despliegue.
- T40: desplegada el 2026-12-17 (commit `8e3f1e9`, sin migración nueva, versión anterior en `preoperaocc:anterior`). Con cookie inventada, 401;
  LicitApp, 200. Falta la recuperación, que espera el sí de Diego. Conteo de ese día: Cartagena 76; Magdalena 154, 11 mensajes que se leen otra
  vez (siete son reportes completos, del 30-nov al 9-dic: 476 renglones confirmados) y 10 de días cerrados; Berrio 205 sin tocar.
- T40, por decidir en una spec aparte: un segundo reporte distinto con la misma fecha reemplaza máquinas, personal y clima del primero. Pasó con
  dos títulos que parecen sin actualizar: Magdalena, enviado el 14-nov con fecha 13; Cartagena, enviado el 27-nov con fecha 26. La fecha escrita
  sigue mandando (021/RF-61): Diego lo confirmó el 2026-12-17.
- T40: recuperación aplicada el 2026-12-17, con el sí de Diego: 230 renglones (15 confirmados) y 11 mensajes leídos otra vez, sin fallos. Los siete
  días vacíos de Magdalena (30-nov al 9-dic) ya tienen sus máquinas, personal y actividades. Comparado el antes y el después: vehículos y
  Mantenimientos idénticos, ninguna bitácora cerrada cambió, Berrio sin tocar, y el conteo siguiente dio 0. Falta que Diego lo vea en el panel.
- T40: Diego abrió en producción la bitácora de Magdalena del 7 de diciembre y la vio bien, el 2026-12-17.
- T41: los 69 RF en verde y la demo de una obra pasó en sus seis pasos; el recorrido está en `validacion.md`. Vistos en Chrome por primera vez el
  asistente en una obra, su Excel y la sesión del residente. La demo se borró entera de `neondb` y del almacén de archivos.
- T41: quedan tres decisiones para otra spec (segundo reporte con la misma fecha, dos correctivos el mismo día, máquina sin lecturas).
