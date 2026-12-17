# Spec 060 — Guardar en la bitácora todo lo que llega por WhatsApp

> Estado: Cumplida (2026-12-17, validacion.md) · Aprobada el 2026-12-15 · Fecha: 2026-12-15 · Entrevista del 15-dic: D1 a D13, abajo · Cambia la 024 (RF-15, RF-19, RF-20,
> RF-51) y la 038 (RF-11, RF-12c, RF-19) en lo que se aparta a «No se pudo guardar»

## Contexto y objetivo

Lo que se reporta en los grupos de WhatsApp arma solo la bitácora (specs 024 y 038), pero un renglón que no coincide
con lo registrado se aparta en «No se pudo guardar» y espera a que alguien lo complete. En la práctica nadie lo
completa: al 15-dic-2026 hay 557 renglones pendientes de OCC, Magdalena y Cartagena, y en esos tres grupos nunca se ha
resuelto ninguno. En los últimos 30 días se apartaron 473, de los que 311 son de OCC, más de la mitad por un equipo que no
está registrado o que puede ser más de uno. Ese trabajo se hizo y se reportó, pero no está en la bitácora ni en los
informes. La gerencia quiere que todo quede guardado sin darle más trabajo a la gente de obra, para pedirle informes al
asistente con todo lo reportado. Esta spec guarda cada renglón en la bitácora aunque no coincida, dice con claridad qué
está confirmado y qué no, y evita que un dato dudoso mueva horómetros, mantenimientos, avance del presupuesto o
inventario.

### Palabras que usa esta spec

- **Confirmado**: el renglón se reconoció y pasa las validaciones de hoy.
- **Sin identificar**: no se sabe a qué equipo, persona, ítem del presupuesto, ensayo o material corresponde, porque no
  está registrado, puede ser más de uno o el mensaje no lo dice.
- **Por completar**: se sabe de qué se trata, pero falta un dato obligatorio.
- **Por revisar**: trae una cifra imposible, como una lectura final menor que la inicial o más horas extra que laboradas.
- **Posible repetido**: puede ser algo que ya está en otro renglón del mismo día.
- **Total confirmado**: la suma de lo confirmado. **Total reportado**: el confirmado más las cantidades legibles de lo
  que está sin identificar o por completar. Lo «por revisar» y el «posible repetido» no entran en ninguno de los dos.

## Usuarios / actores

- **Quienes reportan por WhatsApp** (gente de obra y de mantenimiento): escriben como hoy. No corrigen nada.
- **Gerencia** (panel web, rol `admin`): pide informes al asistente, ve los reportes e identifica renglones.
- **Encargado de OCC** (panel web): ve la Bitácora de OCC, identifica sus renglones y la cierra.
- **Residente / director de obra** (panel web, rol `supervisor`): lo mismo en la bitácora de su obra.
- **Operador** (móvil): no interviene. Su aplicación no cambia.

## Historias de usuario

- H1: Como gerencia quiero que todo lo reportado por WhatsApp quede en la bitácora, para no perder trabajo que sí se hizo.
- H2: Como gerencia quiero pedirle al asistente un informe con todo lo guardado, que separe lo confirmado de lo que no
  se ha identificado, para saber cuánto se reportó y cuánto es seguro.
- H3: Como Encargado de OCC o residente quiero identificar un nombre una sola vez, para no repetir ese trabajo.
- H4: Como residente quiero ver lo que llegó después del cierre sin que cambie la bitácora cerrada, para no perderlo.
- H5: Como gerencia quiero recuperar lo que ya se apartó en bitácoras abiertas, para que los informes lo incluyan.

## Requisitos funcionales (criterios de aceptación en EARS)

### Guardar sin rechazar (H1)

- RF-1: CUANDO un renglón de un mensaje no coincida con lo registrado, EL SISTEMA lo guardará en su sección de la
  bitácora del día en vez de apartarlo.
