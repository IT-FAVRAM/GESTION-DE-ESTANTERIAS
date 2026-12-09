import type { ShelfLocationState } from './schema/locations';

const sameLocation = (a: ShelfLocationState, b: ShelfLocationState): boolean =>
  a.position === b.position
  && a.locationId === b.locationId
  && a.isEmpty === b.isEmpty
  && a.nota === b.nota
  && JSON.stringify(a.items) === JSON.stringify(b.items)
  && JSON.stringify(a.photos ?? null) === JSON.stringify(b.photos ?? null);

/**
 * Cada cambio en la nave trae un snapshot con TODAS las ubicaciones de la estantería, y
 * hasta ahora se creaban objetos nuevos para todas: se repintaba toda la rejilla aunque
 * solo hubiera cambiado un hueco. Aquí se conserva el objeto anterior de cada ubicación
 * que no ha cambiado (así `React.memo` de las celdas sirve de algo) y, si no ha cambiado
 * ninguna, se devuelve la misma lista (sin repintar nada).
 */
export const reuseUnchangedLocations = (
  previous: ShelfLocationState[],
  next: ShelfLocationState[],
): ShelfLocationState[] => {
  if (previous.length === 0) return next;
  const previousByKey = new Map(previous.map((location) => [location.locationId || location.position, location]));
  const merged = next.map((location) => {
    const old = previousByKey.get(location.locationId || location.position);
    return old && sameLocation(old, location) ? old : location;
  });
  const identical = merged.length === previous.length && merged.every((location, index) => location === previous[index]);
  return identical ? previous : merged;
};
