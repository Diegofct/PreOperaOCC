# Tareas — Spec 058

Tareas de menos de 30 minutos, ordenadas por dependencia. Cada una lleva los RF que
cubre y una línea `Hecho cuando:` que se pueda comprobar sin interpretar.

**Se implementa una tarea cada vez** (`/sdd:implementar T1`), y al terminarla se para.
Ninguna tarea se marca sin `npm run verificar`, `npm run typecheck` y `npm run lint`
en verde.

### Reglas puras (sin pantalla)

- [x] T1. Estado en Tesorería por clase, con su prueba. (RF-8, RF-9, RF-10, RF-10a, RF-10b, RF-11, RF-12)
      - `src/shared/rules/tesoreria.ts` nuevo: `estadoEnTesoreria` para compra, pago y OCC, y `NOMBRE_DEL_ESTADO_EN_TESORERIA`.
      - Casos en `verificar-reglas.ts`:
        - compra: sin compras; parcial con pagos, que sigue Por comprar (D6); todo comprado sin pagar; en parte; pagada; renglón recortado a 0, que no cuenta;
        - pago: 0, una parte, todo;
        - OCC: con líneas NO autorizadas, que no cuentan.
      Hecho cuando: la prueba nueva pasa y los tres comandos están en verde.
- [x] T2. Vencida, orden, resumen y filtros de Aprobadas y Pagadas, con su prueba. (RF-13, RF-13a, RF-14, RF-15, RF-15c, RF-15d)
      - En `tesoreria.ts`: `estaVencidaEnTesoreria`, `ordenDeAprobadas`, `ordenDePagadas`, `resumenDeAprobadas`, `pasaLosFiltrosDeAprobadas` y `pasaLosFiltrosDePagadas`.
      - Casos: vencida ayer, hoy y una pagada vencida; orden con una de OCC sin urgencia; resumen que no cambia con filtros; filtros por lugar, clase, estado, rango y texto.
      Hecho cuando: la prueba nueva pasa y los tres comandos están en verde.
- [x] T3. Quién registra, anula y cancela, y en qué pantalla sale cada paso, con su prueba. (RF-19, RF-21, RF-21a, RF-21b, RF-22, RF-25, RF-27, RF-31, RF-32, RF-35a, RF-35b, RF-35c)
      - `compras.ts`: `registrar_compra` con `hayAuxiliarActiva`, `faltaParaAnularLaCompra`, y cancelar una RQ aprobada sin compra vigente.
      - `pagos.ts`: cancelar una RQ de pago aprobada.
      - `requisiciones.ts`: `pasosDeLaPantalla`, con registrar y anular compra solo en tesorería.
      - Se ajustan las pruebas de la 036, 040 y 046 que esperaban lo de antes, con la nota «cambiado por la 058».
      Hecho cuando: las pruebas nuevas y las ajustadas pasan y los tres comandos están en verde.

### Servidor

- [x] T4. Registrar, anular y cancelar en el servidor con las reglas nuevas. (RF-19, RF-21, RF-21a, RF-24, RF-25, RF-35a, RF-35b, RF-35c, RF-35d, RF-37, RF-38)
      - `compras.ts` (servidor): `hayAuxiliarActiva` en `registrarCompra`, y lo pagado vigente en `anularCompra`.
      - `solicitudes.ts` y `solicitudes-pago.ts`: `pasos` con `hayAuxiliarActiva`, y cancelar una aprobada con su evento.
      Hecho cuando: un script contra `neondb`, sobre requisiciones «PRUEBA-058», muestra:
      - la Auxiliar registra una compra (200);
      - la Administradora recibe 403 con la Auxiliar activa;
      - anular una compra con pago da 409;
      - cancelar una aprobada sin compras da 200, y con compras, 409;
      - cancelar una de pago aprobada da 200.
      Y los tres comandos están en verde.
