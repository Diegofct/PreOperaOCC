# Validación — Spec 061, WhatsApp sin perder ni duplicar

> Fecha: 2026-12-18 · Tarea T23 · Veredicto: **cumplida**, los 73 en verde, con RF-36 limitado por D15

## Comprobaciones ejecutadas

| Comprobación | Resultado |
| --- | --- |
| `npm run verificar` | 1346 verificaciones correctas, 32 de la spec 061 |
| `npm run typecheck` | sin errores |
| `npm run lint` | sin avisos |
| `npx expo export --platform web` | sale bien; `dist/client` sin nombres de secretos |
| Migración | `0057_classy_rocket_racer.sql`, en `neondb` y en producción |
| Producción | desplegada el 2026-12-18; Diego inició sesión y la bitácora cargó |

## RF por RF

«:N» es la línea del caso en `scripts/verificar-reglas.ts`. «Base Tn» es la prueba de esa tarea contra `neondb`, **repetida hoy** con el
código final y datos propios ya borrados. «Pantalla Tn» es lo visto en Chrome en esa tarea; no se repitió hoy.

### Segundo reporte

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-1 | :28635, :29146, :29166 · base T12 | verde |
| RF-2 | base T12: nada del primero cambió | verde |
| RF-3 | base T12: no entra a medidores, módulos ni personal | verde |
| RF-4 | base T12: la lectura inicial del día siguiente no cambió | verde |
| RF-5 | :29095, :29115 · pantalla T11 | verde |
| RF-6 | :29095 · pantalla T11 | verde |
| RF-7 | :29095 · pantalla T11 | verde |
| RF-8 | base T14: 403 sin permiso y 404 fuera de su obra | verde |
| RF-9 | base T14 a T16 · pantalla T17 | verde |
| RF-10 | :29216, :29239 · base T15 | verde |
| RF-11 | :29216 · base T15 | verde |
| RF-12 | base T15: queda por revisar en el día ocupado | verde |
| RF-13 | base T15: entero al anexo, sin registrar nada | verde |
| RF-14 | :29216 · base T14: 400 | verde |
| RF-15 | :28694, :28784, :29253 · base T16 | verde |
| RF-16 | base T16 | verde |
| RF-17 | :28774, :28784 · base T16 | verde |
| RF-18 | :28694, :28774 · base T16 | verde |
| RF-19 | :28694 · base T16 | verde |
| RF-67 | :28694, :28784 · base T16 | verde |
| RF-68 | :28713 | verde |
| RF-69 | :28694 (otro lugar) · comprobado hoy aparte: otro tipo en el mismo lugar entra | verde |
| RF-70 | :28731 | verde |
| RF-71 | :28740 · base T15 y T16 | verde |
| RF-72 | :28740 · base T14 y T16 | verde |
| RF-73 | :28740 · base T14 | verde |
| RF-20 | :29239 · base T14: 400 sin motivo | verde |
| RF-21 | base T15 | verde |
| RF-22 | :29258 · base T14 y T16: lo anunciado es lo hecho · pantalla T17 | verde |
| RF-23 | base T14: lectura que retrocede, vale repetido y salida sin existencias quedan por revisar | verde |
| RF-24 | base T16 | verde |
| RF-25 | base T15 y T16 | verde |
| RF-26 | :29115 · pantalla T11 | verde |
| RF-27 | :29095 | verde |
| RF-61 | :28651, :29146 · base T12 | verde |
| RF-62 | :29176 · base T13 | verde |
| RF-63 | base T13: 0 viajes | verde |
| RF-64 | base T13: 0 movimientos | verde |

### Nombres de equipos

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-28 | :28836, :28875 · pantalla T20 | verde |
| RF-29 | :28836 | verde |
| RF-30 | :28895 · pantalla T20 | verde |
| RF-31 | :28836, :28895 | verde |
| RF-32 | :28857, :28921 · pantalla T20 | verde |
| RF-33 | :28857, :28921 | verde |
| RF-34 | :28921 | verde |
| RF-35 | :28908 | verde |
| RF-36 | :29319 · pantalla T20 · hoy en base: maquinaria que llega, que se completa y que corrige | verde, tras D15 |
| RF-65 | :28938 | verde |
| RF-66 | :28938, :29048 | verde |

### Máquinas sin lectura

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-37 | :28975 · pantalla T20 | verde |
| RF-38 | :28975 | verde |
| RF-39 | :28975 | verde |
| RF-40 | :28975 · pantalla T20 | verde |
| RF-41 | :28999 | verde |
| RF-42 | :28975 · pantalla T20 | verde |
| RF-43 | :29015 · base T18 | verde |
| RF-44 | :29015 · base T18 | verde |

### Correctivos, recuperación y transversales

| RF | Qué lo cubre | Resultado |
| --- | --- | --- |
| RF-45 | :29071 · pantalla T20 | verde |
| RF-46 | :29071 · pantalla T20 | verde |
| RF-47 | :29071 | verde |
| RF-48 | :29071 | verde |
| RF-49 | :29071 | verde |
| RF-50 | :29071 | verde |
| RF-51 | base T18, ampliada hoy para aplicar · producción T22, sin BQ 3730 por decisión de Diego | verde |
| RF-52 | :29272, :29306 · base T18 · producción T22 | verde |
| RF-53 | base T18 · producción T22: anunció 109 renglones y cambió 109 | verde, con observación |
| RF-54 | :29272 · base T18 · producción T22 | verde |
| RF-55 | base T18: los reemplazos siguen igual después de aplicar | verde |
| RF-56 | base T18 · producción T22: mismas huellas | verde |
| RF-57 | base T18 · producción T22: mismas huellas | verde |
| RF-58 | base T18: aplicar otra vez no cambió ninguna de 10 tablas | verde |
| RF-59 | :29216 · base T18: enviado el 5 con fecha 4, queda en el 4 | verde |
| RF-60 | base T12 y T16: entregado otra vez, igual | verde |

## Lo que se encontró al validar

- **RF-36** estaba a medias: pedía el nombre escrito en «los renglones reconocidos por placa incompleta», sin distinguir. En la maquinaria de las obras y en
  la Bitácora de OCC se ve. Un viaje o un mantenimiento de «Volqueta 918» queda en ZZD918 y no dice qué escribieron: sus tablas no lo guardan.
  Diego decidió el mismo día limitar el requisito a la maquinaria de las obras y a OCC (D15). El código no cambió.

## Observaciones que no impiden cerrar

- RF-53: confirmar un nombre en OCC puede registrar además un mantenimiento, y el conteo no lo dice. En producción fueron 4.
- A esos 4 no se les buscó una reparación posterior. VOL-MAG-03 (26-nov) y VOL-MAG-07 (2-dic) pueden estar ya reparados.
- Sin ver en pantalla: el aviso cuando otra persona decide primero, y un reporte «en proceso». Sus respuestas 409 sí se probaron en base.
- Las máquinas sin horómetro de BQ 3730 no se pueden confirmar: se quedarían «por completar». No lo pedía esta spec; es un cambio aparte.

## Alcance y constitución

- Sin cambios en el celular, la sincronización, las dependencias ni la configuración de Expo.
- Lo de «Fuera de alcance» sigue fuera: no se adivinan fechas, no se mueve el primer reporte y no se deshicieron reemplazos.
- Único añadido: `--sin` en `scripts/recuperar-061.ts`, pedido por Diego en la T22 para dejar fuera un grupo.
- Constitución: las reglas nuevas están en `src/shared/rules/` con su caso (3 y 5), y las dos rutas abren con la guardia del panel (6).
