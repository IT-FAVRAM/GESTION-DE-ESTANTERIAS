/**
 * Artículos activos de toda la nave, en memoria, tal como llegan del listener
 * en vivo de `bidirectionalSync`. El buscador los usa como índice: es instantáneo,
 * no gasta lecturas y encuentra por cualquier trozo del código.
 *
 * Se guarda una función en vez del array para no convertir los ~1000 documentos
 * en cada cambio de la nave: solo se hace al buscar, y una vez por snapshot.
 */

import type { ItemDoc } from '../schema/locations';

type ItemsSource = () => ItemDoc[];

let source: ItemsSource | null = null;
let cached: ItemDoc[] | null = null;
const listeners = new Set<() => void>();

export const publishLiveItems = (next: ItemsSource | null): void => {
  source = next;
  cached = null;
  listeners.forEach((listener) => listener());
};

/** null = todavía no hay datos en vivo (o el listener se paró o falló). */
export const getLiveItems = (): ItemDoc[] | null => {
  if (!source) return null;
  if (!cached) cached = source();
  return cached;
};

export const subscribeLiveItems = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