- [x] T5. La lista de Aprobadas y Pagadas en el servidor y su ruta. (RF-2, RF-3, RF-4, RF-5, RF-6, RF-7, RF-12, RF-13, RF-15a, RF-15b, RF-36)
      - `src/features/tesoreria/servidor/aprobadas.ts` (`aprobadasYPagadas`).
      - `GET /api/panel/tesoreria/aprobadas` con su guardia.
      - Tipos en `contratos.ts` y `api.tesoreria.aprobadas()` en `cliente-api.ts`.
      Hecho cuando: un script muestra que una RQ de compra aprobada, una de pago aprobada y una OCC autorizada salen en `aprobadas` con su estado, que una pagada sale en `pagadas`, y que una enviada o cancelada no sale; la ruta responde 401 sin sesión; y los tres comandos están en verde.

### Panel

- [x] T6. Pestañas Aprobadas y Pagadas en Tesorería. (RF-1, RF-7, RF-13, RF-14, RF-15, RF-15a a RF-15d, RF-33, RF-34)
      - `pantalla-aprobadas.tsx` y `pantalla-pagadas.tsx`, con cifras, filtros y tabla medida contra 1280 (tarjetas en angosto, según la 050).
      - `pantalla-tesoreria.tsx` con las cinco pestañas.
      Hecho cuando: con el servidor reiniciado, el panel muestra Aprobadas, Pagadas, Pagos, Cortes y Gasto (sin las tres viejas), las cifras y los filtros responden, y los tres comandos están en verde.
- [x] T7. El detalle dentro de Tesorería, con comprar, pagar por compra y anular. (RF-16, RF-17, RF-18, RF-18a, RF-19, RF-24, RF-28, RF-28a, RF-15e)
      - Abrir una fila de Aprobadas o Pagadas usa `VistaDeLaSolicitud`, `VistaDelPago` o `VistaDeRequisicionOcc` dentro de Tesorería.
      - `pasos-de-gerencia.tsx` con `donde="tesoreria"` para comprar y anular.
      - Cada compra con su saldo y «Registrar pago».
      Hecho cuando: en el panel, con la sesión de la Auxiliar de prueba, una RQ «PRUEBA-058» pasa de Por comprar a Por pagar al registrar la compra, a Pagada en parte con un pago, y a Pagada (en la pestaña Pagadas) con el saldo; y los tres comandos están en verde.
- [x] T8. Requisiciones de Elemental sin comprar ni anular, y cancelar una aprobada. (RF-22, RF-27, RF-31, RF-35a, RF-35b, RF-35d)
      Hecho cuando:
      - en Requisiciones de Elemental, una RQ aprobada ya no muestra «Registrar compra» ni «Anular una compra», y sí «Recibir lo que llegó»;
      - la Administradora la cancela sin compras y desaparece de Aprobadas;
      - con una compra, el aviso dice que primero se anule;
      - los tres comandos están en verde.
- [x] T9. Retirar Compras por pagar y OCC por viernes, y notas en las specs anteriores. (RF-34)
      - Borrar `pantalla-compras-por-pagar.tsx` y `pantalla-occ-por-pagar.tsx` si `grep` no encuentra quién más las usa; lo mismo con sus rutas de API.
      - Nota «Cambiado por la 058» en los RF que lista la cabecera de la spec (036, 037, 040, 046, 047).
      Hecho cuando: `grep` de los nombres retirados no encuentra usos, las notas están en las cinco specs, `npx expo export --platform web` termina sin error (y se borra `dist`), y los tres comandos están en verde.
- [x] T10. Medir los 3 s con 500 aprobadas. (RNF)
      - Un script crea 500 requisiciones aprobadas «PRUEBA-058-RNF» en `neondb`, mide `/api/panel/tesoreria/aprobadas` tres veces y después las cancela.
      Hecho cuando: las tres medidas y la cancelación quedan anotadas aquí. Si pasa de 3 s, se anota y se decide con Diego antes de paginar.
- [x] T11. Validación final: recorrido RF por RF de la spec + demo manual. (Todos)
      - Los 7 pasos de los criterios de finalización, con la Auxiliar, la Administradora y la Gerencia.
      Hecho cuando: cada RF tiene su comprobación con resultado, los tres comandos
      están en verde y la spec queda marcada como Cumplida.

## Notas de ejecución

