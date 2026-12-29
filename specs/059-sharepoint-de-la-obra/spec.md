# Spec 059 — El SharePoint de la obra, leído por Kontrola en lugar del Drive

> Estado: **Cumplida el 2026-12-09, con el cambio D13** (se conecta el sitio de SharePoint de la obra entero, con todas sus bibliotecas de documentos; aprobado y validado el 2026-12-09). Pendiente solo la prueba con Microsoft de verdad, en el despliegue.
> **Cambio D14: aprobado por Diego el 2026-12-29, en implementación (T29 a T34).** La lista de una obra grande, la lectura sin IA con el freno puesto, «En espera» y lo que dice el asistente de lo que falta por leer.

## Contexto y objetivo

La spec 052 hizo que Kontrola leyera sola la carpeta de Google Drive del Consorcio Magdalena:
- trae cada archivo nuevo o cambiado;
- guarda una copia;
- lee su contenido y hace un resumen;
- se lo da al asistente y a los borradores de correo (053), solo a quien ve esa obra.

Grupo HS trabaja con **SharePoint** (Microsoft 365), no con Google Drive. Esta spec cambia **de dónde vienen
los archivos**: Kontrola lee el sitio de SharePoint de cada obra, con todas sus bibliotecas de documentos, con las
mismas reglas de la 052 (D13). Deja de leer
el Drive, y lo ya leído del Drive se retira entero de una vez (D12): SharePoint ya tiene lo de Magdalena, ordenado y
sin duplicados, y el módulo arranca desde cero con SharePoint. Lo del Drive se borra de verdad, con la excepción
que se agregó al principio 4 de la constitución para las copias de una fuente externa que se deja de usar.

La herramienta de automatización externa (la que ya trae WhatsApp, el Drive y el correo) es la que trae los
archivos de SharePoint. Kontrola decide qué hacer con ellos y guarda el registro, como hoy.

## Usuarios / actores

- **Gerencia** (rol `admin`):
  - asocia cada carpeta de SharePoint recibida a una obra;
  - consulta el SharePoint de cualquier obra en el asistente y en el panel.
- **Director de Proyectos**: consulta el SharePoint de todas las obras.
- **Director de obra y Residente**: consultan el SharePoint **solo de la obra a la que están asignados**.
- **Los demás cargos**: no ven el SharePoint de ninguna obra, como hoy con el Drive.
- **Operador**: no cambia; no entra al panel.
- **La integración** (la herramienta de automatización externa): entrega cada archivo nuevo, cambiado o borrado
  de la carpeta de SharePoint, con su credencial propia.

## Historias de usuario

- H1: Como gerencia quiero que Kontrola lea la carpeta de SharePoint de cada obra para que lo que el equipo
  guarda ahí llegue al asistente sin copiarlo a mano.
- H2: Como residente quiero que el asistente me responda con lo que dicen los documentos de SharePoint de mi
  obra, diciendo de cuál sale, igual que hacía con el Drive.
- H3: Como gerencia quiero que lo del Drive desaparezca del panel, del asistente y del correo, para que los
  documentos de la obra arranquen desde cero con SharePoint, que ya está ordenado y sin duplicados (D12).
- H4: Como gerencia quiero que la lectura de SharePoint tenga su propio freno de gasto de IA, para controlarlo
  aparte del correo y de WhatsApp.

## Requisitos funcionales (criterios de aceptación en EARS)

### Recibir de SharePoint (H1)

