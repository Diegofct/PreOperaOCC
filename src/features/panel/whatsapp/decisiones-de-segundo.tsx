/**
 * Las cuatro decisiones sobre un segundo reporte, con su vista previa (spec 061, RF-8, RF-9, RF-20,
 * RF-22). Quien llama las pone solo con el día abierto y si la persona lleva la bitácora; el servidor lo
 * comprueba otra vez.
 *
 * ── Primero se ve, después se aplica ──
 *
 * Una decisión cambia el día entero de una vez. Por eso ningún botón del marco aplica nada: abre una
 * ventana con lo que pasaría renglón por renglón, y solo con eso a la vista se puede aceptar. Lo que se
 * manda lleva la versión que se vio: si alguien se adelantó, el servidor no lo aplica.
 *
 * ── Lo que cambia, de primero ──
 *
 * Corregir reemplaza datos que ya estaban. Va arriba y con el antes y el ahora; lo que queda igual, al
 * final.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Radio, Spacing, TextoPanel } from '@/constants/theme';
import { NOMBRE_DE_SECCION_DE_OBRA } from '@/shared/rules/apartados-de-obra';
import { diaCorto, fechaDeJornada } from '@/shared/rules/jornada';
import {
  ACCIONES_EN_ORDEN,
  avisoDeDecision,
  NOMBRE_DE_ACCION,
  type DecisionDePersona,
  type SegundoDelDia,
} from '@/shared/rules/segundo-reporte';

import { useAvisos } from '../avisos';
import { api, mensajeDe } from '../cliente-api';
import { Acciones, AccionesFormulario, Aviso, Ayuda, Boton, Campo, CampoDeFecha, Modal } from '../componentes';
import type { RenglonDeLaVista, VistaDeSegundo } from '../contratos';
import { useAccionDeVentana } from '../usar-accion-de-ventana';

const DECISIONES: readonly { decision: DecisionDePersona; titulo: string; explica: string }[] = [
  {
    decision: 'otro_dia',
    titulo: 'Es de otro día',
    explica: 'El reporte sale de este día y entra en el que usted elija, como si hubiera llegado con esa fecha.',
  },
  {
    decision: 'corrige',
    titulo: 'Corrige al primero',
    explica: 'Lo que cambia reemplaza a lo que está y lo nuevo se añade. Lo que este reporte no menciona se queda igual.',
  },
  {
    decision: 'complementa',
    titulo: 'Complementa al primero',
    explica: 'Solo se añade lo nuevo. Lo que ya está no cambia, y lo que no coincide queda por revisar.',
  },
  {
    decision: 'descarta',
    titulo: 'Descartar',
    explica: 'Nada de este reporte entra en la bitácora. El mensaje de WhatsApp no se borra.',
  },
];

export function DecisionesDeSegundo({
  segundo,
  fecha,
  alDecidir,
}: {
  segundo: SegundoDelDia;
  /** El día de la bitácora. */
  fecha: string;
  alDecidir: () => void;
}) {
  const [elegida, setElegida] = useState<DecisionDePersona | null>(null);
  return (
    <View style={estilos.grupo}>
      <Text style={estilos.fuerte}>¿Qué es este reporte?</Text>
      <Acciones>
        {DECISIONES.map(({ decision, titulo }) => (
          <Boton
            key={decision}
            titulo={titulo}
            tono={decision === 'descarta' ? 'peligro' : 'secundario'}
            onPress={() => setElegida(decision)}
          />
        ))}
      </Acciones>
      {elegida ? (
        <VentanaDeDecision
          segundo={segundo}
          fecha={fecha}
          decision={elegida}
          alCerrar={() => setElegida(null)}
          alDecidir={() => {
            setElegida(null);
            alDecidir();
          }}
        />
      ) : null}
    </View>
  );
}

/** Lo que respondió el servidor para ese día y ese intento: lo de otro no se muestra. */
type Respuesta = { para: string } & ({ vista: VistaDeSegundo } | { error: string });