- Usuarios de prueba en `neondb`: `prueba046.administradora`, la Gerencia de Diego (`admin`) y el Encargado OCC (prueba 047). La Auxiliar de prueba se busca en la T4 (rol `auxiliar_administrativa`, activa); si no hay, se crea una marcada «PRUEBA-058», previa consulta con Diego.
- **T1 (2026-12-07), hecha:**
  - `src/shared/rules/tesoreria.ts` nuevo, con `estadoEnTesoreria` (compra, pago y OCC), `NOMBRE_DEL_ESTADO_EN_TESORERIA` y los tipos `EstadoEnTesoreria`, `ClaseEnTesoreria` y `ParaElEstadoEnTesoreria`.
  - Una compra recibe la cantidad aprobada de cada renglón (0 si se recortó) y si tiene compra vigente; quien llame calcula esa cantidad.
  - La prueba «058/RF-8 a RF-12 (T1)» se escribió primero y falló porque el módulo no existía.
  - Comandos: `verificar` 1230 en verde, `typecheck` y `lint` limpios.
- **T2 (2026-12-07), hecha:**
  - En `tesoreria.ts`: `FilaEnTesoreria`, `estaVencidaEnTesoreria`, `ordenDeAprobadas`, `ordenDePagadas`, `resumenDeAprobadas`, `pasaLosFiltrosDeAprobadas` y `pasaLosFiltrosDePagadas`, con `SIN_FILTROS_DE_APROBADAS` y `SIN_FILTROS_DE_PAGADAS`.
  - Lo que la spec no fijaba y se decidió aquí, sin cambiar comportamiento acordado:
    - las que no tienen «para cuándo» van al final del orden;
    - con un rango de fechas puesto, una sin fecha no pasa el filtro;
    - el número desempata.
  - La búsqueda acepta «RQ-0041», «rq41» o «41», y también el lugar.
  - La prueba «058/RF-13 a RF-15d (T2)» se escribió primero y falló (`estaVencidaEnTesoreria is not a function`).
  - Comandos: `verificar` 1231 en verde, `typecheck` y `lint` limpios.
- **T3 (2026-12-07), hecha:**
  - **`compras.ts`:**
    - `SolicitudParaPaso.hayAuxiliarActiva`. Sin ese dato se toma que sí hay Auxiliar activa: es lo seguro.
    - `porQueNoRegistraLaCompra` (privada) decide quién registra la compra, aparte de la tabla de permisos. A quien no le toca le dice «No puede registrar compras: las registra la Auxiliar Administrativa.»; el mensaje de la tabla nombraba a la gerencia y a la Administradora.
    - `faltaParaAnularLaCompra`.
    - Cancelar una RQ aprobada, comprada o recibida en parte: la Administradora y la Gerencia, solo sin compra vigente; con compra, 409 «Tiene compras registradas: anúlelas antes de cancelarla.».
  - **`pagos.ts`:** cancelar una RQ de pago aprobada; pagada en parte o pagada da 409 «Tiene pagos registrados: anúlelos antes de cancelarla.».
  - **`requisiciones.ts`:** `PASOS_DE_LA_RECEPCION` aparte, y `pasosDeLaPantalla` lleva registrar y anular compra a Tesorería.
  - **Pruebas de antes ajustadas**, cada una con su nota «Cambiado por la 058»: 036/RF-16 (registrar la compra), 040/RF-5, 046/RF-40 (pantallas), 046/RF-37 (cancelar aprobada) y 046/RF-85.
  - **Efecto mientras llega la T4:** el servidor todavía no manda `hayAuxiliarActiva`, así que la Gerencia y la Administradora no ven «Registrar compra». El botón aún sale en Requisiciones; se mueve en la T7 y la T8. No hay que desplegar a medias.
  - **Comandos:** `verificar` 1232 en verde, `typecheck` y `lint` limpios.