- RF-1: EL SISTEMA recibe de la integración cada archivo nuevo de la carpeta de SharePoint conectada y de sus subcarpetas *(cambio D13: la carpeta conectada es el sitio de la obra, ver RF-51)*, con su nombre, su subcarpeta, su fecha de modificación en SharePoint y su identificador en SharePoint (D3).
- RF-2: EL SISTEMA acepta las entregas de SharePoint únicamente con la credencial de la integración, la misma que usa hoy para el Drive, distinta de la de la sesión del panel y de la del celular.
- RF-3: SI una entrega llega sin esa credencial o con una inválida, ENTONCES EL SISTEMA la rechaza sin guardar nada.
- RF-4: SI llega dos veces la misma versión de un archivo, ENTONCES EL SISTEMA conserva una sola.
- RF-5: EL SISTEMA guarda una copia de cada archivo de SharePoint de hasta 50 MB en el almacén privado, sin enlace público (D5).
- RF-6: SI un archivo de SharePoint pasa de 50 MB, ENTONCES EL SISTEMA no lo copia ni lo lee, y lo muestra en la lista con «No se pudo leer: demasiado grande» (D5).
- RF-7: CUANDO alguien abre un documento de SharePoint que no tiene copia en Kontrola, EL SISTEMA lo abre en SharePoint.
- RF-8: CUANDO se conecta una carpeta de SharePoint por primera vez, EL SISTEMA recibe también los archivos que ya estaban en ella.
- RF-9: EL SISTEMA lee los Word, Excel y PowerPoint de SharePoint igual que los demás documentos de la 052.

### La obra de cada carpeta (H1)

- RF-10: EL SISTEMA permite asociar a una obra cada carpeta de SharePoint que la integración ya entregó, escogiendo la obra en el panel, como en la 052 (D3, D9). *(Cambio D13: cada carpeta entregada es un sitio entero.)*
- RF-11: EL SISTEMA permite asociar o cambiar la obra de una carpeta de SharePoint únicamente a la gerencia.
- RF-12: MIENTRAS una carpeta de SharePoint no tiene obra, EL SISTEMA muestra sus archivos solo a la gerencia.
- RF-13: MIENTRAS una carpeta de SharePoint no tiene obra, EL SISTEMA no le da sus archivos al asistente.
- RF-14: EL SISTEMA asocia carpetas de SharePoint solo a obras, nunca a Elemental, a GeoLab ni a OCC.
- RF-15: EL SISTEMA no mezcla nunca los archivos de la carpeta de una obra con los de otra.

### Leer y volver a leer (H1)

- RF-16: CUANDO llega un archivo de SharePoint, EL SISTEMA lee su contenido completo y guarda un resumen corto, como en la 052 (RF-12 a RF-16 de la 052, también los escaneados y el «No se pudo leer» con motivo).
- RF-17: CUANDO llega una versión nueva de un archivo de SharePoint, EL SISTEMA la lee, y desde entonces manda la versión nueva (D6).
- RF-18: EL SISTEMA trata como versión nueva cada cambio que la integración entrega en su vuelta, aunque venga de un guardado automático de Office en línea (D6).
- RF-19: CUANDO llega una versión nueva de un archivo, EL SISTEMA conserva la anterior como versión vieja, con su copia y su fecha.
- RF-20: CUANDO la integración avisa que un archivo se borró de SharePoint, EL SISTEMA lo marca «Retirado de SharePoint», con la fecha, sin borrar su copia ni lo leído.
- RF-21: SI un archivo retirado vuelve a aparecer en SharePoint, ENTONCES EL SISTEMA lo vuelve a marcar vigente.
- RF-22: CUANDO un archivo cambia de nombre o de subcarpeta en SharePoint, EL SISTEMA actualiza el nombre o la subcarpeta, y lo trata como el mismo archivo.

### El freno de gasto (H4)

- RF-23: EL SISTEMA tiene un freno de la lectura con IA de SharePoint, encendido o apagado, aparte del de correo y del de WhatsApp (D5, D10).
- RF-24: MIENTRAS el freno de SharePoint está puesto, EL SISTEMA guarda los archivos que llegan sin leerlos con IA, y los muestra «En espera» hasta que se quite. *(Cambio D14: decía «Leyendo».)*
- RF-25: EL SISTEMA cambia el freno de SharePoint solo desde la configuración del servidor, por decisión de la gerencia, nunca desde el panel (D10).
- RF-25a: EL SISTEMA arranca con el freno de SharePoint puesto (D8).

