import React, { useState } from 'react';
import { adminApi } from '../../lib/api/adminApi';
import { parseCallableError } from '../../lib/callableError';
import type { DeviceDoc } from '../../lib/firestoreSchema';
import KioskKeyResult from './KioskKeyResult';

interface DeviceKeyActionsProps {
  device: DeviceDoc & { id: string };
}

/**
 * Clave de kiosko y vínculo de sesiones de un dispositivo (solo SUPERADMIN).
 * La clave se muestra una sola vez: hay que pegarla en el KIOSKO_LANZAR.bat del PC.
 */
const DeviceKeyActions: React.FC<DeviceKeyActionsProps> = ({ device }) => {
  const [busy, setBusy] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasKey = Boolean(device.kioskKeyHash);

  const run = async (action: () => Promise<{ kioskKey?: string }>, confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      setNewKey(result.kioskKey || null);
    } catch (err) {
      setError(parseCallableError(err) || 'No se pudo completar la operación.');
    } finally {
      setBusy(false);
    }
  };

  const generate = () => run(
    () => adminApi.generateKioskKey(device.id),
    `${hasKey ? 'Se anulará la clave actual y el kiosko dejará de funcionar hasta que pegues la nueva en su KIOSKO_LANZAR.bat.' : 'Se creará la clave del kiosko. Desde ese momento su ID solo ya no basta: hay que pegar la clave en su KIOSKO_LANZAR.bat.'} ¿Continuar?`,
  );
  const removeKey = () => run(
    () => adminApi.removeKioskKey(device.id),
    'El kiosko volverá a identificarse solo con su ID, sin clave, y se cerrarán sus sesiones (al recargar vuelve a entrar). ¿Continuar?',
  );
  const unbind = () => run(
    () => adminApi.unbindDevice(device.id),
    'Se cerrarán las sesiones vinculadas a este dispositivo; tendrá que volver a identificarse. ¿Continuar?',
  );

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <span className="text-xs text-slate-400">{hasKey ? 'Con clave de kiosko' : 'Sin clave de kiosko'}</span>
      <button type="button" disabled={busy} onClick={generate} className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm font-bold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50">
        {hasKey ? 'Cambiar clave' : 'Generar clave'}
      </button>
      {hasKey && (
        <button type="button" disabled={busy} onClick={removeKey} className="rounded-2xl border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-50">
          Quitar clave
        </button>
      )}
      <button type="button" disabled={busy} onClick={unbind} className="rounded-2xl border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-50">
        Desvincular sesiones
      </button>
      {error && <p role="alert" className="w-full text-xs text-rose-300">{error}</p>}
      {newKey && <KioskKeyResult kioskKey={newKey} onClose={() => setNewKey(null)} />}
    </div>
  );
};

export default DeviceKeyActions;
