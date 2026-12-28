# Plan técnico — Spec 062

> Estado: Aprobado (2026-12-22) · Lee antes `docs/constitucion.md` y el `spec.md` de esta carpeta.
> Dos entregas: **A · servidor y panel** (se despliega sola y sirve a los celulares ya instalados) y **B · app** (APK nuevo).

## Módulos y archivos

### Entrega A — servidor y panel

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `src/db/servidor/esquema.ts` + migración | Dos columnas en `dispositivos` | 1 a 3, 72 |
| `src/features/auth/servidor/tokens.ts` | El token corto lleva la huella de su renovación (`ren`, opcional); función que deriva el token de renovación siguiente | 1, 3 |
| `src/app/api/movil/refrescar+api.ts` | Acepta el vigente o el anterior; distingue cuenta inactiva, equipo de baja y fallo pasajero | 1 a 4, 7, 19 |
| `src/features/servidor/guardia-movil.ts` | Al primer uso del token nuevo, olvida el anterior; el 403 de cuenta inactiva lleva `codigo` | 3, 4, 19, 68 |
| `src/features/servidor/respuestas.ts` | `errorDePeticion` admite un `codigo`; `cuerpoJson` con tope; `CuerpoMuyGrande` → 413 | 52, 54 a 56 |
| `src/features/servidor/cuerpo.ts` (nuevo) | `bytesDelCuerpo(peticion, maximo)`: cuenta mientras lee y corta al pasarse | 52, 53, 55 |
| Las rutas con `arrayBuffer()`, `json()`, `text()` o `formData()` directos | Pasan por esos ayudantes con el máximo que ya tiene su módulo | 52, 53, 56 |
| `src/shared/rules/entrega-de-archivos.ts` (nuevo) | Regla pura: tipo → se muestra o se descarga, y con qué tipo sale | 40 a 43 |
| `src/app/api/panel/media/[id]+api.ts` | Aplica la regla a todo lo que entrega; `nosniff` | 40 a 47 |
| `servidor/cabeceras.cjs` (nuevo) + `servidor/entrada.cjs` | Cabeceras en toda respuesta; tope general por tamaño declarado | 44, 48 a 52, 55 |
| `src/features/reportes/exportar.ts`, `src/features/asistente/imprimir.ts` y quienes abren esas ventanas | El botón «Imprimir» deja de usar `onclick` en el HTML | 50 |
| `src/app/api/panel/personas/[id]/celulares+api.ts`, `…/celulares/[celularId]+api.ts` (nuevos) | Listar y dar de baja | 66 a 73 |
| `src/features/panel/ventana-celulares.tsx` (nuevo), `pantalla-personas.tsx`, `cliente-api.ts`, `contratos.ts` | Botón «Celulares», lista y confirmación | 66, 67, 71 |
| `compose.yaml`, `Dockerfile` | `mem_limit: 2g`; copiar `servidor/` ya incluye el archivo nuevo | 57, 58 |

### Entrega B — app

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `src/shared/rules/reintentos.ts` | Espera máxima de 15 min; lo pasajero nunca se rinde; `elegirEnvios` decide qué toca | 21 a 23, 26 a 28, 62 a 65 |
| `src/shared/rules/inspeccion.ts` | `revisarMedidores`: el siguiente problema por resolver entre todas las lecturas | 36 a 39 |
| `src/features/sync/cliente-http.ts` | Al refrescar: 401 = reactivar, `cuenta_inactiva` = supervisor, lo demás = pasajero | 5, 6, 8, 19 |
| `src/features/auth/almacen.ts` | Guarda primero el token de renovación y después el corto | 1 |
| `src/features/sync/outbox.ts`, `push.ts` | Usan `elegirEnvios`; anotan el último envío; cuentan pendientes y rechazados aparte | 26 a 34, 62 a 65 |
| `src/features/sync/motor.ts` | Una sola pasada a la vez con «repetir al terminar»; temporizador; avisa a la pantalla | 20 a 25, 35 |
| `src/features/sync/usar-sincronizacion.tsx` | Además de la red, escucha cuándo la app vuelve al frente o se va al fondo | 20, 25 |
| `src/features/sync/estado-de-acceso.ts` (nuevo) | Guarda y lee `ok`, `reactivar` o `inactiva` en `app_kv` | 8, 11, 14, 19 |
| `src/features/auth/sesion.tsx` | `reactivar(codigo)`: usuario fijo, no toca PIN ni registros | 12, 13, 15 a 18 |
| `src/components/ui/cabecera-inicio.tsx`, `src/features/auth/aviso-de-acceso.tsx` (nuevo), `src/features/checklists/inicio-operador.tsx` | Aviso, código en una ventana, contadores y último envío | 8 a 10, 12, 17, 19, 31 a 35 |
| `src/features/checklists/pantalla-preoperacional.tsx` | `validarYEnviar` usa `revisarMedidores` | 36 a 39 |

RF-29, 30, 59, 60 y 61 ya se cumplen: se conservan y se prueban de nuevo.

## Modelo de datos

