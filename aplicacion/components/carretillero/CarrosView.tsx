/**
 * CarrosView — Pantalla de carros para el carretillero.
 *
 * Muestra los 4 carros como estanterías reales (ubicar/retirar/mover/almacen)
 * con el mismo funcionamiento e interfaz que el resto de estanterías.
 *
 * Ahora usa el motor operativo único (useOperativeShelf + OperativeShelfArea)
 * en lugar del legacy ShelfNavigator (803 líneas que duplicaban el flujo
 * completo de useOperativeShelf).
 *
 * El selector de carro está en la parte superior; debajo se renderiza
 * el área operativa bloqueada al carro seleccionado.
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useDeviceConfig } from '../../hooks/useDeviceConfig';
import { CART_DEFINITIONS, type Shelf, type WarehouseSection } from '../../lib/firestoreSchema';
import { buildOperativeConfig } from '../../lib/operative/operativeConfig';
import { useOperativeShelf } from '../../hooks/useOperativeShelf';
import OperativeShelfArea from '../operative/OperativeShelfArea';
import OperativeActionButtons from '../operative/OperativeActionButtons';

interface CarrosViewProps {
  onBack?: () => void;
  section?: WarehouseSection;
  /** Lista propia de estanterías (p.ej. materiales de Mecanizado) en vez de los carros. */
  shelves?: Shelf[];
  title?: string;
  /** Texto de lo que se elige ("carro", "estantería"). */
  pickLabel?: string;
  /** Nombre de cada ubicación ("baldas", "ubicaciones"). */
  unitLabel?: string;
  /** Bloquea la operativa a la estantería elegida (kioskos). */
  lockToSelected?: boolean;
}

const CarrosView: React.FC<CarrosViewProps> = ({
  onBack, section, shelves, title = 'GESTIÓN DE CARROS', pickLabel = 'carro', unitLabel = 'baldas', lockToSelected = false,
}) => {
  const { role, displayName, operarioId, firebaseUser, deviceId } = useAuth();
  const { excludedCarts } = useDeviceConfig(deviceId);
  const effectiveOperarioId = operarioId ?? firebaseUser?.uid ?? '';

  // Filtrar carros por sección (si se especifica) y por exclusiones del dispositivo
  const availableCarts = useMemo(() => {
    if (shelves) return shelves;
    let carts = CART_DEFINITIONS;
    if (section) {
      carts = carts.filter((c) => c.section === section);
    }
    if (excludedCarts.length > 0) {
      carts = carts.filter((c) => !excludedCarts.includes(c.code));
    }
    return carts;
  }, [shelves, section, excludedCarts]);

  const [selectedCart, setSelectedCart] = useState<string>(availableCarts[0]?.code ?? '');
  const cartDef = availableCarts.find((c) => c.code === selectedCart);

  const config = useMemo(
    () => buildOperativeConfig(role ?? 'CARRETILLERO', {
      currentShelfCode: selectedCart,
      ...(lockToSelected ? { lockedShelfCode: selectedCart } : {}),
    }),
    [role, selectedCart, lockToSelected],
  );

  const engine = useOperativeShelf({
    config,
    shelfCode: selectedCart,
    operarioId: effectiveOperarioId,
    displayName,
  });

  const selectCart = (code: string) => {
    if (engine.action !== 'idle') {
      engine.cancelAction();
    }
    setSelectedCart(code);
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-sky-50">
      {/* Header cuando viene de Admin */}
      {onBack && (
        <header className="flex-shrink-0 bg-white border-b border-slate-200 px-4 py-3 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <h1 className="text-lg font-black text-slate-900 tracking-tight">{title}</h1>
                <p className="text-xs text-slate-500">Operaciones en {shelves ? 'estanterías' : 'carros'}</p>
              </div>
            </div>
            <button
              onClick={onBack}
              className="px-4 py-2 text-sm font-bold bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-all"
            >
              ← Volver
            </button>
          </div>
        </header>
      )}
      {/* Selector de carro + acciones */}
      <div className="flex-shrink-0 bg-white border-b border-slate-200 px-3 py-2">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
          Selecciona un {pickLabel}
        </p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {availableCarts.map((cart) => (
            <button
              key={cart.code}
              onClick={() => selectCart(cart.code)}
              className={`flex-shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap
                ${selectedCart === cart.code
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/30'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 active:bg-slate-300'
                }`}
            >
              {cart.name}
            </button>
          ))}
        </div>
        {cartDef && (
          <p className="text-xs text-slate-400 mt-1.5">
            {cartDef.locationCount} {unitLabel} · {cartDef.section}
          </p>
        )}
        {/* Botones de acción (operativos) cuando está idle */}
        {engine.action === 'idle' && (
          <div className="flex items-center gap-1 mt-2 pt-2 border-t border-slate-100 flex-wrap">
            <OperativeActionButtons engine={engine} config={config} size="compact" />
          </div>
        )}
      </div>

      {/* Área operativa bloqueada al carro seleccionado */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {selectedCart ? (
          <OperativeShelfArea engine={engine} config={config} fullscreenGrid userSection={null} />
        ) : (
          <div className="flex items-center justify-center h-full text-slate-500">
            Selecciona un {pickLabel}
          </div>
        )}
      </div>
    </div>
  );
};

export default CarrosView;
