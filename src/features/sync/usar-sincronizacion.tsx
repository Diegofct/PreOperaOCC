/**
 * Cuándo sincroniza el teléfono, visto desde la app abierta.
 *
 *  1. **Al abrir sesión.** Es el momento en que más probable es que haya señal
 *     —el operador acaba de llegar, muchas veces desde el campamento— y en que
 *     más útil resulta: le van a asignar la máquina del día.
 *  2. **Al cambiar de red.** Un operador que sale del hueco sin cobertura
 *     sincroniza solo, sin tocar nada.
 *  3. **Al volver a la app** (spec 062, RF-25). Mientras está en el fondo no se
 *     intenta nada: gastaría batería, y Android la congela de todas formas.
 *
 * Los otros dos disparadores —cerrar una captura y el temporizador de lo que
 * quedó pendiente— no son momentos de esta pantalla: viven en
 * `@/features/sync/motor`, con el candado que impide dos pasadas a la vez.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { despertar, dormir, sincronizacionCompleta } from './motor';
import { alCambiarDeRed } from './red';

export function useSincronizacion(activa: boolean) {
  useEffect(() => {
    if (!activa) return;

    let alFrente = AppState.currentState !== 'background';
    if (alFrente) despertar();

    const dejarDeOirLaRed = alCambiarDeRed(() => {
      if (alFrente) void sincronizacionCompleta();
    });

    const estadoDeLaApp = AppState.addEventListener('change', (estado) => {
      if (estado === 'background') {
        alFrente = false;
        dormir();
      } else if (estado === 'active' && !alFrente) {
        alFrente = true;
        despertar();
      }
    });

    return () => {
      dormir();
      dejarDeOirLaRed();
      estadoDeLaApp.remove();
    };
  }, [activa]);
}
