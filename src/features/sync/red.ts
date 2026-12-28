/** Lo que el motor necesita saber de la red del teléfono. */
import * as Network from 'expo-network';

/**
 * ¿Hay alguna red? Si no se puede leer, se dice que sí: intentar de más cuesta
 * una petición, y no intentar puede dejar un registro sin salir.
 *
 * No mira `isInternetReachable`. Android lo da por falso en una red que no le deja
 * comprobar su propio servidor, y el nuestro puede contestar igual.
 */
export async function hayRed(): Promise<boolean> {
  try {
    return (await Network.getNetworkStateAsync()).isConnected !== false;
  } catch {
    return true;
  }
}

/**
 * Llama solo cuando la red **cambia y hay alguna**: se conectó, pasó de datos a
 * WiFi, o Android confirmó que tiene internet.
 *
 * El aviso del sistema llega también con cada variación de la intensidad de la
 * señal, varias veces por minuto con el operador caminando. Sin este filtro cada
 * una lanzaría una sincronización entera.
 */
export function alCambiarDeRed(accion: () => void): () => void {
  let anterior: string | null = null;
  const suscripcion = Network.addNetworkStateListener((estado) => {
    const actual = `${estado.type}|${estado.isConnected}|${estado.isInternetReachable}`;
    if (actual === anterior) return;
    anterior = actual;
    if (estado.isConnected) accion();
  });
  return () => suscripcion.remove();
}
