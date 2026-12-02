import React, { useEffect, useRef } from 'react';
import type { LocationItem } from '../../lib/schema/locations';
import { useAtraparFoco } from '../../hooks/useAtraparFoco';
import { nombreHueco, type CodigoHueco } from '../../lib/scan/codigoHueco';

interface RetiroHuecoModalProps {
  hueco: CodigoHueco | null;
  /** Lo que hay ahora en el hueco (se actualiza solo al retirar). null = cargando. */
  items: LocationItem[] | null;
  procesando: boolean;
  onClose: () => void;
}

/**
 * Hueco abierto con su QR para retirar (solo carretillero). No hay botones de retirar:
 * cada etiqueta de esta lista que se escanea con la pistola queda retirada al momento.
 * Se cierra con "Terminar" o Escape (no tocando fuera, para no cerrarla sin querer).
 */
const RetiroHuecoModal: React.FC<RetiroHuecoModalProps> = ({ hueco, items, procesando, onClose }) => {
  // Foco en el diálogo, NO en "Terminar": la pistola acaba cada lectura con Enter y lo pulsaría.
  const dialogo = useRef<HTMLDivElement>(null);
  useAtraparFoco(dialogo, !!hueco); // antes del efecto de abajo: así recuerda dónde estaba el foco
  useEffect(() => {
    if (!hueco) return;
    dialogo.current?.focus();
    const alPulsar = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [hueco, onClose]);

  if (!hueco) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-slate-900 rounded-t-3xl border-t border-slate-700 shadow-2xl animate-slide-up"
        ref={dialogo} tabIndex={-1} role="dialog" aria-modal="true" data-escaneo-permitido aria-labelledby="retiro-hueco-titulo">
        <div className="px-6 pt-6 pb-4 border-b border-slate-800">
          <h2 id="retiro-hueco-titulo" className="text-xl font-black text-white">Retirar de {nombreHueco(hueco)}</h2>
          <p className="text-sm text-slate-400 mt-1" aria-live="polite">
            {procesando ? 'Retirando…' : `Escanea cada pieza que te lleves (${items?.length ?? '…'} en el hueco).`}
          </p>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto px-6 py-3 space-y-2">
          {items === null && <li role="status" className="h-12 rounded-xl bg-slate-800 animate-pulse"><span className="sr-only">Cargando</span></li>}
          {items?.length === 0 && <li className="py-6 text-center text-slate-400">Hueco vacío</li>}
          {items?.map((it) => (
            <li key={`${it.articleCode}__${it.orderFab}__${it.presenceId ?? ''}`} className="rounded-xl bg-slate-800 px-4 py-3">
              <p className="font-bold text-white">{it.articleCode}</p>
              <p className="text-sm text-slate-400">{it.orderFab || 'Sin OF'}</p>
            </li>
          ))}
        </ul>
        <div className="px-6 pb-6 pt-2">
          <button type="button" onClick={onClose}
            className="w-full py-3 rounded-xl bg-slate-700 text-white font-bold hover:bg-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">
            Terminar
          </button>
        </div>
      </div>
    </div>
  );
};

export default RetiroHuecoModal;
