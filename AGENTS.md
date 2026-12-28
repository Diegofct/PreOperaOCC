# AGENTS.md — PreOperaOCC

## Proyecto

Control de la maquinaria de obra civil de OCC —volquetas, camionetas y maquinaria amarilla (motoniveladora, retrocargador, retroexcavadora)— a través del **preoperacional** diario de cada equipo y de la **bitácora de trabajo** de la jornada.

Son dos públicos con dos oficios distintos, y por eso dos superficies:

- **App móvil — el operador.** Levanta el preoperacional de su equipo en obra: con guantes, bajo sol directo y **normalmente sin señal**. Las reglas del formato (ítems que inmovilizan, periodicidades, medidores) deciden ahí mismo si el vehículo queda APTO o NO APTO, sin consultar a nadie.
- **Dashboard web — la administración** (ingenieros residentes, director de obra, gerencia). Ve lo que registran los operadores, **asigna uno o varios vehículos** a cada operador y lleva las **bitácoras diarias**. Desde la spec 008 entran también el **almacenista** y el **encargado de planta**, cada uno solo a su módulo (Almacén y Control Cantera).

La bitácora **se lleva solo desde la web** (`/panel/bitacoras`), y es el **parte diario de la obra**: un documento por obra y por día, con la maquinaria dentro como una sección entre siete —maquinaria, personal, actividades, clima, laboratorio, notas y la fotografía del día—. La spec 004 retiró la vía del celular: lo que el residente llena cada tarde es el día entero de la obra, y eso no se teclea en un teléfono. Lo que documenta sigue siendo el trabajo del operador aunque la llene otra persona — de ahí que cada máquina del parte guarde a quién se le registra, aparte de quién lo escribió.

**Arquitectura: local-first.** SQLite dentro del teléfono es la única fuente que lee la interfaz móvil; la red nunca está en el camino de una pantalla. **El único momento en toda la vida de la app en que hace falta señal es activar el equipo**, una vez. Dos familias de tablas: *réplicas* (el servidor manda, un pull las sobrescribe) y *capturas* (nacen en el dispositivo con su UUID definitivo y suben una sola vez vía `outbox`, con clave de idempotencia). Cuando el celular recupera señal o entra a una wifi, el motor de sincronización drena la cola por detrás; el operador nunca espera por eso.

> **Estado:** el ciclo está cerrado y la sincronización está completa. El dashboard registra obras, personas, vehículos, asignaciones y bitácoras; el celular se activa con un código, el operador define su PIN, baja sus datos reales y **sube lo que firma, imágenes incluidas**. Los preoperacionales aparecen completos en el panel, con su firma y sus fotos. Lo que queda es el **despliegue**: todo corre en `localhost`. El servidor irá a un VPS de Hostinger —Node, con `expo-server/adapter/http`—, y el almacén de imágenes es **Cloudflare R2**, contratado aparte y sin relación con dónde viva el servidor.

**Tecnologías:** Expo SDK 57 (`expo-router`, typed routes, React Compiler) · React Native 0.86 · React 19 · TypeScript 6 strict · Drizzle ORM sobre `expo-sqlite` (móvil) y sobre `@neondatabase/serverless` (servidor) · `@expo/ui` · Reanimated 4 · Zod 4.

### Un repo, dos targets

El dashboard y su API viven **en este mismo repo**, sobre Expo Router web: `app.json` declara `web.output: "server"` y `metro.config.js` vacía dependencias opcionales que el driver de Postgres declara y nunca usa.

La base del servidor es **Postgres en Neon**, y el driver habla por HTTP (`@neondatabase/serverless` + `drizzle-orm/neon-http`) porque Cloudflare Workers —donde correrá— no puede abrir sockets TCP. Dos consecuencias que hay que tener presentes al escribir endpoints: **no hay transacciones interactivas** (una operación de varios pasos es una sola sentencia, o resiste el reintento) y `execute` devuelve el resultado completo, no las filas (`.rows`).

