import { useCallback, useSyncExternalStore } from 'react';
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db, functions } from '../lib/firebase';
import { COLLECTIONS, type UrgentAlert } from '../lib/firestoreSchema';

interface CreateAlertData {
  text: string;
  articleCode: string;
  articleName?: string;
  orderId: string;
  orderNumber?: string;
}

type AlertsState = { alerts: UrgentAlert[]; loading: boolean };

// Un único listener compartido por todos los componentes que usan el hook (antes, AppV3 y
// OperativeShelfArea abrían uno cada uno sobre la misma consulta). Se abre con el primer
// componente y se cierra cuando se desmonta el último.
const INITIAL_STATE: AlertsState = { alerts: [], loading: true };
let state: AlertsState = INITIAL_STATE;
const listeners = new Set<() => void>();
let unsubscribeAuth: (() => void) | null = null;
let unsubscribeSnapshot: (() => void) | null = null;

const publish = (next: AlertsState) => {
  state = next;
  listeners.forEach((listener) => listener());
};

// Re-suscribe cuando cambia la sesión de Firebase. Sin esto, si el listener
// se monta durante el arranque anónimo (antes de completar el login por
// correo) recibía "Missing or insufficient permissions" y NUNCA se recuperaba.
// Ahora cada cambio de usuario reabre el snapshot con el token correcto, y solo
// se suscribe cuando hay un usuario autenticado.
const openSnapshot = () => {
  if (unsubscribeSnapshot) { unsubscribeSnapshot(); unsubscribeSnapshot = null; }
  if (!auth.currentUser) { publish({ alerts: [], loading: false }); return; }

  const q = query(
    collection(db, COLLECTIONS.URGENT_ALERTS),
    where('resolved', '==', false),
    orderBy('createdAt', 'desc'),
  );

  unsubscribeSnapshot = onSnapshot(
    q,
    (snapshot) => {
      const docs: UrgentAlert[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<UrgentAlert, 'id'>),
      }));
      publish({ alerts: docs, loading: false });
    },
    (err) => {
      console.warn('[useUrgentAlerts] snapshot error', err);
      publish({ ...state, loading: false });
    },
  );
};

const subscribeStore = (listener: () => void) => {
  listeners.add(listener);
  if (listeners.size === 1) unsubscribeAuth = onAuthStateChanged(auth, () => openSnapshot());
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      if (unsubscribeAuth) unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeAuth = null;
      unsubscribeSnapshot = null;
      state = INITIAL_STATE;
    }
  };
};

const getSnapshot = () => state;

/**
 * useUrgentAlerts — alertas de urgencia activas (resolved = false).
 * Lectura en tiempo real. Acciones disponibles para ADMIN/SUPERADMIN.
 */
export const useUrgentAlerts = () => {
  const { alerts, loading } = useSyncExternalStore(subscribeStore, getSnapshot);

  const createAlert = useCallback(async (data: CreateAlertData) => {
    const callable = httpsCallable(functions, 'createUrgentAlert');
    await callable(data);
  }, []);

  const resolveAlert = useCallback(async (alertId: string) => {
    const callable = httpsCallable(functions, 'resolveUrgentAlert');
    await callable({ alertId });
  }, []);

  const deleteAlert = useCallback(async (alertId: string) => {
    const callable = httpsCallable(functions, 'deleteUrgentAlert');
    await callable({ alertId });
  }, []);

  return { alerts, loading, createAlert, resolveAlert, deleteAlert };
};
