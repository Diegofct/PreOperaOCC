# Spec 056 — Importar la requisición de una obra desde su Excel

> Estado: **Cumplida el 2026-12-07** (validación T22, 83/83 RF en verde tras la T24) · **Aprobada por Diego el 2026-12-04** (entrevista D1–D12) · **Clarificada el 2026-12-04** (D13–D16 y segunda pasada) · Fecha: 2026-12-04 · **Modifica la 046:** cada renglón de una requisición de compra nueva lleva su proveedor o la marca «por cotizar», y la cabecera deja de llevar proveedor sugerido (046, RF-13 y D14). **Usa la 048:** imputación y valor estimado por renglón. Toma la mecánica de importar con IA de la **047** (RF-59 a RF-70), que hoy solo tiene OCC, y no la cambia.

## Contexto y objetivo

En las obras, quien pide arma la requisición en Excel, con la misma planilla de requisición de pagos de OCC: una fila por cosa que se pide, con su beneficiario, concepto, especificaciones, proveedor, el código del ítem al que se imputa y el valor. Después la vuelve a teclear en Kontrola, renglón por renglón, con su fecha y su para qué. OCC ya se ahorra ese doble trabajo: sube su planilla, la IA la lee y la propone para revisar (spec 047). Esta spec trae lo mismo a las obras, con dos cosas que la obra necesita y OCC no:

- cada renglón dice **para cuándo y para qué** se necesita;
- cada renglón dice si ya tiene **proveedor** o si hay que **cotizarlo**.

Lo segundo vale también para las requisiciones de compra tecleadas a mano, para que la Administradora vea en todas lo mismo. Lo importado es una requisición de compra como cualquier otra: la aprueba la misma cadena de la 046 y se imputa a la planificación como manda la 048. Nada de lo que trae el Excel se da por autorizado.

## Usuarios / actores

- **Residente, Almacenista, Director de Obra y Director de Proyectos** (panel web): quien puede crear una requisición en la obra (046, RF-8) sube la planilla, revisa lo que propone la IA, completa lo que falte y la envía. Al crear a mano, dice por renglón el proveedor o «por cotizar».
- **Cadena de aprobación de la 046**: Residente → Director de Obra → Director de Proyectos → Administradora de Elemental. Aprueban lo importado igual que lo tecleado, y ven qué renglones están por cotizar.
- **Administradora de Elemental y Gerencia** (panel web): cotizan los renglones por cotizar y registran la compra con su proveedor y su valor real, como hoy.

## Historias de usuario

- H1: Como quien pide en una obra quiero subir la planilla de requisición que ya llené en Excel, para no teclear de nuevo cada fila en Kontrola.
- H2: Como quien pide quiero que la vista previa me pida, en cada renglón, lo que la planilla no trae (para cuándo, para qué, la imputación), para que la requisición salga completa.
- H3: Como quien pide quiero decir en cada renglón quién es el proveedor o que está «por cotizar», para que quien compra sepa qué cotizar.
- H4: Como Administradora quiero ver qué renglones están por cotizar, para cotizarlos antes de registrar la compra.

## Requisitos funcionales (criterios de aceptación en EARS)

### Subir la planilla (H1)

- RF-1: EL SISTEMA deja importar una planilla de requisición en el módulo Requisiciones de una obra a quien puede crear una requisición en esa obra (046, RF-8).
- RF-2: EL SISTEMA no ofrece importar planillas en GeoLab ni en Elemental.
- RF-3: EL SISTEMA acepta para importar el archivo Excel de requisición de pagos con el formato de OCC (047, D9).
- RF-4: SI el archivo subido no es un Excel, ENTONCES EL SISTEMA no lo lee y dice qué archivo se espera.
- RF-48: SI la planilla tiene más de 100 filas con datos, ENTONCES EL SISTEMA no la lee y dice que el máximo es 100 filas.
- RF-5: EL SISTEMA crea con cada planilla importada **una sola** requisición **de compra**, con un renglón por cada fila que quede en la vista previa al confirmar.
- RF-6: SI la IA no está disponible al subir la planilla, ENTONCES EL SISTEMA lo dice y deja crear la requisición a mano.
- RF-49: SI la lectura falla después de subir la planilla, ENTONCES EL SISTEMA lo dice en la vista previa.
- RF-50: CUANDO una lectura falla, EL SISTEMA deja volver a subir el archivo o crear la requisición a mano.
- RF-7: EL SISTEMA guarda el archivo importado con la requisición, para consultarlo después.

