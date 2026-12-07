# Plan técnico — Spec 057

> Lee antes `docs/constitucion.md` y el `spec.md` de esta carpeta.
> Aquí va el CÓMO. Si algo de esto cambia el comportamiento acordado, no se resuelve
> en el plan: se vuelve a la spec.

## Módulos y archivos

Todo el permiso de la requisición de OCC sale de una sola regla, `porQueNoPuedeOcc`. El servidor la usa para rechazar (`porQue`, `antesDeEscribir`) y para armar `puede` del detalle (`ACCIONES` en `requisicion-occ.ts`). La pantalla solo pinta lo que dice `puede.armar` y `puede.enviar`. Por eso el cambio es de una regla y sus pruebas, y nada más.

| Archivo | Qué cambia | RF |
| --- | --- | --- |
| `src/shared/rules/requisicion-occ.ts` | En `porQueNoPuedeOcc`: **armar** en Devuelta lo puede también la Gerencia (`rol === 'admin'`), no solo quien la elaboró; **enviar** en Borrador o Devuelta lo puede quien la elaboró o la Gerencia. Mensajes nuevos para los demás («La envía quien la elaboró o la Gerencia.», «Una devuelta la corrige quien la elaboró o la Gerencia.»). El comentario de cabecera de la función cita la 057. | RF-1, RF-6, RF-7, RF-8, RF-13, RF-14, RF-15 |
| `scripts/verificar-reglas.ts` | Se cambia la aserción de la 047 que esperaba 403 para la Gerencia armando una devuelta, y se añade la prueba de la 057 (abajo). | todos los de regla |
| `src/features/requisiciones/servidor/requisicion-occ.ts` | **Sin cambios de lógica.** `darPasoOcc` ya valida las líneas al enviar con `faltasParaEnviarOcc` (RF-3), pasa a En autorización (RF-2), limpia las respuestas al reenviar (RF-9) y escribe el evento `enviada` con `por: sesion.id` (RF-4). `elaboradaPor` no se toca (RF-5), y devolver no cambia a quién (RF-10). Solo se revisan los comentarios que digan «quien la elaboró» donde ahora también va la Gerencia. | RF-2 a RF-5, RF-9, RF-10 |
| `src/features/requisiciones/occ/vista-requisicion-occ.tsx` | **Sin cambios de lógica.** El botón «Enviar para autorizar» sale con `puede.enviar && enviable` (RF-16), y las acciones de las líneas e importar salen con `puede.armar` (RF-17). La marca «Devuelta: corrígela» la pone el servidor (`marcasDe`) solo a quien la elaboró, y **se queda así**: la devuelta sigue siendo de esa persona (RF-10), y la spec no pide marcarla para la Gerencia. | RF-16, RF-17 |
| `specs/047-requisicion-de-occ/spec.md` | Nota en RF-21, RF-36 y RF-59: «Cambiado por la 057». | — |

Responder no cambia: RF-11 ya se cumple hoy, porque `responder` solo excluye a quien la elaboró (RF-12 = 047, RF-32).

## Modelo de datos

Sin cambios de esquema. Quién envió ya queda en `requisicion_occ_eventos.por`.

## Algoritmo / reglas

En `porQueNoPuedeOcc(rol, yo, accion, req)`, con `laElaboro = req.elaboradaPor === yo` y `esGerencia = rol === 'admin'`:

1. **armar** (RF-6, RF-7, RF-15):
   - quien no puede crear requisiciones de OCC, o no la elaboró y no es Gerencia → 403 (como hoy);
   - Borrador → se puede (como hoy);
   - Devuelta → se puede si la elaboró **o es Gerencia** (antes solo si la elaboró);
   - cualquier otro estado → 409 (como hoy).
2. **enviar** (RF-1, RF-8, RF-13, RF-14):
   - no la elaboró y no es Gerencia → 403, «La envía quien la elaboró o la Gerencia.»;
   - Borrador o Devuelta → se puede;
   - cualquier otro estado → 409.

