/**
 * Qué red necesita cada imagen.
 *
 * Aparte de `subir.ts` porque lo pregunta también la cola, antes de decidir qué
 * sale (spec 062, RF-30), y la cola no tiene por qué cargar con el lector de
 * archivos. La decisión de fondo —las fotos esperan una WiFi para no gastar el
 * plan de datos del operador, la firma sube siempre— está contada en `subir.ts`.
 */
import * as Network from 'expo-network';

/** Todas menos la firma, que es lo que hace válida el acta y pesa 30 KB. */
export function soloConWifi(proposito: string): boolean {
  return proposito !== 'firma_operador';
}

/**
 * ¿Hay WiFi ahora mismo?
 *
 * Si no se puede leer el estado de la red, se dice que sí. Quedarse esperando una
 * WiFi que nunca se confirma sería peor que gastar unos KB: la evidencia se
 * quedaría en el teléfono indefinidamente y nadie se enteraría.
 */
export async function hayWifi(): Promise<boolean> {
  try {
    const estado = await Network.getNetworkStateAsync();
    return estado.type === Network.NetworkStateType.WIFI;
  } catch {
    return true;
  }
}
