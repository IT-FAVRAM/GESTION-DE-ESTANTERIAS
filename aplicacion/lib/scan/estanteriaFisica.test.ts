import { describe, expect, it } from 'vitest';
import { estanteriaFisica } from './estanteriaFisica';

describe('estantería física (PRE y MEC son una sola en pantalla)', () => {
  it('los huecos 014-046 viven en MEC y 001-009 en PRE', () => {
    expect(estanteriaFisica('PRE', '031')).toBe('MEC');
    expect(estanteriaFisica('PRE', '014')).toBe('MEC');
    expect(estanteriaFisica('PRE', '046')).toBe('MEC');
    expect(estanteriaFisica('PRE', '001')).toBe('PRE');
    expect(estanteriaFisica('PRE', '009')).toBe('PRE');
  });

  it('el resto de estanterías y los huecos con nombre no cambian', () => {
    expect(estanteriaFisica('SOL', '031')).toBe('SOL');
    expect(estanteriaFisica('PRE', 'URG MEC-PRE 001')).toBe('PRE');
  });
});
