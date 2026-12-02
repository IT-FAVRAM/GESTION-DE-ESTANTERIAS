/**
 * reprocesosApi — API para gestionar reprocesos de Calidad
 * Gestor de Estanterías WMS v3.0
 * 
 * Permite actualizar cantidad e importe unitario en ubicaciones
 * de reproceso (CAL 001-022).
 */

import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';

/**
 * Actualiza la cantidad e importe de un artículo en reprocesos.
 * Solo CALIDAD, ADMIN y SUPERADMIN pueden llamar a esta función.
 */
export const updateReproceso = async (
  position: string,
  presenceId: string,
  articleCode: string,
  orderFab: string,
  quantity: number,
): Promise<boolean> => {
  try {
    const fn = httpsCallable(functions, 'updateReproceso');
    await fn({
      payload: {
        position,
        presenceId,
        articleCode,
        orderFab,
        quantity,
      },
    });
    return true;
  } catch (err) {
    console.error('[reprocesosApi] Error actualizando reproceso:', err);
    return false;
  }
};

/**
 * Total de piezas en reprocesos (solo cuenta items con quantity > 0).
 * La app no maneja importes (decisión de Dani, 02/12/2026).
 */
export const calcReprocesosTotal = (
  locationItems: Array<{ quantity?: number }>
): { totalPiezas: number } => {
  let totalPiezas = 0;
  for (const item of locationItems) {
    totalPiezas += Math.max(item.quantity ?? 0, 0);
  }
  return { totalPiezas };
};