function VentanaDeDecision({
  segundo,
  fecha,
  decision,
  alCerrar,
  alDecidir,
}: {
  segundo: SegundoDelDia;
  fecha: string;
  decision: DecisionDePersona;
  alCerrar: () => void;
  alDecidir: () => void;
}) {
  const { titulo, explica } = DECISIONES.find((d) => d.decision === decision)!;
  const hoy = fechaDeJornada();
  // Casi siempre es el reporte de hoy con la fecha de ayer: se propone el día en que lo mandaron.
  const [dia, setDia] = useState(() => {
    const enviado = fechaDeJornada(Date.parse(segundo.enviadoEn));
    return enviado === fecha || enviado > hoy ? '' : enviado;
  });
  const [motivo, setMotivo] = useState('');
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [intento, setIntento] = useState(0);
  const avisos = useAvisos();
  const accion = useAccionDeVentana();

  const faltaElDia = decision === 'otro_dia' && !dia;
  const para = `${dia}|${intento}`;
  useEffect(() => {
    if (faltaElDia) return;
    let vigente = true;
    api.whatsapp.segundos
      .ver(segundo.id, decision, decision === 'otro_dia' ? dia : null)
      .then((vista) => vigente && setRespuesta({ para, vista }))
      .catch((fallo: unknown) => vigente && setRespuesta({ para, error: mensajeDe(fallo) }));
    return () => {
      vigente = false;
    };
  }, [segundo.id, decision, dia, para, faltaElDia]);

  const actual = !faltaElDia && respuesta?.para === para ? respuesta : null;
  const vista = actual && 'vista' in actual ? actual.vista : null;

  async function aplicar() {
    if (!vista) return;
    const bien = await accion.ejecutar(async () => {
      const hecho = await api.whatsapp.segundos.decidir(segundo.id, {
        decision,
        version: vista.version,
        ...(decision === 'otro_dia' ? { dia } : {}),
        ...(decision === 'descarta' ? { motivo: motivo.trim() } : {}),
      });
      avisos.exito(avisoDeDecision(hecho));
    });
    if (bien) alDecidir();
    // Si cambió mientras lo veía, que vea lo de ahora.
    else setIntento((n) => n + 1);
  }

  return (
    <Modal titulo={titulo} onCerrar={alCerrar}>
      <Ayuda>{explica}</Ayuda>
      {decision === 'corrige' || decision === 'complementa' ? (
        <Ayuda>Si tiene cambios sin guardar en la bitácora, guárdelos antes.</Ayuda>
      ) : null}
      {decision === 'otro_dia' ? (
        <CampoDeFecha etiqueta="¿De qué día es?" valor={dia} onChange={setDia} max={hoy} obligatorio />
      ) : null}
      {decision === 'descarta' ? (
        <Campo etiqueta="Motivo" valor={motivo} onChange={setMotivo} multilinea obligatorio />
      ) : null}

      {faltaElDia ? null : !actual ? (
        <Text style={estilos.apoyo}>Revisando qué pasaría con cada renglón…</Text>
      ) : 'error' in actual ? (
        <Aviso tono="error">{actual.error}</Aviso>
      ) : (
        <Vista renglones={actual.vista.renglones} />
      )}

      <AccionesFormulario>
        <Boton
          titulo={accion.ejecutando ? 'Aplicando…' : decision === 'otro_dia' && dia ? `Pasar al ${diaCorto(dia)}` : TITULO_DE_APLICAR[decision]}
          tono={decision === 'descarta' ? 'peligro' : 'primario'}
          deshabilitado={accion.ejecutando || !vista || (decision === 'descarta' && motivo.trim() === '')}
          onPress={aplicar}
        />
        <Boton titulo="Cancelar" tono="secundario" onPress={alCerrar} />
      </AccionesFormulario>
    </Modal>
  );
}

const TITULO_DE_APLICAR: Record<DecisionDePersona, string> = {
  otro_dia: 'Pasar a ese día',
  corrige: 'Corregir el primero',
  complementa: 'Complementar el primero',
  descarta: 'Descartar el reporte',
};

/** Los renglones, agrupados por lo que pasaría con ellos. */
function Vista({ renglones }: { renglones: readonly RenglonDeLaVista[] }) {
  return (
    <View style={estilos.vista}>
      {ACCIONES_EN_ORDEN.map((accion) => {
        const suyos = renglones.filter((r) => r.accion === accion);
        return suyos.length === 0 ? null : (
          <View key={accion} style={estilos.grupo}>
            <Text style={estilos.fuerte}>{`${NOMBRE_DE_ACCION[accion]}: ${suyos.length}`}</Text>
            {suyos.map((r) => (
              <Renglon key={`${r.seccion}-${r.renglon}`} renglon={r} />
            ))}
          </View>
        );
      })}
    </View>
  );
}

function Renglon({ renglon: r }: { renglon: RenglonDeLaVista }) {
  // Lo que ya está solo importa si cambia o si choca; en lo que queda igual sería repetirlo.
  const antes = r.accion === 'reemplaza' || r.accion === 'por_revisar' ? r.sobre : null;
  // Una máquina trae además el nombre que escribieron: «ZZD917 «Volqueta 917»» sigue siendo la ZZD917.
  const conTitulo = (x: { titulo: string; detalle: string }) =>
    [antes && !r.titulo.startsWith(antes.titulo) ? x.titulo : '', x.detalle].filter(Boolean).join(' · ') || x.titulo;
  return (
    <View style={estilos.renglon}>
      <Text style={estilos.apoyo}>{NOMBRE_DE_SECCION_DE_OBRA[r.seccion] ?? r.seccion}</Text>
      <Text style={estilos.fuerte}>{r.titulo}</Text>
      {antes ? (
        <>
          <Text style={estilos.texto}>{`${r.accion === 'reemplaza' ? 'Antes' : 'En la bitácora'}: ${conTitulo(antes)}`}</Text>
          <Text style={estilos.texto}>{`${r.accion === 'reemplaza' ? 'Ahora' : 'En este reporte'}: ${conTitulo(r)}`}</Text>
        </>
      ) : r.detalle ? (
        <Text style={estilos.texto}>{r.detalle}</Text>
      ) : null}
      {r.motivo ? <Text style={estilos.texto}>{`Por qué: ${r.motivo}`}</Text> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  vista: { gap: Spacing.four },
  grupo: { gap: Spacing.two },
  renglon: {
    gap: Spacing.half,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radio.sm,
    borderWidth: 1,
    borderColor: Panel.borde,
  },
  fuerte: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '600', color: Panel.texto },
  texto: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
