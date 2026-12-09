import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  ubicar: vi.fn(),
  ubicarMulti: vi.fn(),
  retirar: vi.fn(),
  retirarDeUbicacion: vi.fn(),
  mover: vi.fn(),
}));
const analyze = vi.hoisted(() => vi.fn());

vi.mock('../api/inventoryApi', () => ({ inventoryApi: api }));
vi.mock('../api/pickupQueueApi', () => ({ pickupQueueApi: { create: vi.fn(), complete: vi.fn(), acknowledge: vi.fn() } }));
vi.mock('../operationalSession', () => ({ getOperationalSession: () => undefined }));
vi.mock('./conflictResolver', () => ({ analyzeConflict: analyze, shouldAutoResolve: () => false }));
vi.mock('./storageManager', () => ({ enforceStorageLimits: () => ({ cleaned: false }) }));
vi.mock('./retryStrategy', () => ({
  calculateBackoff: () => 0,
  shouldRetry: (attempts: number, kind?: string) => attempts < 5 && kind !== 'conflict',
}));

import {
  drainOfflineQueue,
  enqueueOfflineOperation,
  getOfflineQueueEntries,
  isNetworkError,
  runOrQueue,
} from './offlineQueue';

const store = new Map<string, string>();
let quotaFull = false;

const installBrowserStubs = () => {
  store.clear();
  quotaFull = false;
  const localStorageStub = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      if (quotaFull) throw new Error('QuotaExceededError');
      store.set(k, v);
    },
    removeItem: (k: string) => { store.delete(k); },
  };
  vi.stubGlobal('localStorage', localStorageStub);
  vi.stubGlobal('window', { dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined });
  vi.stubGlobal('StorageEvent', class {});
  vi.stubGlobal('navigator', { onLine: true });
};

const firebaseError = (code: string, message = 'fallo') => Object.assign(new Error(message), { code });

beforeEach(() => {
  vi.useFakeTimers();
  installBrowserStubs();
  Object.values(api).forEach((fn) => fn.mockReset());
  analyze.mockReset();
  analyze.mockResolvedValue({ resolution: 'needs_manual_review', reason: 'x', recommendation: 'y', confidence: 0 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('cola offline: no pierde operaciones', () => {
  it('conserva lo encolado mientras se vacía la cola', async () => {
    api.ubicar.mockImplementationOnce(async () => {
      // El operario ubica otra pieza sin red justo mientras la primera se está enviando.
      enqueueOfflineOperation('UBICAR', { shelfCode: 'REP', articleCode: 'B', orderFab: 'OF26-00002', position: '002' });
      return { ok: true };
    });
    enqueueOfflineOperation('UBICAR', { shelfCode: 'REP', articleCode: 'A', orderFab: 'OF26-00001', position: '001' });

    await drainOfflineQueue();

    const left = getOfflineQueueEntries();
    expect(left).toHaveLength(1);
    expect(left[0].payload).toMatchObject({ articleCode: 'B' });
  });

  it('envía cada operación con su opId fijo', async () => {
    api.ubicar.mockResolvedValue({ ok: true });
    enqueueOfflineOperation('UBICAR', { shelfCode: 'REP', articleCode: 'A', orderFab: 'OF26-00001', position: '001' }, undefined, 'op-fijo-123456');

    await drainOfflineQueue();

    expect(api.ubicar).toHaveBeenCalledWith(expect.anything(), undefined, 'op-fijo-123456');
    expect(getOfflineQueueEntries()).toHaveLength(0);
  });

  it('procesa las ubicaciones múltiples (antes se quedaban sin enviar)', async () => {
    api.ubicarMulti.mockResolvedValue({ ok: true });
    enqueueOfflineOperation('UBICAR_MULTI', { shelfCode: 'REP', articleCode: 'A', orderFab: 'OF26-00001', positions: ['001', '002'] });

    await drainOfflineQueue();

    expect(api.ubicarMulti).toHaveBeenCalledTimes(1);
    expect(getOfflineQueueEntries()).toHaveLength(0);
  });

  it('un corte de red se reintenta sin llegar a conflicto', async () => {
    api.ubicar.mockRejectedValue(firebaseError('unavailable', 'sin red'));
    enqueueOfflineOperation('UBICAR', { shelfCode: 'REP', articleCode: 'A', orderFab: 'OF26-00001', position: '001' });

    for (let i = 0; i < 10; i += 1) await drainOfflineQueue();

    const [entry] = getOfflineQueueEntries();
    expect(entry.status).toBe('retryable');
    expect(entry.attempts).toBeLessThan(5);
  });

  it('un error de negocio pasa a conflicto y no se reintenta', async () => {
    api.ubicar.mockRejectedValue(firebaseError('not-found', 'Articulo no encontrado.'));
    enqueueOfflineOperation('UBICAR', { shelfCode: 'REP', articleCode: 'A', orderFab: 'OF26-00001', position: '001' });

    await drainOfflineQueue();

    const [entry] = getOfflineQueueEntries();
    expect(entry.status).toBe('conflict');
    expect(entry.errorCode).toBe('not-found');
    expect(api.ubicar).toHaveBeenCalledTimes(1);
  });

  it('avisa si no cabe en el almacenamiento en vez de perder la operación en silencio', () => {
    quotaFull = true;
    expect(() => enqueueOfflineOperation('UBICAR', { shelfCode: 'REP', articleCode: 'A', orderFab: 'OF26-00001', position: '001' }))
      .toThrow(/no tiene espacio/i);
  });
});

describe('runOrQueue e isNetworkError', () => {
  it('encola con el mismo opId si la red falla', async () => {
    const call = vi.fn().mockRejectedValue(firebaseError('deadline-exceeded'));
    const result = await runOrQueue('UBICAR', { shelfCode: 'REP', articleCode: 'A' }, undefined, call, 'op-mismo-123456');

    expect(result).toBeNull();
    expect(call).toHaveBeenCalledWith('op-mismo-123456');
    expect(getOfflineQueueEntries()[0].opId).toBe('op-mismo-123456');
  });

  it('un error de negocio NO se encola: se propaga', async () => {
    const call = vi.fn().mockRejectedValue(firebaseError('permission-denied', 'No puedes'));
    await expect(runOrQueue('UBICAR', {}, undefined, call)).rejects.toThrow('No puedes');
    expect(getOfflineQueueEntries()).toHaveLength(0);
  });

  it('clasifica los errores de red', () => {
    expect(isNetworkError(firebaseError('unavailable'))).toBe(true);
    expect(isNetworkError(firebaseError('deadline-exceeded'))).toBe(true);
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError(firebaseError('not-found'))).toBe(false);
    expect(isNetworkError(firebaseError('permission-denied'))).toBe(false);
  });
});
