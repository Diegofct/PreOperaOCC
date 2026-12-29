# Spec 062 — Confiabilidad del celular y seguridad del panel

> Estado: Aprobada (2026-12-22) · Fecha: 2026-12-22 · Entrevista del 22-dic: D1 a D8, abajo

## Contexto y objetivo

La revisión general del 2026-12-22 encontró fallos que hoy pueden dejar un preoperacional firmado sin llegar a la
administración, o exponer el panel. Ninguno se ha reportado como incidente: se encontraron leyendo el código.

1. Si la señal se corta mientras el celular renueva su acceso, queda desconectado hasta reactivarlo y el operador no se
   entera. Lo firmado sigue en el teléfono, pero no sube.
2. Un envío que falla no se reintenta solo: espera a que se desbloquee la app, cambie la red, se firme otra vez o se
   deslice la pantalla.
3. Si el operador confirma un salto del horómetro, el odómetro queda sin revisar, aunque vaya hacia atrás.
4. Un archivo recibido de afuera se abre en el panel con el tipo que declara su origen. Uno malicioso podría actuar con
   los permisos de quien lo abra.
5. El panel no le da al navegador instrucciones de protección, y un envío enorme puede agotar la memoria del servidor, que
   se comparte con LicitApp.

Esta spec los corrige sin agregar funciones y sin cambiar formatos, permisos ni cálculos.

### Palabras que usa esta spec

- **Acceso**: lo que le permite al celular hablar con el servidor sin pedir otro código. Se renueva solo. No es el PIN.
- **Reactivar**: volver a dar acceso a un celular con un código de activación de la administración.
- **Fallo pasajero**: el que se puede arreglar esperando, como un servidor caído o en mantenimiento.
- **Rechazo**: el servidor recibió el registro y respondió que no lo puede aceptar.
- **Archivo externo**: el que llegó por correo, WhatsApp, Drive o SharePoint.

## Usuarios / actores

- **Operador** (móvil, en obra, normalmente sin señal): sabe si lo suyo subió, si fue rechazado o si debe reactivar, y
  reactiva sin perder su PIN.
- **Residente / director de obra** (panel web, rol `supervisor`) y **gerencia** (panel web, rol `admin`): reciben lo
  firmado sin depender de que el operador toque algo, y emiten el código de activación como hoy.
- **Todos los que usan el panel**: abren los archivos como hoy, salvo los que ahora se descargan.

## Historias de usuario

- H1: Como operador quiero que un corte de señal no desconecte mi celular, para no tener que reactivarlo.
- H2: Como operador quiero saber cuándo debo reactivar y hacerlo con mi mismo PIN, para que suba lo que firmé.
- H3: Como residente quiero que lo firmado suba solo en cuanto se pueda, para verlo el mismo día.
- H4: Como gerencia quiero que se revisen siempre los dos medidores, para que un error no dañe los mantenimientos.
- H5: Como usuario del panel quiero abrir los archivos recibidos sin riesgo para mi cuenta.
- H6: Como gerencia quiero que un envío enorme no tumbe el servidor.
- H7: Como administración quiero cortar el acceso de un celular perdido sin dar de baja a la persona.

## Requisitos funcionales (criterios de aceptación en EARS)

### Renovación del acceso (H1; D1)

- RF-1: MIENTRAS el celular no haya usado su acceso nuevo, EL SISTEMA aceptará el acceso anterior para renovar.
- RF-2: EL SISTEMA aplicará RF-1 sin límite de días.
- RF-3: CUANDO el celular use por primera vez su acceso nuevo, EL SISTEMA dejará de aceptar el anterior.
- RF-4: SI la persona o el celular están dados de baja, ENTONCES EL SISTEMA rechazará tanto el acceso nuevo como el anterior.
- RF-5: SI la renovación falla por un fallo pasajero, ENTONCES EL SISTEMA conservará en el celular el acceso que tenía.
- RF-6: SI la renovación falla por un fallo pasajero, ENTONCES EL SISTEMA no pedirá reactivar.
- RF-7: EL SISTEMA aplicará RF-1 a RF-4 también a los celulares que no hayan instalado la versión nueva de la app.

### Aviso y reactivación (H2; D2, D5)

- RF-8: CUANDO el servidor rechace el acceso del celular, EL SISTEMA mostrará en el inicio del operador un aviso fijo de
  que debe pedir un código de activación.
