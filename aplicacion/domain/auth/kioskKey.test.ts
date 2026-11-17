import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureKioskKeyFromUrl, getKioskKey } from './kioskKey';

const KEY = 'A'.repeat(43);

const stubBrowser = (href: string) => {
  const url = new URL(href);
  const store = new Map<string, string>();
  const replaceState = vi.fn();
  vi.stubGlobal('window', {
    location: { href: url.href, hash: url.hash, pathname: url.pathname, search: url.search },
    history: { state: null, replaceState },
  });
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  });
  return { replaceState };
};

describe('kioskKey', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('guarda la clave del #clave= y la quita de la URL', () => {
    const { replaceState } = stubBrowser(`https://app.test/?kiosko=prensas#clave=${KEY}`);
    captureKioskKeyFromUrl();
    expect(getKioskKey()).toBe(KEY);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/?kiosko=prensas');
  });

  it('sin clave en la URL no toca nada', () => {
    const { replaceState } = stubBrowser('https://app.test/?kiosko=prensas');
    captureKioskKeyFromUrl();
    expect(getKioskKey()).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('una clave en ?clave= (query) no se acepta: solo tras #', () => {
    stubBrowser(`https://app.test/?clave=${KEY}`);
    captureKioskKeyFromUrl();
    expect(getKioskKey()).toBeNull();
  });
});
