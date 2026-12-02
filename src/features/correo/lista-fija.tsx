/**
 * La lista fija del correo de una obra en el panel (spec 053, RF-18, RF-19, D10).
 *
 * ── Qué es y por qué se ve así ──
 *
 * Los remitentes de la lista fija **siempre** llevan borrador: la IA no decide si sus correos
 * necesitan respuesta (RF-18). Es la entidad contratante, la interventoría, el consorcio socio:
 * los que no se pueden quedar sin contestar por un error de clasificación.
 *
 * Una entrada es una dirección exacta o un dominio entero, y se escriben casi igual. Por eso cada
 * fila dice en palabras lo que abarca (`alcanceDelPatron`), y al escribir una nueva se ve cómo se
 * va a guardar antes de agregarla (`patronDeListaFija`): «antioquia.gov.co» queda como dominio, y
 * «Nombre <correo>» pegado de un correo queda como la dirección.
 *
 * ── Quién la cambia ──
 *
 * La ven todos los que ven el correo de la obra; la cambian la gerencia, el director de proyectos y
 * el director de obra (D10). El servidor manda `puedeCambiar`, y la ruta exige lo mismo: a quien no
 * la cambia no se le ofrece ni el campo ni «Quitar». Quitar es una baja lógica con quién y cuándo,
 * así que no pide confirmación: lo quitado se vuelve a agregar igual.
 */
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FuentePanel, Panel, Spacing, TextoPanel } from '@/constants/theme';
import { api } from '@/features/panel/cliente-api';
import { Aviso, Boton, Campo, Modal, Tarjeta } from '@/features/panel/componentes';
import type { RemitenteDeListaFijaFila } from '@/features/panel/contratos';
import { useListado } from '@/features/panel/marco';
import { alcanceDelPatron, patronDeListaFija } from '@/shared/rules/correo';

function fecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' });
}

export function VentanaDeListaFija({ obraId, alCerrar }: { obraId: string; alCerrar: () => void }) {
  const lista = useListado<{ remitentes: RemitenteDeListaFijaFila[]; puedeCambiar: boolean }>(
    useCallback(() => api.correo.listaFija.de(obraId).then((l) => [l]), [obraId]),
  );
  const datos = lista.datos[0];
  const [nuevo, setNuevo] = useState('');
  const [agregando, setAgregando] = useState(false);

  const patron = nuevo.trim() ? patronDeListaFija(nuevo) : null;
  const repetido = !!patron && !!datos?.remitentes.some((r) => r.patron === patron);

  async function agregar() {
    if (!patron || repetido) return;
    setAgregando(true);
    const listo = await lista.ejecutar(() => api.correo.listaFija.agregar(obraId, patron), { exito: `${patron} quedó en la lista fija.` });
    setAgregando(false);
    if (listo) setNuevo('');
  }

  return (
    <Modal titulo="Lista fija de remitentes" onCerrar={alCerrar}>
      <View style={estilos.bloque}>
        <Text style={estilos.apoyo}>
          Los correos de estos remitentes siempre llevan borrador de respuesta, sin que la IA decida si lo necesitan. Úsela para la entidad
          contratante, la interventoría y quien no se pueda quedar sin respuesta.
        </Text>

        {lista.cargando && !datos ? <Text style={estilos.apoyo}>Trayendo la lista…</Text> : null}
        {lista.error ? <Aviso tono="error">{lista.error}</Aviso> : null}

        {datos && datos.remitentes.length === 0 ? (
          <Text style={estilos.apoyo}>La lista está vacía: la IA decide qué correos necesitan respuesta.</Text>
        ) : null}
        {datos?.remitentes.map((r) => (
          <Tarjeta key={r.id}>
            <View style={estilos.fila}>
              <View style={estilos.datos}>
                <Text style={estilos.patron}>{r.patron}</Text>
                <Text style={estilos.apoyo}>{`${alcanceDelPatron(r.patron)} · agregado por ${r.agregadoPor} el ${fecha(r.agregadoEn)}`}</Text>
              </View>
              {datos.puedeCambiar ? (
                <Boton
                  titulo="Quitar"
                  tono="secundario"
                  onPress={() => lista.ejecutar(() => api.correo.listaFija.quitar(r.id), { exito: `${r.patron} salió de la lista fija.` })}
                />
              ) : null}
            </View>
          </Tarjeta>
        ))}

        {datos?.puedeCambiar ? (
          <View style={estilos.bloque}>
            <View style={estilos.fila}>
              <View style={estilos.datos}>
                <Campo
                  etiqueta="Agregar una dirección o un dominio"
                  valor={nuevo}
                  onChange={setNuevo}
                  onEnviar={agregar}
                  ayuda={
                    patron
                      ? `Se guarda como ${patron}: ${alcanceDelPatron(patron).toLowerCase()}.`
                      : 'Una dirección (oficios@entidad.gov.co) o un dominio entero (entidad.gov.co).'
                  }
                  error={nuevo.trim() && !patron ? 'No es una dirección ni un dominio.' : repetido ? 'Ya está en la lista.' : undefined}
                />
              </View>
              <Boton titulo={agregando ? 'Agregando…' : 'Agregar'} deshabilitado={!patron || repetido || agregando} onPress={agregar} />
            </View>
          </View>
        ) : datos ? (
          <Text style={estilos.apoyo}>La cambian la gerencia, el director de proyectos y el director de obra.</Text>
        ) : null}
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: Spacing.three },
  fila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  datos: { flexGrow: 1, flexShrink: 1, minWidth: Spacing.six * 4, gap: Spacing.one },
  patron: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.cuerpo, fontWeight: '700', color: Panel.texto },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
});
