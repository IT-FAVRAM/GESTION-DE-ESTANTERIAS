/**
 * kioskKey — Clave secreta del kiosko de PC.
 *
 * KIOSKO_LANZAR.bat abre la app con `?kiosko=<seccion>#clave=<clave>`. La clave
 * identifica al kiosko ante el servidor (resolveDeviceConfig) aunque el navegador,
 * en incógnito, lo olvide todo al reiniciarse. Va tras `#` porque el navegador no
 * envía nunca esa parte de la URL (ni al servidor ni como referer). Se quita de la
 * URL nada más arrancar y se guarda solo en sessionStorage (dura lo que la ventana).
 */

const HASH_PARAM = 'clave';
const STORAGE_KEY = 'wms_kiosk_key';

export const captureKioskKeyFromUrl = (): void => {
  if (typeof window === 'undefined' || !window.location.hash) return;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const key = params.get(HASH_PARAM);
  if (!key) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, key);
  } catch {
    // Sin sessionStorage la clave solo vale para esta carga.
  }
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, '', `${pathname}${search}`);
};

export const getKioskKey = (): string | null => {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};