- RF-2: EL SISTEMA mostrará en cada renglón no confirmado el texto tal como llegó en el mensaje.
- RF-3: EL SISTEMA mostrará en cada renglón no confirmado quién lo reportó.
- RF-4: EL SISTEMA marcará cada renglón no confirmado con su estado: «sin identificar», «por completar», «por revisar» o
  «posible repetido».
- RF-5: EL SISTEMA mostrará junto a la marca el motivo en una frase.
- RF-6: SI el nombre escrito puede ser de más de un equipo, persona, ítem o material, ENTONCES EL SISTEMA guardará el
  renglón sin elegir ninguno.
- RF-7: SI el mensaje no dice a qué equipo se le hizo un trabajo, ENTONCES EL SISTEMA guardará el trabajo con el equipo
  «sin indicar».
- RF-8: SI un ítem no está en el presupuesto de la obra, ENTONCES EL SISTEMA guardará la actividad con el ítem y el texto
  como se escribieron.
- RF-9: SI un renglón trae una cifra imposible, ENTONCES EL SISTEMA lo guardará «por revisar» con la cifra como llegó.
- RF-10: SI a un viaje de cantera le falta un dato obligatorio, ENTONCES EL SISTEMA lo mostrará en la bitácora del día
  «por completar» (D6).
- RF-11: SI a un movimiento de almacén le falta un dato obligatorio, ENTONCES EL SISTEMA lo mostrará en la bitácora del
  día «por completar» (D6).
- RF-12: EL SISTEMA no registrará un equipo nuevo por guardar un renglón sin identificar, salvo lo que ya registra la
  024 (RF-30).
- RF-13: SI la integración entrega otra vez un mensaje ya guardado, ENTONCES EL SISTEMA no repetirá sus renglones.
- RF-14: EL SISTEMA dejará en «No se pudo guardar» los mensajes que fallen por un error técnico después de los reintentos
  de hoy.
- RF-63: SI un mensaje trae una fecha posterior a hoy, ENTONCES EL SISTEMA lo guardará en el día en que se envió, con la
  marca «fecha dudosa» (D7), salvo la lista de equipos de OCC, que se manda la noche anterior (038/RF-9a).
- RF-64: SI la obra no lleva Almacén o Control Cantera, ENTONCES EL SISTEMA mostrará en la bitácora los movimientos o
  viajes que lleguen, sin registrarlos en esos módulos (D8).
- RF-67: SI un mensaje solo trae renglones sin confirmar y su día no tiene bitácora, ENTONCES EL SISTEMA abrirá la del día
  con ellos (D13).
- RF-15: EL SISTEMA seguirá sin llevar a la bitácora las conversaciones que hoy no arman renglones (024/RF-6, 038/RF-9g).

### Posibles repetidos (H1, D4)

- RF-16: SI un renglón sin identificar puede ser un equipo que ya está en la misma sección del mismo día, ENTONCES EL
  SISTEMA lo marcará «posible repetido».
- RF-68: EL SISTEMA no marcará como «posible repetido» un trabajo de mantenimiento solo por ser del mismo equipo y el
  mismo día que otro (D12).
- RF-17: EL SISTEMA dirá en un «posible repetido» con qué renglón puede estar repetido.
- RF-18: SI un viaje trae un número de vale que ya está en otro viaje vigente de la obra con otros datos, ENTONCES EL
  SISTEMA lo mostrará en la bitácora como «posible repetido».
- RF-19: EL SISTEMA permitirá indicar que un «posible repetido» no lo es.
- RF-20: CUANDO se indique que un renglón no es repetido, EL SISTEMA lo contará según el estado que le quede.
- RF-21: EL SISTEMA permitirá confirmar que un renglón sí es repetido.
- RF-22: CUANDO se confirme que un renglón es repetido, EL SISTEMA lo conservará visible como «repetido», fuera de los
  totales.

### Lo que no mueve un dato dudoso (H1)

