# Tareas — Spec 062

Tareas de menos de 30 minutos, ordenadas por dependencia. Cada una lleva los RF que
cubre y una línea `Hecho cuando:` que se pueda comprobar sin interpretar.

**Se implementa una tarea cada vez** (`/sdd:implementar T1`), y al terminarla se para.
Ninguna tarea se marca sin `npm run verificar`, `npm run typecheck` y `npm run lint`
en verde.

Todo se prueba en la base de desarrollo (`neondb`). Producción solo se toca en T17, y el APK se compila e instala en T28: las
dos, con el sí de Diego.

## Entrega A · Servidor y panel

### Renovación del acceso
- [x] T1. Esquema y migración: acceso anterior y autor de la baja (RF-1, RF-72).
      Hecho cuando: `0058` solo agrega dos columnas nulas y está aplicada en `neondb`.
- [x] T2. Derivar el acceso siguiente y su huella, sin usarlos todavía (RF-1, RF-3).
      Hecho cuando: hay casos de que el mismo acceso da siempre el mismo siguiente, de que otro equipo da otro, y de que un
      token corto sin huella se sigue leyendo.
- [x] T3. Renovar con el acceso vigente o el anterior, y confirmarlo al usarlo (RF-1 a RF-4, RF-7, RF-19).
      Hecho cuando: contra `neondb`, perder la respuesta tres veces y renovar dos veces a la vez dejan el celular con acceso;
      tras usar el nuevo, el anterior da 401; una cuenta inactiva da 403 con `cuenta_inactiva`.

### Dar de baja un celular
- [x] T4. Rutas para listar y dar de baja (RF-66 a RF-70, RF-72, RF-73).
      Hecho cuando: el celular dado de baja recibe 401 en la petición siguiente y otro de la misma persona sigue entrando; un
      Residente recibe 403; una persona fuera de alcance, 404; quedan escritos la fecha y el autor.
- [x] T5. Botón «Celulares» en Personas, con lista y confirmación (RF-66, RF-67, RF-70, RF-71).
      Hecho cuando: en Chrome se ve cada celular con sus dos fechas, cancelar no cambia nada y confirmar lo quita de la
      lista; quien no emite códigos no ve el botón.

### Archivos
- [x] T6. Regla de qué se muestra y qué se descarga (RF-40 a RF-43).
      Hecho cuando: hay un caso por cada tipo de la lista, y SVG, HTML, vacío, desconocido y Word salen como descarga.
- [x] T7. Aplicarla a la entrega de archivos (RF-40 a RF-47).
      Hecho cuando: por dirección directa, un HTML y un SVG ya guardados se descargan con su nombre, y un PDF, una foto, una
      nota de voz y un video se abren.

### Límites de tamaño y memoria
- [x] T8. Lector con tope y `cuerpoJson` a 5 MB (RF-52, RF-54 a RF-56).
      Hecho cuando: hay casos con y sin tamaño declarado que cortan al pasarse, y un ingreso de 6 MB sin sesión da 413 con el
      máximo en el mensaje.
- [x] T9. Pasar las rutas de archivos del celular y de las integraciones por el lector (RF-52, RF-53).
      Hecho cuando: cada una acepta su máximo de hoy y rechaza un byte más; el celular conserva su 422.
- [x] T10. Pasar las rutas de archivos del panel, y las que leen el cuerpo por su cuenta (RF-52, RF-53, RF-56).
      Hecho cuando: cada una acepta su máximo de hoy, y una prueba falla si alguna ruta lee el cuerpo sin el lector.
- [x] T11. Tope general de 55 MB en la entrada del servidor (RF-52, RF-55).
      Hecho cuando: con el empaquetado, un envío que declara 56 MB da 413 sin llegar a la ruta, y uno de 50 MB llega.
- [x] T12. Tope de memoria de 2 GB (RF-57, RF-58).
      Hecho cuando: `docker inspect` muestra 2 GB y, al agotarlos a propósito en un contenedor local, vuelve solo.

