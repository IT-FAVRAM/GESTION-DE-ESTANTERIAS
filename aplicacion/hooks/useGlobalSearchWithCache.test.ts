import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({}));
vi.mock('../lib/offline/bidirectionalSync', () => ({ listenForCacheUpdates: () => () => undefined }));

import { groupAndFilter } from './useGlobalSearchWithCache';
import { searchTermsOf } from '../lib/search/itemSearch';
import type { ItemDoc } from '../lib/firestoreSchema';

const item = (articleCode: string, orderFab: string, shelfCode: string, loc: string): ItemDoc => ({
  presenceId: `${articleCode}-${loc}`, aggregateKey: `${articleCode}|${orderFab}`, articleCode, orderFab,
  locationIds: [`${shelfCode}-${loc}`], shelfCode, locatedBy: 'u', locatedByName: 'u', locatedAt: '2026-12-10', active: true,
});

const items = [
  item('CL34712023', 'OF26-05481', 'PRE', '10'),
  item('CL34712023', 'OF26-05481', 'PRE', '2'),
  item('27894-05', 'OF25-05481', 'SOL', '7'),
  item('ZZ99', 'OF26-00001', 'PRE', '3'),
];

describe('groupAndFilter', () => {
  it('el número de OF de la hoja de ruta encuentra las OF de todos los años', () => {
    const r = groupAndFilter(items, searchTermsOf('05481'), 'PRE');
    expect(r.map((x) => x.articleCode).sort()).toEqual(['27894-05', 'CL34712023']);
  });

  it('ordena posiciones en natural (2 antes que 10)', () => {
    const r = groupAndFilter(items, searchTermsOf('CL347'), 'PRE');
    expect(r).toHaveLength(1);
    expect(r[0].positions).toEqual(['PRE_2', 'PRE_10']);
  });

  it('artículo escrito sin guion y varias palabras', () => {
    expect(groupAndFilter(items, searchTermsOf('2789405'), 'PRE')).toHaveLength(1);
    expect(groupAndFilter(items, searchTermsOf('cl347 05481'), 'PRE')).toHaveLength(1);
    expect(groupAndFilter(items, searchTermsOf('cl347 00001'), 'PRE')).toHaveLength(0);
  });

  it('la estantería actual va primero', () => {
    const r = groupAndFilter(items, searchTermsOf('05481'), 'SOL');
    expect(r[0].shelfCode).toBe('SOL');
  });
});
