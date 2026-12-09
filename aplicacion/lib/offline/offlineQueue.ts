import { inventoryApi } from '../api/inventoryApi';
import { pickupQueueApi } from '../api/pickupQueueApi';
import { getOperationalSession, type OperationalSession } from '../operationalSession';
import { calculateBackoff, shouldRetry } from './retryStrategy';
import { analyzeConflict, shouldAutoResolve } from './conflictResolver';
import { enforceStorageLimits } from './storageManager';

export type OfflineOperationType = 'UBICAR' | 'UBICAR_MULTI' | 'RETIRAR' | 'RETIRAR_DE_UBICACION' | 'MOVER' | 'AVISAR_CARRETILLERO' | 'COMPLETAR_RECOGIDA' | 'SOLICITAR_TRASLADO' | 'CONFIRMAR_RECEPCION';

type OfflinePayloadByType = {
  UBICAR: Record<string, unknown>;
  UBICAR_MULTI: Record<string, unknown>;
  RETIRAR: Record<string, unknown>;
  RETIRAR_DE_UBICACION: Record<string, unknown>;
  MOVER: Record<string, unknown>;
  AVISAR_CARRETILLERO: Record<string, unknown>;
  COMPLETAR_RECOGIDA: Record<string, unknown>;
  SOLICITAR_TRASLADO: Record<string, unknown>;
  CONFIRMAR_RECEPCION: Record<string, unknown>;
};

export interface OfflineQueueEntry<T extends OfflineOperationType = OfflineOperationType> {
  id: string;
  type: T;
  payload: OfflinePayloadByType[T];
  session?: OperationalSession;
  /** Identificador fijo de la operación: el servidor la ejecuta una sola vez aunque se repita el envío. */
  opId?: string;
  createdAt: string;
  attempts: number;
  status: 'pending' | 'syncing' | 'retryable' | 'conflict';
  lastAttemptAt?: string;
  syncedAt?: string;
  errorCode?: string;
  errorKind?: 'transient' | 'conflict';
  error?: string;
}

export interface OfflineQueueState {
  pendingCount: number;
  conflictCount: number;
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  completedPresenceIds?: string[]; // Dedup: track completed presenceIds to avoid duplicates on retry
}

const QUEUE_KEY = 'wms-offline-queue-v1';
const STATE_KEY = 'wms-offline-state-v1';
const LOCK_KEY = 'wms-offline-lock-v1';
const EVENT_NAME = 'wms-offline-queue-changed';
// BA8: Versionado del schema de cola offline para permitir migraciones futuras
const CURRENT_VERSION = 1;
const VERSION_KEY = 'wms-offline-schema-version';

let syncing = false;
const LOCK_TTL_MS = 30_000; // 30s max lock duration
const lockId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const hasBrowser = () => typeof window !== 'undefined' && typeof localStorage !== 'undefined';

const defaultState = (): OfflineQueueState => ({
  pendingCount: 0,
  conflictCount: 0,
  isSyncing: false,
  lastSyncAt: null,
  lastError: null,
});

// BA8: Migrar schema de cola offline a versión actual
const migrateQueueSchema = (): void => {
  if (!hasBrowser()) return;
  try {
    const storedVersion = parseInt(localStorage.getItem(VERSION_KEY) || '0', 10);
    if (storedVersion >= CURRENT_VERSION) return;

    // Migración de v0 a v1: schema inicial, no requiere cambios
    if (storedVersion === 0) {
      // schema inicial — sin cambios estructurales
    }

    localStorage.setItem(VERSION_KEY, String(CURRENT_VERSION));
  } catch (e) {
    console.warn('[offlineQueue] Schema migration failed, continuing with existing data:', e);
  }
};

const loadQueue = (): OfflineQueueEntry[] => {
  if (!hasBrowser()) return [];
  migrateQueueSchema();
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) as OfflineQueueEntry[] : [];
  } catch (e) {
    console.warn('[offlineQueue] Failed to load queue from localStorage, starting empty:', e);
    return [];
  }
};

