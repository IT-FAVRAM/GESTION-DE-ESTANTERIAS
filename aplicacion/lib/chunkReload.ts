/**
 * chunkReload — Recarga la app si falta un trozo de JavaScript tras un despliegue.
 *
 * Una sesión abierta antes de publicar una versión nueva puede pedir un chunk que
 * ya no existe (los nombres llevan hash). Vite avisa con `vite:preloadError`; en
 * ese caso se recarga para coger la versión nueva. Se recarga como mucho una vez
 * por minuto para no entrar en bucle si el fallo es de red.
 */

const STORAGE_KEY = 'wms-chunk-reload-at';
const MIN_INTERVAL_MS = 60000;

export const installChunkReload = (): void => {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const last = Number(sessionStorage.getItem(STORAGE_KEY) || 0);
      if (Date.now() - last < MIN_INTERVAL_MS) return; // deja que salga el error normal
      sessionStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      return; // sin sessionStorage no hay protección contra bucles: no recargar
    }
    event.preventDefault();
    window.location.reload();
  });
};