La conexión se lee de `DATABASE_URL` en un `.env` de la raíz (`.env.ejemplo` es la plantilla). **Expo elimina del bundle del cliente lo que solo se importa desde `+api.ts`**, y eso se comprueba, no se supone: ver la verificación de fugas más abajo.

La frontera entre los dos targets es dura y está vigilada en código: `src/db/local/client.ts` **lanza una excepción** si entra al bundle web. El móvil lee SQLite; el dashboard consulta la API. Si una pantalla web falla con ese error, la causa es una cadena de imports que arrastró la base local, no el error en sí.

**Mapa del código** (alias `@/*` → `src/*`):

| Ruta | Qué vive ahí |
| --- | --- |
| `src/app/(operador)/` | Rutas del operador. **Una línea cada una**: reexportan su pantalla desde `src/features/`. |
| `src/app/panel/` | Rutas del dashboard de administración (solo tiene sentido en el navegador). |
| `src/app/api/` | Rutas `+api.ts` del servidor. No admiten extensiones de plataforma. |
| `src/features/<dominio>/` | El trabajo real, por dominio: `auth`, `checklists`, `bitacoras`, `media`, `sync`, `operador`, `panel`, `servidor`. |
| `src/features/auth/servidor/` | Contraseñas y sesiones web. **Solo servidor**; nada que ver con el PIN del celular, que sigue en `auth/pin.ts`. |
| `src/features/servidor/` | Lo transversal de los endpoints: guardia de sesión, alcance por cargo, forma de las respuestas. |
| `src/shared/cripto/` | Primitivas que comparten móvil y servidor: comparación en tiempo constante y el formato de los hashes PBKDF2. |
| `src/features/sync/` | La sincronización entera: cliente HTTP con refresco de token, bajada (`pull`), subida (`push`), cola de salida y desfase de reloj. |
| `src/app/api/movil/` | Endpoints del celular. Se autentican con **token**, nunca con la cookie del panel. |
| `src/db/servidor/` | Base Postgres: esquema, cliente, conversión de tiempos, disparadores. **Solo servidor** — la importan `+api.ts` y los scripts. |
| `src/shared/catalogos/` | Datos que las dos bases tienen que compartir literalmente (tipos de equipo, canonicalización de plantillas). |
| `src/features/checklists/plantillas/*.json` | Los formatos de OCC **como datos**, generados desde `docs/*.xlsx`. |
| `src/shared/rules/` | Reglas puras (`inspeccion.ts`, `jornada.ts`): sin I/O, sin dependencias. Las ejecutarán el móvil y el servidor. |
| `src/db/local/` | Base del dispositivo. **Solo nativo** — nunca importar desde código web. |
| `src/components/ui/` | Componentes de campo reutilizables (firma, cámara, teclado numérico…). |
| `src/constants/theme.ts` | Sistema de diseño de campo: `Marca`, `Estado`, `Toque`, `Texto`, `Radio`, `Spacing`. |
| `scripts/` | Herramientas que corren en Node, no en Hermes (tsconfig aparte). |

### Roles

El enum de `usuarios.rol` es `admin | supervisor | operador | almacenista | encargado_planta`. Los cargos reales se mapean: residente y director de obra → `supervisor`; gerencia → `admin`; almacenista → `almacenista`; encargado de planta → `encargado_planta`. El oficio de cada persona va en `usuarios.cargo`, aparte.

**El enum es el acceso, no el oficio, y solo se amplía cuando cambia lo que alguien puede hacer.** Hasta la spec 008 era de tres valores y la regla decía que no se ampliaba. Se amplió porque el almacenista y el encargado de planta no caben en ninguno de los tres: ven **solo su módulo**, y como `supervisor` habrían visto la obra entera. Un cargo nuevo que hace lo mismo que otro (un topógrafo, un maestro) **no** es un rol nuevo: va al catálogo de cargos con el acceso que le toca. Ampliar el enum cuesta una migración de tipo en Postgres, una fila en la tabla de `src/shared/rules/permisos.ts` para cada módulo y decidir quién puede darlo (`PUEDE_DAR`); si no hace falta todo eso, lo que hace falta es un cargo.

