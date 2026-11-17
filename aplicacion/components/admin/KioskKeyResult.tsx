import React from 'react';

interface KioskKeyResultProps {
  kioskKey: string;
  onClose: () => void;
}

/** Muestra la clave recién generada UNA vez, con la línea exacta para el .bat. */
const KioskKeyResult: React.FC<KioskKeyResultProps> = ({ kioskKey, onClose }) => {
  const batLine = `set CLAVE=${kioskKey}`;
  return (
    <div role="dialog" aria-label="Clave del kiosko" className="w-full rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
      <p className="font-black">Clave del kiosko (solo se muestra ahora)</p>
      <p className="mt-1 text-xs">
        En el PC del kiosko abre KIOSKO_LANZAR.bat con el Bloc de notas, cambia la línea
        <span className="font-mono"> set CLAVE=</span> por esta, guarda y reinicia el kiosko.
        No la envíes por correo ni la guardes en documentos: si se pierde, genera otra.
      </p>
      <p className="mt-2 break-all rounded-xl bg-slate-950 p-2 font-mono text-xs text-white">{batLine}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => navigator.clipboard?.writeText(batLine).catch(() => undefined)} className="rounded-2xl border border-amber-500/40 px-3 py-2 font-bold hover:bg-amber-500/20">
          Copiar línea
        </button>
        <button type="button" onClick={onClose} className="rounded-2xl border border-slate-600 px-3 py-2 font-bold hover:bg-slate-800">
          Ya la he copiado
        </button>
      </div>
    </div>
  );
};

export default KioskKeyResult;