/** Devuelve false si no cabe en el almacenamiento (la cola NO se guardó). */
const saveQueue = (queue: OfflineQueueEntry[]): boolean => {
  if (!hasBrowser()) return true;
  const json = JSON.stringify(queue);
  try {
    localStorage.setItem(QUEUE_KEY, json);
    return true;
  } catch {
    // Sin espacio: la caché de artículos se puede regenerar, la cola no.
    try {
      localStorage.removeItem('wms-items-cache');
      localStorage.removeItem('wms-items-cache-timestamp');
      localStorage.setItem(QUEUE_KEY, json);
      return true;
    } catch (e) {
      console.error('[offlineQueue] No se pudo guardar la cola (almacenamiento lleno)', e);
      return false;
    }
  }
};

const loadState = (): OfflineQueueState => {
  if (!hasBrowser()) return defaultState();
  try {
    const raw = localStorage.getItem(STATE_KEY);
    return raw ? { ...defaultState(), ...JSON.parse(raw) as OfflineQueueState } : defaultState();
  } catch (e) {
    console.warn('[offlineQueue] Failed to load state from localStorage, using defaults:', e);
    return defaultState();
  }
};

const saveState = (state: OfflineQueueState) => {
  if (!hasBrowser()) return;
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('[offlineQueue] No se pudo guardar el estado de la cola', e);
  }
};

// Cross-tab lock: prevent two tabs from draining the queue simultaneously
const acquireLock = (): boolean => {
  if (!hasBrowser()) return true;
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (raw) {
      const { id, ts } = JSON.parse(raw) as { id: string; ts: number };
      // If another tab holds the lock and it hasn't expired, skip
      if (id !== lockId && Date.now() - ts < LOCK_TTL_MS) return false;
    }
    localStorage.setItem(LOCK_KEY, JSON.stringify({ id: lockId, ts: Date.now() }));
    return true;
  } catch {
    return true; // localStorage failure: proceed without lock
  }
};

const releaseLock = () => {
  if (!hasBrowser()) return;
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (raw) {
      const { id } = JSON.parse(raw) as { id: string };
      if (id === lockId) localStorage.removeItem(LOCK_KEY);
    }
  } catch { /* ignore */ }
};

const refreshLock = (): boolean => {
  if (!hasBrowser()) return true;
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (raw) {
      const { id } = JSON.parse(raw) as { id: string };
      if (id !== lockId) return false;
    }
    localStorage.setItem(LOCK_KEY, JSON.stringify({ id: lockId, ts: Date.now() }));
    return true;
  } catch {
    return true;
  }
};

// MEDIO FIX #13: Preserve original timestamp from offline operation, don't use sync time
const preserveOfflineTimestamp = (createdAt: string): string => {
  // createdAt from offline operation is accurate; don't override with sync time
  return createdAt;
};

const emitState = () => {
  if (!hasBrowser()) return;
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: getOfflineQueueState() }));
};

const emitStorageChange = () => {
  if (!hasBrowser()) return;
  window.dispatchEvent(new StorageEvent('storage', { key: QUEUE_KEY }));
};

const persist = (queue: OfflineQueueEntry[], partial?: Partial<OfflineQueueState>) => {
  const pendingCount = queue.filter((entry) => entry.status === 'pending').length;
  const syncingCount = queue.filter((entry) => entry.status === 'syncing').length;
  const conflictCount = queue.filter((entry) => entry.status === 'conflict').length;
  const nextState: OfflineQueueState = {
    ...loadState(),
    ...partial,
    pendingCount,
    conflictCount,
    // isSyncing should be true if there are any syncing entries OR global syncing flag
    isSyncing: syncingCount > 0 || syncing,
  };
  const saved = saveQueue(queue);
  saveState(nextState);
  emitState();
  emitStorageChange();
  return saved;
};

const getErrorCode = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && code) return code.replace(/^functions\//, '').toLowerCase();
  const message = error instanceof Error ? error.message : String(error || '');
  const match = message.match(/^([a-z-]+):/i);
  return match?.[1]?.toLowerCase() || 'unknown';
};