- **Servidor**, tabla `dispositivos`: `hash_refresh_anterior` (texto, nulo), `revocado_por` (a `usuarios`, nulo). La fecha
  de baja ya existe (`revocado_en`) y también la de activación y último contacto. La
  huella `ren` se saca de `hash_refresh`.
- **Local**: **sin cambios de esquema.** `estado_sincronizacion.ultimo_push_en` existe y nadie lo usa: guarda el último
  envío. El estado del acceso va en `app_kv`.
- **Migración**: `npm run db:generate:servidor` → `drizzle/servidor/0058_*.sql`. Solo agrega columnas nulas.
- **Compatibilidad**: el servidor de hoy funciona con las columnas nuevas; por eso se migra antes de desplegar. Un token
  corto emitido antes no trae `ren`: sirve, pero no confirma nada.
- **Filas viejas de la cola**: hoy `fallida` mezcla lo rechazado con lo que se rindió tras 8 intentos. La primera vez que
  arranque la app nueva se devuelve a la cola, una sola vez, todo lo `fallida`; lo rechazado se volverá a rechazar.

## Algoritmo / reglas

**Renovación (RF-1 a RF-4).** R0 es el token de renovación que tiene el celular.

1. Llega R0. Se busca el equipo cuyo `hash_refresh` **o** `hash_refresh_anterior` sea el de R0.
2. Persona inactiva o de baja → 403 con `cuenta_inactiva`. Equipo de baja o R0 desconocido → 401.
3. R1 = HMAC(`SECRETO_TOKENS`, «renovar» · equipo · R0). **El mismo R0 da siempre el mismo R1**, así que repetir la petición
   no cambia nada aunque lleguen dos a la vez o en desorden.
4. Se guarda `hash_refresh` = hash(R1) y `hash_refresh_anterior` = hash(R0), en una sola sentencia.
5. El token corto lleva `ren` = primeros 16 caracteres de hash(R1).
6. En cualquier petición posterior, si `ren` coincide con `hash_refresh` y hay anterior, la guardia lo borra. Es una
   escritura por renovación, no por petición.

**Qué se envía (RF-26 a RF-30, RF-62 a RF-65).** `elegirEnvios` recorre **todo** lo pendiente por `seq`:

1. ¿Depende de un registro que no ha subido? Se salta.
2. ¿Le toca? Se envía. «Le toca» si su hora ya pasó o si falta más de 15 min (el reloj cambió).
3. ¿No le toca y lleva menos de 8 fallos? Se corta ahí.
4. ¿No le toca y lleva 8 o más? Se salta, y también lo que depende de él.

Tras un fallo pasajero se vuelve a decidir con los mismos pasos. Sin señal se corta y no suma fallo. El rechazo (400, 422 y,
desde ahora, 413) marca la fila y sigue. La dependencia sale de `duenoId`, que ya va en cada imagen encolada.

Hoy se leen solo las primeras 50 filas: 50 fotos esperando WiFi tapan todo lo que venga detrás. Al recorrerlas todas, eso
desaparece (RF-30). Se leen solo las columnas livianas, y el contenido fila por fila al enviarla.

**Cuándo se reintenta (RF-20 a RF-25).** Al terminar una pasada, el motor programa **un** temporizador para la próxima hora
debida. Si hay red pero el servidor no contesta, espera 5 s, 10 s… hasta 15 min. Sin red no programa nada: lo despierta el
cambio de red. Con la app en el fondo se cancela. Si alguien pide enviar mientras corre, se anota y se repite al terminar.

**Medidores (RF-36 a RF-39).** Primero cualquier lectura que retrocede; luego cada salto sin confirmar; al final, `ok`.

**Archivos (RF-40 a RF-43).** Lista cerrada: PDF; JPEG, PNG, WebP, GIF, BMP y AVIF; audio (OGG, MP3, MP4/M4A, AAC, WAV,
WebM); video (MP4, WebM, QuickTime). Lo demás sale como `attachment`. HEIC y TIFF se descargan: el navegador no los dibuja.

## Decisiones técnicas

- **El token siguiente se deriva del anterior** → se descartó uno al azar con el anterior guardado: si el servidor atiende
  tarde una petición que el celular ya dio por perdida, el celular queda con uno que ya se reemplazó, que es la misma falla.
- **La confirmación es el uso del token corto** → se descartó una llamada aparte de «ya lo recibí»: también se puede perder y
  las apps instaladas no la harían (RF-7).
- **El motivo viaja en `codigo`** → se descartó decidir por el número 403: también lo usa la foto de una máquina ajena.
- **Tope mientras se lee** → se descartó confiar en `Content-Length`: puede faltar o mentir. En la entrada sí se usa como
  primer filtro, con 55 MB, porque ahí es gratis.
- **Las cabeceras salen de nuestro servidor** → se descartó ponerlas en el Caddy: es de LicitApp.
- **Política de contenido con huella del guion de arranque** → la página trae un guion en línea de Expo. Se descartó permitir
  todos los guiones en línea, que anula la protección. La huella se calcula al arrancar leyendo el HTML de `dist/server`; se
  comprueba qué archivos lo traen en la primera tarea. Los estilos en línea sí se permiten: React Native Web los necesita.