### Protecciones del navegador
- [x] T13. Botón «Imprimir» de reportes y asistente sin código en el HTML (RF-50).
      Hecho cuando: los dos botones abren la impresión en Chrome y ninguna página que arma el panel lleva `onclick`.
- [x] T14. Cabeceras en toda respuesta, con la huella del guion de arranque (RF-44, RF-48 a RF-51).
      Hecho cuando: con el empaquetado, `/panel`, un estático, una ruta de API y un error las traen; el panel abre, y dentro
      de un `iframe` no se ve.
- [x] T15. Recorrido del panel con las protecciones puestas (RF-40, RF-48 a RF-51).
      Hecho cuando: con el empaquetado se abre cada módulo, se imprime, se descarga y se ve un PDF, con cero bloqueos en la
      consola.

### Cierre de la entrega A
- [x] T16. La app instalada hoy contra el servidor nuevo, y revisión de secretos en `dist/client` (RF-7, RF-61).
      Hecho cuando: el código de la app de hoy activa, renueva, baja datos y sube un preoperacional con firma y foto; y la
      búsqueda de `DATABASE_URL` y `SECRETO_TOKENS` sale vacía.
- [x] T17. Explicar qué cambia, migrar producción y desplegar, con tu sí (RF-1 a RF-4, RF-40 a RF-58, RF-66 a RF-73).
      Hecho cuando: una cookie inventada da 401, las cabeceras salen en `kontrola.grupohs.co`, LicitApp responde y alguien
      inició sesión.

## Entrega B · App del operador

### Reglas puras
- [ ] T18. Esperas de hasta 15 minutos, sin rendirse ante lo pasajero (RF-21 a RF-23, RF-28).
      Hecho cuando: hay casos del intento 1 al 30, y 400, 413 y 422 quedan como rechazo.
- [ ] T19. Decidir qué se envía (RF-26, RF-27, RF-30, RF-62 a RF-65).
      Hecho cuando: hay casos de orden, 8 fallos, dependencias, 60 fotos esperando WiFi y reloj cambiado.
- [ ] T20. Revisar todos los medidores, en la regla y en la pantalla (RF-36 a RF-39).
      Hecho cuando: hay casos con las combinaciones de los dos, y un salto confirmado con el odómetro hacia atrás no firma.

### Envío
- [ ] T21. La cola usa la decisión nueva, anota el último envío y recupera una vez lo que se rindió (RF-26 a RF-30, RF-34,
      RF-59, RF-61 a RF-65).
      Hecho cuando: con un servidor de prueba que falla en un registro, los demás suben, sus fotos esperan y nada se duplica.
- [ ] T22. Distinguir reactivar, cuenta inactiva y fallo pasajero, y recordarlo (RF-5, RF-6, RF-8, RF-11, RF-19).
      Hecho cuando: un 503 al renovar conserva el acceso y no pide nada; un 401 y una cuenta inactiva quedan guardados cada
      uno como lo suyo tras cerrar la app.
- [ ] T23. Reintento automático (RF-20, RF-24, RF-25, RF-35, RF-60).
      Hecho cuando: con el servidor apagado y vuelto a encender sube sin tocar nada; lo firmado durante un envío sale al
      terminar; con la app en el fondo no hay intentos.

### Pantallas
- [ ] T24. Contadores de pendientes y rechazados, y último envío (RF-29, RF-31 a RF-35).
      Hecho cuando: se ven por separado, cambian solos al terminar un intento y un equipo nuevo no muestra ninguna hora.
- [ ] T25. Reactivar con el mismo PIN, en la sesión (RF-13, RF-15, RF-16, RF-18, RF-59).
      Hecho cuando: con el código correcto sube lo pendiente y el PIN sigue sirviendo; con el de otra persona o uno errado no
      cambia nada.