const getErrorKind = (error: unknown): 'transient' | 'conflict' => {
  const code = getErrorCode(error);
  if (['unavailable', 'internal', 'deadline-exceeded', 'cancelled', 'resource-exhausted', 'aborted', 'unknown'].includes(code)) {
    return 'transient';
  }
  return 'conflict';
};

const buildEntryLabel = (entry: OfflineQueueEntry) => {
  const payload = entry.payload || {};
  const shelfCode = String(payload.shelfCode || payload.cartCode || '').trim();
  const articleCode = String(payload.articleCode || '').trim();
  const orderFab = String(payload.orderFab || '').trim();
  const position = String(payload.position || '').trim();

  switch (entry.type) {
    case 'UBICAR':
      return `Ubicar ${articleCode} ${orderFab} en ${shelfCode}-${position}`.trim();
    case 'RETIRAR':
      return `Retirar ${articleCode} ${orderFab} de ${shelfCode}`.trim();
    case 'RETIRAR_DE_UBICACION':
      return `Retirar ${articleCode} ${orderFab} de ${shelfCode}-${position}`.trim();
    case 'MOVER':
      return `Mover ${articleCode} ${orderFab} en ${shelfCode}`.trim();
    case 'AVISAR_CARRETILLERO':
      return `Avisar carretillero en ${String(payload.shelfName || shelfCode).trim()}`.trim();
    case 'SOLICITAR_TRASLADO':
      return `Solicitar traslado de ${String(payload.articleCode || '').trim()}`.trim();
    case 'COMPLETAR_RECOGIDA':
      return `Completar recogida ${String(payload.requestId || '').trim()}`.trim();
    default:
      return entry.type;
  }
};

const processEntry = async (entry: OfflineQueueEntry) => {
  const session = entry.session || getOperationalSession();
  switch (entry.type) {
    case 'UBICAR':
      return inventoryApi.ubicar(entry.payload, session, entry.opId);
    case 'UBICAR_MULTI':
      return inventoryApi.ubicarMulti(entry.payload, session, entry.opId);
    case 'RETIRAR':
      return inventoryApi.retirar(entry.payload, session, entry.opId);
    case 'RETIRAR_DE_UBICACION':
      return inventoryApi.retirarDeUbicacion(entry.payload, session, entry.opId);
    case 'MOVER':
      return inventoryApi.mover(entry.payload, session, entry.opId);
    case 'AVISAR_CARRETILLERO':
    case 'SOLICITAR_TRASLADO':
      return pickupQueueApi.create(entry.payload, session);
    case 'COMPLETAR_RECOGIDA':
      return pickupQueueApi.complete(entry.payload, session);
    case 'CONFIRMAR_RECEPCION':
      return pickupQueueApi.acknowledge(entry.payload, session);
    default:
      throw new Error('Operacion offline desconocida');
  }
};

export const getOfflineQueueState = () => {
  const queue = loadQueue();
  return {
    ...loadState(),
    pendingCount: queue.filter((entry) => entry.status === 'pending').length,
    conflictCount: queue.filter((entry) => entry.status === 'conflict').length,
  };
};

export const getOfflineQueueEntries = () => loadQueue().sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

export const getOfflineEntryLabel = (entry: OfflineQueueEntry) => buildEntryLabel(entry);

export const subscribeOfflineQueueState = (listener: (state: OfflineQueueState) => void) => {
  if (!hasBrowser()) return () => undefined;
  const handler = (event: Event) => listener((event as CustomEvent<OfflineQueueState>).detail || getOfflineQueueState());
  const storageHandler = () => listener(getOfflineQueueState());
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', storageHandler);
  listener(getOfflineQueueState());
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', storageHandler);
  };
};

export const subscribeOfflineQueueEntries = (listener: (entries: OfflineQueueEntry[]) => void) => {
  if (!hasBrowser()) return () => undefined;
  const handler = () => listener(getOfflineQueueEntries());
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  listener(getOfflineQueueEntries());
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
};

/** Identificador único de una operación; el servidor la ejecuta una sola vez por cada uno. */
export const newOperationId = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

