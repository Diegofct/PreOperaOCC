# Spec 061 — WhatsApp: segundo reporte, nombres de equipos, máquinas sin lectura y correctivos

> Estado: Cumplida (2026-12-18, validacion.md) · Aprobada el 2026-12-18 · Fecha: 2026-12-18 · Entrevista del 18-dic: D1 a D15, abajo · Cambia la 021 (RF-69, RF-88,
> RF-92, RF-93), la 030 (RF-42) y, para un segundo reporte, la 060 (RF-57, RF-69)

## Contexto y objetivo

La spec 060 hizo que todo lo que llega por WhatsApp quede en la bitácora. Al cerrarla quedaron cuatro casos en los que
todavía se pierde o se confunde trabajo, porque venían de reglas acordadas antes:

1. Un segundo reporte con la misma fecha reemplaza las máquinas, el personal y el clima del primero. Pasó con dos reportes
   que parecen de otro día con el título sin actualizar: Magdalena (enviado el 14-nov con fecha 13) y Cartagena (enviado
   el 27-nov con fecha 26). Así se pierde un día y se altera la lectura inicial del siguiente.
2. Un equipo registrado no se reconoce si lo escriben en plural («Montacargas a Diesel») o con la placa a medias («429» por
   TFO429): 135 renglones al 17-dic.
3. Una máquina nombrada sin lecturas no entra a la bitácora, aunque el reporte diga quién la operó: 36 renglones al 16-dic,
   27 de ellos con operador.
4. De dos correctivos del mismo equipo el mismo día, Mantenimientos registra uno solo y no avisa.

Esta spec los corrige sin pedirle nada nuevo a quien reporta.

### Palabras que usa esta spec

- Los estados («confirmado», «sin identificar», «por completar», «por revisar», «posible repetido») y los totales son los
  de la 060.
- **Reporte diario**: el que trae al menos dos de estas cuatro secciones: clima, maquinaria, personal y actividades (D13). Una
  foto, un mensaje corto o el archivo de horas del personal no lo son.
- **Segundo reporte**: un reporte diario, distinto del primero, para una obra y una fecha que ya tienen uno. Un tercero se
  trata igual.
- **Placa incompleta**: solo las tres cifras de la placa registrada, como «429» de TFO429 (D9). No es una placa mal escrita
  («LVY 499» por LVY498), que sigue como en la 038 (RF-12a).

## Usuarios / actores

- **Quienes reportan por WhatsApp**: escriben como hoy.
- **Residente / director de obra** (panel web, rol `supervisor`): revisa el segundo reporte de su obra y completa las
  máquinas sin lectura.
- **Gerencia** (panel web, rol `admin`): lo mismo en todas las obras, y decide la recuperación de lo anterior.
- **Encargado de OCC** (panel web): ve mejor reconocidos los equipos y los correctivos de la Bitácora de OCC.
- **Operador** (móvil): no interviene. Su aplicación no cambia.

## Historias de usuario

- H1: Como residente quiero que un segundo reporte con la misma fecha no borre el primero, para no perder un día de trabajo
  por un título mal escrito.
- H2: Como gerencia quiero que un equipo se reconozca aunque lo escriban en plural o con la placa a medias, para no
  identificar a mano lo que es evidente.
- H3: Como residente quiero ver las máquinas que trabajaron aunque no traigan lectura, para completarlas.
- H4: Como gerencia quiero que se registren los dos correctivos de un mismo día, para conocer todos los daños del equipo.
- H5: Como gerencia quiero que esto se aplique también a lo que ya llegó, para que los informes lo incluyan.

## Requisitos funcionales (criterios de aceptación en EARS)

### Segundo reporte con la misma fecha (H1; D1, D2)

- RF-1: CUANDO llegue un segundo reporte para un día con la bitácora abierta, EL SISTEMA guardará todos sus renglones «por
  revisar».
- RF-2: MIENTRAS un segundo reporte esté por revisar, EL SISTEMA no cambiará con él ningún dato del primero.
- RF-3: MIENTRAS un segundo reporte esté por revisar, EL SISTEMA aplicará a sus renglones lo que la 060 dispone para un
  dato no confirmado (060/RF-23 a RF-27).
