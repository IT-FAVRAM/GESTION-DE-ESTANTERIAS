import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';
import type { AppConfig, DeviceDoc } from '../firestoreSchema';

const callAdminOperate = async (op: string, payload: Record<string, unknown>) => {
  const callable = httpsCallable(functions, 'adminOperate');
  const result = await callable({ op, payload });
  return (result?.data || {}) as { ok?: boolean; kioskKey?: string };
};

export const adminApi = {
  saveConfig: (config: Partial<AppConfig>) => callAdminOperate('saveConfig', config as Record<string, unknown>),
  upsertDevice: (deviceId: string, data: DeviceDoc) => callAdminOperate('upsertDevice', { deviceId, ...data }),
  updateDevice: (deviceId: string, data: Partial<DeviceDoc>) => callAdminOperate('updateDevice', { deviceId, ...data }),
  updateUser: (userId: string, data: { role: string; section?: string | null }) => callAdminOperate('updateUser', { userId, ...data }),
  /** Clave nueva del kiosko (anula la anterior y sus sesiones). Se devuelve una sola vez. */
  generateKioskKey: (deviceId: string) => callAdminOperate('generateKioskKey', { deviceId }),
  /** Desvincula todas las sesiones del dispositivo; tendrán que volver a identificarse. */
  unbindDevice: (deviceId: string) => callAdminOperate('unbindDevice', { deviceId }),
  /** Quita la clave: el kiosko vuelve a identificarse solo por su ID. */
  removeKioskKey: (deviceId: string) => callAdminOperate('removeKioskKey', { deviceId }),
};