- RF-23: MIENTRAS un renglón no esté confirmado, EL SISTEMA no actualizará con él el horómetro ni el kilometraje de
  ningún equipo.
- RF-24: MIENTRAS un renglón no esté confirmado, EL SISTEMA no registrará con él un mantenimiento.
- RF-25: MIENTRAS un renglón no esté confirmado, EL SISTEMA no lo contará en el avance del presupuesto.
- RF-26: MIENTRAS un movimiento de almacén no esté confirmado, EL SISTEMA no cambiará con él el inventario.
- RF-27: MIENTRAS un viaje no esté confirmado, EL SISTEMA no lo registrará en Control Cantera.

### Informes y asistente (H2)

- RF-28: CUANDO se pida al asistente un informe, EL SISTEMA incluirá los renglones no confirmados del periodo.
- RF-29: EL SISTEMA mostrará en el informe el total confirmado separado del total reportado.
- RF-30: EL SISTEMA mostrará en el informe cada nombre sin identificar en su propio renglón, como lo escribieron.
- RF-31: EL SISTEMA dirá en el informe cuántos renglones «por revisar» quedaron fuera de los totales.
- RF-32: EL SISTEMA dirá en el informe cuántos «posibles repetidos» quedaron fuera de los totales.
- RF-33: SI un renglón no trae una cantidad legible, ENTONCES EL SISTEMA lo nombrará en el informe sin sumarle nada.
- RF-34: CUANDO el asistente genere un archivo PDF, Excel o Word, EL SISTEMA llevará a él la misma separación.
- RF-35: EL SISTEMA mostrará en Reportes las mismas cifras que da el asistente para la misma obra o empresa y el mismo
  periodo.
- RF-36: EL SISTEMA no mostrará un renglón no confirmado a quien hoy no alcanza la bitácora donde está.

### Identificar (H3, D3, D5)

- RF-37: EL SISTEMA permitirá identificar un renglón, sin exigirlo.
- RF-38: EL SISTEMA permitirá identificar un renglón a quien hoy puede completar «No se pudo guardar» de esa obra o
  empresa (024/RF-64, 038/RF-18).
- RF-39: CUANDO la gerencia o el Encargado de OCC identifique un nombre que solo puede ser de un equipo, EL SISTEMA aplicará la identificación a los
  renglones con ese nombre en todas las bitácoras abiertas.
- RF-65: CUANDO el residente identifique un equipo, EL SISTEMA aplicará la identificación solo a ese renglón de su obra
  (D9).
- RF-40: CUANDO llegue un mensaje con un nombre de equipo ya identificado, EL SISTEMA lo reconocerá sin pedir nada.
- RF-41: SI el nombre puede ser de varios equipos, ENTONCES EL SISTEMA aplicará la identificación solo a ese renglón.
- RF-42: CUANDO un renglón identificado pase las validaciones, EL SISTEMA lo tratará como confirmado para RF-23 a RF-27.
- RF-43: SI un renglón identificado no pasa las validaciones, ENTONCES EL SISTEMA lo dejará «por completar» o «por
  revisar» con el motivo.
- RF-44: CUANDO se registre un equipo en Vehículos con un nombre que está sin identificar, EL SISTEMA lo tratará como
  identificado según RF-39.
- RF-45: EL SISTEMA guardará quién identificó cada renglón.
- RF-46: EL SISTEMA conservará el texto original después de identificar un renglón.
- RF-47: EL SISTEMA permitirá completar o corregir un renglón «por completar» o «por revisar» mientras la bitácora esté
  abierta.
- RF-48: EL SISTEMA permitirá descartar un renglón no confirmado con un motivo (024/RF-63).

### Cierre y mensajes tardíos (H4, D1, D2)

- RF-49: CUANDO alguien vaya a cerrar una bitácora con renglones no confirmados, EL SISTEMA avisará cuántos hay de cada
  estado.