## Comandos

- Ejecutar (móvil): `npx expo start` (`npm run android` / `npm run ios`)
  El proyecto usa `expo-dev-client`: **no corre en Expo Go**, hace falta un development build.
- Ejecutar (web/dashboard): `npm run web`.
- Tests: `npm run verificar` — verificación de las reglas contra los formatos reales.
- Tipos: `npm run typecheck` — app y `scripts/` (dos tsconfig).
- Lint: `npm run lint` (`expo lint`).
- Migraciones del móvil: `npm run db:generate` tras tocar `src/db/local/schema.ts`.
- Migraciones del servidor: `npm run db:generate:servidor` tras tocar `src/db/servidor/esquema.ts`, y `npm run db:migrar:servidor` para aplicarlas contra Neon.
- Catálogo del servidor: `npm run db:sembrar:servidor` (tipos de equipo y plantillas; **nunca** obras, personas ni vehículos — eso lo registra la administración). Siembra la base de **desarrollo**; producción es `npm run db:sembrar:produccion`.
- Cuenta de gerencia: `npm run crear-admin`. Crea o repone la contraseña de un administrador desde la terminal. Es la única forma de entrar al panel la primera vez, y la salida si gerencia se queda fuera.

> **Variables de entorno** (`.env`, ver `.env.ejemplo`): `DATABASE_URL` para Postgres, `SECRETO_TOKENS` para firmar los tokens de los celulares, y `R2_CUENTA_ID` · `R2_BUCKET` · `R2_LLAVE_ID` · `R2_LLAVE_SECRETA` para el almacén de imágenes. `EXPO_PUBLIC_API_URL` es opcional: en desarrollo el teléfono deduce la dirección del propio servidor de Metro.
- Reimportar formatos: `npm run formatos` (lee `docs/*.xlsx`; la salida es **para revisión humana**).

> **Dos trampas del CLI de Expo, comprobadas en este proyecto:**
>
> 1. El servidor de desarrollo **no recompila las rutas `+api.ts` en caliente**. Tras tocar una hay que reiniciar `npm run web`, o se sigue sirviendo la versión anterior — se pierde mucho rato buscando un error que ya estaba arreglado.
> 2. **Expo imprime en la consola el valor completo de cada variable del `.env`**, contraseña de la base incluida, en cada comando que lo carga (`expo start`, `expo lint`, `expo export`). No se puede silenciar sin desactivar la carga de `.env` entera. Consecuencia práctica: **nunca compartas una captura ni una grabación de esa terminal**, y si la cadena de conexión se expuso, rótala desde el panel de Neon.

## Cómo se trabaja: SDD

Los cambios de comportamiento de este proyecto se desarrollan con **Spec Driven
Development**: se parte de una especificación acordada, no de prompts improvisados. La
guía completa está en `docs/flujo-sdd.md` y los principios innegociables en
`docs/constitucion.md` — esa constitución es la ley contra la que se revisa toda spec, y
este documento sigue siendo el manual de cómo se hace cada cosa.

**La regla que lo resume: un cambio de comportamiento empieza por la spec, nunca por el código.**

Ocho fases, cada una con su comando y su artefacto:

| Fase | Comando | Artefacto |
| --- | --- | --- |
| Constitución | `/sdd:constitucion` | `docs/constitucion.md` |
| Spec | `/sdd:spec` | `specs/NNN-nombre/spec.md` (RF en EARS) |
| Clarificación | `/sdd:clarificar` | informe de huecos, sin resolverlos |
| Plan | `/sdd:plan` | `specs/NNN-nombre/plan.md` |
| Tareas | `/sdd:tareas` | `specs/NNN-nombre/tareas.md` |
| Implementación | `/sdd:implementar Tn` | una sola tarea, y se para |
| Validación | `/sdd:validar` | recorrido RF por RF con veredicto |
| Cambio | `/sdd:cambio` | spec actualizada, con diff |

