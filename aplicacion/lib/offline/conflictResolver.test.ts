import { beforeEach, describe, expect, it, vi } from 'vitest';

const fs = vi.hoisted(() => ({ getDocs: vi.fn(), getDoc: vi.fn() }));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(), query: vi.fn(), where: vi.fn(), doc: vi.fn(),
  getDocs: fs.getDocs, getDoc: fs.getDoc,
}));
vi.mock('../firebase', () => ({ db: {} }));

import { analyzeConflict, shouldAutoResolve } from './conflictResolver';
import type { OfflineQueueEntry } from './offlineQueue';

const entry = (type: string, payload: Record<string, unknown> = {}): OfflineQueueEntry =>
  ({ id: 'e1', type, payload, status: 'conflict', attempts: 1, createdAt: 0 }) as unknown as OfflineQueueEntry;

const serverItems = (items: Array<Record<string, unknown>>) =>
  fs.getDocs.mockResolvedValue({ docs: items.map((data) => ({ data: () => data })) });

const base = { articleCode: 'A1', orderFab: 'OF26-00001', shelfCode: 'REP' };

beforeEach(() => {
  fs.getDocs.mockReset();
  fs.getDoc.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('UBICAR', () => {
  it('ya está en la estantería: se da por hecho', async () => {
    serverItems([{ ...base }]);
    const r = await analyzeConflict(entry('UBICAR', base));
    expect(r.resolution).toBe('auto_resolved');
    expect(shouldAutoResolve(r)).toBe(true);
  });

  it('no aparece en ningún sitio: nunca se da por hecho', async () => {
    serverItems([{ articleCode: 'OTRO', orderFab: 'OF26-00009', shelfCode: 'REP' }]);
    const r = await analyzeConflict(entry('UBICAR', base));
    expect(r.resolution).toBe('needs_manual_review');
    expect(shouldAutoResolve(r)).toBe(false);
  });

  it('sin datos del servidor: revisión manual', async () => {
    serverItems([]);
    expect((await analyzeConflict(entry('UBICAR', base))).resolution).toBe('needs_manual_review');
  });

  it('error de lectura: revisión manual, no éxito', async () => {
    fs.getDocs.mockRejectedValue(new Error('sin red'));
    expect((await analyzeConflict(entry('UBICAR', base))).resolution).toBe('needs_manual_review');
  });
});

describe('RETIRAR', () => {
  it('ya no está: se da por hecho', async () => {
    serverItems([{ articleCode: 'OTRO', orderFab: 'OF26-00009', shelfCode: 'REP' }]);
    expect((await analyzeConflict(entry('RETIRAR', base))).resolution).toBe('auto_resolved');
  });

  it('sigue en la estantería: revisión manual', async () => {
    serverItems([{ ...base }]);
    const r = await analyzeConflict(entry('RETIRAR', base));
    expect(r.resolution).toBe('needs_manual_review');
    expect(shouldAutoResolve(r)).toBe(false);
  });

  it('sin datos del servidor: revisión manual', async () => {
    serverItems([]);
    expect((await analyzeConflict(entry('RETIRAR', base))).resolution).toBe('needs_manual_review');
  });
});

describe('tipos sin análisis específico', () => {
  it('UBICAR y MOVER desconocidos pasan a revisión manual', async () => {
    serverItems([{ ...base }]);
    for (const type of ['MOVER', 'TIPO_RARO']) {
      const r = await analyzeConflict(entry(type, base));
      expect(r.resolution).toBe('needs_manual_review');
    }
  });
});

describe('shouldAutoResolve', () => {
  it('exige resolución automática y confianza mínima', () => {
    expect(shouldAutoResolve({ resolution: 'auto_resolved', reason: '', recommendation: '', confidence: 0.85 })).toBe(true);
    expect(shouldAutoResolve({ resolution: 'auto_resolved', reason: '', recommendation: '', confidence: 0.8 })).toBe(false);
    expect(shouldAutoResolve({ resolution: 'needs_manual_review', reason: '', recommendation: '', confidence: 1 })).toBe(false);
  });
});
