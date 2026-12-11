import { useEffect, type RefObject } from 'react';
import { siguienteFoco } from '../lib/scan/siguienteFoco';

const ENFOCABLES = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Mantiene el foco del teclado dentro de un diálogo mientras está abierto (Tab y Mayús+Tab dan la vuelta)
 * y lo devuelve a lo que lo tenía antes al cerrarse.
 */
export function useAtraparFoco(dialogo: RefObject<HTMLElement | null>, activo: boolean) {
  useEffect(() => {
    if (!activo) return;
    const anterior = document.activeElement as HTMLElement | null;
    const alPulsar = (e: KeyboardEvent) => {
      const raiz = dialogo.current;
      if (e.key !== 'Tab' || !raiz) return;
      const lista = Array.from(raiz.querySelectorAll<HTMLElement>(ENFOCABLES));
      const destino = siguienteFoco(lista.length, lista.indexOf(document.activeElement as HTMLElement), e.shiftKey);
      e.preventDefault();
      (destino === null ? raiz : lista[destino]).focus();
    };
    document.addEventListener('keydown', alPulsar);
    return () => {
      document.removeEventListener('keydown', alPulsar);
      anterior?.focus?.();
    };
  }, [dialogo, activo]);
}