- RF-9: MIENTRAS el aviso de RF-8 esté visible, EL SISTEMA dirá en él cuántos registros faltan por enviar.
- RF-10: MIENTRAS haya que reactivar el celular, EL SISTEMA permitirá al operador firmar preoperacionales.
- RF-11: EL SISTEMA conservará el aviso de RF-8 aunque se cierre y se vuelva a abrir la app.
- RF-12: CUANDO el operador toque el aviso de RF-8, EL SISTEMA le pedirá el código de activación.
- RF-13: CUANDO el código sea correcto, EL SISTEMA reactivará el celular con el mismo PIN.
- RF-14: CUANDO el celular quede reactivado, EL SISTEMA quitará el aviso de RF-8.
- RF-15: CUANDO el celular quede reactivado, EL SISTEMA empezará a enviar lo pendiente sin otra acción del operador.
- RF-16: SI el código es de otra persona, ENTONCES EL SISTEMA no reactivará el celular desde el aviso.
- RF-17: SI el operador reactiva sin señal, ENTONCES EL SISTEMA le dirá que ese paso la necesita.
- RF-18: SI el código falla, ENTONCES EL SISTEMA conservará el PIN y los registros del celular.
- RF-19: SI la cuenta del operador está inactiva, ENTONCES EL SISTEMA le dirá que se comunique con su supervisor en vez de
  pedirle un código.

### Envío automático (H3; D4)

- RF-20: MIENTRAS la app esté abierta, haya señal y queden envíos por hacer, EL SISTEMA los reintentará sin acción del
  operador.
- RF-21: SI un envío tiene un fallo pasajero, ENTONCES EL SISTEMA esperará más antes de cada nuevo intento.
- RF-22: EL SISTEMA esperará como máximo 15 minutos entre dos intentos.
- RF-23: SI el fallo es pasajero, ENTONCES EL SISTEMA no dejará de reintentar por la cantidad de intentos.
- RF-24: CUANDO el operador firme durante un envío en curso, EL SISTEMA enviará lo recién firmado al terminar ese envío.
- RF-25: CUANDO el operador vuelva a la app, EL SISTEMA intentará enviar lo pendiente.
- RF-26: MIENTRAS un registro con menos de 8 fallos espere su próximo intento, EL SISTEMA no enviará antes que él otro que se haya creado después.
- RF-27: SI el servidor rechaza un registro, ENTONCES EL SISTEMA seguirá con los siguientes.
- RF-28: SI el servidor rechaza un registro, ENTONCES EL SISTEMA no lo reintentará por su cuenta.
- RF-29: CUANDO el operador deslice el inicio para refrescar, EL SISTEMA volverá a enviar lo rechazado, como hoy.
- RF-30: EL SISTEMA mantendrá en espera las fotos de hallazgo hasta tener WiFi, como hoy, sin detener los demás envíos.

### Lo que ve el operador (H2, H3)

- RF-31: MIENTRAS haya registros esperando envío, EL SISTEMA mostrará en el inicio cuántos son.
- RF-32: MIENTRAS haya registros rechazados, EL SISTEMA mostrará en el inicio cuántos son, aparte de los que esperan envío.
- RF-33: MIENTRAS haya registros rechazados, EL SISTEMA dirá al operador que avise a su residente.
- RF-34: EL SISTEMA mostrará en el inicio la fecha y la hora del último envío exitoso.
- RF-35: EL SISTEMA actualizará lo que muestran RF-31 a RF-34 al terminar cada intento, sin que el operador refresque.

### Horómetro y odómetro (H4)

- RF-36: CUANDO el operador pida firmar, EL SISTEMA revisará todas las lecturas escritas antes de continuar.
- RF-37: SI cualquiera de las lecturas va hacia atrás, ENTONCES EL SISTEMA no dejará firmar.
- RF-38: SI más de una lectura da un salto sospechoso, ENTONCES EL SISTEMA pedirá confirmar cada una.
- RF-39: CUANDO el operador confirme el salto de una lectura, EL SISTEMA seguirá con la revisión de la otra.

### Archivos (H5; D3)

- RF-40: CUANDO alguien abra en el panel un PDF, una imagen, un audio o un video, EL SISTEMA lo mostrará en el navegador.
- RF-41: CUANDO alguien abra un archivo de cualquier otro tipo, EL SISTEMA lo descargará.
- RF-42: EL SISTEMA tratará las imágenes SVG como «cualquier otro tipo», porque pueden llevar código.
- RF-43: SI el tipo de un archivo falta o no se reconoce, ENTONCES EL SISTEMA lo descargará.
- RF-44: EL SISTEMA impedirá que el navegador trate un archivo como un tipo distinto del que se le informa.
- RF-45: EL SISTEMA aplicará RF-40 a RF-44 también a los archivos guardados antes de esta spec.
- RF-46: EL SISTEMA aplicará RF-40 a RF-44 aunque el archivo se abra con su dirección directa.
- RF-47: CUANDO se descargue un archivo, EL SISTEMA conservará su nombre original, si lo tiene.

