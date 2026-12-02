import { describe, expect, it } from 'vitest';
import { ALL_SHELVES, generatePositions } from '../schema/shelves';
import { HUECOS_POR_ESTANTERIA, existeHueco } from '../../../servidor/src/huecosValidos';

describe('huecos que conoce el servidor', () => {
  it('coinciden con las estanterías de la app (si cambian, hay que regenerar huecosValidos.ts)', () => {
    const app = Object.fromEntries(ALL_SHELVES.map((s) => [s.code, generatePositions(s)]));
    expect(HUECOS_POR_ESTANTERIA).toEqual(app);
  });

  it('suman los 460 huecos de la fábrica', () => {
    const total = Object.values(HUECOS_POR_ESTANTERIA).reduce((n, h) => n + h.length, 0);
    expect(total).toBe(460);
  });

  it('acepta huecos reales, también los de Mecanizado con cualquiera de sus nombres', () => {
    expect(existeHueco('SOL', '001')).toBe(true);
    expect(existeHueco('PRE', '031')).toBe(true);
    expect(existeHueco('MEC', '031')).toBe(true);
    expect(existeHueco('PRE', 'URG MEC-PRE 001')).toBe(true);
    expect(existeHueco('CAM', 'SUELO AMADA')).toBe(true);
  });

  it('rechaza lo que no existe', () => {
    expect(existeHueco('SOL', '999')).toBe(false);
    expect(existeHueco('PRE', '012')).toBe(false);
    expect(existeHueco('XXX', '001')).toBe(false);
    expect(existeHueco('SOL', '')).toBe(false);
  });
});