### Lo que lee la IA (H1)

- RF-51: EL SISTEMA lee solo la hoja de la requisición de la planilla.
- RF-52: EL SISTEMA no toma como renglones las filas de las listas de ítems para imputar que trae la planilla en otras hojas.
- RF-8: EL SISTEMA no toma como renglones las filas vacías, la fila de títulos ni la del total de la planilla (047, RF-64).
- RF-9: EL SISTEMA propone como qué se necesita de cada renglón el concepto de la fila seguido de sus especificaciones.
- RF-10: CUANDO el concepto o las especificaciones de una fila dicen una cantidad, EL SISTEMA la propone en el renglón.
- RF-53: CUANDO el concepto o las especificaciones de una fila dicen una unidad, EL SISTEMA la propone en el renglón.
- RF-11: SI una fila no dice cantidad, ENTONCES EL SISTEMA propone cantidad 1 y la marca para revisarla.
- RF-54: SI una fila no dice unidad, ENTONCES EL SISTEMA propone la unidad «global» y la marca para revisarla.
- RF-12: EL SISTEMA propone el valor de la fila como valor estimado del renglón (048, RF-11).
- RF-13: SI el valor de una fila trae centavos, ENTONCES EL SISTEMA lo redondea al peso y lo marca (047, D11).
- RF-55: SI el valor de una fila trae texto junto a la cifra («$350.000 aprox.»), ENTONCES EL SISTEMA propone la cifra y la marca para revisarla.
- RF-56: SI el valor de una fila es negativo, ENTONCES EL SISTEMA deja el valor estimado vacío y lo marca para completarlo.
- RF-14: CUANDO una fila trae un proveedor, EL SISTEMA lo propone como proveedor del renglón.
- RF-15: SI una fila no trae proveedor, ENTONCES EL SISTEMA propone el renglón como «por cotizar».
- RF-16: SI el beneficiario de una fila es distinto de su proveedor, comparados sin mayúsculas, tildes ni espacios de más, ENTONCES EL SISTEMA lo propone en la nota del renglón.
- RF-17: CUANDO el código de costo directo o de costo indirecto de una fila coincide con una sola de las opciones para imputar de la obra (048, RF-6), EL SISTEMA propone el renglón imputado a ella.
- RF-18: SI el código de una fila no coincide con ninguna de las opciones para imputar de la obra, ENTONCES EL SISTEMA deja la imputación del renglón vacía y muestra el código que traía.
- RF-57: SI el código de una fila coincide con más de una opción para imputar de la obra, ENTONCES EL SISTEMA deja la imputación vacía y muestra las opciones que coinciden.
- RF-58: SI una fila trae código de costo directo y de costo indirecto, y son distintos, ENTONCES EL SISTEMA deja la imputación vacía y muestra los dos códigos.
- RF-19: CUANDO la obra lleva Almacén y la IA identifica lo pedido en una fila como un material de su catálogo, EL SISTEMA propone ese material en el renglón, marcado como propuesto por la IA.
- RF-20: SI la IA no identifica lo pedido con un material del catálogo, ENTONCES EL SISTEMA deja el renglón como texto libre.
- RF-59: CUANDO las especificaciones de una fila dicen para qué es lo pedido («Para Volqueta TAY 076»), EL SISTEMA lo propone como para qué del renglón, marcado como propuesto por la IA.
- RF-60: EL SISTEMA marca en la vista previa las filas que la IA lee como un pago o un servicio a una persona, y no como una compra (D13).
- RF-61: CUANDO una fila es de caja menor, EL SISTEMA la propone quitada, con el motivo «la caja menor no es una compra» a la vista (D13).
- RF-21: EL SISTEMA no toma de la planilla las respuestas «Autorizado» o «NO Autorizado» ni su fecha de solicitud: todo renglón importado es un pedido nuevo (D6).
- RF-22: EL SISTEMA propone en cada renglón solo datos que salen de la fila citada; lo que la IA no puede leer de la fila lo deja vacío y marcado para completarlo (047, RF-63).
- RF-23: SI la lectura de la IA queda cortada antes de terminar la planilla, ENTONCES EL SISTEMA no propone una parte de los renglones y dice que el archivo no se leyó entero (047, RF-66).
- RF-24: SI la planilla no trae ninguna fila que la IA reconozca, ENTONCES EL SISTEMA lo dice y no crea la requisición (047, RF-67).

