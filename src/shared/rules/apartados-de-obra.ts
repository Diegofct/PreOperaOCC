/**
 * Cómo se lee en la bitácora de una obra un renglón de WhatsApp sin confirmar (spec 060).
 * Funciones puras, sin I/O.
 *
 * ── Lo escrito y lo reconocido, juntos ──
 *
 * Un renglón puede tener ya su equipo y faltarle la lectura, o al revés. Se muestra el nombre del
 * panel si se sabe cuál es, y al lado lo que escribieron: quien revisa tiene que poder ver si el
 * sistema entendió bien.
 *
 * ── Por qué los nombres llegan de fuera ──
 *
 * El renglón guarda ids. La pantalla, los reportes y el asistente ya tienen a mano los equipos y
 * las personas; si esta regla los buscara, dejaría de poder usarse en los tres. Un id sin nombre
 * no se muestra: sale lo escrito.
 */
import { nombreDeClima, nombreDeEnsayo, nombreDeNovedad } from '@/shared/catalogos/bitacora';

import { aDecimal, formatearCantidad } from './almacen';
import { DESTINO_OBRA, formatearAbscisa } from './cantera';
import { CLASES_DE_MANTENIMIENTO, NOMBRE_DE_CLASE } from './mantenimiento';
import { claveDeNombreEnWhatsapp } from './whatsapp';

/** Cómo se nombra cada sección de un reporte de obra. */
export const NOMBRE_DE_SECCION_DE_OBRA: Record<string, string> = {
  viajes: 'Viaje de cantera',
  personal: 'Persona',
  maquinaria: 'Máquina',
  clima: 'Clima',
  actividades: 'Actividad',
  ensayos: 'Ensayo',
  almacen: 'Almacén',
  // Spec 030, RF-40.
  mantenimientos: 'Mantenimiento',
  notas: 'Nota',
  fecha: 'Fecha del reporte',
  bitacora: 'Bitácora',
  mensaje: 'Mensaje',
  // Spec 027, RF-21: la foto que llegó con la bitácora de su día ya cerrada.
  fotos: 'Foto',
};

/** Los nombres que el renglón no trae, por id; `undefined` si no se conoce. */
export interface NombresDeLaObra {
  equipo: (id: string) => string | undefined;
  persona: (id: string) => string | undefined;
}

type Datos = Record<string, unknown>;

function escritoEn(datos: Datos | null, campo: string): string {
  const valor = datos?.[campo];
  return typeof valor === 'string' || typeof valor === 'number' ? String(valor).trim() : '';
}

/** «Motoniveladora CASE «la moto»»: el nombre del panel y lo escrito, si no dicen lo mismo. */
function conLoEscrito(nombre: string | undefined, escrito: string): string {
  if (!nombre) return escrito;
  const yaLoDice = claveDeNombreEnWhatsapp(nombre).includes(claveDeNombreEnWhatsapp(escrito));
  return escrito && !yaLoDice ? `${nombre} «${escrito}»` : nombre;
}

/** «07:00 a 16:00», «desde las 07:00» o «hasta las 16:00». */
function horario(desde: string, hasta: string): string {
  if (desde && hasta) return `${desde} a ${hasta}`;
  return desde ? `desde las ${desde}` : hasta ? `hasta las ${hasta}` : '';
}

function abscisa(valor: unknown): string {
  const { pr, metros } = (valor ?? {}) as { pr?: unknown; metros?: unknown };
  return typeof pr === 'number' && typeof metros === 'number' ? formatearAbscisa(pr, metros) : '';
}

function ubicacion(valor: unknown): string {
  if (!valor || typeof valor !== 'object') return '';
  if ('lugar' in valor) return typeof valor.lugar === 'string' ? valor.lugar : '';
  if ('desde' in valor && 'hasta' in valor) return [abscisa(valor.desde), abscisa(valor.hasta)].filter(Boolean).join(' a ');
  return abscisa(valor);
}

