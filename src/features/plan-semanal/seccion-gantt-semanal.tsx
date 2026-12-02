/**
 * El Gantt semanal en Plan semanal (spec 055, RF-37, RF-40, RF-41, RF-69, RF-81, RF-82, RF-88).
 *
 * ── Dos modos, decididos por la dirección ──
 *
 * Sin plan elegido, las cinco semanas que se pueden planear —la en curso y las cuatro siguientes—,
 * cada una con el plan que le toca (RF-37). Con un plan elegido de la lista (`?plan=`, el mismo
 * parámetro con que se abre el editor), el Gantt de ese plan aunque su semana ya haya pasado (RF-81),
 * y un botón para volver a las cinco semanas (RF-82). Ir por la dirección y no por un estado propio
 * hace que recargar o compartir el enlace deje a quien lo abre en el mismo Gantt.
 *
 * ── Lo de la semana, escrito ──
 *
 * «Sin plan», «Sin aprobar» y la fecha de una aprobación tardía son de la semana y no del plan, así
 * que van aquí y no en `gantt-semanal.tsx`. Un plan aprobado después del lunes de su semana dice el día
 * en que se aprobó (RF-88): los días anteriores la obra trabajó sin plan aprobado, y eso se tiene que
 * ver al leer el % de la semana.
 */
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Spacing, TextoPanel } from '@/constants/theme';
import { api } from '@/features/panel/cliente-api';
import { Aviso, Boton, Etiqueta, Seccion } from '@/features/panel/componentes';
import { useListado } from '@/features/panel/marco';
import type { GanttSemanalRespuesta } from '@/features/panel/plan-semanal';
import { momentoDelCalculo } from '@/features/planificacion/seccion-curva-s';
import { diaCorto } from '@/shared/rules/jornada';
import type { SemanaDelGantt } from '@/shared/rules/gantt';

import { estadoEnPantalla, semanaEnTexto } from './estados';
import { GanttDeLaSemana } from './gantt-semanal';

export function SeccionGanttSemanal({
  obraId,
  plan,
  enCurso,
  alVolver,
}: {
  obraId: string;
  /** El plan elegido en la lista; sin él, las cinco semanas. */
  plan: string | null;
  /** El lunes de la semana en curso, del servidor: para nombrar un borrador de una semana pasada. */
  enCurso: string | undefined;
  alVolver: () => void;
}) {
  const carga = useListado<GanttSemanalRespuesta>(
    useCallback(() => api.planesSemanales.gantt(obraId, plan ?? undefined).then((g) => [g]), [obraId, plan]),
  );
  const datos = carga.datos[0];
  const titulo = plan ? 'Gantt del plan elegido' : 'Gantt de las próximas cinco semanas';

  return (
    <Seccion titulo={titulo}>
      <View style={estilos.columna}>
        {/* RF-82: desde un plan se vuelve a las cinco semanas. */}
        {plan ? (
          <View style={estilos.volver}>
            <Boton titulo="‹ Ver las cinco semanas" tono="secundario" onPress={alVolver} />
          </View>
        ) : null}
        {carga.error ? <Aviso tono="error">{carga.error}</Aviso> : null}
        {!datos ? (
          carga.error ? null : <Text style={estilos.nota}>Armando el Gantt…</Text>
        ) : (
          <>
            {datos.semanas.map((s) => (
              <SemanaEnElGantt key={s.semana} semana={s} enCurso={enCurso} />
            ))}
            <Text style={estilos.nota}>{`Calculado ${momentoDelCalculo(datos.calculadoEn)}.`}</Text>
          </>
        )}
      </View>
    </Seccion>
  );
}

function SemanaEnElGantt({ semana, enCurso }: { semana: SemanaDelGantt; enCurso: string | undefined }) {
  const { plan } = semana;
  // RF-40: un borrador se marca «Sin aprobar»; los demás, con el nombre de la lista (Aprobado, Anulado…).
  const estado = !plan ? null : semana.sinAprobar ? { nombre: 'Sin aprobar', tono: 'atencion' as const } : estadoEnPantalla({ estado: plan.estado, semana: semana.semana }, enCurso);
  return (
    <View style={estilos.semana}>
      <View style={estilos.cabecera}>
        <Text style={estilos.nombreSemana}>{semanaEnTexto(semana.semana)}</Text>
        {estado ? <Etiqueta tono={estado.tono}>{estado.nombre}</Etiqueta> : <Etiqueta tono="neutro">Sin plan</Etiqueta>}
        {/* RF-88: se aprobó con la semana ya empezada. */}
        {plan?.aprobadoTarde ? <Text style={estilos.apoyo}>{`Aprobado el ${diaCorto(plan.aprobadoTarde)}, con la semana ya empezada.`}</Text> : null}
      </View>
      {/* RF-41: una semana sin plan va vacía, con el aviso. */}
      {plan ? <GanttDeLaSemana semana={semana} /> : <Text style={estilos.nota}>Esta semana todavía no tiene plan.</Text>}
    </View>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: Spacing.three },
  volver: { alignItems: 'flex-start' },
  semana: { gap: Spacing.two },
  cabecera: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  nombreSemana: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.seccion, fontWeight: '700', color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
  nota: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