La Administradora no pasa por `esGerencia`, así que sigue con 403 en armar y en enviar una ajena (RF-13).

## Decisiones técnicas

- **Preguntar por el rol `admin` dentro de la regla**, como ya hacen `armar` en Borrador y `cancelaCualquiera` → se descartó crear una acción de permiso nueva en `permisos.ts` («enviar ajenas»). La tabla de permisos es por módulo y no distingue «propia» de «ajena»; una fila nueva solo para esto quedaría desconectada de las demás reglas de OCC, que ya miran el rol aquí.
- **No tocar el servidor ni la pantalla**: ya obedecen a `puede` → se descartó añadir una comprobación aparte para la Gerencia en `darPasoOcc` o en la vista. Sería la misma decisión escrita en dos sitios (constitución, principio 3).
- **El evento `enviada` existente cumple RF-4**, porque guarda `por` → se descartó añadir un evento «enviada en nombre de». La historia ya muestra quién y cuándo, y «elaborada por» sigue en la cabecera.

## Impacto en la sincronización

Sin impacto en la sincronización: la requisición de OCC es solo del panel.

## Contrato de API

Sin rutas nuevas. Las que ya existen cambian solo en quién pasa:
- `POST /api/panel/requisiciones-occ/[id]/paso` con `accion: 'enviar'`: la Gerencia recibe 200 en una ajena en Borrador o Devuelta. La Administradora y los demás siguen recibiendo 403, y quien llega en otro estado, 409.
- Agregar, cambiar o quitar líneas e importar la planilla: la Gerencia recibe 200 también en una devuelta ajena.
- Guardia `requerirSesion` y alcance `veRequisicionesOcc`, sin cambios.

## Estrategia de verificación

- **`scripts/verificar-reglas.ts`**, prueba «057/RF-1 a RF-15: la Gerencia envía y corrige la requisición de OCC de otra persona»:
  - Gerencia, ajena: `enviar` en Borrador da null (RF-1) y en Devuelta da null (RF-8); en En autorización y en Autorizada da 409 (RF-15).
  - Gerencia, ajena: `armar` en Devuelta da null (RF-6, RF-7), y en En autorización da 409 (RF-15).
  - Gerencia que la envió pero no la elaboró: `responder` da null (RF-11). Gerencia que la elaboró: 403 (RF-12).
  - Administradora, ajena: `enviar` y `armar` en Borrador y en Devuelta dan 403 (RF-13).
  - Auxiliar, ajena: `enviar` da 403 (RF-14). Otro Encargado de OCC que no la elaboró: `enviar` da 403 (RF-14).
  - Encargado de OCC, propia: sigue igual (`enviar` en Borrador y en Devuelta da null).
  - En la prueba de la 047 se cambia `admin armar devuelta` de 403 a null, con la nota «cambiado por la 057».
- **Demo manual**, los 4 pasos de los criterios de finalización de la spec:
  - con la sesión de Gerencia de Diego, sobre la RQ-0017 de prueba o una nueva «PRUEBA-057» del Encargado de OCC de prueba;
  - para devolverla y para comprobar el 403 de la Administradora, por script con la sesión armada desde la base, como en la 056;
  - la RQ-0045 de Gerencia («PRUEBA-057») sirve para ver que, al elaborarla ella, no puede autorizarla (RF-12).
- **Comprobaciones extra:** no se lee ningún secreto ni se añaden rutas del operador.

## Riesgos

- **Que la Gerencia corrija una devuelta mientras el Encargado también la corrige.** Lo detiene la versión de la requisición (409 «cambió mientras la tenía abierta», 047 RF-75). Se ve en la demo con dos pestañas si hace falta.
- **Que algún otro sitio decida «solo quien la elaboró» por su cuenta**, por ejemplo el importador con IA. Se detecta con `grep "elaboradaPor"` en `src/features/requisiciones` antes de cerrar. Si aparece, se cambia para que use `porQue`.
- **Revertir**: es un cambio de una función pura. Se revierte el commit y la prueba vuelve a la de la 047.
