/**
 * idlePrefetch — Lanza una carga (p. ej. un import() de un componente pesado)
 * cuando el navegador está ocioso, después del arranque.
 *
 * Sirve para sacar módulos grandes de la carga inicial sin perderlos: quedan en
 * caché (HTTP y service worker) antes de que el usuario los pida, así que abren
 * al instante y siguen funcionando sin conexión.
 */

/** Plazo máximo para lanzar la carga aunque el navegador no quede ocioso. */
const IDLE_TIMEOUT_MS = 10000;

export const scheduleIdlePrefetch = (load: () => Promise<unknown>): void => {
  if (typeof window === 'undefined') return;
  const run = () => {
    load().catch(() => undefined); // sin conexión: se reintenta al abrirlo
  };
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
  } else {
    setTimeout(run, IDLE_TIMEOUT_MS);
  }
};