### Revisar y completar antes de enviar (H2, H3)

- RF-25: EL SISTEMA muestra lo que la IA leyó como renglones propuestos, para revisarlos y corregirlos antes de crear la requisición (047, RF-61).
- RF-26: EL SISTEMA muestra junto a cada renglón propuesto la fila de la planilla de donde salió.
- RF-27: EL SISTEMA pide en cada renglón propuesto la fecha en que se necesita.
- RF-28: EL SISTEMA pide en cada renglón propuesto para qué se necesita, salvo que ya lo tenga propuesto (RF-59).
- RF-62: CUANDO un renglón propuesto se imputa a «Fuera de lo planeado», EL SISTEMA pide en ese renglón la explicación escrita (048, RF-4).
- RF-29: EL SISTEMA deja marcar o desmarcar cada renglón propuesto como «por cotizar».
- RF-31: EL SISTEMA deja quitar un renglón propuesto antes de crear la requisición.
- RF-63: EL SISTEMA deja volver a incluir un renglón propuesto quitado, también el de caja menor (RF-61).
- RF-32: EL SISTEMA deja escoger para la requisición importada la urgencia y la nota general de la cabecera (046, RF-9).
- RF-33: EL SISTEMA no crea la requisición sin que quien importa la confirme (047, RF-62).
- RF-34: CUANDO quien importa confirma, EL SISTEMA valida cada renglón con las mismas reglas que una requisición creada a mano (046, RF-11, RF-12 y RF-15; 048, RF-2 a RF-5 y RF-12; esta spec, RF-30).
- RF-35: SI algún renglón no pasa esas validaciones, ENTONCES EL SISTEMA no crea la requisición y dice en la vista previa qué renglón y qué le falta.
- RF-64: SI al confirmar la imputación propuesta de un renglón ya no está en las planificaciones vigentes de la obra, ENTONCES EL SISTEMA no crea la requisición y dice qué renglón la perdió (048, RF-55).
- RF-65: SI al confirmar el material propuesto de un renglón ya no está en el catálogo del almacén de la obra, ENTONCES EL SISTEMA no crea la requisición y dice qué renglón lo perdió.
- RF-66: SI al confirmar quien importa ya no puede crear requisiciones en la obra, ENTONCES EL SISTEMA no crea la requisición y lo dice.
- RF-67: EL SISTEMA crea como máximo una requisición por cada lectura, aunque se confirme dos veces.
- RF-36: SI quien importa descarta la vista previa, ENTONCES EL SISTEMA no crea ninguna requisición y conserva el archivo subido (047, RF-68).
- RF-46: CUANDO se sube un archivo idéntico a otro ya importado en la misma obra, EL SISTEMA avisa en la vista previa la fecha en que se importó, antes de confirmar (D11).
- RF-68: CUANDO se sube un archivo idéntico a otro ya importado en la misma obra, EL SISTEMA avisa en la vista previa el número RQ con que quedó, antes de confirmar (D11).
- RF-47: SI una lectura lleva 24 horas sin confirmarse ni descartarse, ENTONCES EL SISTEMA la da por vencida (D12).
- RF-69: CUANDO quien importa vuelve a una lectura vencida, EL SISTEMA le pide subir el archivo de nuevo.
- RF-70: EL SISTEMA conserva el archivo de una lectura vencida.

### Después de crearla (H3, H4)

