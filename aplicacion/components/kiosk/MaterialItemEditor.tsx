import React, { useState } from 'react';
import { inventoryApi } from '../../lib/api/inventoryApi';
import { getOperationalSession } from '../../lib/operationalSession';
import { parseCallableError } from '../../lib/callableError';
import type { LocationItem } from '../../lib/schema/locations';

interface MaterialItemEditorProps {
  shelfCode: string;
  position: string;
  item: LocationItem;
  operarioId: string;
  operarioName: string;
  onEdited: (articleCode: string, orderFab: string) => void;
  onRemoved: () => void;
}

const inputCls = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold text-slate-900 uppercase';

/** MT1/MT2: corregir el artículo y la OF de una pieza ya ubicada, o borrarla de la ubicación. */
const MaterialItemEditor: React.FC<MaterialItemEditorProps> = ({
  shelfCode, position, item, operarioId, operarioName, onEdited, onRemoved,
}) => {
  const [articleCode, setArticleCode] = useState(item.articleCode ?? '');
  const [orderFab, setOrderFab] = useState(item.orderFab ?? '');
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const article = articleCode.trim().toUpperCase();
  const order = orderFab.trim().toUpperCase();
  const changed = article !== (item.articleCode ?? '') || order !== (item.orderFab ?? '');
  const base = {
    shelfCode, position, articleCode: item.articleCode ?? '', orderFab: item.orderFab ?? '',
    operarioId, operarioName, ...(item.presenceId ? { presenceId: item.presenceId } : {}),
  };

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
    () => inventoryApi.editarItem({ ...base, newArticleCode: article, newOrderFab: order }, getOperationalSession()),
    () => onEdited(article, order),
    'Guardado',
  );
  const remove = () => run(
    () => inventoryApi.retirarDeUbicacion(base, getOperationalSession()),
    onRemoved,
    'Borrado',
  );

  return (
    <div className="mt-2 pt-2 border-t border-slate-200 space-y-2">
      <label className="block text-[10px] font-black uppercase tracking-wide text-slate-500">
        OF
        <input type="text" value={orderFab} onChange={(e) => setOrderFab(e.target.value)} disabled={busy} maxLength={60} className={inputCls} />
      </label>
      <label className="block text-[10px] font-black uppercase tracking-wide text-slate-500">
        Artículo (puede ir vacío)
        <input type="text" value={articleCode} onChange={(e) => setArticleCode(e.target.value)} disabled={busy} maxLength={60} className={inputCls} />
      </label>
      <button
        type="button"
        onClick={save}
        disabled={busy || !changed || (!article && !order) || !item.presenceId}
        className="w-full h-11 rounded-lg bg-emerald-600 text-white text-sm font-black disabled:opacity-40"
      >
        Guardar cambios
      </button>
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
          Borrar
        </button>
      )}
      {message && <p className={`text-xs font-bold ${message.ok ? 'text-emerald-600' : 'text-red-600'}`}>{message.text}</p>}
    </div>
  );
};

export default MaterialItemEditor;