/** El título y el detalle de un renglón, para leerlo sin abrir el mensaje. */
export function lecturaDelApartadoDeObra(
  seccion: string,
  datos: Datos | null,
  nombres: NombresDeLaObra,
): { titulo: string; detalle: string } {
  const de = (campo: string) => escritoEn(datos, campo);
  const con = (antes: string, valor: string, despues = '') => (valor ? `${antes}${valor}${despues}` : '');
  const equipo = (escrito: string) => conLoEscrito(nombres.equipo(de('vehiculoId')), escrito) || 'Equipo sin indicar';
  const persona = (id: string, escrito: string) => conLoEscrito(nombres.persona(de(id)), escrito);
  const junto = (titulo: string, partes: string[]) => ({ titulo, detalle: partes.filter((p) => p !== '').join(' · ') });

  switch (seccion) {
    case 'maquinaria': {
      const unidad = de('unidad') === 'odometro' ? ' km' : de('unidad') === 'horometro' ? ' h' : '';
      return junto(equipo(de('escrito')), [
        con('Inició en ', de('medidorInicial'), unidad),
        con('Terminó en ', de('medidorFinal'), unidad),
        con('Operador: ', persona('operadorId', de('operadorEscrito'))),
        de('observaciones'),
      ]);
    }
    case 'personal':
      return junto(persona('usuarioId', de('escrito')) || 'Persona sin indicar', [
        horario(de('entrada'), de('salida')),
        con('Laboradas: ', de('horasLaboradas'), ' h'),
        con('Extra diurnas: ', de('extraDiurnas'), ' h'),
        con('Extra nocturnas: ', de('extraNocturnas'), ' h'),
        de('novedad') ? nombreDeNovedad(de('novedad')) : '',
        de('observaciones'),
      ]);
    case 'actividades': {
      const item = de('itemEscrito');
      const texto = de('texto') || de('descripcion');
      return junto([con('Ítem ', item), texto].filter(Boolean).join(': ') || 'Actividad sin indicar', [
        con('Cantidad: ', de('cantidad'), con(' ', de('unidad'))),
        con('Capítulo: ', de('capituloEscrito')),
        de('descripcion') === texto ? '' : de('descripcion'),
      ]);
    }
    case 'clima':
      return junto(de('condicion') ? nombreDeClima(de('condicion')) : 'Clima sin indicar', [horario(de('desde'), de('hasta'))]);
    case 'ensayos':
      return junto(conLoEscrito(de('ensayo') ? nombreDeEnsayo(de('ensayo')) : undefined, de('escrito')) || 'Ensayo sin indicar', [
        horario(de('horaInicio'), de('horaFin')),
        con('Edad: ', de('edadDias'), ' días'),
        con('Resultado: ', de('resultado'), con(' ', de('unidad'))),
        de('cumple') === 'si' ? 'Cumple' : de('cumple') === 'no' ? 'No cumple' : '',
        con('Responsable: ', de('responsable')),
        ubicacion(datos?.ubicacion),
        de('observacion'),
      ]);
    case 'viajes': {
      const aLaObra = de('destino') === DESTINO_OBRA;
      const destino = aLaObra ? ['la obra', abscisa(datos)].filter(Boolean).join(', ') : de('destinoEscrito');
      return junto(conLoEscrito(nombres.equipo(de('vehiculoId')), de('placaEscrita')) || 'Volqueta sin indicar', [
        con('Vale ', de('vale')),
        de('hora'),
        con('Material: ', de('materialEscrito')),
        con('Origen: ', de('origenEscrito')),
        con('Destino: ', destino),
        con('Conductor: ', persona('conductorId', de('conductorEscrito'))),
      ]);
    }
    case 'almacen': {
      // La cantidad del inventario va en centésimas.
      const centesimas = datos?.cantidad;
      const cuanto =
        typeof centesimas !== 'number'
          ? ''
          : de('unidad')
            ? formatearCantidad(centesimas, de('unidad'))
            : `${Number(aDecimal(centesimas))} ${de('unidadEscrita')}`.trim();
      return junto(`${de('tipo') === 'salida' ? 'Salida' : 'Ingreso'}: ${de('escrito') || 'material sin indicar'}`, [
        con('Cantidad: ', cuanto),
        con(de('tipo') === 'salida' ? 'Recibió: ' : 'Entregó: ', de('responsable')),
        con('Para: ', de('paraQue')),
        de('observacion'),
      ]);
    }
    case 'mantenimientos': {
      const clase = CLASES_DE_MANTENIMIENTO.find((c) => c === de('clase'));
      return junto(equipo(de('escrito')), [
        clase ? NOMBRE_DE_CLASE[clase] : '',
        con('Lectura: ', de('lectura')),
        de('descripcion'),
        datos?.resuelto === true ? 'Ya quedó reparada' : '',
      ]);
    }
    case 'notas':
      return { titulo: 'Nota', detalle: de('notas') };
    default:
      break;
  }
  if (Array.isArray(datos?.renglones)) {
    // Un mensaje entero del anexo: una línea por renglón, con esta misma función (060/RF-52).
    const lineas = (datos.renglones as { seccion: string; datos: Datos | null }[]).map((r) => {
      const { titulo, detalle } = lecturaDelApartadoDeObra(r.seccion, r.datos, nombres);
      const que = r.seccion === 'notas' ? titulo : `${NOMBRE_DE_SECCION_DE_OBRA[r.seccion] ?? r.seccion}, ${titulo}`;
      return detalle ? `${que}: ${detalle}` : que;
    });
    return { titulo: 'Lo que se reconoció del mensaje', detalle: lineas.join('\n') };
  }
  return { titulo: NOMBRE_DE_SECCION_DE_OBRA[seccion] ?? 'Reporte', detalle: '' };
}