- RF-37: CUANDO se crea la requisición importada, EL SISTEMA le da su número RQ y la envía por la cadena de la 046, como una creada a mano.
- RF-38: EL SISTEMA muestra en la requisición qué renglones están «por cotizar».
- RF-71: EL SISTEMA muestra en la bandeja de la Administradora cuántos renglones por cotizar tiene cada requisición.
- RF-72: EL SISTEMA muestra en la lista de requisiciones de la obra cuántos renglones por cotizar tiene cada requisición.
- RF-39: EL SISTEMA deja aprobar en cualquier paso de la cadena una requisición con renglones «por cotizar» (D3).
- ~~RF-40: CUANDO se registra la compra de un renglón «por cotizar», EL SISTEMA guarda el proveedor y el valor real de esa compra como los de cualquier compra (048, RF-21).~~ **Sustituido por RF-73 a RF-75 (D16).**
- RF-73: EL SISTEMA registra la compra de una requisición con renglones «por cotizar» como cualquier otra: por requisición, cubriendo uno o varios renglones (046; 048, RF-47 a RF-49) (D16).
- RF-74: CUANDO se registra una compra, EL SISTEMA toma su proveedor como el proveedor de los renglones que cubre (D16).
- RF-75: CUANDO un renglón «por cotizar» queda cubierto por una compra registrada, EL SISTEMA deja de mostrarlo como por cotizar y conserva en su historia que lo estuvo (D16).
- RF-76: SI se anula la compra que cubría un renglón que estuvo «por cotizar», ENTONCES EL SISTEMA lo vuelve a mostrar como por cotizar.
- RF-41: EL SISTEMA muestra en la requisición que fue importada, con el nombre del archivo de donde salió.
- RF-77: EL SISTEMA deja abrir y descargar el archivo importado a quien ve la requisición, salvo al Almacenista (D15).

### Proveedor por renglón, también a mano (H3)

- RF-42: EL SISTEMA guarda en cada renglón de una requisición de compra nueva de obra su proveedor o la marca «por cotizar» (modifica 046, D14) (D14).
- RF-30: SI un renglón de una requisición de compra nueva de obra no tiene proveedor ni está «por cotizar», ENTONCES EL SISTEMA no la guarda y dice qué renglón falta (D14).
- RF-78: EL SISTEMA pide el proveedor o la marca «por cotizar» en cada renglón al crear o corregir a mano una requisición de compra de obra (D14).
- RF-79: EL SISTEMA no pide proveedor sugerido en la cabecera de una requisición de compra nueva de obra (modifica 046, RF-13) (D14).
- RF-80: EL SISTEMA muestra las requisiciones de compra anteriores a esta spec con el proveedor sugerido de su cabecera, y sus renglones sin proveedor ni marca (D14).
- RF-81: CUANDO quien la pidió corrige una requisición devuelta, EL SISTEMA propone en cada renglón el proveedor o la marca «por cotizar» que tenía el renglón que reemplaza (como 048, RF-10).

### Reglas transversales

- RF-43: EL SISTEMA aprueba, recorta y cancela un renglón importado como uno tecleado (046).
- RF-82: EL SISTEMA compra y recibe un renglón importado como uno tecleado (046, 048).
- RF-44: MIENTRAS quien importa es el Almacenista, EL SISTEMA no le muestra en la vista previa los valores que trae la planilla (046, RF-52).
- RF-45: CUANDO el Almacenista confirma una planilla que trae valores, EL SISTEMA los guarda como valor estimado de cada renglón sin mostrárselos (D10).
- RF-83: EL SISTEMA no deja al Almacenista abrir ni descargar el archivo importado de ninguna requisición, ni del que subió él (D15).

## Superficies afectadas

- [ ] **Móvil** — Sin cambios: la requisición no se lleva desde el celular.
- [x] **Panel web**:
  - Requisiciones de una obra: importar planilla y vista previa.
  - El formulario de la requisición de compra de obra, a mano y al corregir: proveedor o «por cotizar» por renglón, sin proveedor sugerido en la cabecera.
  - La requisición, la lista de la obra y la bandeja de la Administradora: por cotizar.
  - Registrar la compra: el proveedor pasa a los renglones.