Las plantillas viven en `specs/_plantillas/` y la entrevista de requisitos la conduce la
skill `generador-de-specs`. La frontera importa: **`spec.md` es el QUÉ y el POR QUÉ**
(se entiende sin saber que existe Drizzle) y **`plan.md` es el CÓMO**. Si en una spec
aparece un nombre de tabla o de librería, está en el archivo equivocado.

La puerta de calidad de cada tarea es la de siempre —`verificar`, `typecheck`, `lint` en
verde—, detallada en «Al terminar cualquier tarea».

## Estilo y convenciones

- **TypeScript 6 en `strict`.** Nada de `any`; si un tipo no cuadra, arréglalo en el tipo.
- **Todo el código y los comentarios van en español**: nombres de archivo, funciones, variables, tipos, mensajes de commit y textos de interfaz. Los identificadores de librerías externas y las columnas SQL se quedan como están.
- Archivos en `kebab-case` (`pantalla-ingreso.tsx`, `capturar-medidor.tsx`); componentes en `PascalCase`; funciones y variables en `camelCase`.
- **Cada módulo abre con un bloque de comentario que explica el *porqué***, no el qué. Los comentarios existentes documentan decisiones (por qué el tema es claro fijo, por qué `seq` es autoincremental, por qué las periodicidades no se anclan al calendario). Mantén ese registro: cuando cambies una decisión, cambia el comentario.
- Imports: primero externos, luego `@/…`, separados por línea en blanco.
- Estilos con `StyleSheet` y los tokens de `@/constants/theme`. **Nunca escribas un color, un tamaño de fuente ni un área táctil a mano** — si falta un token, se añade al tema.
- Diseño para campo (aplica al móvil): mínimo `Toque.minimo` (56 dp) en cualquier elemento interactivo, nunca por debajo de `Texto.pie` (15 sp), y el color jamás es la única señal (siempre acompañado de ícono o texto). El dashboard es de escritorio y no está sujeto a esas restricciones, pero sí a los mismos tokens de color.
- **Las columnas de una tabla del panel se miden contra `MaxContentWidthPanel` (1280).** Suma de `ancho` + `Spacing.three` por cada separación + `Spacing.three` a cada lado. Desde la spec 050, una **lista** que no cabe en su marco ya no se desplaza a lo ancho: **pasa a tarjetas** (el dato principal arriba, cada dato con su título y los botones al pie), así que ningún botón queda fuera de la vista. Por eso, al escribir una tabla: marca `principal` si la primera columna no es lo que identifica la fila (una fecha), y `acciones` si la columna de botones no se llama `acciones`. Solo las **cuadrículas** (`tipo="cuadricula"`: lo que se llena celda por celda, el presupuesto, el cronograma) siguen desplazándose dentro de su marco. Por encima de 1366 px las columnas crecen en proporción a su ancho.
- Las reglas de negocio se escriben **una sola vez** en `src/shared/rules/` como funciones puras, porque el servidor ejecutará las mismas al ingerir. Si difieren, gana el servidor — pero al estar escritas en un solo sitio, no deberían diferir. No dupliques lógica de decisión dentro de una pantalla.

## Reglas

