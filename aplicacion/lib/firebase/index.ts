import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, setPersistence, browserLocalPersistence } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { getStorage } from 'firebase/storage';
import { getMessaging, isSupported, type Messaging } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Forzar persistencia local por defecto — TODAS las sesiones sobreviven cierre de navegador
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('[firebase] setPersistence failed:', err);
});

// Use modern persistent cache API (replaces deprecated enableMultiTabIndexedDbPersistence)
const initDb = (): Firestore => {
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    // Already initialized (e.g., HMR in dev mode) — reuse existing instance
    return getFirestore(app);
  }
};

export const db = initDb();
// Región Europa, junto a Firestore (eur3). Debe coincidir con APP_REGION de
// servidor/src/regions.ts. Antes: us-central1 por defecto (cruce del Atlántico).
export const FUNCTIONS_REGION = 'europe-west1';
export const functions = getFunctions(app, FUNCTIONS_REGION);
export const storage = getStorage(app);

export const getMessagingInstance = async (): Promise<Messaging | null> => {
  try {
    const supported = await isSupported();
    return supported ? getMessaging(app) : null;
  } catch {
    return null;
  }
};

export default app;