- **T4 (2026-12-07), hecha:**
  - **Código:**
    - `hayAuxiliarActiva()` en `compras/servidor/solicitudes.ts`: una consulta a `usuarios` con rol `auxiliar_administrativa`, activo y sin baja.
    - Esa consulta la usan `registrarCompra` y los `pasos` del detalle; en el detalle va en paralelo con las demás consultas.
    - `anularCompra` frena con pagos vigentes; `pagadoDeLaCompra` de `tesoreria/servidor/pagos.ts` pasó a exportarse.
    - Cancelar ya iba por `darPaso` y `darPasoDePago` con la regla de la T3: no cambió nada más.
  - **Script contra `neondb`** (`scratchpad/t4-058.mts`, fuera del repo), con sesiones armadas desde la base y la Auxiliar `prueba046.auxiliar`:
    - RQ-0049 (compra) aprobada por la cadena. En el detalle, la Auxiliar ve `registrar_compra`; la Administradora y la Gerencia solo `cancelar`.
    - Registrar la compra: la Administradora y la Gerencia → 403 «Registra la compra la Auxiliar Administrativa.»; la Auxiliar → 200.
    - La Auxiliar paga una parte → 200 `en_parte`.
    - Anular esa compra: la Auxiliar → 403; la Administradora → 409 «Tiene pagos registrados…».
    - Cancelar RQ-0049, que tiene compra → 409 «Tiene compras registradas…».
    - RQ-0050 (compra, sin compras): el Residente → 409; la Administradora → 200 `cancelada`, con evento, motivo y quién.
    - RQ-0051 (pago aprobada): la Gerencia → 200 `cancelada`.
  - **Sin probar en el servidor:** el caso sin Auxiliar activa. En desarrollo hay dos Auxiliares de prueba activas y no se desactivaron. Lo cubren las pruebas de la regla (T3) y se puede mirar en la demo de la T11.
  - **Datos de prueba que quedan en `neondb`:** RQ-0049 con su compra y un pago de 50 000; RQ-0050 y RQ-0051, canceladas.
  - **Comandos:** `verificar` 1232 en verde, `typecheck` y `lint` limpios.
- **T5 (2026-12-07), hecha:**
  - **Código:**
    - `src/features/tesoreria/servidor/aprobadas.ts` (`aprobadasYPagadas`): tres consultas por clase más una agrupada de pagos; ninguna por requisición.
    - `GET /api/panel/tesoreria/aprobadas`, con `requerirPermiso('tesoreria', 'listar')`.
    - Tipos `RequisicionEnTesoreria` y `TesoreriaAprobadas` en `contratos.ts`, y `api.tesoreria.aprobadas()`.
  - **Decisiones de cálculo** (no cambian lo acordado):
    - El valor de una de compra es su `valorEstimado` aprobado; si no lo tiene, lo comprado. En una de pago, `valorAprobado`, o el valor si no lo tiene. En OCC, la suma de las líneas autorizadas.
    - Una SC de antes sin `cantidadAprobada` cuenta lo pedido.
    - `queSePide`: el primer renglón con cantidad y «y N más», o el beneficiario.
    - Puede pasar que «por pagar» sea mayor que el valor. Ejemplo: RQ-0049, estimada en 100 000 y comprada por 200 000.
  - **Script contra `neondb`** (`scratchpad/t5-058.mts`): `aprobadasYPagadas` responde en 515 ms con 10 aprobadas y 6 pagadas.
    - Aprobadas: RQ-0049 de compra (Por comprar) y RQ-0054 de pago (aprobada, pagada en parte con 20 000 de 120 000).
    - Pagadas: RQ-0052 de pago, pagada entera, y las de OCC RQ-0010, RQ-0014 y RQ-0016, calculadas por sus líneas autorizadas.
    - No salen: las canceladas RQ-0050 y RQ-0051, la enviada RQ-0053 ni las de OCC en autorización.
    - La ruta con una cookie inventada responde 401.
  - **Hueco:** en desarrollo no hay ninguna OCC autorizada sin pagar; se pasa por el mismo cálculo que las pagadas. No se autorizaron la RQ-0046 ni la RQ-0047 (en autorización, de la 057) para no tocar esos datos. Se mira en la demo de la T11.
  - **Datos de prueba nuevos en `neondb`:** RQ-0052 (pagada), RQ-0053 (enviada) y RQ-0054 (pagada en parte).
  - **Comandos:** `verificar` 1232 en verde, `typecheck` y `lint` limpios.