- **Expo ha cambiado.** Lee los docs de la versión exacta en https://docs.expo.dev/versions/v57.0.0/ antes de escribir código, y arranca por la skill `expo-overview`, que enruta a la skill correcta (router, UI, animación, EAS, upgrades). No escribas API de SDK antiguas de memoria.
- Antes de tocar reglas del preoperacional o de la jornada, lee las fuentes de verdad: `src/features/checklists/types.ts`, `src/shared/rules/*.ts` y el formato original en `docs/*.xlsx`. El sufijo `- AI` del Excel (Actividades que Inmovilizan) lo definió OCC, no nosotros.
- **Nunca importes `src/db/local/*` desde código que pueda entrar al bundle web.** El dashboard consulta la API; la base local es solo del dispositivo.
- **Los archivos de ruta del operador son de una sola línea.** Expo Router **evalúa todos los módulos de ruta** al construir el manifiesto, así que una extensión `.web.tsx` sobre un archivo de `src/app/` no impide que su código entre al bundle web. La divergencia por plataforma va siempre **fuera de `src/app/`**, sobre un import normal: `pantalla-x.tsx` / `pantalla-x.web.tsx`. Si añades una pantalla al operador, añade también su variante web (una línea reexportando `@/features/panel/redirigir-al-panel`) o `npx expo export --platform web` fallará.
- **La app móvil tiene que funcionar sin señal, completa.** Nada de lo que el operador captura puede depender de una respuesta de red: se escribe en SQLite y se encola en `outbox` en la misma operación en que se cierra el registro. Ninguna pantalla muestra un spinner esperando al servidor.
- **La asignación de vehículos la decide la administración desde la web, y el móvil no tiene respaldo.** Un operador sin ninguna asignación vigente ve a quién pedírsela y no puede levantar ningún preoperacional. Hasta la spec 012 podía escoger él mismo y la fila quedaba `autoasignada` esperando confirmación; la regla de entonces decía «no bloquees al operador», porque un operador bloqueado arranca la máquina sin preoperacional. **Ese riesgo sigue siendo real y se asumió a conciencia**: una máquina operada por alguien a quien nadie se la asignó es un acta que no se sostiene, y OCC prefiere una llamada al residente a un preoperacional sin respaldo. La salida cuando alguien queda sin máquina es el panel, no el celular.
- **Toda ruta bajo `src/app/api/panel/` abre con la guardia**, sin excepción: `const sesion = await requerirSesion(peticion); if (sesion instanceof Response) return sesion;`. Y el filtro por obra sale siempre de `src/features/servidor/alcance.ts` — una consulta que arme su propia condición es una que en la siguiente se olvida, y el fallo no se nota hasta que hay dos obras en producción.
- **Nada se borra: las bajas escriben `eliminado_en`** (o `activo = false`, o `hasta = ahora`). Ya está dicho más abajo, pero aplica también a personas y sesiones. **Única excepción:** la del principio 4 de `docs/constitucion.md`, para las copias de una fuente externa que se deja de usar. Hoy solo cubre lo que se copió del Google Drive (spec 059, D12); todo lo demás sigue sin borrarse.
- **Un parte cerrado no se edita: se anula y se abre otro**, con motivo escrito. Igual que un preoperacional firmado. Por eso el índice único `(obra_id, fecha)` de `partes_de_obra` es **parcial** sobre `anulado_en is null` — sin ese predicado, anular dejaría ese día bloqueado para siempre. La tabla `bitacoras`, la del formato por máquina, se conserva con su propio índice `(vehiculo_id, fecha)`: ya no se escribe, pero el panel muestra sus filas de solo lectura al pie del parte del día.
- **En un `PATCH` parcial, ausente y vacío no son lo mismo.** Un campo que no viene se deja como está; solo un `null` explícito lo borra. Los ayudantes que convierten lo ausente en `null` (`medidorOpcional`, `idOpcional`) son para las altas; las ediciones usan los `*Parcial`. Confundirlos hace que guardar un campo vacíe los demás, y eso no se nota hasta que alguien pierde datos.
- **Las contraseñas del servidor usan `crypto.subtle`, las del celular `@noble/hashes`.** No se unifican: Hermes no trae `crypto.subtle` completo, y en Workers derivar en JS puro costaría cien veces más. Lo común es `@/shared/cripto/` — la comparación en tiempo constante y el **formato** del hash, que es lo que permite que el teléfono verifique offline un hash que escribió el servidor.
- **El PIN del operador no es recuperable, y eso es una propiedad, no una carencia.** No se guarda en ninguna parte: del PIN solo existe un verificador derivado en ese teléfono. La salida cuando se olvida es el **código de respaldo** que el panel emite junto al de activación y que se guarda impreso en la obra — funciona sin señal, sirve una sola vez, y nunca borra un registro de trabajo.
- **Un código se normaliza en un solo sitio** (`normalizarCodigo`, en `auth/servidor/cripto.ts`): los guiones son presentación. Hashear con guiones y comparar sin ellos ya costó un fallo en el que **ningún código funcionaba**.
- **Las dos superficies tienen dos guardias distintas y no se mezclan**: `guardia.ts` (cookie, panel) y `guardia-movil.ts` (token, celular). Una guardia que aceptara cualquiera de las dos daría acceso al panel desde un teléfono.
- **El pull nunca borra**: traduce las bajas del servidor a baja lógica con las columnas que ya existen. Borrar de verdad rompería la llave foránea de un preoperacional que todavía no ha subido.
- **El servidor reevalúa cada preoperacional al recibirlo**, con las mismas funciones puras de `src/shared/rules/inspeccion.ts` y contra la plantilla de la versión con que se firmó. Si su veredicto difiere del que mandó el teléfono, **gana el servidor** y la discrepancia queda escrita en las observaciones. No es desconfianza del operador: es que un formato republicado o un envío manipulado se tienen que notar.
- **La subida va en el orden de `seq`, y qué toca lo decide `elegirEnvios`** (`src/shared/rules/reintentos.ts`). Ese orden es el de dependencia. Un fallo pasajero detiene a los de atrás y se reintenta siempre, con esperas de hasta 15 minutos; **desde el octavo fallo deja pasar a lo que no depende de él** (spec 062, RF-62), y sus fotos y su firma lo esperan. Un rechazo (400/413/422) marca esa fila como `fallida` y sigue — sin esa salida, un registro imposible congelaría la cola para siempre. Quedarse sin señal corta la tanda y no cuenta como fallo.
- **Lo que sube no se borra del teléfono**: se marca `sincronizado`. El equipo es la copia de respaldo, y esa decisión no la toma el motor de subida.
- **El bucket de imágenes es privado y no se expone jamás.** Ni URL pública, ni dominio, ni enlace firmado hacia el navegador: las firmas y las fotos salen únicamente por `/api/panel/media/[id]`, detrás de la sesión y del filtro por obra. Son actas con la firma de una persona; con un bucket público, adivinar un id bastaría para leer la evidencia de cualquier obra.
- **Solo `src/features/media/servidor/almacen.ts` sabe que detrás hay R2.** Todo lo demás pide `guardar` y `leer`. Es lo que permite cambiar de almacén reescribiendo un archivo en vez de buscar llamadas por media docena de rutas, y la razón por la que la decisión R2-contra-disco-del-VPS se pudo tomar sin rehacer nada.
- **La firma SigV4 se verifica contra los vectores oficiales de AWS**, en `scripts/verificar-reglas.ts`. Una firma mal calculada no se degrada: responde 403 sin decir qué parte del cálculo falló. Si tocas `firma-s3.ts`, esas pruebas son lo único que te dirá que sigue bien. Ojo con la clave de ejemplo: los vectores de S3 usan `…MDENG/bPxRfiCY…` con barra, y el juego genérico de AWS lleva un `+` en esa posición.
- **Las fotos se pueden saltar en la cola sin que hayan fallado.** Las fotos de hallazgo esperan a una WiFi para no gastar el plan de datos del operador; **la firma sube siempre**, porque es lo que hace válida el acta y pesa 30 KB. Saltarlas no rompe el orden estricto de `seq` porque son lo único de lo que nada depende — saltar un preoperacional sí lo rompería.
- **Los secretos solo se leen desde `+api.ts`.** Nunca `process.env.DATABASE_URL` —ni ninguna credencial— en un módulo que pueda alcanzar el bundle del cliente. Que Expo lo elimine no es una excusa para no comprobarlo: es el peor fallo posible de este proyecto y se verifica con un `grep` sobre `dist/client`.
- **Las bajas son lógicas, nunca `DELETE`.** Un vehículo, una obra o una persona pueden tener preoperacionales firmados apuntándoles, y eso es evidencia. Se escribe `eliminado_en` (o `activo = false`, o `hasta = ahora`). Además es lo único que le permite al celular enterarse de la baja: una fila que deja de venir en el snapshot es indistinguible de una que nunca le tocó.
- **Los tipos de equipo se cambian en `src/shared/catalogos/tipos-vehiculo.ts`**, nunca en una de las dos bases por separado. Los slugs son la llave que une un vehículo con su formato; si divergen, el móvil y el servidor hablan de filas distintas sin que nada falle a la vista.
- **No edites a mano** `src/features/checklists/plantillas/*.json`, `src/shared/catalogos/presupuesto.json`, `src/shared/catalogos/materiales.json` ni `drizzle/`: se generan (`npm run formatos`, `npm run presupuesto`, `npm run materiales`, `npm run db:generate`).
- Las `key` de los ítems del checklist son identificadores estables: **nunca se renombran ni se reutilizan**; ya hay registros firmados apuntando a ellas.
- Un preoperacional firmado y una bitácora cerrada son evidencia: se corrigen **anulándolos desde el dashboard**, nunca sobrescribiéndolos.
- No cambies el esquema de `src/db/local/schema.ts` sin generar la migración correspondiente en la misma tarea.
- El tema claro es una decisión deliberada (legibilidad bajo sol). No añadas modo oscuro.
- No añadas dependencias, librerías de estilos, gestores de estado ni servicios de red sin preguntar. Para componentes nativos, `@expo/ui` antes que una librería de la comunidad.
- No toques `app.json`, `eas.json`, `babel.config.js` ni `metro.config.js` sin decir por qué; sus ajustes actuales resuelven problemas concretos ya documentados en sus comentarios.

