/**
 * useInitializeCriticalData.ts — Precaché de datos críticos offline
 * Gestor de Estanterías WMS v3.0
 *
 * Arranca la sincronización de items activos (caché del buscador offline) y
 * precarga en la caché persistente de Firestore (IndexedDB) las estanterías,
 * sus ubicaciones y la configuración, para poder verlas sin conexión.
 *
 * Rendimiento: la precarga va con retraso para no competir con la carga de la
 * estantería del kiosko, lee `shelves` una sola vez y no copia esos datos a
 * localStorage (nadie los leía de ahí y bloqueaba el hilo principal).
 * La lectura completa de `items` se quitó: el listener de items activos de
 * `startBidirectionalSync` rellena la misma caché con su primer snapshot.
 */

import { useEffect, useState } from 'react';
import { collection, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { COLLECTIONS, CONFIG_DOC_ID } from '../lib/firestoreSchema';
import { startBidirectionalSync, stopBidirectionalSync } from '../lib/offline/bidirectionalSync';

/** Espera antes de la precarga, para dejar la red libre al arranque. */
const PRECACHE_DELAY_MS = 5000;

/** Copias en localStorage que ya no se escriben: se borran para no dejar datos viejos. */
const OBSOLETE_CACHE_KEYS = ['shelves', 'config', 'locations'].flatMap((name) => [
  `wms-${name}-cache`,
  `wms-${name}-cache-timestamp`,
]);

const removeObsoleteCaches = () => {
  try {
    OBSOLETE_CACHE_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Sin acceso a localStorage no hay nada que limpiar.
  }
};

export interface InitializationStatus {
  isInitializing: boolean;
  itemsLoaded: boolean;
  shelvesLoaded: boolean;
  configLoaded: boolean;
  locationsLoaded: boolean;
  error: string | null;
}

const precacheShelvesAndConfig = async (): Promise<Partial<InitializationStatus>> => {
  const loaded: Partial<InitializationStatus> = {};
  try {
    await getDoc(doc(db, COLLECTIONS.CONFIG, CONFIG_DOC_ID));
    loaded.configLoaded = true;
  } catch (e) {
    console.error('[useInitializeCriticalData] Error caching config', e);
  }
  try {
    const shelvesSnap = await getDocs(collection(db, COLLECTIONS.SHELVES));
    loaded.shelvesLoaded = true;
    // Ubicaciones de cada estantería en paralelo.
    await Promise.all(
      shelvesSnap.docs.map((shelfDoc) =>
        getDocs(collection(db, COLLECTIONS.SHELVES, shelfDoc.id, 'locations')),
      ),
    );
    loaded.locationsLoaded = true;
  } catch (e) {
    console.error('[useInitializeCriticalData] Error caching shelves/locations', e);
  }
  return loaded;
};

/**
 * @param enabled Solo arranca el precaché + la sincronización cuando la sesión
 *   está resuelta y autenticada. CRUCIAL: si esto corre durante la fase anónima
 *   (antes del login con email), `canReadWarehouseState()` deniega los reads y el
 *   listener `onSnapshot` de items MUERE de forma permanente (Firestore no
 *   reintenta tras un permission-denied), dejando la app sin datos hasta recargar.
 */
export const useInitializeCriticalData = (enabled: boolean = true): InitializationStatus => {
  const [status, setStatus] = useState<InitializationStatus>({
    isInitializing: true,
    itemsLoaded: false,
    shelvesLoaded: false,
    configLoaded: false,
    locationsLoaded: false,
    error: null,
  });

  useEffect(() => {
    // No precachear ni abrir listeners hasta que la sesión esté autenticada.
    if (!enabled) return;

    let isMounted = true;
    removeObsoleteCaches();
    const unsubscribeSync = startBidirectionalSync();
    setStatus((prev) => ({ ...prev, itemsLoaded: true }));

    const timer = setTimeout(async () => {
      const loaded = await precacheShelvesAndConfig();
      if (isMounted) setStatus((prev) => ({ ...prev, ...loaded, isInitializing: false, error: null }));
    }, PRECACHE_DELAY_MS);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      unsubscribeSync();
      stopBidirectionalSync();
    };
  }, [enabled]);

  return status;
};