- [ ] T26. Aviso fijo y ventana del código (RF-8 a RF-12, RF-14, RF-17, RF-19).
      Hecho cuando: el aviso sigue tras reabrir la app, deja firmar, dice cuántos faltan y desaparece al reactivar; una
      cuenta inactiva ve otro texto y sin código.

### Cierre
- [ ] T27. Comprobar que lo de la app no entró al panel (RF-60).
      Hecho cuando: `npx expo export --platform web` termina bien y la búsqueda de secretos sale vacía.
- [ ] T28. Compilar el APK y hacer la demo en un celular real, con tu sí (RF-1, RF-5 a RF-39, RF-59 a RF-65).
      Hecho cuando: instalado encima del actual conserva lo pendiente, y los pasos de la demo de la spec quedan en verde.
- [ ] T29. Validación final: recorrido RF por RF de la spec + demo manual. (Todos)
      Hecho cuando: cada RF tiene su comprobación con resultado, los tres comandos
      están en verde y la spec queda marcada como Cumplida.

## Notas de ejecución

- El acceso corto anterior sirve hasta una hora después de renovar (plan, Riesgos). Se revisa en T29 contra RF-3.
- T3 (2026-12-23): la cuenta se mira antes que el celular, en la renovación y en la guardia, porque dar de baja a una persona
  también da de baja sus celulares y RF-19 pide el mensaje del supervisor. Se guarda solo si el acceso recibido sigue siendo el
  vigente o el anterior, para que una petición atendida tarde no devuelva al celular a uno viejo. Probado contra `neondb`: 16
  casos, 12 fallaban con el código anterior.
- T4 (2026-12-23): para dar de baja se pide el permiso y el alcance de emitir el código, pero no que la persona esté activa ni que
  lleve máquina: a quien cambió de cargo con un celular activo hay que poder cortárselo. Probado contra `neondb`: 11 casos.
- T5 (2026-12-23): el botón «Celulares» sale solo si la persona tiene alguno activo, sin mirar su cargo. Recorrido en Chrome
  contra `neondb`: lista con las dos fechas, cancelar sin envíos, baja de uno y del último, y Residente sin botón.
- T6 (2026-12-23): lo que se descarga sale como `application/octet-stream`. Para T7: los documentos de WhatsApp, de contratos y
  de requisiciones de OCC salen hoy sin nombre, y sin él la descarga quedaría sin extensión; hay que darles una.
- T7 (2026-12-23): el nombre original sale de donde se guardó (asistente y planillas de OCC se sumaron). WhatsApp, contratos y el
  RUT, la cuenta y el comprobante de OCC no lo guardan: salen como `archivo-….xlsx`, con la extensión de su tipo. Un PDF que llegue
  declarado como `application/octet-stream`, común en correos, se descarga (RF-43). Probado en Chrome contra `neondb`.
- T8 (2026-12-23): al pasarse no se cancela la lectura, se descarta lo que falta: cancelar cierra la conexión en Node y el 413 no
  llega. Con el empaquetado, 6 MB sin sesión dan 413 con y sin tamaño declarado, y 300 MB subieron la memoria de 60 a 63 MB.
  Quedan leyendo el cuerpo por su cuenta 23 sitios: son la T9 y la T10.
- T9 (2026-12-23): `bytesDelCuerpo` admite el número y el mensaje que ya usaba cada ruta. Las cuatro (celular 8 MB, WhatsApp 16,
  correo 25, Drive 50) dan las mismas 15 respuestas antes y después: vacío, el máximo y un byte más, con y sin tamaño declarado.
- T10 (2026-12-23): 19 rutas del panel pasan por el lector. Al pasarse el mensaje es el general («el máximo es 20 MB»), salvo la foto
  del parte (sigue en 422), Documentos y el asistente (50 MB entre los cinco adjuntos). Con lo demás responden igual que antes, y una
  prueba falla si una ruta o un módulo del servidor vuelve a leer un envío sin tope.