- **La reactivación es una ventana del inicio, no una ruta** → una ruta nueva del operador obliga a su variante web y entra al
  bundle del panel.
- **Temporizador dentro de la app** → se descartó una tarea en segundo plano: está fuera de alcance y pide otra dependencia.
- **HSTS de un año, sin subdominios** → con subdominios se obligaría a los de otros proyectos.

Sin dependencias nuevas y sin tocar `app.json`, `eas.json`, `metro` ni `babel`.

## Impacto en la sincronización

- **Pull**: igual. Corre después de la subida, no en cada reintento de la cola.
- **Push / outbox**: cambian el orden (solo RF-62), la espera y el tope. Ningún tipo de registro nuevo.
- **Idempotencia**: la misma clave por registro. Un envío cuya respuesta se perdió vuelve a salir y el servidor responde
  «duplicado».
- **Reevaluación en servidor**: igual. Un preoperacional firmado sin acceso conserva su hora de firma.

## Contrato de API

| Ruta | Guardia | Respuestas |
| --- | --- | --- |
| `POST /api/movil/refrescar` | el propio token | 200 igual que hoy · 401 reactivar · 403 `cuenta_inactiva` |
| `GET /api/panel/personas/:id/celulares` | `personas` · `activar` + `alcanzaLaObra` | 200 `[{ id, etiqueta, activadoEn, ultimaVezEn }]` · 404 |
| `DELETE /api/panel/personas/:id/celulares/:celularId` | la misma | 200 · 404 si no es de esa persona o no la alcanza · 409 si ya estaba de baja |
| Cualquiera con cuerpo | la suya | 413 con el máximo en el mensaje |

- La baja es una sola sentencia condicionada a `revocado_en is null`; escribe fecha y autor. No borra la fila.
- Se puede dar de baja el celular de una persona inactiva; emitir un código sigue pidiendo que esté activa.
- `movil/media` conserva su 422 por tamaño, que la app instalada ya entiende.
- `ultima_vista_en` hoy solo cambia al renovar: «última comunicación» tiene hasta una hora de atraso. La pantalla lo dice.

## Estrategia de verificación

- **`scripts/verificar-reglas.ts`**: derivación estable del token y `ren` (RF-1, 3); esperas y tope (21 a 23); `elegirEnvios`
  con orden, 8 fallos, dependencias, 60 fotos esperando WiFi y reloj cambiado (26 a 30, 62 a 65); `revisarMedidores` con las
  combinaciones (36 a 39); entrega por tipo, con SVG, HTML, vacío y parámetros (40 a 43); lector con tope, con y sin tamaño
  declarado (52 a 55); y que ninguna ruta lea el cuerpo sin el ayudante.
- **Contra la base de desarrollo**, con un guion que no queda en el repositorio: renovar perdiendo la respuesta una y tres
  veces; dos renovaciones a la vez; confirmar y comprobar que el anterior da 401; baja de un celular con otro vivo.
- **Con el empaquetado real** (`expo export` + `servidor/entrada.cjs`; `npm run web` no pasa por ese archivo): recorrer todos
  los módulos con la consola abierta y cero bloqueos; imprimir reportes y respuestas del asistente; ver un PDF.
- **App instalada hoy contra el servidor nuevo**, antes de desplegar. **Celular real** con el APK nuevo: las demos de la spec.
- Fuga de secretos: `grep` sobre `dist/client`, porque se toca código que lee `SECRETO_TOKENS`.

## Despliegue

1. Entrega A: migrar producción → subir la imagen → `up -d` → entrar al panel y recorrerlo.
2. Observar unos días que los celulares renueven.
3. Entrega B: compilar el APK e instalarlo encima del actual, **sin desinstalar**, porque desinstalar borra lo no enviado.

Cada paso espera la autorización de Diego.

## Riesgos

- **La política de contenido bloquea algo del panel.** Se detecta en el recorrido con la consola abierta. Se revierte quitando
  una línea de `servidor/cabeceras.cjs` y redesplegando.
- **HSTS no se deshace al instante**: el navegador lo recuerda un año. El sitio ya funciona solo por https.
- **Se rechaza un archivo que hoy entra.** Se prueba el máximo de cada módulo antes de desplegar.
- **2 GB se quedan cortos** con varios archivos grandes a la vez: Kontrola se reinicia y se corta lo que estuviera en curso.
  Se detecta con `docker inspect` (reinicios) y se sube el número en `compose.yaml`.
- **Volver al servidor anterior** con una renovación a medias deja ese celular por reactivar, como hoy. Las columnas se quedan.
- **Volver a la app anterior**: los datos locales son los mismos; se pierden el aviso y los reintentos, no los registros.
- **Desviación conocida**: el token corto anterior sigue sirviendo hasta que venza, máximo una hora, aunque RF-3 ya impida
  renovar con él. La baja de un celular sí corta de inmediato.