### Dejar el Drive (H3)

- RF-26: EL SISTEMA deja de aceptar entregas nuevas del Drive (D4).
- RF-27: EL SISTEMA ya no permite conectar ni asociar carpetas de Drive a ninguna obra (D4).
> RF-28 a RF-32 quedaron **obsoletos con el cambio del 2026-12-09 (D12)**: ya no hay reemplazo documento por documento. Se dejan tachados para que sus números no se reutilicen; los reemplazan RF-46 a RF-50.

- ~~RF-28: EL SISTEMA conserva lo ya leído del Drive, sin actualizarlo, visible y disponible para el asistente mientras no se reemplace (D1).~~
- ~~RF-29: CUANDO un archivo de SharePoint de una obra queda leído y su nombre es el de uno o más documentos vigentes del Drive de esa misma obra, en cualquier subcarpeta, EL SISTEMA da de baja esos documentos del Drive con «Reemplazado por SharePoint» y la fecha (D1, D2, D11).~~
- ~~RF-29a: MIENTRAS el archivo de SharePoint con ese nombre está «Leyendo», EL SISTEMA mantiene vigente el del Drive, en la lista y para el asistente (D11).~~
- ~~RF-29b: CUANDO el archivo de SharePoint con ese nombre queda «No se pudo leer», EL SISTEMA da de baja igual el del Drive, para que no haya dos (D11).~~
- ~~RF-30: EL SISTEMA no borra los documentos del Drive reemplazados: conserva su copia, lo leído y de qué archivo de SharePoint vienen reemplazados.~~
- ~~RF-31: EL SISTEMA no muestra en la lista ni le da al asistente los documentos del Drive reemplazados, salvo que se le pregunte por ellos.~~
- ~~RF-32: EL SISTEMA compara los nombres para el reemplazo sin la extensión, sin tildes y sin distinguir mayúsculas: «Acta de obra 12» del Drive y «ACTA DE OBRA 12.docx» de SharePoint son el mismo (D7).~~
- RF-46: EL SISTEMA borra, en una sola operación, todas las carpetas, los documentos, las versiones, lo leído y las copias del Drive de todas las obras, incluidas las copias en el almacén privado (D12; constitución, excepción al principio 4).
- RF-47: EL SISTEMA no muestra ningún documento del Drive en la lista de documentos de la obra, ni se lo da al asistente ni a los borradores de respuesta de correo, aunque se le pregunte por él (D12).
- RF-48: SI una copia del Drive fue adjuntada a una respuesta de correo, ENTONCES EL SISTEMA no borra esa copia ni el documento al que pertenece, para que lo enviado conserve su adjunto, y no lo muestra en la lista ni se lo da al asistente (D12; constitución, excepción al principio 4).
- RF-48a: ANTES de borrar, EL SISTEMA cuenta lo que va a borrar y lo que se queda por RF-48, y el borrado solo corre con esa cuenta confirmada por la gerencia (D12).
- RF-48b: CUANDO una conversación vieja del asistente o un borrador de respuesta de correo cita un documento del Drive borrado, EL SISTEMA muestra la cita sin enlace, con «Documento del Drive, ya borrado» (D12; los borradores, confirmado por Diego el 2026-12-09 al planificar).
- RF-49: MIENTRAS una obra no tiene carpeta de SharePoint conectada, EL SISTEMA le muestra la lista de documentos vacía, con el aviso de que sus documentos llegan desde SharePoint; y a la gerencia, la opción de conectar la carpeta (D12).
- RF-50: EL SISTEMA nombra «SharePoint», y no «Drive», en todas las pantallas de los documentos de la obra, también en la opción de adjuntar documentos a una respuesta de correo (D12).

### El sitio entero (H1, cambio D13)