- T11 (2026-12-23): con el empaquetado, 56 MB declarados dan 413 en la entrada, aun en una ruta que no existe, y 50 MB llegan a la
  del Drive. Lo que no declara tamaño lo sigue cortando cada ruta. El aviso dice que algunos módulos aceptan menos, para que nadie
  reduzca un archivo a 40 MB y se lo vuelvan a rechazar. No hay prueba en `verificar`: `entrada.cjs` arranca al cargarse.
- T12 (2026-12-23): `mem_limit` y `memswap_limit` en 2 GB. En un contenedor local, agotada con archivos (la mata el sistema, 137) y con
  objetos (la corta Node, 139), volvió sola en 14 y 9 segundos contando lo que tardó en llenarse. Ojo al repetirlo: tras un
  `docker kill`, con cualquier señal, Docker no reinicia; la orden se da desde adentro con `docker exec`.
- T13 (2026-12-23): el código del botón es `public/imprimir.js`, y el HTML solo lo nombra. Conectarlo desde la pantalla fallaba al
  cerrar la pestaña del panel. En Chrome, con el empaquetado, los dos botones imprimen con el panel abierto y cerrado. Para la T14: la
  política tiene que permitir ese archivo en una ventana `about:blank`, y hay que repetir esta prueba con ella puesta.
- T14 (2026-12-23): las 31 páginas del bundle traen el mismo guion escrito, así que hay una sola huella. Las cinco cabeceras van en
  páginas, estáticos, API y errores (400, 401, 404, 413). En Chrome: el ingreso abre sin bloqueos, el `iframe` queda bloqueado (con la
  entrada anterior sí cargaba) y los dos botones de imprimir sirven, con el panel abierto y cerrado. HSTS solo rige por https: se
  comprueba en la T17.
- T15 (2026-12-23): 79 páginas del menú (Elemental, OCC, Geolab y tres obras) y 458 botones y pestañas, con lo que escribe frenado. El
  recorrido encontró un bloqueo de `eval` en todas: era Zod probando si podía armar código; se apaga en `src/shared/zod-sin-eval.ts`,
  lo primero que carga el layout raíz. Después, cero bloqueos. Se ven PDF y fotos, y se descargan Excel, Word y PDF. No se probó el
  botón de imprimir de un día de la bitácora de OCC: hace la misma llamada que el del informe de laboratorio, que sí imprime.
- T16 (2026-12-23): se corrió en Node el código de la app del APK del 2026-09-25 (commit `5db839f`), con sustitutos de lo propio del
  teléfono, contra el servidor empaquetado y `neondb`. Activa, renueva (también si se pierde la respuesta), baja datos y sube un
  preoperacional con firma y dos fotos, que el panel muestra idénticas; reenviado, sigue siendo uno. No se probó en un teléfono.
  Secretos en `dist/client`: ninguno.
  Hallazgo, anterior a la 062: la ruta de las fotos (`movil/media/[id]`) podía contestar sin recibirlas (acceso vencido, foto ya
  subida), y el envío siguiente se cortaba o se quedaba esperando. Corregido el mismo día, con el sí de Diego: `soltarLoNoLeido`.
  Con fotos de 240 KB y 1,5 MB: sin el arreglo, 10 de 20 envíos cortados, y 8 de 8 sin respuesta escribiendo como Android; con él, 0.
- T17 (2026-12-28; Diego inició sesión y confirmó que todo funciona): migración 0058 aplicada en `preoperaocc` y panel recreado con la imagen
  `candidata-062` y el tope de 2 GB. LicitApp da 200; una cookie inventada, 401; las cinco cabeceras salen en
  `kontrola.grupohs.co`, y la dirección anterior sigue atendiendo `/api`. Para volver atrás quedaron la imagen
  `preoperaocc:anterior` y `compose.yaml.antes-062` en el VPS.
