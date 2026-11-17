import * as crypto from 'crypto';
import { admin } from './firebaseAdmin';

/**
 * Claves de kiosko.
 *
 * Un kiosko de PC arranca el navegador en incógnito y pierde todo lo guardado en cada
 * reinicio, así que necesita algo para identificarse. Antes era su ID de dispositivo,
 * escrito en el JavaScript público (cualquiera podía hacerse pasar por él). Ahora cada
 * kiosko lleva una clave secreta propia en su KIOSKO_LANZAR.bat (#clave=...). En
 * Firestore solo se guarda el hash SHA-256 de la clave, nunca la clave.
 */

/** 32 bytes aleatorios en base64url = 43 caracteres. */
const KIOSK_KEY_BYTES = 32;
const KIOSK_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const newKioskKey = (): string => crypto.randomBytes(KIOSK_KEY_BYTES).toString('base64url');

export const hashKioskKey = (key: string): string =>
  crypto.createHash('sha256').update(key).digest('hex');

const devices = () => admin.firestore().collection('dispositivos');

/** Dispositivo al que pertenece la clave, o null si el formato no vale o no existe. */
export const findDeviceByKioskKey = async (key: string) => {
  if (!KIOSK_KEY_PATTERN.test(key)) return null;
  const snap = await devices().where('kioskKeyHash', '==', hashKioskKey(key)).limit(1).get();
  return snap.empty ? null : snap.docs[0];
};

/** Límite de Firestore para el ID de un documento (en bytes; se aplica sobre caracteres, más estricto). */
const MAX_DOC_ID_LENGTH = 1500;

/** Dispositivo por ID, o null si no hay ID, no es un ID de documento válido o no existe. */
export const findDeviceById = async (deviceId: string) => {
  // Con «/» el ID apuntaría a otra ruta de Firestore (subcolecciones).
  if (!deviceId || deviceId.includes('/') || deviceId.length > MAX_DOC_ID_LENGTH) return null;
  const snap = await devices().doc(deviceId).get();
  return snap.exists ? snap : null;
};