- RF-51: EL SISTEMA recibe de la integración los archivos de todas las bibliotecas de documentos del sitio de SharePoint de la obra, como una sola carpeta de esa obra, con el nombre del sitio, y con cada biblioteca como la primera subcarpeta («03 Ejecución/Actas») (D13).
- RF-52: CUANDO se agrega una biblioteca de documentos al sitio, EL SISTEMA recibe sus archivos en la vuelta siguiente, sin que nadie la conecte (D13).
- RF-53: EL SISTEMA no recibe las bibliotecas que el sitio trae para su propio funcionamiento (plantillas de formularios, recursos y estilos del sitio, páginas), ni las listas, que no son documentos (D13).
- RF-54: CUANDO una biblioteca se borra del sitio, o se le cambia el nombre, EL SISTEMA trata sus archivos como los de una subcarpeta borrada (RF-20) o renombrada (RF-22).
- RF-55: SI la integración no logra listar completa alguna biblioteca del sitio en una vuelta, ENTONCES EL SISTEMA recibe lo nuevo de esa vuelta pero no marca nada como retirado (como en la 052).

### Obras grandes y lectura en espera (H1, H2, cambio D14)

- RF-56: EL SISTEMA recibe de la integración la lista de archivos de una obra de hasta 20.000 archivos y 20 MB (D14).
- RF-57: SI la lista de una obra pasa de alguno de esos máximos, ENTONCES EL SISTEMA la rechaza sin guardar nada ni marcar archivos como retirados.
- RF-58: MIENTRAS el freno de SharePoint está puesto, EL SISTEMA lee los archivos que no necesitan IA (Word, Excel y texto), sin que los que esperan la IA los detengan, por muchos que sean (D14).
- RF-59: EL SISTEMA muestra «En espera» los archivos copiados cuya lectura no ha empezado, y «Leyendo» solo los que se están leyendo en ese momento (D14).
- RF-60: EL SISTEMA muestra en la lista de documentos de la obra cuántos están «En espera», aparte de cuántos están «Leyendo».
- RF-61: SI la búsqueda del asistente no encuentra lo que se pregunta y la obra tiene documentos sin leer, ENTONCES EL SISTEMA hace que el asistente diga que no lo encontró en los documentos leídos y cuántos faltan por leer, sin afirmar que la obra no lo tiene (D14).
- RF-62: EL SISTEMA cuenta como documentos sin leer, para RF-61, los vigentes que todavía no se copian, los que están «En espera» o «Leyendo» y los que quedaron «No se pudo leer», y dice estos últimos aparte (D14).

### El asistente y la lista (H2)

- RF-33: CUANDO alguien que ve el SharePoint de una obra le pregunta al asistente algo que está en esos documentos, EL SISTEMA responde con lo que dicen.
- RF-34: CUANDO el asistente responde con información de SharePoint, EL SISTEMA dice el nombre del documento, su subcarpeta y que viene de SharePoint.
- ~~RF-35: CUANDO el asistente responde con un documento del Drive no reemplazado, EL SISTEMA dice que viene del Drive y que ya no se actualiza.~~ Obsoleto con D12: el asistente ya no recibe nada del Drive (RF-47).
- RF-36: EL SISTEMA hace que el asistente use solo la versión vigente de cada archivo de SharePoint, y no use los retirados, salvo que se le pregunte por ellos. *(Cambio D12: quitado «ni los reemplazados».)*
- RF-37: SI los documentos de la obra no tienen lo que se pregunta y no falta ninguno por leer, ENTONCES EL SISTEMA hace que el asistente lo diga, sin inventar. *(Cambio D14: si falta alguno por leer, rige RF-61.)*
- RF-38: EL SISTEMA muestra en cada obra la lista de sus documentos de SharePoint a quien ve los documentos de esa obra. *(Cambio D12: quitado «y del Drive no reemplazados».)*
- ~~RF-39: EL SISTEMA muestra en la lista de cada documento de dónde viene: «SharePoint» o «Drive».~~ Obsoleto con D12: todos vienen de SharePoint.
- RF-40: EL SISTEMA muestra en la lista los mismos datos, la búsqueda, el orden y la opción de volver a leer de la 052 (RF-29 a RF-35 de la 052).
- RF-41: EL SISTEMA muestra la fecha de la última entrega recibida de SharePoint, para notar si la integración dejó de mandar.
- RF-42: EL SISTEMA deja el contenido leído de SharePoint disponible para los borradores de respuesta a los correos de esa misma obra (053). *(Cambio D12: quitado «como el del Drive».)*

