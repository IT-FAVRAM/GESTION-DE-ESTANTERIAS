import { describe, expect, it } from 'vitest';
import { siguienteFoco } from './siguienteFoco';

describe('foco dentro del diálogo', () => {
  it('Tab avanza y da la vuelta al final', () => {
    expect(siguienteFoco(3, 0, false)).toBe(1);
    expect(siguienteFoco(3, 2, false)).toBe(0);
  });
  it('Mayús+Tab retrocede y da la vuelta al principio', () => {
    expect(siguienteFoco(3, 2, true)).toBe(1);
    expect(siguienteFoco(3, 0, true)).toBe(2);
  });
  it('con un solo botón, el foco se queda en él', () => {
    expect(siguienteFoco(1, 0, false)).toBe(0);
    expect(siguienteFoco(1, 0, true)).toBe(0);
  });
  it('si el foco está fuera, entra por un extremo; sin enfocables no se mueve', () => {
    expect(siguienteFoco(2, -1, false)).toBe(0);
    expect(siguienteFoco(2, -1, true)).toBe(1);
    expect(siguienteFoco(0, -1, false)).toBeNull();
  });
});