### Protecciones del navegador (D6)

- RF-48: EL SISTEMA impedirá que otra página web muestre el panel dentro de ella.
- RF-49: EL SISTEMA indicará al navegador que use siempre la conexión cifrada con el panel.
- RF-50: EL SISTEMA indicará al navegador que solo ejecute en el panel código que venga del propio panel.
- RF-51: EL SISTEMA no enviará a otros sitios la dirección interna de la página desde la que se sale.

### Límites de tamaño (H6)

- RF-52: SI un envío supera el máximo de su clase, ENTONCES EL SISTEMA lo rechazará sin cargarlo completo en memoria.
- RF-53: EL SISTEMA conservará los máximos por archivo que ya rigen en cada módulo.
- RF-54: EL SISTEMA rechazará los envíos sin archivo que pasen de 5 MB (D9), salvo la lista de archivos de SharePoint de una obra, que admite hasta 20 MB. *(Cambio del 2026-12-29: spec 059, D14.)*
- RF-55: EL SISTEMA aplicará RF-52 también a los envíos de quien no ha iniciado sesión.
- RF-56: SI un envío del panel se rechaza por tamaño, ENTONCES EL SISTEMA dirá a la persona cuál es el máximo.
- RF-57: EL SISTEMA limitará la memoria que Kontrola puede usar en el servidor a 2 GB (D10).
- RF-58: SI Kontrola agota su memoria, ENTONCES EL SISTEMA se reiniciará solo.

### Registro que falla siempre (H3; D7)

- RF-62: CUANDO un registro acumule 8 fallos pasajeros, EL SISTEMA dejará pasar a los que no dependen de él.
- RF-63: MIENTRAS un registro con 8 fallos o más no haya subido, EL SISTEMA mantendrá en espera lo que depende de él, como
  sus fotos y su firma.
- RF-64: EL SISTEMA seguirá reintentando un registro con 8 fallos o más, con la espera de RF-22.
- RF-65: EL SISTEMA no contará como fallo del registro la falta de señal.

### Dar de baja un solo celular (H7; D8)

- RF-66: EL SISTEMA mostrará en el panel los celulares activos de cada persona.
- RF-67: EL SISTEMA mostrará de cada celular cuándo se activó y cuándo se comunicó por última vez.
- RF-68: CUANDO alguien autorizado dé de baja un celular, EL SISTEMA le cortará el acceso de inmediato.
- RF-69: CUANDO se dé de baja un celular, EL SISTEMA conservará el acceso de los demás celulares de esa persona.
- RF-70: EL SISTEMA permitirá dar de baja un celular solo a quien hoy puede emitir el código de activación de esa persona.
- RF-71: CUANDO alguien pida dar de baja un celular, EL SISTEMA le pedirá confirmar antes de hacerlo.
- RF-72: EL SISTEMA guardará quién dio de baja el celular.
- RF-73: EL SISTEMA guardará cuándo se dio de baja el celular.

### Reglas transversales

- RF-59: EL SISTEMA no borrará del celular ningún registro por un fallo, un rechazo o una reactivación.
- RF-60: EL SISTEMA no hará esperar al operador por ninguna respuesta del servidor, salvo al activar o reactivar.
- RF-61: EL SISTEMA no registrará dos veces un mismo preoperacional por haberlo reintentado.

## Superficies afectadas

- [x] **Móvil** — inicio del operador (aviso, contadores, último envío), reactivación y revisión de medidores. Requiere
  instalar una versión nueva de la app.
- [x] **Panel web** — cómo se abren los archivos, el mensaje de tamaño y los celulares de cada persona.
- [x] **API** — renovación del acceso, entrega de archivos, protecciones del navegador y límites de tamaño.
- [x] **Sincronización** — cuándo se envía y cuánto se espera. Se conserva la regla de no duplicar; el orden
  cambia solo en RF-62.
- [x] **Datos** — servidor: recordar el acceso anterior hasta que se use el nuevo, y quién dio de
  baja un celular. Celular: lo decide el plan.
- [x] **Reglas** — espera entre reintentos, revisión de medidores y qué tipos se muestran; con casos nuevos en
  `verificar-reglas.ts`.

## Requisitos no funcionales

- Los reintentos automáticos solo corren con la app abierta, para cuidar la batería.
- El aviso y los contadores se leen bajo el sol, no dependen solo del color y respetan el tamaño táctil mínimo.
- Ningún archivo que hoy se acepta en el panel, en el celular o en las integraciones puede empezar a rechazarse.
- La parte del servidor funciona con la versión de la app que ya está instalada.
- Cada parte se puede devolver a la versión anterior sin perder registros.

## Casos límite