/** Corte de red o servidor sin responder a tiempo: la operación puede haberse hecho o no. */
export const isNetworkError = (error: unknown): boolean => {
  const code = getErrorCode(error);
  if (code === 'unavailable' || code === 'deadline-exceeded') return true;
  if (code !== 'unknown') return false;
  const message = error instanceof Error ? error.message : String(error || '');
  return /failed to fetch|network|load failed|timeout|timed out/i.test(message);
};

// Mientras haya operaciones por enviar se vuelve a intentar sola, sin depender del evento "online"
// (con WiFi conectado pero sin datos el navegador sigue diciendo que hay red).
const AUTO_DRAIN_MS = 30_000;
let autoDrainTimer: ReturnType<typeof setTimeout> | null = null;

const scheduleAutoDrain = () => {
  if (!hasBrowser() || autoDrainTimer) return;
  const waiting = loadQueue().some((entry) => entry.status === 'pending' || entry.status === 'retryable');
  if (!waiting) return;
  autoDrainTimer = setTimeout(() => {
    autoDrainTimer = null;
    void drainOfflineQueue();
  }, AUTO_DRAIN_MS);
};

export const enqueueOfflineOperation = <T extends OfflineOperationType>(type: T, payload: OfflinePayloadByType[T], session?: OperationalSession, opId?: string) => {
  const queue = loadQueue();
  queue.push({
    id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    payload,
    session,
    opId: opId || newOperationId(),
    createdAt: new Date().toISOString(),
    attempts: 0,
    status: 'pending',
  });
  const saved = persist(queue, { lastError: null });
  if (!saved) {
    throw new Error('La tablet no tiene espacio para guardar la operación sin conexión. Avisa a Informática.');
  }
  scheduleAutoDrain();
};

/**
 * Ejecuta una operación con el mismo opId siempre. Si falla por la red (sin conexión real o sin
 * respuesta a tiempo), la deja en la cola con ESE opId: el servidor la ejecuta una sola vez aunque
 * la primera sí hubiera llegado. Devuelve null cuando la operación quedó en la cola.
 */
export const runOrQueue = async <T extends OfflineOperationType, R>(
  type: T,
  payload: OfflinePayloadByType[T],
  session: OperationalSession | undefined,
  call: (opId: string) => Promise<R>,
  opId: string = newOperationId(),
): Promise<R | null> => {
  try {
    return await call(opId);
  } catch (error) {
    if (!isNetworkError(error)) throw error;
    enqueueOfflineOperation(type, payload, session, opId);
    return null;
  }
};

const updateEntry = (
  entryId: string,
  updater: (entry: OfflineQueueEntry) => OfflineQueueEntry | null,
  partial?: Partial<OfflineQueueState>,
) => {
  // Siempre se parte de lo que hay guardado ahora: así no se pisan las operaciones
  // encoladas (u otras pestañas) mientras se vaciaba la cola.
  const queue = loadQueue();
  const nextQueue = queue.flatMap((entry) => {
    if (entry.id !== entryId) return [entry];
    const updated = updater(entry);
    return updated ? [updated] : [];
  });
  persist(nextQueue, partial);
  return nextQueue;
};

export const retryOfflineEntry = async (entryId: string) => {
  updateEntry(entryId, (entry) => ({ ...entry, status: 'pending', error: undefined, errorCode: undefined, errorKind: undefined }));
  await drainOfflineQueue();
};

export const replayOfflineEntry = async (entryId: string) => {
  updateEntry(entryId, (entry) => ({ ...entry, status: 'pending', attempts: 0, error: undefined, errorCode: undefined, errorKind: undefined }));
  await drainOfflineQueue();
};

export const discardOfflineEntry = (entryId: string) => {
  updateEntry(entryId, () => null);
};

export const clearResolvedOfflineErrors = () => {
  const queue = loadQueue().filter((entry) => entry.status !== 'retryable' && entry.status !== 'conflict');
  persist(queue, { lastError: null });
};

const LOCK_REFRESH_MS = 10_000;
// Los cortes de red no deben agotar los 5 intentos: se siguen reintentando con espera creciente.
const MAX_ATTEMPTS_BY_NETWORK = 3;