### Quién ve (reglas transversales)

- RF-43: EL SISTEMA muestra el SharePoint de una obra solo a la gerencia, al director de proyectos, y al director de obra y al residente asignados a esa obra, como el Drive en la 052.
- RF-44: SI alguien que no ve los documentos de una obra pide su lista o la copia de uno de ellos, ENTONCES EL SISTEMA lo rechaza.
- RF-45: EL SISTEMA no le da al asistente información de SharePoint de una obra que la persona no ve.

## Superficies afectadas

- [ ] **Móvil** — sin cambios.
- [x] **Panel web** — la lista de documentos de la obra (solo SharePoint, fecha de la última entrega, aviso sin carpeta), la asociación de carpetas de SharePoint a una obra, y el nombre «SharePoint» al adjuntar documentos en el correo (D12).
- [x] **API** — las entregas de la integración (las mismas rutas de la 052, ahora con archivos de SharePoint) y lo que dejan de aceptar del Drive.
- [ ] **Sincronización** — sin cambios: no hay celular de por medio.
- [x] **Datos** — de dónde viene cada carpeta y documento, y el borrado de una sola vez de todo lo del Drive, en la base y en el almacén, menos lo adjuntado a un correo (D12). Lo decide el plan.
- [x] **Reglas** — quién ve, versión vigente, mismo archivo, y que nada del Drive llegue a la lista ni al asistente: casos nuevos en `verificar-reglas.ts`.

## Requisitos no funcionales

- Un archivo nuevo o cambiado en SharePoint aparece leído en Kontrola en menos de 15 minutos, con el freno quitado (D5).
- Se copian y leen archivos de hasta 50 MB (D5).
- Un mismo documento se vuelve a leer como mucho una vez por vuelta de 15 minutos, es decir, cuatro veces por hora (D6).
- Interfaz en español, con los tokens y patrones del panel (spec 050).
- La lectura con IA tiene costo por documento y por versión. Con D6, un Word editado toda la mañana en línea
  puede leerse hasta cuatro veces por hora; el freno de RF-23 es lo que lo detiene.

## Casos límite

- **Sin señal**: no aplica. Pasa entre SharePoint, la integración y el servidor; el celular no interviene.
- **Evidencia firmada**: no toca preoperacionales, bitácoras ni nada firmado. Los documentos se guardan como
  llegan y nunca se editan; una versión nueva se suma a la vieja (RF-19). Lo del Drive se borra (RF-46), pero no
  es evidencia de Kontrola: el original sigue en el Drive del consorcio. Lo adjuntado a un correo se queda (RF-48).
- **Primer arranque**:
  - una carpeta recién conectada trae lo que ya tenía (RF-8);
  - mientras no tenga obra, solo la ve la gerencia (RF-12);
  - una obra sin SharePoint muestra la lista vacía con su aviso, aunque antes tuviera Drive (RF-49).
- **Carpeta grande al conectar**: se lee de a poco; la lista muestra «En espera» lo que falta (RF-59).
- **Primera carga con el freno puesto**: se copia todo; los Word, Excel y textos se leen, y los PDF y las imágenes
  quedan «En espera» hasta que se quite (RF-24, RF-58).
