/**
 * «Registrar pago» en la fila de cada compra del detalle de una requisición abierta en Tesorería
 * (spec 058, RF-28, RF-28a, D7).
 *
 * Cada pago es de una compra concreta, como desde la 036: lo pagado de la requisición es la suma de
 * lo pagado de sus compras, y el saldo que se le propone a la Auxiliar es el de esa compra. La
 * ventana es la misma de «Compras por pagar», que la 058 retiró, y la misma regla del servidor
 * (`faltasDelPago`) dice que no se paga de más.
 *
 * Vive en Tesorería y entra al detalle por `accionesDeLaCompra`: así el detalle de Compras no
 * importa nada de Tesorería, que ya importa de él.
 */
import { useState } from 'react';

import { api } from '@/features/panel/cliente-api';
import { Boton } from '@/features/panel/componentes';
import type { SolicitudDetallada } from '@/features/panel/contratos';
import { usePersona } from '@/features/panel/sesion';
import { alcanza } from '@/shared/rules/permisos';
import { enPesos } from '@/shared/rules/pesos';

import { VentanaDePago } from './pasos-de-tesoreria';

type Compra = SolicitudDetallada['compras'][number];

export function PagarLaCompra({ compra: c, solicitud: s, listo }: { compra: Compra; solicitud: SolicitudDetallada; listo: (mensaje: string) => void }) {
  const persona = usePersona();
  const [abierta, setAbierta] = useState(false);
  if (c.anulada || c.valor === undefined || c.pagado === undefined || !alcanza(persona.rol, 'tesoreria', 'escribir')) return null;
  const falta = c.valor - c.pagado;
  if (falta <= 0) return null;
  return (
    <>
      <Boton titulo="Registrar pago" tono="secundario" onPress={() => setAbierta(true)} />
      {abierta ? (
        <VentanaDePago
          codigo={`${s.codigo} · ${c.proveedor}`}
          falta={falta}
          beneficiario={c.proveedor}
          de={{ solicitudId: s.id }}
          registrar={async (pago) => {
            const r = await api.tesoreria.pagarCompra(c.id, pago);
            return r.pago === 'pagada'
              ? `Pago de ${enPesos(Number(pago.valor))} registrado. La compra de ${c.proveedor} quedó pagada.`
              : `Pago de ${enPesos(Number(pago.valor))} registrado. Faltan ${enPesos(falta - Number(pago.valor))}.`;
          }}
          alCerrar={() => setAbierta(false)}
          alPagar={(mensaje) => {
            setAbierta(false);
            listo(mensaje);
          }}
        />
      ) : null}
    </>
  );
}
