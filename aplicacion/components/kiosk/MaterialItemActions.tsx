import React, { useState } from 'react';
import { inventoryApi } from '../../lib/api/inventoryApi';
import { getOperationalSession } from '../../lib/operationalSession';
import { parseCallableError } from '../../lib/callableError';
import type { LocationItem } from '../../lib/schema/locations';

interface MaterialItemActionsProps {
  shelfCode: string;
  position: string;
  item: LocationItem;
  operarioId: string;
  operarioName: string;
  onQuantityChanged: (quantity: number) => void;
  onRemoved: () => void;
}

const MaterialItemActions: React.FC<MaterialItemActionsProps> = ({
  shelfCode, position, item, operarioId, operarioName, onQuantityChanged, onRemoved,
}) => {
  const [quantity, setQuantity] = useState(item.quantity ? String(item.quantity) : '');
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const base = {
    shelfCode, position, articleCode: item.articleCode, orderFab: item.orderFab,
    operarioId, operarioName, ...(item.presenceId ? { presenceId: item.presenceId } : {}),
  };
  const parsed = Number(quantity);
  const validQuantity = Number.isInteger(parsed) && parsed >= 1 && parsed <= 999999;

  const run = async (action: () => Promise<unknown>, onOk: () => void, okText: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      onOk();
      setMessage({ ok: true, text: okText });
    } catch (err) {
      setMessage({ ok: false, text: parseCallableError(err) });
    } finally {
      setBusy(false);
      setConfirmRemove(false);
    }
  };

  const save = () => run(
    () => inventoryApi.editarCantidad({ ...base, cantidad: parsed }, getOperationalSession() ?? undefined),
    () => onQuantityChanged(parsed),
    'Cantidad guardada',
  );
  const remove = () => run(
    () => inventoryApi.retirarDeUbicacion(base, getOperationalSession() ?? undefined),
    onRemoved,
    'Artículo borrado',
  );

  return (
    <div className="mt-2 pt-2 border-t border-slate-200 space-y-2">
      <div className="flex items-end gap-2">
        <label className="flex-1 text-[10px] font-black uppercase tracking-wide text-slate-500">
          Cantidad (piezas)
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            disabled={busy}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold text-slate-900"
          />
        </label>
        <button
          type="button"
          onClick={save}
          disabled={busy || !validQuantity || parsed === item.quantity}
          className="h-11 px-4 rounded-lg bg-emerald-600 text-white text-sm font-black disabled:opacity-40"
        >
          Guardar
        </button>
      </div>
      {confirmRemove ? (
        <div className="flex gap-2">
          <button type="button" onClick={remove} disabled={busy} className="flex-1 h-11 rounded-lg bg-red-600 text-white text-sm font-black disabled:opacity-40">
            Sí, borrar de la ubicación
          </button>
          <button type="button" onClick={() => setConfirmRemove(false)} disabled={busy} className="h-11 px-4 rounded-lg bg-slate-100 text-slate-700 text-sm font-bold">
            No
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmRemove(true)} disabled={busy} className="w-full h-11 rounded-lg border-2 border-red-300 text-red-600 text-sm font-black disabled:opacity-40">
          Borrar artículo
        </button>
      )}
      {message && (
        <p className={`text-xs font-bold ${message.ok ? 'text-emerald-600' : 'text-red-600'}`}>{message.text}</p>
      )}
    </div>
  );
};

export default MaterialItemActions;