- RF-4: MIENTRAS un segundo reporte esté por revisar, EL SISTEMA no cambiará con él la lectura inicial del día siguiente.
- RF-5: EL SISTEMA mostrará el segundo reporte agrupado, separado de lo que ya está en la bitácora.
- RF-6: EL SISTEMA mostrará en el segundo reporte la fecha escrita en su título.
- RF-7: EL SISTEMA mostrará en el segundo reporte el día y la hora en que se envió.
- RF-8: EL SISTEMA permitirá revisar un segundo reporte a quien puede identificar renglones de esa obra (060/RF-38).
- RF-9: EL SISTEMA ofrecerá cuatro decisiones para el reporte entero: «es de otro día», «corrige al primero», «complementa
  al primero» y «descartar».
- RF-10: CUANDO se elija «es de otro día», EL SISTEMA pasará el reporte entero al día que se indique.
- RF-11: SI el día indicado no tiene reporte diario, ENTONCES EL SISTEMA guardará el reporte como si hubiera llegado con esa
  fecha.
- RF-12: SI el día indicado ya tiene un reporte diario, ENTONCES EL SISTEMA dejará el reporte por revisar en ese día.
- RF-13: SI el día indicado tiene la bitácora cerrada, ENTONCES EL SISTEMA llevará el reporte a «Llegó después del cierre»
  (060/RF-52).
- RF-14: SI se indica un día posterior a hoy, ENTONCES EL SISTEMA no aceptará el cambio.
- RF-15: CUANDO se elija «corrige al primero», EL SISTEMA reemplazará con el segundo las máquinas, las personas, los tramos
  de clima, las actividades y los ensayos que coincidan.
- RF-16: CUANDO se elija «corrige al primero», EL SISTEMA conservará en el historial los datos reemplazados.
- RF-17: CUANDO se elija «corrige al primero», EL SISTEMA conservará lo que el primero trae y el segundo no.
- RF-18: CUANDO se elija «complementa al primero», EL SISTEMA añadirá a la bitácora lo que el primero no trae.
- RF-19: CUANDO se elija «complementa al primero», EL SISTEMA dejará por revisar los renglones que chocan con el primero.
- RF-67: CUANDO se elija «corrige al primero», EL SISTEMA añadirá a la bitácora lo que el primero no trae.
- RF-68: EL SISTEMA tomará como la misma actividad la del mismo ítem en el mismo capítulo.
- RF-69: EL SISTEMA tomará como el mismo ensayo el del mismo tipo en el mismo lugar.
- RF-70: SI un renglón del segundo reporte puede coincidir con varios del primero, ENTONCES EL SISTEMA lo dejará por revisar.
- RF-71: EL SISTEMA no cambiará con ninguna decisión los viajes, movimientos de almacén y mantenimientos ya registrados (D14).
- RF-72: SI un viaje, un movimiento de almacén o un mantenimiento del segundo reporte es igual a uno ya registrado, ENTONCES EL
  SISTEMA lo omitirá.
- RF-73: SI un viaje, un movimiento de almacén o un mantenimiento del segundo reporte coincide con uno registrado pero trae
  otros datos, ENTONCES EL SISTEMA lo dejará por revisar.
- RF-20: CUANDO se elija «descartar», EL SISTEMA exigirá un motivo.
- RF-21: CUANDO se descarte un segundo reporte, EL SISTEMA lo conservará en el historial.
- RF-22: EL SISTEMA mostrará antes de aplicar una decisión qué renglones va a añadir, reemplazar o dejar por revisar.
- RF-23: CUANDO se aplique una decisión, EL SISTEMA validará cada renglón como si acabara de llegar.
- RF-24: EL SISTEMA guardará quién tomó la decisión.
- RF-25: EL SISTEMA guardará cuándo se tomó la decisión.
- RF-26: CUANDO alguien vaya a cerrar una bitácora con un segundo reporte por revisar, EL SISTEMA lo dirá en el aviso de
  cierre (060/RF-49).