export const drainOfflineQueue = async () => {
  if (!hasBrowser() || syncing) return;
  if (!navigator.onLine || !acquireLock()) {
    scheduleAutoDrain();
    return;
  }
  syncing = true;
  persist(loadQueue(), { isSyncing: true, lastError: null });
  // El bloqueo entre pestañas se renueva mientras dure el vaciado, aunque una llamada tarde.
  const lockTimer = setInterval(refreshLock, LOCK_REFRESH_MS);

  try {
    enforceStorageLimits();

    for (const queued of loadQueue()) {
      if (queued.status !== 'pending' && queued.status !== 'retryable') continue;
      // Siempre se mira la versión guardada ahora: puede haberse descartado o cambiado.
      const entry = loadQueue().find((item) => item.id === queued.id);
      if (!entry || (entry.status !== 'pending' && entry.status !== 'retryable')) continue;

      if (!refreshLock()) {
        console.warn('[offlineQueue] Lost cross-tab lock, stopping drain');
        break;
      }

      // Si es retryable, respetar la espera creciente SIN bloquear al resto de la cola:
      // si aún no toca, se salta y lo recoge el siguiente vaciado automático.
      if (entry.status === 'retryable' && entry.lastAttemptAt) {
        const waitMs = calculateBackoff(entry.attempts);
        if (waitMs > 0 && Date.now() - new Date(entry.lastAttemptAt).getTime() < waitMs) continue;
      }

      // Máximo 5 intentos
      if (entry.attempts >= 5) {
        console.warn(`[offlineQueue] Entry ${entry.id} exceeded max retry attempts (5)`);
        updateEntry(entry.id, (item) => ({
          ...item,
          status: 'conflict',
          error: 'Excedió número máximo de reintentos (5). Revisa manualmente.',
        }), { isSyncing: true });
        continue;
      }

      try {
        await processEntry(entry);
        updateEntry(entry.id, () => null, {
          isSyncing: true,
          lastSyncAt: new Date().toISOString(),
          lastError: null,
        });
        console.log(`[offlineQueue] Entry ${entry.id} synced successfully`);
      } catch (error: any) {
        const errorCode = getErrorCode(error);
        const errorKind = getErrorKind(error);
        const networkFailure = isNetworkError(error);
        const now = new Date().toISOString();

        // Intentar resolución automática si es conflict
        if (errorKind === 'conflict') {
          try {
            const analysis = await analyzeConflict(entry);
            if (shouldAutoResolve(analysis)) {
              console.log(`[offlineQueue] Auto-resolved conflict for ${entry.id}: ${analysis.reason}`);
              updateEntry(entry.id, () => null, {
                isSyncing: true,
                lastSyncAt: new Date().toISOString(),
                lastError: null,
              });
              continue;
            }
          } catch (analysisError) {
            console.error('[offlineQueue] Error analyzing conflict', analysisError);
          }
        }

        const canRetry = shouldRetry(entry.attempts, errorKind);
        updateEntry(entry.id, (item) => ({
          ...item,
          attempts: networkFailure ? Math.min(item.attempts + 1, MAX_ATTEMPTS_BY_NETWORK) : item.attempts + 1,
          status: canRetry ? 'retryable' : 'conflict',
          lastAttemptAt: now,
          errorCode,
          errorKind,
          error: error?.message || 'Error sincronizando operacion offline',
        }), {
          isSyncing: true,
          lastError: error?.message || 'Error sincronizando operacion offline',
        });

        if (canRetry) {
          console.log(`[offlineQueue] Entry ${entry.id} marked for retry (attempt ${entry.attempts + 1}/5)`);
        } else {
          console.warn(`[offlineQueue] Entry ${entry.id} marked as conflict (errorKind: ${errorKind})`);
        }
      }
    }
  } finally {
    clearInterval(lockTimer);
    syncing = false;
    releaseLock();
    persist(loadQueue(), { isSyncing: false });
    scheduleAutoDrain();
  }
};
