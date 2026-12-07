/**
 * Tesorería de Elemental (spec 037; desde la 058, lo aprobado de todo el grupo).
 *
 * Pestañas en la dirección (`?pestana=`), como Recursos Humanos:
 * - **Aprobadas**: lo aprobado de compra, de pago y de OCC que falta comprar o pagar;
 * - **Pagadas**: lo que ya se pagó entero;
 * - **Pagos**: solo quien los ve, `veLosPagos` (037, RF-23, D9);
 * - **Cortes** (RF-24, RF-25);
 * - **Gasto** por obra y por empresa (046, RF-93).
 *
 * La spec 058 (RF-33, RF-34, D5, D14) reemplazó «Solicitudes de pago», «Compras por pagar» y «OCC por
 * viernes» por Aprobadas y Pagadas. Eran tres vistas de lo mismo —lo que hay que pagar—, cada una con
 * su clase, y «Compras por pagar» ni siquiera mostraba lo aprobado que faltaba comprar.
 *
 * Con algo abierto no hay pestañas: es su detalle (RF-16, dentro de Tesorería). Lo abierto lo lleva
 * esta pantalla en la dirección: `?abierta=clase:id` desde Aprobadas o Pagadas, y `?solicitud=` desde
 * Pagos, como antes. Las pestañas no se enterarían si otra pantalla cambiara el parámetro.
 */
import { StyleSheet, View } from 'react-native';

import { Panel, Spacing } from '@/constants/theme';
import { PantallaGasto } from '@/features/compras/pantalla-gasto';
import { PasosDeGerencia } from '@/features/compras/pasos-de-gerencia';
import { VistaDeLaSolicitud } from '@/features/compras/vista-de-la-solicitud';
import { Acciones, Boton } from '@/features/panel/componentes';
import type { RequisicionEnTesoreria } from '@/features/panel/contratos';
import { usePersona } from '@/features/panel/sesion';
import { useParametroDeDireccion } from '@/features/panel/usar-parametro-direccion';
import { VistaDeRequisicionOcc } from '@/features/requisiciones/occ/vista-requisicion-occ';
import { veElGasto } from '@/shared/rules/compras';
import { veLosPagos } from '@/shared/rules/pagos';

import { PantallaAprobadas, PantallaPagadas } from './pantalla-aprobadas';
import { PantallaCortes } from './pantalla-cortes';
import { PagarLaCompra } from './pagar-la-compra';
import { PantallaPagos } from './pantalla-pagos';
import { PasosDeTesoreria } from './pasos-de-tesoreria';
import { VistaDelPago } from './vista-del-pago';

const PESTANAS = [
  { clave: 'aprobadas', titulo: 'Aprobadas' },
  { clave: 'pagadas', titulo: 'Pagadas' },
  { clave: 'pagos', titulo: 'Pagos' },
  { clave: 'cortes', titulo: 'Cortes' },
  // Spec 046, RF-93: el gasto que antes mostraba Compras, para quien lo ve (`veElGasto`).
  { clave: 'gasto', titulo: 'Gasto' },
] as const;

export default function PantallaTesoreria() {
  const persona = usePersona();
  const [pestana, setPestana] = useParametroDeDireccion('pestana', 'aprobadas');
  const [abierta, setAbierta] = useParametroDeDireccion('abierta', '');
  const [solicitud, setSolicitud] = useParametroDeDireccion('solicitud', '');
  const abrir = (r: RequisicionEnTesoreria) => setAbierta(`${r.clase}:${r.id}`);

  const [clase, id] = abierta.split(':');
  // Spec 058 (RF-19, RF-24, RF-28): aquí se registra y se anula la compra, y se paga cada una.
  if (id && clase === 'compra') {
    return (
      <VistaDeLaSolicitud
        id={id}
        volverA="Tesorería"
        alVolver={() => setAbierta('')}
        enTesoreria
        accionesExtra={(s, listo) => <PasosDeGerencia solicitud={s} listo={listo} donde="tesoreria" />}
        accionesDeLaCompra={(c, s, listo) => <PagarLaCompra compra={c} solicitud={s} listo={listo} />}
      />
    );
  }
  if (id && clase === 'occ') return <VistaDeRequisicionOcc id={id} volverA="Tesorería" alVolver={() => setAbierta('')} />;
  if ((id && clase === 'pago') || solicitud) {
    const cerrar = () => (solicitud ? setSolicitud('') : setAbierta(''));
    return (
      <VistaDelPago
        id={solicitud || id}
        volverA="Tesorería"
        alVolver={cerrar}
        accionesExtra={(s, listo) => <PasosDeTesoreria solicitud={s} listo={listo} donde="tesoreria" />}
      />
    );
  }
  const pestanas = PESTANAS.filter(
    (p) => (p.clave !== 'pagos' || veLosPagos(persona.rol)) && (p.clave !== 'gasto' || veElGasto(persona.rol)),
  );
  const elegida = pestanas.some((p) => p.clave === pestana) ? pestana : 'aprobadas';
  return (
    <View style={estilos.pantalla}>
      <View style={estilos.pestanas}>
        <Acciones>
          {pestanas.map((p) => (
            <Boton key={p.clave} titulo={p.titulo} tono={elegida === p.clave ? 'primario' : 'secundario'} onPress={() => setPestana(p.clave)} />
          ))}
        </Acciones>
      </View>
      {elegida === 'pagadas' ? (
        <PantallaPagadas alAbrir={abrir} />
      ) : elegida === 'pagos' ? (
        <PantallaPagos alAbrir={setSolicitud} />
      ) : elegida === 'cortes' ? (
        <PantallaCortes />
      ) : elegida === 'gasto' ? (
        <PantallaGasto />
      ) : (
        <PantallaAprobadas alAbrir={abrir} />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: Panel.fondo },
  // Con el mismo margen que el marco de la pantalla de debajo, como en Recursos Humanos.
  pestanas: { paddingHorizontal: Spacing.four, paddingTop: Spacing.four },
});