- RF-27: CUANDO se identifique un nombre de equipo, EL SISTEMA no confirmará por eso los renglones de un segundo reporte
  por revisar.
- RF-61: SI un segundo reporte dice exactamente lo mismo que otro de la misma obra y fecha, ENTONCES EL SISTEMA lo dejará solo
  en el historial (D7).
- RF-62: CUANDO llegue un segundo reporte para un día con la bitácora cerrada, EL SISTEMA lo mostrará en «Llegó después del
  cierre» (060/RF-52).
- RF-63: SI un segundo reporte es de un día cerrado, ENTONCES EL SISTEMA no registrará sus viajes en Control Cantera (D11).
- RF-64: SI un segundo reporte es de un día cerrado, ENTONCES EL SISTEMA no registrará sus movimientos en el inventario (D11).

### Nombres de equipos (H2; D3)

- RF-28: EL SISTEMA reconocerá un equipo aunque lo escriban en plural estando registrado en singular.
- RF-29: EL SISTEMA reconocerá un equipo aunque lo escriban en singular estando registrado en plural.
- RF-30: CUANDO una placa incompleta solo pueda ser de un equipo, EL SISTEMA lo reconocerá.
- RF-31: CUANDO un equipo se reconozca por el plural o por la placa incompleta, EL SISTEMA tratará el renglón como
  cualquier otro equipo reconocido.
- RF-32: SI el plural o la placa incompleta puede ser de varios equipos, ENTONCES EL SISTEMA guardará el renglón «sin
  identificar» (060/RF-6).
- RF-33: SI lo escrito coincide completo con una placa, un código o un nombre registrado, ENTONCES EL SISTEMA preferirá esa
  coincidencia a una placa incompleta.
- RF-34: SI lo escrito nombra un tipo de equipo distinto al de la placa incompleta, ENTONCES EL SISTEMA no reconocerá el
  equipo por ella.
- RF-35: EL SISTEMA no tomará como placa incompleta una cifra que sea una lectura, una cantidad, una fecha o una abscisa.
- RF-36: EL SISTEMA mostrará el nombre como lo escribieron en los renglones reconocidos por placa incompleta de la maquinaria
  de una obra y de la Bitácora de OCC (D15).
- RF-65: EL SISTEMA buscará la placa incompleta primero entre los equipos de la obra (D10).
- RF-66: SI ningún equipo de la obra coincide con la placa incompleta, ENTONCES EL SISTEMA la buscará entre todos los equipos
  registrados (D10).

### Máquinas sin ninguna lectura (H3; D4)

- RF-37: CUANDO un reporte nombre una máquina sin lecturas y con operador, EL SISTEMA la guardará en la bitácora «por
  completar».
- RF-38: CUANDO un reporte nombre una máquina sin lecturas y con horas trabajadas, EL SISTEMA la guardará «por completar».
- RF-39: CUANDO un reporte nombre una máquina sin lecturas y con una observación de trabajo, EL SISTEMA la guardará «por
  completar».
- RF-40: SI el reporte solo nombra la máquina, ENTONCES EL SISTEMA no la añadirá a la maquinaria del día.
- RF-41: SI el reporte dice que la máquina estuvo parada o varada y no trae horas trabajadas, ENTONCES EL SISTEMA no la
  añadirá a la maquinaria del día, aunque traiga operador (D12).
- RF-42: EL SISTEMA dirá en el motivo que falta la lectura.
- RF-43: SI la máquina sin lecturas tampoco se reconoce, ENTONCES EL SISTEMA la guardará «sin identificar».
- RF-44: SI la máquina ya tiene su renglón ese día, ENTONCES EL SISTEMA marcará el renglón sin lecturas «posible repetido»
  (060/RF-16).

### Correctivos del mismo día (H4; D5)

- RF-45: CUANDO lleguen dos correctivos distintos del mismo equipo el mismo día, EL SISTEMA registrará los dos en
  Mantenimientos.