- [x] **API** — Del panel:
  - subir la planilla, ver la lectura, confirmar y descartar;
  - abrir el archivo importado, con la restricción del Almacenista;
  - crear, corregir y leer requisiciones de compra con proveedor o «por cotizar» por renglón;
  - registrar y anular compras: el proveedor pasa a los renglones, y lo por cotizar se oculta o se vuelve a mostrar.
- [ ] **Sincronización** — Sin cambios.
- [x] **Datos** — Del servidor: el proveedor o la marca «por cotizar» del renglón de compra, con su historia, y las importaciones de planilla de obra con su archivo.
- [x] **Reglas** — Armar la propuesta desde la lectura (filas y hojas descartadas, cantidad y unidad por defecto, redondeo y valores raros, «por cotizar» por falta de proveedor, beneficiario distinto, imputación por código único, caja menor quitada) y exigir proveedor o «por cotizar» por renglón. Lleva casos en `verificar-reglas.ts`.

## Requisitos no funcionales

- Una planilla de hasta 100 filas se lee y queda en vista previa en menos de 2 minutos. Mientras tanto, quien importa puede irse a otra pantalla y volver a encontrarla.
- El archivo aceptado es el mismo que en OCC: Excel de hasta 20 MB.
- Todo en español, con los colores del panel.

## Casos límite

- **Sin señal**: no aplica. Importar es del panel web, que necesita red; el celular no cambia.
- **Evidencia firmada**: no aplica a preoperacionales ni bitácoras. Una requisición ya enviada no cambia por importar: cada importación crea una requisición nueva. Las requisiciones anteriores no se reescriben (RF-80).
- **Primer arranque**:
  - Una obra sin planificación aprobada importa sin imputar, con el aviso «Sin planificación aprobada» (048, RF-8).
  - Una obra sin Almacén importa todos los renglones como texto libre.

Los del caso concreto:

- **La misma planilla dos veces**: si el archivo es idéntico, se avisa antes de confirmar (RF-46, RF-68). Si quien importa confirma igual, se crea otra requisición. Una planilla corregida, que ya no es idéntica, no se avisa.
- **Confirmar dos veces la misma lectura** (doble clic, dos pestañas): una sola requisición (RF-67).
- **Planilla con filas de varios días o ya autorizadas en otra parte**: entran como pedidos nuevos (RF-21).
- **Filas que son pagos o servicios** («Hotel», «Lavado de equipos»): entran como compra con la marca de RF-60, y quien importa decide si las quita. La caja menor viene quitada (RF-61).
- **Una fila con valor 0, sin valor o negativo**: el valor queda vacío y marcado (RF-22, RF-56). No se puede enviar sin valor estimado, salvo si la envía el Almacenista (048, RF-12 y RF-13).
- **Fecha en que se necesita ya pasada**: la vista previa la marca y no deja crear hasta cambiarla (046, RF-12).
- **Cambios mientras la lectura espera confirmación** (planificación, catálogo, permisos): se revisa todo al confirmar (RF-64 a RF-66).
- **Dos personas importan a la vez en la misma obra**: cada una crea su propia requisición.
- **La vista previa se deja abierta**: vence a las 24 horas y el archivo se conserva (RF-47, RF-70).

## Fuera de alcance

- Importar en GeoLab, en Elemental o en OCC. OCC ya tiene su importación (047), que no cambia.
- Importar como requisición de pago, o separar una planilla en compras y pagos.
- Otros formatos: PDF, fotos, CSV o una planilla distinta de la de OCC.
- Planillas de más de 100 filas.
- Agregar renglones importados a una requisición que ya existe.
- Un paso nuevo de cotización antes de aprobar: lo «por cotizar» se cotiza al registrar la compra.
- Registrar la compra por renglón: se sigue registrando por requisición (D16).
- Proveedor por renglón en las requisiciones de GeoLab o en las de pago.
- Un maestro de proveedores o de beneficiarios (como en la 046).
- Adjuntar el RUT y la cuenta bancaria por renglón: siguen en la compra, como hoy.
- Que la IA corrija, sugiera o compare precios.
- Cambiar el camino de aprobación de la 046 o la imputación de la 048.

