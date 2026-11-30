import React from 'react';
import { Boxes, CircleHelp } from 'lucide-react';
import AppHeader from '../common/AppHeader';

interface KioskHeaderProps {
  shelfName: string;
  shelfCode: string;
  totalOccupied: number;
  totalEmpty: number;
  totalArticles: number;
  displayName: string;
  operarioId: string | null;
  deviceId: string;
  onLogout: () => Promise<void> | void;
  /** Vuelve atrás (p.ej. salir de MATERIALES) en lugar de cerrar sesión. */
  onBack?: () => void;
  onInfo?: () => void;
  /** Abre la ayuda "¿Cómo funciona?". */
  onHelp?: () => void;
  /** Abre la pantalla de MATERIALES (solo kioskos de Mecanizado y Prensas). */
  onMateriales?: () => void;
  actionButtons?: React.ReactNode;
  /** Selector de estantería dentro de la cabecera, junto al buscador (pantalla MATERIALES). */
  selector?: React.ReactNode;
  /**
   * Nodo donde se monta (portal) el buscador en tablet horizontal. Si se pasa,
   * ocupa el centro de la cabecera en lugar de `actionButtons`.
   */
  searchSlotRef?: (el: HTMLDivElement | null) => void;
}

// Delega en la cabecera única compartida (AppHeader) para mantener una sola
// escala visual entre Kiosk / Calidad / Jefe / Punzonado / Carretillero.
const KioskHeader: React.FC<KioskHeaderProps> = ({
  shelfName,
  shelfCode,
  onLogout,
  onBack,
  onInfo,
  onHelp,
  onMateriales,
  actionButtons,
  selector,
  searchSlotRef,
}) => (
  <AppHeader
    title={shelfName || shelfCode}
    center={searchSlotRef ? (
      <>
        {selector}
        <div ref={searchSlotRef} className="w-full max-w-2xl px-2" />
      </>
    ) : actionButtons}
    centerOverflowVisible={!!searchSlotRef}
    right={(onHelp || onMateriales) && (
      <>
        {onMateriales && (
          <button
            onClick={onMateriales}
            className="min-h-11 px-4 flex items-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-black whitespace-nowrap active:scale-95 transition-all touch-manipulation"
          >
            <Boxes className="w-5 h-5" strokeWidth={2.5} aria-hidden />
            MATERIALES
          </button>
        )}
        {onHelp && (
          <button
            onClick={onHelp}
            className="min-h-11 px-4 flex items-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-900 text-sm font-black whitespace-nowrap active:scale-95 transition-all touch-manipulation"
          >
            <CircleHelp className="w-5 h-5" strokeWidth={2.5} aria-hidden />
            ¿Cómo funciona?
          </button>
        )}
      </>
    )}
    onInfo={onInfo}
    onBack={onBack}
    onLogout={() => onLogout()}
  />
);

export default KioskHeader;