- RF-50: EL SISTEMA permitirá cerrar la bitácora después de ese aviso.
- RF-51: MIENTRAS una bitácora esté cerrada, EL SISTEMA no cambiará sus renglones, ni siquiera al identificar un nombre
  en otra.
- RF-52: CUANDO llegue un mensaje para un día cerrado, EL SISTEMA lo mostrará en un anexo «Llegó después del cierre»,
  junto a la bitácora.
- RF-53: EL SISTEMA mostrará en cada reporte del anexo la fecha y la hora en que llegó.
- RF-54: EL SISTEMA mostrará el anexo como algo aparte del documento cerrado, también al imprimirlo.
- RF-55: EL SISTEMA incluirá lo del anexo en los informes, señalado como llegado después del cierre.
- RF-56: EL SISTEMA no actualizará con un reporte del anexo horómetros, mantenimientos, avance del presupuesto ni
  inventario.
- RF-66: CUANDO se anule una bitácora cerrada y se abra otra del mismo día, EL SISTEMA llevará lo del anexo a la nueva
  (D10).
- RF-57: CUANDO llegue un viaje completo para un día cerrado, EL SISTEMA lo registrará en Control Cantera como hoy
  (024/RF-52).
- RF-69: CUANDO llegue un movimiento de almacén completo para un día cerrado, EL SISTEMA lo registrará en el inventario
  como hoy (D11).

### Recuperar lo apartado (H5)

- RF-58: CUANDO se active cada etapa, EL SISTEMA llevará a la bitácora los renglones pendientes en «No se pudo guardar»
  cuyo día tenga una bitácora abierta.
- RF-59: EL SISTEMA dejará en «No se pudo guardar» los pendientes cuyo día tenga la bitácora cerrada.
- RF-60: EL SISTEMA dejará como están los pendientes del grupo «Berrio_Consorcio Magdalena Medio».
- RF-61: EL SISTEMA informará antes de recuperar cuántos renglones llevará y cuántos dejará, por grupo.
- RF-62: SI la recuperación se ejecuta otra vez, ENTONCES EL SISTEMA no repetirá ningún renglón.

## Etapas

1. **OCC**: los requisitos que le aplican, en la Bitácora de OCC: estado de equipos, cambios, trabajos y lecturas.
2. **Obras** (Magdalena y Cartagena): lo mismo en maquinaria, actividades, personal, ensayos, clima, mantenimientos,
   viajes y almacén.

La segunda etapa empieza cuando la primera esté validada en producción.

## Superficies afectadas

- [ ] **Móvil** — sin cambios.
- [x] **Panel web** — Bitácora de OCC, bitácora de la obra, Reportes, asistente, «No se pudo guardar» y su impresión.
- [x] **API** — la del panel y la de la integración de WhatsApp.
- [ ] **Sincronización** — sin cambios.
- [x] **Datos** — solo del servidor; los renglones guardan su estado y su texto original.
- [x] **Reglas** — cuándo un renglón está confirmado, los posibles repetidos y los dos totales, con sus casos de prueba.

## Requisitos no funcionales

- La marca de un renglón no confirmado lleva texto o ícono, nunca solo color.
- Los textos nuevos van en español, sin términos técnicos.
- Guardar un mensaje no tarda más de un pulso de hoy (15 minutos) en verse en la bitácora.
- No cambia lo que se le pide a quien reporta por WhatsApp.

## Casos límite

- **Sin señal**: no aplica al operador, porque nada de esto pasa por su aplicación. Un mensaje enviado sin señal llega
  cuando el teléfono la recupera, y cuenta para el día que dice; si ese día ya se cerró, va al anexo (RF-52).
- **Evidencia firmada**: una bitácora cerrada no cambia (RF-51). Los preoperacionales firmados no se tocan.
- **Primer arranque / equipo recién activado**: sin cambios en el celular. Una obra nueva sin equipos registrados guarda
  su maquinaria «sin identificar» desde el primer mensaje.