## Actualizar el VPS

El panel corre en **`occ.licitapp-elementaling.cloud`** (VPS de Hostinger, compartido con
LicitApp). El procedimiento completo está en **`docs/despliegue.md`** y se sigue entero, pero
estas cuatro son las que ya costaron una caída y no se deducen de ningún archivo:

- **Se entra con llave, sin contraseña**: `ssh -i ~/.ssh/preoperaocc_vps root@179.199.132.56`.
  Así que no hacen falta «dos ventanas»: todo se lanza desde la máquina de desarrollo.
- **Migrar producción es `npx tsx --env-file=.env scripts/migrar-produccion.ts`**, y va **antes**
  de encender la imagen nueva. En el mismo Neon hay dos bases con el mismo host, usuario y
  contraseña —`neondb` es la de desarrollo, **`preoperaocc` es producción**—, de modo que
  `npm run db:migrar:servidor` migra la equivocada y termina diciendo «Listo».
  Por lo mismo, **si cambió el catálogo** (tipos de equipo o formatos) se siembra con
  `npm run db:sembrar:produccion`, nunca con `db:sembrar:servidor`.
- **`docker compose down` en `/opt/preoperaocc` tumba el sitio**, porque borra la red que el
  proxy del vecino tiene conectada a mano. Siempre `up -d`.