- **Muchos PDF esperando la IA y un Word que llega después**: el Word se lee en la vuelta siguiente (RF-58).
- **Un ZIP, un plano o un Excel antiguo, con el freno puesto**: no necesitan IA; pasan de «En espera» a «No se pudo
  leer», con su motivo.
- **Una lectura que falló por una causa pasajera**: vuelve a «En espera» hasta el siguiente intento (RF-59).
- **Una obra sin ningún documento leído**: el asistente dice cuántos faltan por leer, no que la obra no lo tiene (RF-61).
- **Dos archivos de SharePoint con el mismo nombre** en subcarpetas distintas: los dos se guardan, son archivos
  distintos. Lo mismo en bibliotecas distintas del sitio (D13).
- **Primera carga del sitio entero** (D13): MAG787 tiene unos 6.000 archivos. A 15 por vuelta, unos 60 por hora, la
  integración tarda unos cuatro días en traerlos. Mientras tanto la lista muestra lo que ya llegó.
- **Una biblioteca vacía o una biblioteca nueva**: no trae nada, o trae lo suyo en la vuelta siguiente (RF-52).
- **Un documento que estaba en el Drive y no se pasó a SharePoint**: deja de verse (RF-47). Si hace falta, se sube
  a SharePoint y llega en la siguiente vuelta.
- **Entre el despliegue y la conexión de la carpeta de SharePoint de una obra**: la obra no tiene documentos, y
  el asistente responde que la obra no tiene documentos con eso (RF-37, RF-49). Se acepta: SharePoint ya tiene
  lo de Magdalena, y conectarla es un paso del despliegue.
- **Hace falta algo del Drive después de borrarlo**: ya no está en Kontrola. Se busca en el Drive del consorcio y,
  si hace falta en Kontrola, se sube a SharePoint.
- **Una copia del Drive adjuntada a un correo enviado**: se queda con su documento, sin verse (RF-48).
- **Una conversación vieja del asistente o un borrador de correo que citó el Drive**: la cita queda sin enlace (RF-48b).
- **El borrado se corta a medias** (se cae la conexión): se puede volver a correr y termina lo que faltó, sin
  tocar lo de SharePoint.
- **Un Word editado en línea toda la mañana**: se vuelve a leer en cada vuelta en que cambió (D6); manda la
  última versión.
- **Dos versiones casi a la vez**: manda la de fecha de modificación más reciente en SharePoint, no la que llegó
  de última.
- **Archivo movido fuera de la carpeta conectada**: cuenta como retirado de SharePoint (RF-20).
- **La integración del Drive sigue mandando por error**: se rechaza (RF-26).
- **Un residente cambia de obra**: deja de ver los documentos de la anterior desde ese momento.

## Fuera de alcance

- Escribir, mover, renombrar o borrar nada en SharePoint: Kontrola solo lee.
- ~~Conectar un sitio o una biblioteca entera de SharePoint: se conecta una carpeta (D3).~~ Cambiado por D13: se conecta el sitio entero.
- Conectar solo una carpeta o solo algunas bibliotecas de un sitio: entran todas las de documentos (D13).
- Un sitio con documentos de varias obras: cada obra tiene su propio sitio (D13).
- SharePoint de Elemental, GeoLab u OCC: solo obras (RF-14).
- Leer el Drive de nuevo o tener una obra con Drive y SharePoint a la vez (D4).
- Copiar a mano lo del Drive a SharePoint: lo hace el consorcio, fuera de Kontrola.
- Borrar algo del Drive original del consorcio: Kontrola solo borra sus propias copias.
- Borrar lo de SharePoint, lo del correo o cualquier otra cosa que no venga del Drive (D12).
- Recuperar lo borrado del Drive desde Kontrola: el original está en el Drive del consorcio (D12).
- Reemplazar documentos del Drive por otros de SharePoint, por nombre o por contenido: ya no hay reemplazo (D12).
- Esperar a que un documento deje de editarse para leerlo (D6).
- Quitar el freno de la IA o decidir su gasto: es una decisión aparte de la gerencia (D14).
- Leer los Excel antiguos (.xls), los ZIP, los RAR o los planos (D14).
- Avisar de lo que falta por leer cuando el asistente sí encontró una respuesta (D14).
- OneDrive personal, Teams como tal o los correos de Outlook: el correo sigue con la 053.
- Avisos cuando llega un documento nuevo.
- Copiar los documentos a Documentos de la obra (specs 034 y 051).

