import { describe, expect, it } from 'vitest';
import { reuseUnchangedLocations } from './reuseLocations';
import type { ShelfLocationState } from './schema/locations';

const loc = (position: string, articleCode?: string): ShelfLocationState => ({
  position,
  locationId: `REP-${position}`,
  isEmpty: !articleCode,
  items: articleCode ? [{ articleCode, orderFab: 'OF26-00001' } as any] : [],
});

describe('reuseUnchangedLocations', () => {
  it('devuelve la misma lista si no ha cambiado nada', () => {
    const previous = [loc('001', 'A'), loc('002')];
    const next = [loc('001', 'A'), loc('002')];
    expect(reuseUnchangedLocations(previous, next)).toBe(previous);
  });

  it('conserva los objetos de las ubicaciones que no cambian', () => {
    const previous = [loc('001', 'A'), loc('002'), loc('003', 'C')];
    const next = [loc('001', 'A'), loc('002', 'B'), loc('003', 'C')];
    const result = reuseUnchangedLocations(previous, next);
    expect(result).not.toBe(previous);
    expect(result[0]).toBe(previous[0]);
    expect(result[1]).toBe(next[1]);
    expect(result[2]).toBe(previous[2]);
  });

  it('detecta cambios de nota y de fotos', () => {
    const previous = [loc('001', 'A')];
    expect(reuseUnchangedLocations(previous, [{ ...loc('001', 'A'), nota: 'roto' }])[0].nota).toBe('roto');
    expect(reuseUnchangedLocations(previous, [{ ...loc('001', 'A'), photos: [{ url: 'x' } as any] }])[0].photos).toHaveLength(1);
  });

  it('una ubicación que aparece o desaparece cambia la lista', () => {
    const previous = [loc('001', 'A'), loc('002')];
    expect(reuseUnchangedLocations(previous, [loc('001', 'A')])).toHaveLength(1);
    expect(reuseUnchangedLocations(previous, [...previous, loc('003')])).toHaveLength(3);
  });

  it('sin datos previos devuelve lo nuevo', () => {
    const next = [loc('001', 'A')];
    expect(reuseUnchangedLocations([], next)).toBe(next);
  });
});