- **Un despliegue no está verificado hasta que alguien inicia sesión.** `healthy` y un `200` no
  tocan la base: con el esquema atrasado el panel responde «Algo falló en el servidor» en cada
  pantalla y aun así todo luce sano. La comprobación sin credenciales es pedir
  `/api/panel/resumen` con una cookie inventada — debe dar **401**, nunca **500**.

## Al terminar cualquier tarea

Obligatorio, en este orden, y no des la tarea por terminada hasta que los tres pasen en verde:

1. `npm run verificar`
2. `npm run typecheck`
3. `npm run lint`

Si tocaste `src/db/local/schema.ts`, además `npm run db:generate` y confirma que la migración quedó en `drizzle/local/`.
Si tocaste `src/db/servidor/esquema.ts`, además `npm run db:generate:servidor` y confirma que quedó en `drizzle/servidor/`.
Si tocaste algo que lea un secreto, además comprueba que no se filtró:

```
npx expo export --platform web && grep -r "DATABASE_URL" dist/client   # debe salir vacío
rm -rf dist
```
Si tocaste reglas de inspección o de jornada, añade la prueba correspondiente en `scripts/verificar-reglas.ts` en la misma tarea.
Reporta el resultado real: si algo falla, dilo con la salida; no declares verificado lo que no ejecutaste.