- RF-46: SI dos correctivos del mismo equipo y del mismo día dicen lo mismo, ENTONCES EL SISTEMA registrará uno solo.
- RF-47: EL SISTEMA comparará los textos sin distinguir mayúsculas, tildes, puntuación ni espacios.
- RF-48: EL SISTEMA seguirá registrando un solo cambio de aceite por equipo y día.
- RF-49: EL SISTEMA seguirá registrando un solo preventivo por equipo y día.
- RF-50: SI un correctivo ya registrado se anuló, ENTONCES EL SISTEMA no lo volverá a registrar al recibir otra vez el
  mismo mensaje.

### Lo que ya llegó (H5; D6)

- RF-51: CUANDO la gerencia autorice la recuperación, EL SISTEMA aplicará RF-28 a RF-44 a los renglones de las bitácoras
  abiertas.
- RF-52: CUANDO la gerencia autorice la recuperación, EL SISTEMA registrará los segundos correctivos que no se registraron
  en las bitácoras abiertas.
- RF-53: EL SISTEMA informará antes de recuperar cuántos renglones cambiará por grupo y por tema.
- RF-54: EL SISTEMA entregará una lista de los segundos reportes que ya reemplazaron a otro, con obra, fecha escrita y fecha
  de envío.
- RF-55: EL SISTEMA no deshará los reemplazos de esa lista.
- RF-56: EL SISTEMA no cambiará en la recuperación ninguna bitácora cerrada.
- RF-57: EL SISTEMA no cambiará en la recuperación nada del grupo «Berrio_Consorcio Magdalena Medio» (060/RF-60).
- RF-58: SI la recuperación se ejecuta otra vez, ENTONCES EL SISTEMA no repetirá ningún renglón.

### Reglas transversales

- RF-59: EL SISTEMA seguirá tomando como día del reporte la fecha escrita en él (021/RF-61), aunque se envíe días después.
- RF-60: SI la integración entrega otra vez un mensaje ya guardado, ENTONCES EL SISTEMA no lo tratará como segundo reporte.

## Superficies afectadas

- [ ] **Móvil** — sin cambios.
- [x] **Panel web** — la bitácora de la obra, con la revisión del segundo reporte; la Bitácora de OCC; Mantenimientos.
- [x] **API** — la del panel y la de la integración de WhatsApp.
- [ ] **Sincronización** — sin cambios.
- [x] **Datos** — solo del servidor, si el plan lo necesita.
- [x] **Reglas** — segundo reporte, reconocimiento de equipos, máquinas sin lectura y correctivos iguales, con sus casos.

## Requisitos no funcionales

- Las marcas y las decisiones llevan texto, nunca solo color.
- Los textos nuevos van en español, sin términos técnicos.
- Lo que llega se ve en la bitácora en el mismo plazo de la 060 (15 minutos).

## Casos límite

- **Sin señal**: no aplica al operador, porque nada de esto pasa por su aplicación. Un reporte que llega tarde por falta de
  señal cuenta para la fecha que dice (RF-59).
- **Evidencia firmada**: una bitácora cerrada no cambia (060/RF-51). Un segundo reporte de un día cerrado va a «Llegó
  después del cierre». Los preoperacionales firmados no se tocan.
- **Primer arranque / equipo recién activado**: sin cambios en el celular.
- **El primero era el que tenía la fecha mal**: el segundo queda por revisar igual, y el primero se corrige a mano (D8).
- **El día ya tiene datos escritos a mano, pero ningún reporte diario**: el reporte que llega es el primero y entra como hoy.
- **Dos personas revisan el mismo reporte a la vez**: vale la primera decisión, y la segunda persona ve lo que quedó.
- **La bitácora se cierra mientras alguien revisa**: la decisión no se aplica y se le dice por qué.
- **Se registra un equipo cuya placa termina igual que otra** (TFO429 y LVY429): lo ya guardado no cambia, y «429» queda
  desde entonces «sin identificar» (RF-32).
- **El mismo daño contado con otras palabras**: quedan dos correctivos, y alguien anula uno con motivo (030/RF-35).

## Fuera de alcance