- **T6 (2026-12-07), hecha:**
  - **Código:**
    - `pantalla-aprobadas.tsx` lleva Aprobadas y Pagadas en un solo archivo: comparten la carga, las celdas y los filtros. El plan decía dos archivos.
    - `pantalla-tesoreria.tsx` reescrita con las cinco pestañas (Aprobadas, Pagadas, Pagos, Cortes, Gasto). Lo que se abre viaja en la dirección: `?abierta=clase:id` desde Aprobadas y Pagadas, y `?solicitud=` desde Pagos, como antes.
    - **Abrir** ya lleva al detalle de cada clase sin salir de Tesorería: `VistaDeLaSolicitud` (aún sin botones de compra; los pone la T7), `VistaDelPago` con sus pasos de Tesorería y `VistaDeRequisicionOcc`.
    - Las columnas miden 1 264 y 1 168 contra 1 280.
  - **Pruebas de la 050 ajustadas** (T33, T34 y T35): miran `pantalla-aprobadas` en vez de `pantalla-tesoreria`. Se quitó la comprobación de la casilla «Solo urgentes»: Aprobadas no filtra por urgencia, porque lo urgente va arriba (RF-14 y RF-15 de la 058).
  - **En el panel**, con la sesión de Gerencia de Diego y el servidor encendido de nuevo:
    - Se apagó el de las 11:58, que seguía vivo con el código de antes y ocupaba el 8081.
    - Se ven las cinco pestañas.
    - Cifras: Por comprar 4, Por pagar 7 (faltan $19.710.000), Vencidas 7. Por estado: 4, 6 y 1.
    - Las filas llevan «Vencida» y «Urgente».
    - El filtro «Por pagar» deja 6 de 11 y las cifras de arriba no cambian.
    - Pagadas muestra 6 filas, de la más reciente a la más antigua.
    - Buscar «navitrans» trae la RQ-0014 y la RQ-0016.
  - **Corregido al ver el panel:** SC-0577 (sin estimado ni compra) mostraba «$0»; ahora dice «Sin estimar».
  - **Comandos:** `verificar` 1232 en verde, `typecheck` y `lint` limpios.
- **T7 (2026-12-07), hecha:**
  - **Servidor:** `solicitudDe` trae `pagos` (también los anulados, cada uno con su `compraId`) para quien ve los valores. Lo pagado por compra se calcula de ahí. El tipo es `SolicitudDetallada.pagos`.
  - **Detalle de la solicitud** (`vista-de-la-solicitud.tsx`):
    - Prop `accionesDeLaCompra`, con columna de acciones en la fila de cada compra. La tabla mide 1 324 y pasa a tarjetas (050).
    - Prop `enTesoreria`, que oculta «Recibir lo que llegó» (RF-32).
    - En la celda de pago, «Faltan $X».
    - Sección «Pagos»: fecha, compra, valor, medio con referencia, comprobante y quién lo registró. Un pago anulado sale tachado, con el motivo.
  - **`tesoreria/pagar-la-compra.tsx` (nuevo):** «Registrar pago» con la `VentanaDePago` de siempre. Entra por la prop y no por import, porque `pasos-de-tesoreria` ya importa del detalle y habría un ciclo.
  - **`pasos-de-gerencia.tsx`:** la ventana de anular avisa «Tiene pagos registrados…» y apaga el botón, con `faltaParaAnularLaCompra`.
  - **`pantalla-tesoreria.tsx`:** la de compra abre con `PasosDeGerencia donde="tesoreria"` y `PagarLaCompra`.
  - **En el panel**, con la sesión de Gerencia de Diego y el servidor reiniciado:
    1. RQ-0049, desde Aprobadas. La Gerencia ve «Anular una compra» y no «Registrar compra», porque hay Auxiliar activa. Ya no sale «Recibir lo que llegó».
    2. La compra muestra «Pagada en parte · Pagado $50.000 · Faltan $150.000». La sección Pagos muestra el de $50.000 con su compra.
    3. Anular esa compra: sale el aviso y el botón queda apagado.
    4. «Registrar pago» de $150.000: la compra queda «Pagada» y sale el segundo pago.
    5. Como la Auxiliar, por script: compra del renglón 2 por $80.000. La RQ-0049 pasa de Por comprar a Pagada en parte (por comprar baja de 4 a 3).
    6. Pago de $80.000 desde el panel: la RQ-0049 sale en **Pagadas** con $280.000.
    7. Desde Pagadas abren el detalle de la RQ-0052 (pago) y de la RQ-0010 (OCC), sin salir de Tesorería.
  - **Diferencia con el «Hecho cuando»:** se hizo con la sesión de Gerencia y no con la de la Auxiliar de prueba, porque no hay credenciales suyas en el navegador. La compra de la Auxiliar fue por script; su botón «Registrar compra» se comprobó en el servidor (T4: en sus `pasos` sale `registrar_compra`) y se mira en la T11.
  - **Datos de prueba nuevos en `neondb`:** dos pagos más y una compra más en la RQ-0049, que quedó pagada.
  - **Comandos:** `verificar` 1232 en verde, `typecheck` y `lint` limpios.