## Criterios de finalización

- Cada RF tiene cómo comprobarse:
  - las reglas puras (quién ve, versión vigente, mismo archivo, qué del Drive se reemplaza, freno) con casos en
    `scripts/verificar-reglas.ts`;
  - lo demás con un paso de la demo.
- `npm run verificar`, `npm run typecheck` y `npm run lint` en verde.
- El export web sale sin credenciales en el código del navegador.
- Demo manual, en desarrollo, con una carpeta de SharePoint de prueba asociada a una obra de prueba que ya tenga
  documentos del Drive:
  1. Se suben a SharePoint un PDF, un Word y un Excel. Aparecen en la lista, leídos y con su resumen.
  2. El borrado del Drive muestra su cuenta antes de correr; ya hecho, no queda nada del Drive en la base ni en el
     almacén, menos el documento adjuntado a una respuesta de correo de prueba, que tampoco sale en la lista. El
     asistente no cita nada del Drive, y una conversación vieja que lo citaba muestra la cita sin enlace.
  3. Una obra con Drive y sin SharePoint muestra la lista vacía con su aviso, y la gerencia ve la opción de
     conectar la carpeta. En el correo, adjuntar dice «SharePoint».
  4. Se edita el Word en línea: en la siguiente vuelta manda la versión nueva y la vieja se puede abrir.
  5. Se borra el PDF de SharePoint: queda «Retirado de SharePoint».
  6. Con el freno puesto, un PDF nuevo queda «En espera» y se lee al quitarlo; un Word nuevo se lee sin quitarlo, aunque
     haya más de 50 PDF esperando desde antes (D14).
  7. Un residente de esa obra pregunta algo del Word: el asistente responde y dice que viene de SharePoint. Uno de
     otra obra no obtiene nada.
  8. Una entrega del Drive se rechaza.
- Después de la demo se conecta la carpeta real de Magdalena en producción. Hace falta que Grupo HS autorice a la
  integración a leer su SharePoint (Diego es administrador del Microsoft 365).

## Dudas resueltas (entrevista del 2026-12-07)

- **D1 — Lo ya leído del Drive**: ~~se reemplaza al pasar~~ **reemplazada por D12 (2026-12-09)**. Decía: se reemplaza al pasar. Se queda hasta que el mismo documento llega desde
  SharePoint, y entonces la copia del Drive se da de baja para que no salga dos veces.
- **D2 — Qué es «el mismo» documento**: el mismo nombre de archivo, en cualquier carpeta de la obra. Si hay dos del
  Drive con ese nombre, se dan de baja los dos.
- **D3 — Qué se conecta**: una carpeta de SharePoint por obra, con sus subcarpetas, como con el Drive. *(Cambiada por D13.)*
- **D4 — El Drive**: deja de existir como opción, para todas las obras. Solo SharePoint.
- **D5 — Límites**: los mismos de la 052 (15 minutos, 50 MB), con un freno de gasto de IA propio de SharePoint,
  aparte del correo y de WhatsApp.
- **D6 — Ediciones en línea**: en cada vuelta. Si cambió desde la vuelta anterior de 15 minutos, se vuelve a leer.
- **D7 — Comparar nombres**: sin la extensión y sin tildes. Tampoco cuentan las mayúsculas: se tomó así porque
  distinguir mayúsculas e ignorar tildes no tendría sentido.