- Cambiar cuál fecha manda: sigue mandando la escrita.
- Adivinar si la fecha está mal y mover el reporte solo.
- Decidir renglón por renglón un segundo reporte entero.
- Pasar a otro día el primer reporte (D8).
- Deshacer los reemplazos ya hechos en Magdalena y Cartagena.
- La segunda lista de equipos del grupo de OCC: sigue reemplazando a la del día (038/RF-9b).
- Las placas mal escritas (038/RF-12a) y las leídas en fotos.
- Reconocer como uno solo el mismo daño contado con otras palabras.
- Reconocer de otra forma a personas, materiales o ítems del presupuesto.
- Escribir nombres en Vehículos, cargar el presupuesto de Cartagena y corregir el kilometraje de LLQ376 y TAY153: le toca a
  la gerencia.
- Mostrar lo que escribieron en los viajes y los mantenimientos reconocidos por placa incompleta (D15).
- Cambiar cómo n8n recibe y clasifica los mensajes, o la aplicación del celular.

## Criterios de finalización

- Las reglas de RF-1, RF-15, RF-18, RF-19, RF-67 a RF-73, RF-28 a RF-35, RF-37 a RF-49, RF-61, RF-65 y RF-66 tienen su caso en
  `scripts/verificar-reglas.ts`.
- `npm run verificar`, `npm run typecheck` y `npm run lint` en verde.
- Demo manual, con una obra de prueba:
  1. llega un reporte, y después otro con la misma fecha: el primero, los medidores y el día siguiente no cambian;
  2. se prueban las cuatro decisiones, y cada una deja lo que anunció;
  3. llegan un nombre en plural y una placa incompleta: entran confirmados; con dos equipos posibles, «sin identificar»;
  4. llegan sin lectura una máquina con operador y otra solo nombrada: la primera queda «por completar» y la segunda no entra;
  5. llegan dos correctivos distintos y uno igual: Mantenimientos muestra dos.
- La recuperación se ensaya primero en desarrollo, con su conteo (RF-53).

## Decisiones

- D1 (2026-12-18): el segundo reporte con la misma fecha queda entero por revisar, también sus actividades y ensayos.
- D2 (2026-12-18): se decide de una vez para todo el reporte: es de otro día, corrige, complementa o se descarta.
- D3 (2026-12-18): el plural y la placa incompleta que solo pueden ser de un equipo entran confirmados. Se acepta el riesgo de
  que «429» sea de un equipo sin registrar y se le cargue a TFO429.
- D4 (2026-12-18): sin lectura, entra «por completar» la máquina con operador, horas u observación de trabajo.
- D5 (2026-12-18): se registran dos correctivos del mismo día, salvo texto igual. Aceite y preventivo, uno por día.
- D6 (2026-12-18): se recupera lo anterior en bitácoras abiertas, menos los reemplazos, que salen en una lista.
- D7 (2026-12-18): un segundo reporte idéntico se ignora y queda en el historial.
- D8 (2026-12-18): el primer reporte no se pasa a otro día, porque ya pudo mover horómetros y mantenimientos.
- D9 (2026-12-18): de la placa bastan sus tres cifras; sus tres letras solas no.
- D10 (2026-12-18): la placa incompleta se busca primero en la obra y, si no hay ninguna, en todos los equipos.
- D11 (2026-12-18): los viajes y el almacén de un segundo reporte de un día cerrado no entran solos a sus módulos.
- D12 (2026-12-18): una máquina varada no entra a la maquinaria aunque traiga operador, salvo que traiga horas trabajadas.
- D13 (2026-12-18, al planificar): es reporte diario el que trae dos o más de clima, maquinaria, personal y actividades. Lo
  demás entra como hoy.
- D14 (2026-12-18, al planificar): «corrige» también reemplaza la misma actividad y el mismo ensayo, para no duplicar el avance.
  Los viajes, el almacén y los mantenimientos ya registrados no se tocan.
- D15 (2026-12-18, al validar): RF-36 vale para la maquinaria de las obras y la Bitácora de OCC. Un viaje o un mantenimiento no
  dice qué escribieron; para saberlo está el mensaje original, que se conserva.

## Dudas abiertas

Ninguna.
