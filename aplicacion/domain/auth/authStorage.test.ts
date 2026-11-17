import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STORAGE_KEYS, getOrCreateDeviceId } from './authStorage';

const PRENSAS_ID = 'device_178031040273_3vj0pn';

const stubBrowser = (href: string, storedId?: string) => {
  const store = new Map<string, string>();
  if (storedId) store.set(AUTH_STORAGE_KEYS.DEVICE_ID, storedId);
  vi.stubGlobal('window', { location: { search: new URL(href).search } });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  });
};

describe('getOrCreateDeviceId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('?kiosko=prensas recupera el ID fijo aunque el navegador esté vacío (incógnito)', () => {
    stubBrowser('https://app.test/?kiosko=PRENSAS');
    expect(getOrCreateDeviceId()).toBe(PRENSAS_ID);
  });

  it('?kiosko= no sustituye el ID de otro dispositivo ya guardado', () => {
    stubBrowser('https://app.test/?kiosko=prensas', 'device_1_tablet');
    expect(getOrCreateDeviceId()).toBe('device_1_tablet');
  });

  it('?kiosko=constructor no usa propiedades heredadas: crea un ID nuevo', () => {
    stubBrowser('https://app.test/?kiosko=constructor');
    expect(getOrCreateDeviceId()).toMatch(/^device_\d+_[0-9a-f]{16}$/);
  });
});