## Criterios de finalización

- Cada RF tiene cómo comprobarse:
  - un caso en `scripts/verificar-reglas.ts` para las reglas de armar la propuesta (RF-8, RF-11, RF-13, RF-15 a RF-18, RF-21, RF-22, RF-51, RF-52, RF-54 a RF-58 y RF-61) y para proveedor o «por cotizar» por renglón (RF-30);
  - o un paso de demo manual.
- `npm run verificar`, `npm run typecheck` y `npm run lint` en verde.
- Demo manual en una obra con planificación aprobada y con Almacén:
  1. El Residente importa la planilla de requisición de pagos de OCC. Ve sus renglones con su fila de origen; la caja menor viene quitada con su motivo, y el hotel y el lavado aparecen marcados como pago o servicio.
  2. Completa para cuándo y para qué, marca dos renglones «por cotizar» y corrige uno sin imputación.
  3. Confirma con doble clic, y queda una sola RQ de compra enviada al Director de Obra.
  4. La cadena la aprueba hasta la Administradora. Ella ve en su bandeja cuántos renglones están por cotizar y registra una compra que los cubre. Los renglones toman ese proveedor y dejan de mostrarse por cotizar.
  5. Anula esa compra y los renglones vuelven a mostrarse por cotizar.
  6. Se sube el mismo archivo otra vez: la vista previa avisa la fecha y la RQ anteriores, se descarta y no se crea nada.
  7. El Almacenista importa una planilla con valores: no los ve, no puede abrir el archivo, y la requisición queda con sus valores estimados.
  8. A mano, el Residente no puede guardar una requisición de compra con un renglón sin proveedor ni «por cotizar».

## Decisiones

Entrevista del 2026-12-04:

- D1: La planilla es la misma de requisición de pagos de OCC.
- D2: Una planilla es una requisición con varios renglones, cada uno con su fecha y su para qué.
- D3: Es una requisición de **compra**. «Por cotizar» se aprueba como cualquier renglón y se cotiza al registrar la compra; no hay un paso nuevo.
- D4: La cantidad y la unidad las saca la IA del texto. Si no están, quedan 1 y «global», marcadas.
- D5: El proveedor va por renglón (o «por cotizar»). El beneficiario, si es distinto, va a la nota del renglón. El RUT y la cuenta siguen en la compra.
- D6: Lo «Autorizado / NO Autorizado» y la fecha de solicitud del Excel no se toman: todo entra como pedido nuevo.
- D7: Importa quien ya crea requisiciones en la obra; solo en obras, no en GeoLab.
- D8: La imputación se toma del código del Excel si existe en la planificación de la obra; si no, se pide.
- D9: El material se propone del catálogo del almacén de la obra si la IA lo identifica; si no, va como texto libre.
- D10: Los valores de una planilla importada por el Almacenista se guardan como valor estimado sin mostrárselos.
- D11: Importar dos veces el mismo archivo se avisa antes de confirmar, pero no se impide.
- D12: Una lectura sin confirmar vence a las 24 horas, como en OCC.

Clarificación del 2026-12-04:

- D13: Las filas que son pagos o servicios entran como compra, marcadas para que quien importa decida. La caja menor viene quitada porque no es una compra, y se puede volver a incluir.
- D14: El proveedor o «por cotizar» por renglón vale también para las requisiciones de compra de obra tecleadas a mano. La cabecera deja de llevar proveedor sugerido en las nuevas; las anteriores no cambian.
- D15: El Almacenista no puede abrir ni descargar el archivo importado, ni el suyo, porque trae valores (046, RF-52).
- D16: La compra se sigue registrando por requisición. Su proveedor pasa a los renglones que cubre. Lo «por cotizar» deja de mostrarse como pendiente cuando el renglón tiene compra, queda en la historia y vuelve si se anula la compra.

## Dudas abiertas

Ninguna. Las de la redacción se resolvieron en D10 a D12 y las de la clarificación en D13 a D16.
