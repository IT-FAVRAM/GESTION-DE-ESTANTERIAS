import { describe, expect, it, vi } from 'vitest';
import { extractBareOfDigits, isClosedEstado, ofsForNumber, resolveOfByNumber } from './ofNumberResolver';
import type { OfLookupResult } from './ofLookupApi';

vi.mock('./ofLookupApi', () => ({ lookupArticleByOf: vi.fn() }));

const NOW = new Date('2026-12-10T10:00:00');
const found = (of: string, code: string, estado: string | null): OfLookupResult =>
  ({ kind: 'found', of, article: { code, estado } });
const lookupFrom = (map: Record<string, OfLookupResult>) =>
  async (of: string): Promise<OfLookupResult> => map[of] ?? { kind: 'not_found', of };

describe('extractBareOfDigits', () => {
  it('acepta 5 dígitos, con o sin asteriscos del Code39', () => {
    expect(extractBareOfDigits('05481')).toBe('05481');
    expect(extractBareOfDigits('*05481*')).toBe('05481');
    expect(extractBareOfDigits(' 05481 ')).toBe('05481');
  });
  it('rechaza lo que no es solo el número de la OF', () => {
    expect(extractBareOfDigits('5481')).toBeNull();
    expect(extractBareOfDigits('27894-05')).toBeNull();
    expect(extractBareOfDigits('OF26-05481')).toBeNull();
    expect(extractBareOfDigits('054811')).toBeNull();
  });
});

describe('ofsForNumber', () => {
  it('año actual primero y dos anteriores', () => {
    expect(ofsForNumber('05481', NOW)).toEqual(['OF26-05481', 'OF25-05481', 'OF24-05481']);
  });
});

describe('isClosedEstado', () => {
  it('4 y 5 son cerradas; el resto o ilegible, abiertas', () => {
    expect(isClosedEstado('4')).toBe(true);
    expect(isClosedEstado('5')).toBe(true);
    expect(isClosedEstado('3')).toBe(false);
    expect(isClosedEstado(null)).toBe(false);
    expect(isClosedEstado('abc')).toBe(false);
  });
});

describe('resolveOfByNumber', () => {
  it('una sola OF abierta: la da por buena', async () => {
    const r = await resolveOfByNumber('05481', { now: NOW, lookup: lookupFrom({ 'OF26-05481': found('OF26-05481', 'A1', '3') }) });
    expect(r).toEqual({ kind: 'found', candidate: { of: 'OF26-05481', article: { code: 'A1', estado: '3' }, closed: false } });
  });

  it('abierta de un año y cerrada de otro: gana la abierta', async () => {
    const r = await resolveOfByNumber('05481', {
      now: NOW,
      lookup: lookupFrom({ 'OF26-05481': found('OF26-05481', 'A1', '4'), 'OF25-05481': found('OF25-05481', 'B2', '2') }),
    });
    expect(r.kind).toBe('found');
    if (r.kind === 'found') expect(r.candidate.of).toBe('OF25-05481');
  });

  it('sin abiertas, una cerrada: la usa y la marca como cerrada', async () => {
    const r = await resolveOfByNumber('05481', { now: NOW, lookup: lookupFrom({ 'OF25-05481': found('OF25-05481', 'B2', '4') }) });
    expect(r.kind).toBe('found');
    if (r.kind === 'found') expect(r.candidate.closed).toBe(true);
  });

  it('dos abiertas: pregunta', async () => {
    const r = await resolveOfByNumber('05481', {
      now: NOW,
      lookup: lookupFrom({ 'OF26-05481': found('OF26-05481', 'A1', '3'), 'OF25-05481': found('OF25-05481', 'B2', '3') }),
    });
    expect(r.kind).toBe('choose');
    if (r.kind === 'choose') expect(r.candidates).toHaveLength(2);
  });

  it('una OF con varios artículos: pregunta cuál', async () => {
    const r = await resolveOfByNumber('05481', {
      now: NOW,
      lookup: lookupFrom({ 'OF26-05481': { kind: 'ambiguous', of: 'OF26-05481', articles: [{ code: 'A1', estado: '3' }, { code: 'A2', estado: '3' }] } }),
    });
    expect(r.kind).toBe('choose');
  });

  it('un año sin respuesta: no da por única la candidata, pregunta', async () => {
    const r = await resolveOfByNumber('05481', {
      now: NOW,
      lookup: lookupFrom({ 'OF26-05481': found('OF26-05481', 'A1', '3'), 'OF25-05481': { kind: 'timeout', of: 'OF25-05481' } }),
    });
    expect(r.kind).toBe('choose');
  });

  it('nada encontrado, o ERP sin respuesta', async () => {
    expect((await resolveOfByNumber('05481', { now: NOW, lookup: lookupFrom({}) })).kind).toBe('not_found');
    const down = async (of: string): Promise<OfLookupResult> => ({ kind: 'timeout', of });
    expect((await resolveOfByNumber('05481', { now: NOW, lookup: down })).kind).toBe('unavailable');
  });
});
