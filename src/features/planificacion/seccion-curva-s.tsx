/**
 * La sección de la curva S en Cumplimiento (spec 055, RF-7, RF-14 a RF-17, RF-19, RF-56, RF-69,
 * RF-71 a RF-75, RF-94, RF-96).
 *
 * ── Un solo selector de periodicidad ──
 *
 * La curva usa el selector Semana / Mes que ya tiene la pantalla, no uno propio: el Excel exporta «en
 * la periodicidad elegida» (RF-51) y con dos selectores habría que decir cuál manda. Lo que no sigue
 * es la fecha elegida: la curva es la obra entera, de punta a punta, y la diferencia es siempre a hoy.
 *
 * ── Los pesos solo si vienen ──
 *
 * El selector % / pesos aparece si la respuesta trae pesos (`curvaConPlata`). Al Residente el servidor
 * se la manda ya sin plata y sin línea base (RF-17), así que aquí no se esconde nada: lo que no llega
 * no se puede mostrar. Al abrir siempre está en % (RF-15).
 *
 * ── El estado se escribe ──
 *
 * La diferencia se dice en palabras y con el nombre del estado al lado («Al día», «Alerta», «Crítico»),
 * no solo con su color (RF-75). Los umbrales los decide `estadoDeLaObra` en el servidor; aquí solo se
 * nombran.
 *
 * ── El aviso de los ítems sin peso, según quién mira ──
 *
 * A quien ve la plata se le dice la causa: el ítem no tiene precio contractual. Al Residente, que no ve
 * precios (RF-17), se le dice lo mismo sin nombrar el precio: que el ítem no entra en el avance y que
 * lo completa la Gerencia. No se le esconde, porque su curva en % también queda sin ese ítem (T21).
 */
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Spacing, TextoPanel } from '@/constants/theme';
import { api } from '@/features/panel/cliente-api';
import { Acciones, Aviso, Boton, Etiqueta, Seccion } from '@/features/panel/componentes';
import { useListado } from '@/features/panel/marco';
import { curvaConPlata, type CurvaRespuesta } from '@/features/panel/planificacion';
import type { EstadoDeLaObra } from '@/shared/rules/curva-s';

import { GraficaCurvaS, pesosEnMillones, type UnidadDeLaCurva } from './grafica-curva-s';

const UNIDADES: { valor: UnidadDeLaCurva; titulo: string }[] = [
  { valor: 'porcentaje', titulo: '%' },
  { valor: 'pesos', titulo: 'Pesos' },
];

/** RF-72 a RF-75: el nombre del estado y su tono, que nunca va solo. */
const ESTADO: Record<EstadoDeLaObra, { titulo: string; tono: 'bueno' | 'atencion' | 'malo' }> = {
  al_dia: { titulo: 'Al día', tono: 'bueno' },
  alerta: { titulo: 'Alerta', tono: 'atencion' },
  critico: { titulo: 'Crítico', tono: 'malo' },
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

function porcentaje(n: number): string {
  return `${n.toLocaleString('es-CO', { maximumFractionDigits: 2 })} %`;
}

/** RF-22: «vamos 8,2 puntos atrasados», «vamos 3 puntos adelantados» o «vamos justo en lo programado». */
export function diferenciaEnPalabras(diferencia: number): string {
  if (diferencia === 0) return 'Vamos justo en lo programado';
  const puntos = Math.abs(diferencia);
  const cifra = puntos.toLocaleString('es-CO', { maximumFractionDigits: 1 });
  return `Vamos ${cifra} ${puntos === 1 ? 'punto' : 'puntos'} ${diferencia < 0 ? 'atrasados' : 'adelantados'}`;
}

/** RF-96: «mayo y junio de 2026», «diciembre de 2025 y enero de 2026». */
function mesesEnPalabras(meses: readonly string[]): string {
  const nombres = meses.map((m, i) => {
    const anio = m.slice(0, 4);
    const siguienteEsDelMismoAnio = meses[i + 1]?.startsWith(anio);
    return `${MESES[Number(m.slice(5, 7)) - 1]}${siguienteEsDelMismoAnio ? '' : ` de ${anio}`}`;
  });
  return nombres.length <= 1 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

/**
 * RF-69: «el 2 de diciembre de 2026 a las 11:29», en la hora de Colombia. Lo usan la curva y los
 * Gantt, cada uno con su «Calculada» o «Calculado» delante.
 */
export function momentoDelCalculo(iso: string): string {
  const fecha = new Date(iso);
  const dia = fecha.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' });
  const hora = fecha.toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false });
  return `el ${dia} a las ${hora}`;
}

