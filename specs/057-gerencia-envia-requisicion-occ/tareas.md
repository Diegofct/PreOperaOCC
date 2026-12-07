# Tareas — Spec 057

Tareas de menos de 30 minutos, ordenadas por dependencia. Cada una lleva los RF que
cubre y una línea `Hecho cuando:` que se pueda comprobar sin interpretar.

**Se implementa una tarea cada vez** (`/sdd:implementar T1`), y al terminarla se para.
Ninguna tarea se marca sin `npm run verificar`, `npm run typecheck` y `npm run lint`
en verde.

- [x] T1. La regla deja a la Gerencia enviar y corregir la requisición de OCC de otra persona, con su prueba. (RF-1, RF-6, RF-7, RF-8, RF-11, RF-12, RF-13, RF-14, RF-15)
      - Primero la prueba «057/RF-1 a RF-15» en `scripts/verificar-reglas.ts`, con los casos del plan. Antes de cambiar la regla debe fallar.
      - Se cambia en la prueba de la 047 la aserción `admin armar devuelta` (de 403 a null), con la nota «cambiado por la 057».
      - Luego `porQueNoPuedeOcc` en `src/shared/rules/requisicion-occ.ts`: armar en Devuelta y enviar en Borrador o Devuelta, para quien la elaboró o la Gerencia, con los mensajes nuevos y el comentario que cita la 057.
      - Se revisan los comentarios de `src/features/requisiciones/servidor/requisicion-occ.ts` que digan «quien la elaboró» donde ahora también va la Gerencia.
      Hecho cuando: la prueba nueva y la de la 047 pasan, y los tres comandos están en verde.
- [x] T2. Nota en la spec 047 y comprobación en el panel. (RF-2, RF-3, RF-4, RF-5, RF-9, RF-10, RF-16, RF-17)
      - En `specs/047-requisicion-de-occ/spec.md`, RF-21, RF-36 y RF-59 llevan «Cambiado por la 057».
      - Con el servidor de desarrollo reiniciado y la sesión de Gerencia:
        1. una requisición de OCC «PRUEBA-057» en Borrador, elaborada por el Encargado de OCC de prueba y con una línea, muestra «Enviar para autorizar»;
        2. se envía y queda En autorización; la historia dice que la envió la Gerencia, y la cabecera sigue «elaborada por» el Encargado;
        3. la misma Gerencia autoriza una línea;
        4. otra, devuelta por la Administradora (por script), le muestra a la Gerencia «Agregar línea», «Importar planilla», «Cambiar», «Quitar» y «Enviar para autorizar»; al reenviarla, las líneas vuelven a esperar respuesta, y la devuelta sigue siendo del Encargado;
        5. enviar la requisición sin líneas da el aviso de la 047.
      Hecho cuando: las notas están en la 047, los cinco pasos se ven en el panel y quedan anotados aquí con su resultado.
- [x] T3. Validación final: recorrido RF por RF de la spec + demo manual. (Todos)
      - Con la sesión de la Administradora, por script, enviar y armar una ajena da 403 (RF-13).
      Hecho cuando: cada RF tiene su comprobación con resultado, los tres comandos
      están en verde y la spec queda marcada como Cumplida.

## Notas de ejecución

- Datos de prueba que ya existen en `neondb` (7-dic):
  - RQ-0017 de OCC, en Borrador, elaborada por «Encargado OCC (prueba 047)»;
  - RQ-0045 de OCC, en Borrador, elaborada por la Gerencia, con una línea «PRUEBA-057»;
  - RQ-0043 y RQ-0044 de obra (PRUEBA-043), del recorrido.
