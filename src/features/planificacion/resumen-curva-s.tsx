/**
 * El resumen de la curva S en Planificación (spec 055, RF-26, RF-27).
 *
 * ── Solo en la vigente ──
 *
 * La curva es de la obra, no de una versión: mide contra la vigente y la línea base, sea cual sea la
 * versión que se esté mirando. Mostrarla dentro de un borrador o de una anulada haría pensar que es la
 * curva de esa versión. Por eso se monta solo en la vigente, como lo comprometido (spec 048).
 *
 * ── Pequeño y en % ──
 *
 * Es un vistazo: la curva mensual en %, la diferencia a hoy con su estado y un enlace a Cumplimiento,
 * donde está la curva completa con la semana, los pesos y los avisos. Por eso no repite aquí ni el
 * selector ni los avisos: una segunda copia de esos controles sería una segunda pantalla que mantener.
 *
 * Quien ve Planificación ve también Cumplimiento (permisos, spec 043), pero se pregunta igual: si un
 * día un cargo viera la una sin la otra, el resumen no aparece en vez de mostrar un 403.
 */
import { router, type Href } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Spacing, TextoPanel } from '@/constants/theme';
import { api } from '@/features/panel/cliente-api';
import { Aviso, Boton, Seccion } from '@/features/panel/componentes';
import { useListado } from '@/features/panel/marco';
import type { CurvaRespuesta } from '@/features/panel/planificacion';
import { usePersona } from '@/features/panel/sesion';
import { alcanza } from '@/shared/rules/permisos';

import { GraficaCurvaS } from './grafica-curva-s';
import { DiferenciaDeLaCurva } from './seccion-curva-s';

/** Más baja que la de Cumplimiento: es un resumen dentro de otra pantalla. */
const ALTO_DEL_RESUMEN = 220;

export function ResumenCurvaS({ obraId }: { obraId: string }) {
  const { rol } = usePersona();
  const ve = alcanza(rol, 'cumplimiento', 'ver');
  const consulta = useListado<CurvaRespuesta>(
    useCallback(() => (ve ? api.cumplimiento.curva(obraId, 'mes').then((c) => [c]) : Promise.resolve([])), [ve, obraId]),
  );
  if (!ve) return null;
  if (consulta.error) return <Aviso tono="error">{consulta.error}</Aviso>;
  const curva = consulta.datos[0];

  return (
    <Seccion titulo="Curva S de la obra">
      <View style={estilos.columna}>
        {!curva ? (
          <Text style={estilos.nota}>Calculando la curva…</Text>
        ) : (
          <>
            {curva.sinPlanificacion ? null : <DiferenciaDeLaCurva curva={curva} unidad="porcentaje" />}
            <GraficaCurvaS curva={curva} unidad="porcentaje" alto={ALTO_DEL_RESUMEN} />
          </>
        )}
        {/* RF-27: la curva completa, en la periodicidad de este resumen. */}
        <View style={estilos.enlace}>
          <Boton
            titulo="Ver la curva completa en Cumplimiento"
            tono="secundario"
            onPress={() => router.push(`/panel/proyectos/${obraId}/cumplimiento?periodo=mes` as Href)}
          />
        </View>
      </View>
    </Seccion>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: Spacing.two },
  enlace: { alignItems: 'flex-start' },
  nota: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
