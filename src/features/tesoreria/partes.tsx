/**
 * Cómo se ve el estado de una solicitud de pago (spec 037), en su detalle. Desde la 058 la lista de
 * Tesorería es Aprobadas, con su propio estado; con «Solicitudes de pago» se fueron de aquí cómo se
 * decía el valor y de qué se buscaba.
 */
import { Etiqueta } from '@/features/panel/componentes';
import { nombreDeEstadoDePago, type EstadoDePago } from '@/shared/rules/pagos';

/** El color de cada estado: lo que espera a alguien llama la atención; lo cerrado, no. */
const TONO_DEL_ESTADO: Record<EstadoDePago, 'neutro' | 'atencion' | 'malo' | 'bueno'> = {
  enviada: 'atencion',
  devuelta: 'atencion',
  aprobada: 'bueno',
  pagada_en_parte: 'atencion',
  pagada: 'neutro',
  rechazada: 'malo',
  cancelada: 'neutro',
};

export function EstadoDelPago({ estado }: { estado: EstadoDePago }) {
  return <Etiqueta tono={TONO_DEL_ESTADO[estado]}>{nombreDeEstadoDePago(estado)}</Etiqueta>;
}

