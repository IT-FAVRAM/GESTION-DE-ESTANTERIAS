import { describe, expect, it } from 'vitest';
import { comparePositions, compactCode, orderFabPrefixes, scoreItem, searchTermsOf } from './itemSearch';

const item = (articleCode: string, orderFab: string) => ({ articleCode, orderFab });

describe('searchTermsOf', () => {
  it('separa palabras y quita separadores', () => {
    expect(searchTermsOf('  cl347  of26-05481 ')).toEqual(['CL347', 'OF2605481']);
    expect(searchTermsOf(' - / ')).toEqual([]);
  });
});

describe('scoreItem', () => {
  it('encuentra por cualquier trozo del artículo', () => {
    expect(scoreItem(item('CL34712023', 'OF25-07221'), searchTermsOf('712023'))).toBeGreaterThan(0);
    expect(scoreItem(item('27894-05', 'OF26-05315'), searchTermsOf('2789405'))).toBeGreaterThan(0);
  });

  it('el número de la hoja de ruta encuentra la OF de cualquier año', () => {
    expect(scoreItem(item('A1', 'OF26-05481'), searchTermsOf('05481'))).toBeGreaterThan(0);
    expect(scoreItem(item('A1', 'OF25-05481'), searchTermsOf('05481'))).toBeGreaterThan(0);
    expect(scoreItem(item('A1', 'OF26-05482'), searchTermsOf('05481'))).toBe(0);
  });

  it('acepta la OF con o sin guion y en minúsculas', () => {
    expect(scoreItem(item('A1', 'OF26-05481'), searchTermsOf('of26-05481'))).toBeGreaterThan(0);
    expect(scoreItem(item('A1', 'OF26-05481'), searchTermsOf('of2605481'))).toBeGreaterThan(0);
    expect(scoreItem(item('A1', 'OF26-05481'), searchTermsOf('26 05481'))).toBeGreaterThan(0);
  });

  it('varias palabras: tienen que estar todas', () => {
    expect(scoreItem(item('CL347', 'OF26-05481'), searchTermsOf('CL347 05481'))).toBeGreaterThan(0);
    expect(scoreItem(item('CL347', 'OF26-05481'), searchTermsOf('CL347 99999'))).toBe(0);
  });

  it('lo exacto y lo que empieza por la búsqueda puntúa más que un trozo suelto', () => {
    const t = searchTermsOf('1234');
    const exacto = scoreItem(item('1234', 'OF26-00001'), t);
    const principio = scoreItem(item('12345', 'OF26-00001'), t);
    const trozo = scoreItem(item('X1234Y', 'OF26-00001'), t);
    expect(exacto).toBeGreaterThan(principio);
    expect(principio).toBeGreaterThan(trozo);
    expect(trozo).toBeGreaterThan(0);
  });

  it('búsqueda vacía no coincide con nada', () => {
    expect(scoreItem(item('A1', 'OF26-1'), [])).toBe(0);
  });
});

describe('comparePositions', () => {
  it('ordena en natural, también las posiciones con nombre', () => {
    expect(['10', '2', '001', '9'].sort(comparePositions)).toEqual(['001', '2', '9', '10']);
    expect(['MAT. MEC 012', 'MAT. MEC 003'].sort(comparePositions)).toEqual(['MAT. MEC 003', 'MAT. MEC 012']);
  });
});

describe('orderFabPrefixes', () => {
  const now = new Date('2026-12-10T10:00:00');
  it('un número de 5 dígitos se prueba en tres años', () => {
    expect(orderFabPrefixes('05481', now)).toEqual(['OF26-05481', 'OF25-05481', 'OF24-05481']);
  });
  it('26-054 y of26054 se completan con OF y guion', () => {
    expect(orderFabPrefixes('26-054', now)).toEqual(['OF26-054']);
    expect(orderFabPrefixes('of26054', now)).toEqual(['OF26-054']);
  });
  it('otro texto va tal cual en mayúsculas', () => {
    expect(orderFabPrefixes('cl34', now)).toEqual(['CL34']);
  });
});

describe('compactCode', () => {
  it('quita separadores y pasa a mayúsculas', () => {
    expect(compactCode(' of26-05 481 ')).toBe('OF2605481');
  });
});