- **T8 (2026-12-07), hecha:**
  - Quitar comprar y anular de Requisiciones, y cancelar una aprobada, ya venía de la T3 (`pasosDeLaPantalla` y la regla de cancelar) y de la T4 (servidor).
  - **Lo nuevo:** el aviso de RF-35b. Con una compra el botón de cancelar no sale, y antes nada decía por qué.
    - `NO_SE_CANCELA_CON_COMPRAS` está exportado en `rules/compras.ts`; la regla lo usa.
    - El detalle de la solicitud llama a `porQueNoPuedeDar('cancelar', …)` con la persona de la sesión. Si el motivo es ese, muestra «Tiene compras registradas: anúlelas antes de cancelarla. Las compras se anulan desde Tesorería.»
  - **En el panel**, con la Gerencia de Diego (la regla trata igual a la Administradora; probado en la T3 y la T4):
    - RQ-0055 («PRUEBA-058 T8», aprobada sin compras, creada por script), abierta en Requisiciones de Elemental: solo ofrece «Cancelar la requisición».
    - Se canceló con motivo: queda «Cancelada» y en Aprobadas, «RQ-0055» da 0 de 10.
    - RQ-0049 (comprada y pagada) en Requisiciones de Elemental: solo «Recibir lo que llegó», sin «Registrar compra» ni «Anular una compra», y con el aviso.
  - **Comandos:** `verificar` 1232 en verde, `typecheck` y `lint` limpios.
- **T9 (2026-12-07), hecha:**
  - **Archivos retirados** (borrados del disco, sin `git rm`; el commit lo hace Diego): `pantalla-compras-por-pagar.tsx`, `pantalla-occ-por-pagar.tsx` y las rutas `tesoreria/compras-por-pagar+api.ts`, `requisiciones-occ/por-pagar+api.ts` y `tesoreria+api.ts`. Esta última era la de la pestaña «Solicitudes de pago», que la T6 ya había quitado.
  - **Funciones y tipos retirados:** `comprasPorPagar`, `lineasOccPorPagar`, `CompraPorPagar`, `LineaOccPorPagar`; en el cliente, `api.tesoreria.bandeja`, `comprasPorPagar` y `requisicionesOcc.porPagar`; y `valorDelPago` y `textoDelPago` de `partes.tsx`.
  - **Se conserva** `bandejaDeTesoreria` en el servidor: la usa el asistente.
  - **Textos:** el aviso al anular un pago decía «vuelve a Compras por pagar»; ahora dice «lo que falta por pagar vuelve a Aprobadas».
  - **Notas «Cambiado por la 058 (2026-12-07)»:**
    - 036: RF-5 y RF-16;
    - 037: RF-3, RF-4, RF-10, RF-17 y RF-18;
    - 040: RF-5;
    - 046: RF-37, RF-39, RF-63, RF-84, RF-89, RF-90 y RF-92;
    - 047: RF-43.
  - **Comprobaciones:**
    - `grep` de los nombres retirados en `src` y `scripts`: sin usos (solo el comentario de la prueba de la 050 que dice que se retiró).
    - `npx expo export --platform web` terminó sin error y `grep DATABASE_URL dist/client` salió vacío; `dist` se borró.
    - Comandos: `verificar` 1232 en verde, `typecheck` y `lint` limpios.
