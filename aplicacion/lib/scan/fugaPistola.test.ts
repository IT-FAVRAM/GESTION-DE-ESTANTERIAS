import { describe, expect, it } from 'vitest';
import { hayVentanaEncima, valorSinFuga } from './fugaPistola';

describe('primer carácter de la pistola', () => {
  it('quita solo lo que se coló: el campo vuelve a lo que tenía', () => {
    expect(valorSinFuga('', 'C', 'C')).toBe('');
    expect(valorSinFuga('abc', 'abcC', 'C')).toBe('abc');
  });
  it('si el campo cambió por otra razón, no toca nada', () => {
    expect(valorSinFuga('abc', 'abcCx', 'C')).toBeNull();
    expect(valorSinFuga('abc', 'abc', 'C')).toBeNull();
  });
});

describe('ventana encima', () => {
  it('ignora la pistola si hay una modal que no es la permitida', () => {
    expect(hayVentanaEncima([])).toBe(false);
    expect(hayVentanaEncima([{ permitida: true }])).toBe(false);
    expect(hayVentanaEncima([{ permitida: true }, { permitida: false }])).toBe(true);
  });
});