- **Dos personas identifican el mismo renglón a la vez**: vale la primera, y la segunda ve lo que quedó.
- **Un nombre identificado que deja de ser único** porque se registra otro equipo parecido: lo ya guardado no cambia, y
  lo que llegue después se trata como ambiguo (RF-41).
- **Placa mal escrita parecida a una registrada** (038/RF-12a): se guarda como hoy, y en los informes cuenta como sin
  identificar.
- **Una lista de equipos que reemplaza la del día** (038/RF-9b): reemplaza también los renglones sin identificar de la
  lista anterior, que siguen en el historial.
- **El mismo equipo reportado en el grupo de OCC y en el de la obra**: sigue en las dos bitácoras, sin juntarse
  (038/RF-21).

## Fuera de alcance

- Retirar, borrar o recuperar lo del grupo Berrio.
- Modificar bitácoras cerradas, o recuperar los pendientes de esos días.
- Escribirle a quien reportó para pedirle el dato que falta.
- Que el asistente identifique, corrija o descarte renglones: sigue siendo solo de consulta.
- Que el asistente busque o muestre fotos.
- Cambiar cómo n8n recibe y clasifica los mensajes.
- Cambiar la aplicación del celular.

## Criterios de finalización

- Los estados, los posibles repetidos y los totales (RF-4, RF-6, RF-9, RF-16, RF-29 a RF-33, RF-41) tienen su caso en
  `scripts/verificar-reglas.ts`.
- `npm run verificar`, `npm run typecheck` y `npm run lint` en verde.
- Demo de OCC:
  1. llega un trabajo de un equipo no registrado y se ve en la Bitácora de OCC «sin identificar», con su texto;
  2. el asistente, desde Elemental, da un informe del periodo que lo separa de lo confirmado;
  3. se identifica el nombre y se corrigen los renglones de las bitácoras abiertas;
  4. llega otro mensaje con ese nombre y queda confirmado solo;
  5. se cierra la bitácora con un renglón pendiente, después del aviso;
  6. llega un mensaje de ese día y aparece en el anexo, sin cambiar la bitácora cerrada.
- Demo de una obra: lo mismo con un ítem que no está en el presupuesto, un viaje incompleto y un movimiento de almacén
  sin unidad, comprobando que ni Control Cantera ni el inventario cambian.
- La recuperación se ensaya primero en desarrollo, con su conteo (RF-61).

## Decisiones

- D1 (2026-12-15): lo que llega después del cierre va a un anexo aparte; la bitácora cerrada queda intacta.
- D2 (2026-12-15): se puede cerrar con renglones sin confirmar, después de un aviso.
- D3 (2026-12-15): identificar un nombre corrige las bitácoras abiertas y los mensajes futuros, no las cerradas.
- D4 (2026-12-15): un posible repetido se marca y no entra en el total reportado.
- D5 (2026-12-15): si el nombre puede ser de varios equipos, se corrige solo ese renglón.
- D6 (2026-12-15): los viajes y movimientos de almacén incompletos se ven en la bitácora, sin entrar a sus módulos.
- D7 (2026-12-15): una fecha posterior a hoy se guarda en el día del envío, marcada «fecha dudosa».
- D8 (2026-12-15): sin Almacén o Control Cantera en la obra, lo reportado se ve igual en la bitácora.
- D9 (2026-12-15): solo la gerencia y el Encargado de OCC enseñan nombres que valen para todas las obras.
- D10 (2026-12-15): al anular y abrir otra bitácora del mismo día, lo del anexo entra solo en la nueva.
- D11 (2026-12-15): un movimiento de almacén completo entra al inventario aunque la bitácora del día esté cerrada.
- D12 (2026-12-15): dos trabajos del mismo equipo en el día son dos trabajos; no se marcan como repetidos.
- D13 (2026-12-15): un mensaje con solo renglones sin confirmar abre la bitácora de su día.

## Dudas abiertas

Ninguna.