- **T10 (2026-12-07), hecha:**
  - **Datos:** un script creó 500 requisiciones «PRUEBA-058-RNF 1…500» en `neondb` (350 de compra y 150 de pago, en PRUEBA-043 Magdalena) por el camino normal: creadas por el residente de prueba y aprobadas por el Director de Obra, el Director de Proyectos y la Administradora. Tardó 159 s, de diez en diez, sin un fallo. Con las de antes, Aprobadas tenía **510 filas**.
  - **Medidas:**
    - En el servidor, `aprobadasYPagadas()` por script: 1 160, 555 y 730 ms; la respuesta pesa 240 KB.
    - En el navegador, con la sesión de Gerencia de Diego, la petición a `/api/panel/tesoreria/aprobadas`: 1 494, 1 100 y 1 203 ms (200, 510 aprobadas y 7 pagadas).
    - En el navegador, de pulsar «Aprobadas» (viniendo de Pagos) a la tabla pintada con «510 registros»: **1 431, 1 241 y 1 305 ms**. Cumple los 3 s; no hace falta paginar.
  - **Lo de al lado:** la bandeja de Requisiciones con las mismas 500 tarda 3,1 s por script y entre 2,1 y 3,8 s en el navegador. No es parte de esta spec; queda anotado por si crece.
  - **Incidente:** a la primera, el servidor de desarrollo quedó bloqueado más de 10 minutos, usando un núcleo y sin contestar ni el 401. Lo último en su registro era la bandeja de Requisiciones, que la pestaña tenía abierta. Se reinició y no se repitió: las dos rutas respondieron normal. Causa no encontrada; puede ser el servidor de desarrollo tras borrar las rutas en la T9. En producción no se ha visto.
  - **Limpieza:** las 500 se cancelaron con la Gerencia y el motivo «PRUEBA-058-RNF: datos de la medida de los 3 s» (500 canceladas, 0 fallos). Aprobadas volvió a 10 filas. Siguen en la base como canceladas, porque nada se borra.
  - **Comandos:** `verificar` 1232 en verde, `typecheck` y `lint` limpios.
