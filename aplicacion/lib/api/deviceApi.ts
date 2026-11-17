import { httpsCallable } from 'firebase/functions';
import { functions, auth } from '../firebase/index.js';
import type { DeviceDoc } from '../firestoreSchema';
import { setDeviceId } from '../../domain/auth/authStorage';
import { getKioskKey } from '../../domain/auth/kioskKey';

type ResolveDeviceResult = {
  exists?: boolean;
  deviceId?: string;
  device?: DeviceDoc;
  claimsUpdated?: boolean;
};

export const fetchDeviceConfig = async (deviceId: string) => {
  const callable = httpsCallable(functions, 'resolveDeviceConfig');
  const kioskKey = getKioskKey();
  const result = await callable(kioskKey ? { deviceId, kioskKey } : { deviceId });
  const data = (result?.data || {}) as ResolveDeviceResult;

  // Kiosko identificado por su clave: el servidor devuelve su ID real, que pasa a ser
  // el de este navegador (las operaciones lo envían en la sesión).
  if (data.exists && data.deviceId && data.deviceId !== deviceId) {
    setDeviceId(data.deviceId);
  }

  // The server sets `validatedDevice: true` as a custom claim on the first call.
  // Force-refresh the ID token so Firestore security rules pick it up immediately,
  // instead of waiting for the automatic hourly refresh.
  if (data.claimsUpdated && auth.currentUser) {
    try {
      await auth.currentUser.getIdToken(true);
    } catch {
      // Non-fatal: all writes go through Cloud Functions which do their own
      // device validation. Firestore reads will unlock on the next token refresh.
    }
  }

  return { exists: data.exists, device: data.device };
};

export const sendDeviceHeartbeat = async (deviceId: string) => {
  const callable = httpsCallable(functions, 'deviceHeartbeat');
  const result = await callable({ deviceId });
  return (result?.data || {}) as { ok?: boolean; exists?: boolean };
};