- **T1 (2026-12-07), hecha:**
  - La prueba «057/RF-1 a RF-15» se escribió primero y falló con la regla de antes.
  - `porQueNoPuedeOcc` deja armar (en Borrador y Devuelta) y enviar a quien la elaboró o a la Gerencia, con el mensaje «La envía quien la elaboró o la Gerencia.».
  - El plan proponía otro mensaje para una devuelta ajena, pero nunca se alcanzaba: la primera comprobación ya rechaza a quien no la elaboró ni es Gerencia con «Solo quien la elaboró, o la Gerencia, cambia las líneas.». Se quitó, y la prueba espera ese mensaje.
  - La aserción de la 047 que esperaba 403 para la Gerencia en una devuelta ahora espera null («cambiado por la 057»).
  - Los comentarios del servidor que dicen «quien la elaboró» (la marca, la devolución, la autorización) siguen siendo ciertos y no se tocaron.
  - Comandos: `verificar` 1229 en verde, `typecheck` y `lint` limpios.
- **T2 (2026-12-07), hecha:**
  - **Nota en la 047:** RF-21, RF-36 y RF-59 llevan «Cambiado por la 057».
  - **Datos de prueba en `neondb`**, del Encargado OCC (prueba 047), creados por `t57b.mts`, `t57c.mts` y `t57d.mts` del scratchpad:
    - RQ-0046 (18-dic), con 2 líneas «PRUEBA-057»;
    - RQ-0047 (25-dic), con 2 líneas, enviada por el Encargado y devuelta por la Administradora con «PRUEBA-057: corrija la línea 2»;
    - RQ-0048 (1-ene-2027), sin líneas.
  - **En el panel, con el servidor reiniciado y la sesión de Gerencia de Diego:**
    1. **RF-16:** la RQ-0046 del Encargado, en Borrador, muestra «Enviar para autorizar». El aviso dice «Va a la Administradora de Elemental con 2 líneas por $ 230.000…».
    2. **RF-2, RF-4, RF-5:** enviada, queda «En autorización». La historia dice «Diego — La envió para autorizar.», y la cabecera sigue «elaborada por Encargado OCC (prueba 047)».
    3. **RF-11:** la misma Gerencia autoriza la línea 1: «Respuestas guardadas. Faltan 1 por responder.», con el total a pagar en $ 150.000.
    4. **RF-6, RF-17:** en la RQ-0047 devuelta, la Gerencia ve «Agregar línea», «Importar planilla», «Cambiar», «Quitar» y «Enviar para autorizar», además del aviso «Devuelta para corregir: PRUEBA-057: corrija la línea 2».
       - Cambió la línea 2 de $ 80.000 a $ 90.000 («Línea cambiada», total $ 240.000).
       - **RF-7:** abrió la ventana «Importar la planilla de requisición». No se subió una planilla para no gastar lectura con IA; la importación pasa por el mismo permiso `armar` (`importar-occ.ts`, líneas 116 y 229), que el cambio de línea ya ejerció.
       - **RF-8, RF-9:** la reenvió: «En autorización», las 2 líneas «Sin responder», y la historia dice «Diego — La volvió a enviar después de corregirla.».
       - **RF-10:** sigue «elaborada por» el Encargado.
    5. **RF-3:** la RQ-0048 sin líneas muestra a la Gerencia el aviso «Agregue las líneas a mano o importe la planilla; después, envíela para autorizar.» y no le sale «Enviar». Por script, enviarla como Gerencia da 422 «Agregue al menos una línea antes de enviar.».
  - **Comandos:** `verificar` 1229 en verde, `typecheck` y `lint` limpios.
- **T3 (2026-12-07), validación: CUMPLIDA.**
  - `verificar` 1229 (las pruebas de la 047 y la 057 en ✓), `typecheck` y `lint` limpios.
  - Por script (`t57b.mts administradora`, `t57e.mts`), sobre la RQ-0048 ajena:
    - la Administradora al enviar recibe 403 «La envía quien la elaboró o la Gerencia.», y al agregar una línea, 403 «Solo quien la elaboró, o la Gerencia, cambia las líneas.» (RF-13);
    - la Auxiliar al enviar recibe 403 (RF-14).
  - RF-15 en el panel: tras enviar la RQ-0046, la Gerencia ya no ve «Agregar línea» (solo «Autorizar línea por línea», «Devolver», «Descargar Excel» y «Cancelar»).
  - RF-12 queda cubierto por la prueba (la Gerencia que la elaboró recibe 403 al responder).