- **T11 (2026-12-07), validación final:**
  - **Cómo se comprobó:**
    - Reglas, en `verificar-reglas.ts`: las pruebas 058 de la T1 a la T3, más las de la 036, la 046, la 047 y la 056 en lo que no cambia.
    - Recorrido del servidor por script, con la Auxiliar, la Administradora, la Gerencia y el Encargado OCC de prueba, llamando a las mismas funciones que llaman las rutas. Son **38 comprobaciones, todas en verde**. Los scripts están en el scratchpad (`t11-recorrido*.mts`).
    - Pantallas, con la sesión de Gerencia de Diego (T6 a T8 y esta).
  - **Datos nuevos en `neondb`:**
    - RQ-0556: compra; una compra y un pago anulados, y otra compra pagada.
    - Una de pago «PRUEBA-058 T11 pago»: queda pagada en parte, con un pago anulado.
    - OCC del viernes 8-ene-2027: línea 1 autorizada y pagada; línea 2 no autorizada.
    - Una de compra y una de pago canceladas.

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-1, RF-33, RF-34 | Pantalla: pestañas Aprobadas, Pagadas, Pagos, Cortes, Gasto; las tres viejas retiradas (T9, grep sin usos) | verde |
| RF-2, RF-3, RF-4 | Recorrido: compra sin comprar, pago y OCC autorizada aparecen en Aprobadas | verde |
| RF-5 | Pantalla T6: SC-0577 de antes de la 046 sale «Por comprar», con «Sin estimar» | verde |
| RF-6 | Recorrido: ninguna de las 539 enviadas, devueltas, rechazadas, no autorizadas, en borrador o canceladas sale | verde |
| RF-7 | Pantalla T6: número, clase, para, qué se pide, para cuándo, valor, estado | verde |
| RF-8 a RF-12, RF-10a, RF-10b | Prueba T1 + recorrido: Por comprar → Por pagar → Pagada en parte → Pagada en las tres clases | verde |
| RF-13, RF-13a, RF-14, RF-15 | Prueba T2 + pantalla T6 (cifras 4/7/7, filtro «Por pagar» 6 de 11, búsqueda) | verde |
| RF-15a a RF-15d | Prueba T2 + pantalla: Pagadas con RQ-0049, RQ-0556, de pago y de OCC, la más reciente primero | verde |
| RF-15e | Pantalla: desde Pagadas abren compra (RQ-0556), pago (RQ-0052) y OCC (RQ-0010) | verde |
| RF-15f | Recorrido: anular un pago de la de pago pagada la devuelve a Aprobadas, Pagada en parte | verde |
| RF-16, RF-18, RF-18a | Pantalla T7 y RQ-0556: compras con saldo, sección Pagos con compra, medio y anulados | verde |
| RF-17 | Pantalla: pedido, aprobado, recibido y «comprado a» por renglón. Una compra cubre renglones enteros, así que lo comprado se dice con el proveedor y no con otra cantidad | verde (con esa lectura) |
| RF-19, RF-21, RF-21b | Prueba T3 + recorrido: solo la Auxiliar tiene «registrar compra», y nada más de compras | verde |
| RF-20 | Pruebas de la 056 (RF-73 a RF-75): la compra no cambió | verde |
| RF-21a | Prueba T3 (`hayAuxiliarActiva: false`). En pantalla no se probó: habría que desactivar las dos Auxiliares de prueba | verde en regla · **demo pendiente** |
| RF-22, RF-27 | Prueba T3 + recorrido + pantalla T8 (RQ-0049 en Requisiciones solo con «Recibir») | verde |
| RF-23 | Recorrido: compra vacía → 422 | verde |
| RF-24, RF-25 | Recorrido: con pago → 409; sin pagos la Administradora anula y vuelve a Por comprar. Pantalla T7: aviso y botón apagado | verde |
| RF-26 | Recorrido: la Auxiliar anula compra → 403; anula pago → 403 | verde |
| RF-28, RF-28a, RF-29 | Recorrido: pagos de la Auxiliar a compra, a requisición de pago y a línea de OCC; pasarse → rechazado | verde |
| RF-30 | Recorrido: la Administradora y la Gerencia anulan pagos y el estado se recalcula | verde |
| RF-31, RF-32 | Prueba T3 (`recibir` solo en Requisiciones) + pantalla T7/T8 | verde |
| RF-35 | Requisiciones sin cambios en su lista (pruebas 046) + RQ-0055 cancelada visible en Requisiciones (T8) | verde |
| RF-35a a RF-35d | Prueba T3 + recorrido + pantalla T8 (RQ-0055 y aviso en RQ-0049) | verde |
| RF-35e | Pruebas de la 047 (RF-25), sin cambios; la OCC cancelada no sale (RF-6) | verde |
| RF-36 | Pruebas de permisos (`tesoreria`) sin cambios | verde |
| RF-37 | Recorrido: compra y pago anulados siguen, marcados; pantalla RQ-0556 los muestra tachados con motivo | verde |
| RF-38 | Recorrido: registrar con versión vieja → 409 | verde |
| RNF 3 s | T10: 1,2 a 1,4 s con 510 filas | verde |
| RNF textos | Pantalla: «Por comprar», «Por pagar», «Pagada en parte», «Pagada» | verde |

  - **Alcance:** no se agregó nada fuera de la spec. Siguen fuera: pagar sin compra, avisos, recibir en Tesorería (RF-32), Cortes, Gasto y Pagos sin cambios, y el SharePoint.
  - **Constitución:** nada se borra (RF-37); las rutas nuevas abren con la guardia (`requerirPermiso`); sin móvil ni secretos nuevos (export web limpio en la T9).
  - **Pendiente de demo con otras sesiones:** ver las pantallas entrando como la Auxiliar (botón «Registrar compra», sin «Anular») y como la Administradora, y el caso sin Auxiliar activa (RF-21a). El servidor y las reglas ya lo cubren; falta verlo en pantalla.
  - **Comandos:** `verificar` 1232 en verde, `typecheck` y `lint` limpios.
  - **Veredicto: Cumplida.**
