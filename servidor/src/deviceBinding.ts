import { admin } from './firebaseAdmin';

/**
 * Vínculo entre un dispositivo y las sesiones anónimas que lo usan.
 *
 * `boundUids` guarda las últimas sesiones (uid de Firebase Auth) que se identificaron
 * como ese dispositivo. En los kioskos con clave es obligatorio estar en la lista para
 * operar; al generar una clave nueva o desvincular, se vacía y a esas sesiones se les
 * quitan los permisos de dispositivo.
 */

/** Los kioskos en incógnito abren una sesión nueva en cada arranque: se guardan las últimas. */
const MAX_BOUND_UIDS = 5;

type DeviceRef = FirebaseFirestore.DocumentReference;

export const isUidBound = (device: { boundUids?: unknown }, uid: string): boolean =>
  Array.isArray(device.boundUids) && device.boundUids.includes(uid);

/** Quita los claims de dispositivo y obliga a esas sesiones a volver a identificarse. */
const revokeUids = async (uids: string[]): Promise<void> => {
  await Promise.all(uids.map(async (uid) => {
    try {
      await admin.auth().setCustomUserClaims(uid, null);
      await admin.auth().revokeRefreshTokens(uid);
    } catch (err) {
      console.warn('[deviceBinding] No se pudo revocar una sesión:', (err as Error)?.message);
    }
  }));
};

/**
 * Añade la sesión al dispositivo (la más reciente al final). Las que salen de la lista
 * se revocan solo en kioskos con clave: en los demás, quien conociera el ID podría
 * echar así al kiosko real (se apuntan igual, para revocarlas al poner una clave).
 */
export const bindUid = async (deviceRef: DeviceRef, uid: string, revokeEvicted: boolean): Promise<void> => {
  const removed = await admin.firestore().runTransaction(async (tx) => {
    const snap = await tx.get(deviceRef);
    const raw = snap.get('boundUids');
    const current: string[] = Array.isArray(raw) ? raw : [];
    const next = [...current.filter((u) => u !== uid), uid].slice(-MAX_BOUND_UIDS);
    tx.update(deviceRef, { boundUids: next });
    return current.filter((u) => !next.includes(u));
  });
  if (revokeEvicted) await revokeUids(removed);
};

/** Vacía el vínculo y, si se indica, cambia el hash de la clave (null = sin clave). */
export const resetBinding = async (deviceRef: DeviceRef, kioskKeyHash?: string | null): Promise<void> => {
  const previous = await admin.firestore().runTransaction(async (tx) => {
    const snap = await tx.get(deviceRef);
    const raw = snap.get('boundUids');
    tx.update(deviceRef, kioskKeyHash === undefined ? { boundUids: [] } : { boundUids: [], kioskKeyHash });
    return Array.isArray(raw) ? (raw as string[]) : [];
  });
  await revokeUids(previous);
};