- **D8 — Freno de SharePoint**: arranca puesto, como el del Drive, hasta que se decida el gasto.
- **D9 — Asociar la carpeta**: como en la 052. La carpeta se configura en la integración, y la gerencia escoge su
  obra en el panel cuando llegan sus primeros archivos.
- **D10 — El freno es un interruptor** (al planificar, 2026-12-07): encendido o apagado en la configuración del
  servidor, como el del Drive y el del correo; sin monto y sin pantalla. Cambia RF-23 a RF-25a, que decían «tope».
- **D11 — Cuándo se reemplaza** (al planificar, 2026-12-07) — **reemplazada por D12 (2026-12-09)**: cuando el de SharePoint queda leído, no apenas llega.
  Así, con el freno puesto, el asistente no se queda sin el contenido del Drive. Si el de SharePoint no se puede
  leer, el del Drive se da de baja igual. Cambia RF-29 y agrega RF-29a y RF-29b.
- **D12 — El Drive se retira entero** (cambio pedido por Diego el 2026-12-09): SharePoint ya tiene lo de
  Magdalena, ordenado y sin duplicados, así que el módulo arranca desde cero con SharePoint. Todo lo del Drive se da
  borra de una vez, sin esperar a que llegue su par de SharePoint: la base y las copias del almacén. Diego pidió
  borrarlo y no solo darlo de baja, para que al conectar SharePoint quede limpio del todo. Como el principio 4
  decía «nada se borra», se agregó una excepción a la constitución para las copias de una fuente externa que se
  deja de usar. Lo adjuntado a un correo se queda, para que lo enviado no pierda su adjunto. Deja obsoletos RF-28 a
  RF-32, RF-35 y RF-39; cambia RF-36, RF-38 y RF-42; agrega RF-46 a RF-50, con RF-48a y RF-48b.

## Cambio del 2026-12-09 (D13)

- **D13 — Se conecta el sitio entero** (decidido por Diego el 2026-12-09, al conectar Magdalena). El sitio de
  Magdalena (MAG787) reparte sus documentos en 7 bibliotecas: 00 Control, 01 Selección, 02 Contrato,
  03 Ejecución, 04 Gestión contractual, 05 Cierre y 99 Otros. La biblioteca por defecto, «Documents», está vacía.
  Con D3 solo habría entrado una. Ahora:
  - entran todas las bibliotecas de documentos del sitio, también las que se agreguen después;
  - no entran las que el sitio usa para su propio funcionamiento, ni las listas;
  - Kontrola las ve como **una sola carpeta** de la obra, y cada biblioteca es la primera subcarpeta.

  Cambia D3 y lo que estaba fuera de alcance («conectar un sitio o una biblioteca entera»). La obra sigue teniendo
  una sola carpeta conectada.

## Cambio del 2026-12-29 (D14)

- **D14 — Obras grandes y lectura en espera** (pedido por Diego el 2026-12-29, al ver en producción 46 documentos leídos
  de unos 6.900 recibidos). Lo que se encontró:
  - La lista de Consorcio Cartagena tiene 10.648 archivos y pesa más de 6 MB. Desde el 2026-12-28 se rechaza, por el
    máximo de 5 MB de la spec 062 (RF-54). Pasa a 20 MB solo para esta lista: a ese tamaño por archivo, los 20.000
    que ya se admitían pesan unos 13 MB.
  - Cada vuelta miraba los 50 archivos más antiguos. Todos eran PDF frenados, y más de 1.100 Word y Excel, que no
    gastan IA, no se leían nunca.
  - «Leyendo» decía lo mismo de lo que se estaba leyendo y de lo que esperaba.
  - El asistente respondía que los documentos no tenían algo, aunque casi ninguno se había leído.

  Cambia RF-24 y RF-37; agrega RF-56 a RF-62. En la spec 062, cambia RF-54.

## Dudas abiertas

- Ninguna. Las tres que quedaron al redactar las resolvió Diego el 2026-12-07 (D7 a D9).