- **Sin señal**: el operador firma como siempre y ve cuántos registros esperan. No gasta intentos ni se le pide reactivar.
- **Evidencia firmada**: no se modifica. Un preoperacional firmado mientras el celular está desconectado conserva su fecha,
  su firma y su contenido al subir. RF-36 a RF-39 no se aplican a lo ya firmado.
- **Primer arranque / equipo recién activado**: sin envíos previos, el inicio no inventa una hora de último envío. La primera
  activación no cambia.
- **La renovación se corta varias veces seguidas**: el celular sigue pudiendo renovar con el último acceso que guardó.
- **La app se cierra antes de guardar el acceso nuevo**: es el mismo caso de RF-1.
- **Alguien copió el acceso anterior**: le sirve mientras el celular no use el nuevo. Es el riesgo aceptado en D1.
- **Celular que ya quedó desconectado antes de esta spec**: no se recupera solo; se reactiva una vez.
- **Persona dada de baja con registros sin subir**: siguen en el teléfono y el aviso es el de RF-19.
- **Celular perdido que otra persona encuentra**: al darlo de baja deja de enviar y recibir. Lo que ya tiene guardado sigue
  protegido solo por el PIN; no se borra a distancia.
- **Se da de baja el celular equivocado**: se reactiva con un código, y lo pendiente sube.
- **Reloj del celular cambiado**: un cambio de hora no puede dejar un envío esperando más de los 15 minutos de RF-22.
- **Equipo con un solo medidor o sin lectura anterior**: se revisa como hoy.
- **Archivo que dice ser PDF y no lo es**: no se ejecuta; puede verse dañado.
- **Celular con la app anterior tras actualizar el servidor**: gana RF-1 a RF-4; lo demás llega con la versión nueva.

## Fuera de alcance

- Aviso en el panel de celulares que llevan días sin comunicarse.
- Envío con la app cerrada.
- Cambios en el bloqueo por intentos al ingresar al panel o al activar un celular.
- Antivirus o revisión del contenido de los archivos.
- Actualización de dependencias, pruebas automáticas en el repositorio, respaldos y alertas de errores.
- Aviso de cambios sin guardar, dos personas editando la misma sección y velocidad del panel.
- Corregir lecturas de odómetro ya registradas.
- Máquinas sin horómetro.

## Criterios de finalización

- Cada RF tiene un caso en `scripts/verificar-reglas.ts` o un paso de demo escrito.
- `npm run verificar`, `npm run typecheck` y `npm run lint` en verde.
- Demo en un celular real: firmar sin señal; cortar la red durante una renovación; recuperar la señal y ver que todo sube
  sin tocar nada; dejar el celular sin acceso, ver el aviso, reactivar con el mismo PIN y ver llegar lo pendiente.
- Demo de medidores: un equipo con los dos, salto en el horómetro y odómetro hacia atrás; no deja firmar.
- Demo en el panel: abrir un PDF, una foto, una nota de voz y un video; comprobar que un Excel, un HTML y un SVG de prueba
  se descargan.
- Recorrido por los módulos del panel sin que ninguna protección bloquee algo que hoy funciona.
- Subir un archivo del tamaño máximo de cada módulo, y uno que lo pase.
- Prueba con la versión de la app instalada hoy contra el servidor nuevo, antes de desplegar.

## Decisiones de la entrevista (2026-12-22)

- **D1 Acceso anterior.** Sirve hasta que el celular use el nuevo, sin límite de días. Se acepta que una copia robada sirva
  durante ese mismo tiempo.
- **D2 Mientras hay que reactivar.** El operador sigue firmando, con un aviso fijo.
- **D3 Archivos.** Se muestran PDF, imágenes, audio y video; lo demás se descarga.
- **D4 Reintentos.** Ante un fallo pasajero no se rinde y espera máximo 15 minutos. Lo rechazado se muestra aparte. Cambia la
  regla anterior de rendirse tras 8 intentos.
- **D5 Reactivación.** Desde el aviso, con el mismo PIN y solo para la misma persona.
- **D6 Panel dentro de otra página.** Nadie lo usa así; se bloquea.
- **D7 Registro que falla siempre.** Tras 8 fallos deja pasar a los demás y se sigue reintentando aparte.
- **D8 Celular perdido.** Se puede dar de baja un solo celular desde el panel, para compensar el riesgo de D1.
- **D9 Envío sin archivo: 5 MB.** Medido en producción el 2026-12-22: el dato más grande guardado ocupa 35 KB.
- **D10 Memoria: 2 GB.** Medido el 2026-12-22: Kontrola usa 165 MB, su máximo desde el 18-dic fue 199 MB, y el servidor tiene
  5,4 GB disponibles de 7,8.

## Dudas abiertas

Ninguna.