export function SeccionCurvaS({ obraId, tipo }: { obraId: string; tipo: 'semana' | 'mes' }) {
  const consulta = useListado<CurvaRespuesta>(useCallback(() => api.cumplimiento.curva(obraId, tipo).then((c) => [c]), [obraId, tipo]));
  const curva = consulta.datos[0];
  const [unidadElegida, setUnidad] = useState<UnidadDeLaCurva>('porcentaje');

  if (consulta.error) return <Aviso tono="error">{consulta.error}</Aviso>;
  if (!curva) {
    return (
      <Seccion titulo="Curva S">
        <Text style={estilos.nota}>Calculando la curva…</Text>
      </Seccion>
    );
  }

  const conPlata = curvaConPlata(curva);
  // Si la respuesta no trae pesos (el Residente), la curva va en % aunque antes se hubiera elegido otra cosa.
  const unidad: UnidadDeLaCurva = conPlata ? unidadElegida : 'porcentaje';

  return (
    <Seccion titulo="Curva S">
      <View style={estilos.columna}>
        {conPlata ? (
          <Acciones>
            {UNIDADES.map((u) => (
              <Boton key={u.valor} titulo={u.titulo} tono={unidad === u.valor ? 'primario' : 'secundario'} onPress={() => setUnidad(u.valor)} />
            ))}
          </Acciones>
        ) : null}

        {curva.sinPlanificacion ? null : <DiferenciaDeLaCurva curva={curva} unidad={unidad} />}

        <GraficaCurvaS curva={curva} unidad={unidad} />

        {curva.sinPlanificacion ? null : <AvisosDeLaCurva avisos={curva.avisos} conPlata={conPlata} />}

        {curva.sinPlanificacion ? null : (
          <Text style={estilos.nota}>
            En las semanas con plan semanal aprobado, lo programado es la meta de cada día de ese plan. Por eso el punto de un mes
            puede no coincidir con la meta mensual del informe de abajo.
          </Text>
        )}
        <Text style={estilos.nota}>{`Calculada ${momentoDelCalculo(curva.calculadoEn)}.`}</Text>
      </View>
    </Seccion>
  );
}

export type CurvaConPuntos = Extract<CurvaRespuesta, { sinPlanificacion: false }>;

/**
 * RF-71 a RF-75: la diferencia a hoy, en palabras y con su estado escrito. La usa también el resumen
 * de Planificación (RF-26), para que las dos pantallas digan lo mismo con las mismas palabras.
 */
export function DiferenciaDeLaCurva({ curva, unidad }: { curva: CurvaConPuntos; unidad: UnidadDeLaCurva }) {
  const { hoy } = curva;
  const estado = ESTADO[hoy.estado];
  const valor = (v: { porcentaje: number; pesos?: number }) =>
    unidad === 'pesos' && v.pesos !== undefined ? `${porcentaje(v.porcentaje)} (${pesosEnMillones(v.pesos)})` : porcentaje(v.porcentaje);
  return (
    <View style={estilos.diferencia}>
      <View style={estilos.fila}>
        <Text style={estilos.frase}>{diferenciaEnPalabras(hoy.diferencia)}</Text>
        <Etiqueta tono={estado.tono}>{estado.titulo}</Etiqueta>
      </View>
      <Text style={estilos.nota}>{`A hoy: programado ${valor(hoy.programado)} y ejecutado ${valor(hoy.ejecutado)}, contando los partes registrados hoy.`}</Text>
    </View>
  );
}

/** RF-7, RF-56, RF-94, RF-96: lo que la curva no cuenta, o cuenta de otra forma. */
function AvisosDeLaCurva({ avisos, conPlata }: { avisos: CurvaConPuntos['avisos']; conPlata: boolean }) {
  return (
    <>
      {avisos.fuera > 0 ? (
        <Aviso tono="info">
          {`${plural(avisos.fuera, 'ítem se ejecutó', 'ítems se ejecutaron')} sin estar en la planificación: no entra${avisos.fuera === 1 ? '' : 'n'} en la curva.`}
        </Aviso>
      ) : null}
      {avisos.sinPeso > 0 ? (
        <Aviso tono="info">
          {conPlata
            ? `${plural(avisos.sinPeso, 'ítem de la planificación no tiene', 'ítems de la planificación no tienen')} precio contractual: no pesa${avisos.sinPeso === 1 ? '' : 'n'} en el avance.`
            : `${plural(avisos.sinPeso, 'ítem de la planificación no entra', 'ítems de la planificación no entran')} en el avance de la curva: la Gerencia tiene que completarlo${avisos.sinPeso === 1 ? '' : 's'}.`}
        </Aviso>
      ) : null}
      {avisos.mesesContados.length > 0 ? (
        <Aviso tono="info">
          {`${avisos.mesesContados.length === 1 ? 'El mes de' : 'Los meses de'} ${mesesEnPalabras(avisos.mesesContados)} se ${avisos.mesesContados.length === 1 ? 'marcó' : 'marcaron'} como cumplido${avisos.mesesContados.length === 1 ? '' : 's'} al aprobar la primera planificación: en la curva, su ejecutado es lo que estaba programado.`}
        </Aviso>
      ) : null}
      {avisos.diasAbiertos > 0 ? (
        <Aviso tono="info">
          {`${plural(avisos.diasAbiertos, 'día tiene', 'días tienen')} un parte abierto: lo que registra${avisos.diasAbiertos === 1 ? '' : 'n'} ya cuenta, y la curva puede cambiar cuando se cierre${avisos.diasAbiertos === 1 ? '' : 'n'}.`}
        </Aviso>
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: Spacing.two },
  diferencia: { gap: Spacing.one },
  fila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  frase: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.seccion, fontWeight: '700', color: Panel.texto },
  nota: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
