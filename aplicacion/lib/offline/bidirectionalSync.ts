/**
 * bidirectionalSync.ts — Sincronización bidireccional de cambios
 * Gestor de Estanterías WMS v3.0
 *
 * Detecta cambios remotos mientras la app está offline y actualiza el caché local.
 */

import { publishLiveItems } from './liveItems';
import { collection, onSnapshot, query, where, type QueryConstraint, type QuerySnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { COLLECTIONS, type ItemDoc } from '../firestoreSchema';

/**
 * Espera para guardar en localStorage el último snapshot de items. Serializar toda la nave en
 * cada cambio congelaba las tablets modestas: se agrupa en 10 s y, además, la serialización se
 * hace cuando el navegador está libre (requestIdleCallback), no en medio de un toque.
 */
const CACHE_WRITE_DELAY_MS = 10_000;
const IDLE_TIMEOUT_MS = 5_000;

const runWhenIdle = (task: () => void) => {
  const idle = (window as unknown as {
    requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  }).requestIdleCallback;
  if (typeof idle === 'function') idle(task, { timeout: IDLE_TIMEOUT_MS });
  else task();
};

export interface SyncListener {
  unsubscribe: () => void;
  isActive: boolean;
}

const activeListeners = new Map<string, SyncListener>();

export const startBidirectionalSync = (): (() => void) => {
  const listeners: (() => void)[] = [];

  const syncItemsChanges = (): (() => void) => {
    try {
      const itemsQuery = query(
        collection(db, COLLECTIONS.ITEMS),
        where('active', '==', true)
      );

      // Cada cambio en la nave trae un snapshot nuevo: se guarda en localStorage
      // como mucho cada CACHE_WRITE_DELAY_MS con el último snapshot, en lugar de
      // serializar todos los items en cada cambio. El primer snapshot se guarda al momento.
      let pending: QuerySnapshot | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let hasWritten = false; // el primer snapshot se guarda al momento

      const writeCache = () => {
        timer = null;
        const snapshot = pending;
        pending = null;
        if (!snapshot) return;
        const items = snapshot.docs.map(doc => doc.data() as ItemDoc);
        try {
          localStorage.setItem('wms-items-cache', JSON.stringify(items));
          localStorage.setItem('wms-items-cache-timestamp', new Date().toISOString());
          console.log('[bidirectionalSync] Updated items cache from server', items.length);

          const event = new CustomEvent('wms-cache-updated', {
            detail: { type: 'items', count: items.length },
          });
          window.dispatchEvent(event);
        } catch (e) {
          console.error('[bidirectionalSync] Error caching items', e);
        }
      };

      const unsubscribeSnapshot = onSnapshot(
        itemsQuery,
        (snapshot) => {
          pending = snapshot;
          publishLiveItems(() => snapshot.docs.map((doc) => doc.data() as ItemDoc));
          if (!hasWritten) {
            hasWritten = true;
            writeCache();
          } else if (!timer) {
            timer = setTimeout(() => runWhenIdle(writeCache), CACHE_WRITE_DELAY_MS);
          }
        },
        (error) => {
          console.error('[bidirectionalSync] Items snapshot error', error);
          publishLiveItems(null);
        }
      );

      // Al parar (cierre de sesión) se descarta lo pendiente: volcarlo podría
      // reescribir la caché después de que el cierre de sesión la limpie.
      const unsubscribe = () => {
        unsubscribeSnapshot();
        publishLiveItems(null);
        if (timer) clearTimeout(timer);
        timer = null;
        pending = null;
      };

      activeListeners.set('items-sync', { unsubscribe, isActive: true });
      return unsubscribe;
    } catch (e) {
      console.error('[bidirectionalSync] Error starting items sync', e);
      return () => undefined;
    }
  };

  listeners.push(syncItemsChanges());

  return () => {
    listeners.forEach(unsub => {
      try {
        unsub();
      } catch (e) {
        console.error('[bidirectionalSync] Error unsubscribing', e);
      }
    });
    activeListeners.clear();
  };
};

export const getActiveSyncListeners = (): number => {
  return activeListeners.size;
};

export const stopBidirectionalSync = (): void => {
  activeListeners.forEach(listener => {
    try {
      listener.unsubscribe();
      listener.isActive = false;
    } catch (e) {
      console.error('[bidirectionalSync] Error stopping sync', e);
    }
  });
  activeListeners.clear();
};

export const listenForCacheUpdates = (
  callback: (event: { type: string; count?: number }) => void
): (() => void) => {
  const handler = (event: Event) => {
    if (event instanceof CustomEvent) {
      callback(event.detail);
    }
  };

  window.addEventListener('wms-cache-updated', handler);
  return () => window.removeEventListener('wms-cache-updated', handler);
};


