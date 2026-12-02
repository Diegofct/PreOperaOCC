/**
 * Leer los bytes de un archivo, sin saber de dónde vienen (spec 052, RF-7, RF-12, RF-14, RF-15;
 * y spec 053, RF-2, RF-64).
 *
 * Nació dentro de `leer.ts`, el pulso del Drive, y se sacó aquí en la spec 053 para que los
 * adjuntos de un correo se lean con **lo mismo** que los documentos del Drive: un Word adjunto a
 * un oficio no se lee distinto de un Word del Drive. Aquí no hay versiones, ni filas, ni pulso:
 * entran unos bytes con su clase y salen sus páginas, o el motivo por el que no se leyeron, y lo
 * que costó.
 *
 * Word, Excel y texto se leen **en el servidor, sin IA**, con los lectores que ya existen
 * (`leerWord` y `libroConNombres`). Los PDF y las imágenes los **transcribe la IA**
 * (`leer-con-ia.ts`): quien llama decide antes si el freno de su módulo deja gastar. Lo que no
 * se lee —video, audio, zip— vuelve con «tipo no admitido».
 *
 * Solo servidor.
 */
import { leerWord } from '@/features/asistente/servidor/leer-word';
import { libroConNombres } from '@/features/presupuestos/servidor/leer-excel';
import { esOfficeViejo } from '@/shared/rules/archivos-subidos';
import { MOTIVO_TIPO_NO_ADMITIDO, paginasDelLibro, paginasDelTexto, type ClaseDeArchivoDelDrive } from '@/shared/rules/drive';

import { transcribirImagen, transcribirPdf, type Tokens, type Transcripcion } from './leer-con-ia';

export const SIN_GASTO: Tokens = { tokensEntrada: 0, tokensSalida: 0 };

/** Lee un archivo sin IA. Lanza solo si algo inesperado falla: eso no es culpa del archivo. */
export async function leerSinIa(clase: ClaseDeArchivoDelDrive, bytes: Uint8Array<ArrayBuffer>): Promise<Transcripcion> {
  switch (clase) {
    case 'texto':
      return { paginas: paginasDelTexto(new TextDecoder('utf-8').decode(bytes)), ...SIN_GASTO };
    case 'word': {
      const leido = await leerWord(bytes);
      return 'error' in leido ? { motivo: leido.error, ...SIN_GASTO } : { paginas: paginasDelTexto(leido.texto), ...SIN_GASTO };
    }
    case 'excel': {
      // Los .xls y los .xlsx con contraseña son un contenedor OLE, que `exceljs` no abre.
      if (esOfficeViejo(bytes)) {
        return { motivo: 'es un Excel antiguo (.xls) o tiene contraseña; guárdelo como .xlsx o PDF', ...SIN_GASTO };
      }
      try {
        const hojas = await libroConNombres(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
        return { paginas: paginasDelLibro(hojas), ...SIN_GASTO };
      } catch (fallo) {
        return { motivo: `no se pudo abrir (${fallo instanceof Error ? fallo.message : 'dañado'})`, ...SIN_GASTO };
      }
    }
    default:
      return { motivo: MOTIVO_TIPO_NO_ADMITIDO, ...SIN_GASTO };
  }
}

/** Lee unos bytes según su clase: con la IA los PDF y las imágenes, sin ella lo demás. */
export function leerBytes(clase: ClaseDeArchivoDelDrive, bytes: Uint8Array<ArrayBuffer>, mime: string, nombre: string) {
  if (clase === 'pdf') return transcribirPdf(bytes, nombre);
  if (clase === 'imagen') return transcribirImagen(bytes, mime, nombre);
  return leerSinIa(clase, bytes);
}
