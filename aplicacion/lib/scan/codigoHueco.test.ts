import { describe, expect, it } from 'vitest';
import { leerCodigoHueco, nombreHueco, pareceCodigoHueco } from './codigoHueco';

describe('QR de hueco', () => {
  it('lee el formato de las etiquetas impresas', () => {
    expect(leerCodigoHueco('UB:SOL/001')).toEqual({ shelfCode: 'SOL', position: '001' });
    expect(leerCodigoHueco('UB:PRE/URG MEC-PRE 001')).toEqual({ shelfCode: 'PRE', position: 'URG MEC-PRE 001' });
    expect(leerCodigoHueco('UB:MT2/MAT. MEC 032')).toEqual({ shelfCode: 'MT2', position: 'MAT. MEC 032' });
  });

  it('tolera una pistola con otra distribución de teclado (Ñ por : y - por /)', () => {
    expect(leerCodigoHueco('UBÑSOL-001')).toEqual({ shelfCode: 'SOL', position: '001' });
    expect(leerCodigoHueco('  ub:sol/001  ')).toEqual({ shelfCode: 'SOL', position: '001' });
  });

  it('rechaza huecos o estanterías que no existen', () => {
    expect(leerCodigoHueco('UB:SOL/999')).toBeNull();
    expect(leerCodigoHueco('UB:XXX/001')).toBeNull();
    expect(leerCodigoHueco('UB:SOL')).toBeNull();
    expect(leerCodigoHueco('CL34712023 | OF25-07221')).toBeNull();
    expect(leerCodigoHueco('')).toBeNull();
  });

  it('distingue un QR de hueco de una etiqueta de artículo', () => {
    expect(pareceCodigoHueco('UB:SOL/999')).toBe(true);
    expect(pareceCodigoHueco('CL34712023 // OF25-07221')).toBe(false);
    expect(nombreHueco({ shelfCode: 'SOL', position: '001' })).toBe('SOL 001');
  });
});
