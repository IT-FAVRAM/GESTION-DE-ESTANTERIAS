import React, { useRef, useState } from 'react';

interface MaterialUbicarModalProps {
  open: boolean;
  onConfirm: (articleCode: string, orderFab: string) => void;
  onCancel: () => void;
}

const inputCls = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-3 text-lg font-bold text-slate-900 uppercase';

/** MT1/MT2: dos campos de texto vacíos. El artículo puede quedar vacío; la OF es texto libre. */
const MaterialUbicarModal: React.FC<MaterialUbicarModalProps> = ({ open, onConfirm, onCancel }) => {
  const [orderFab, setOrderFab] = useState('');
  const [articleCode, setArticleCode] = useState('');
  const articleRef = useRef<HTMLInputElement>(null);
  if (!open) return null;

  const article = articleCode.trim().toUpperCase();
  const order = orderFab.trim().toUpperCase();
  const canConfirm = article !== '' || order !== '';
  const confirm = () => {
    if (!canConfirm) return;
    onConfirm(article, order);
    setOrderFab('');
    setArticleCode('');
  };
  // Enter en la OF pasa al artículo (no cierra); Enter en el artículo confirma.
  const onEnterOf = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); articleRef.current?.focus(); }
  };
  const onEnterArticle = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); confirm(); }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onCancel}>
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-xl font-black text-slate-900">Ubicar material</h3>
        <label className="block text-[11px] font-black uppercase tracking-wide text-slate-500">
          OF (texto libre)
          <input autoFocus type="text" value={orderFab} onChange={(e) => setOrderFab(e.target.value)} onKeyDown={onEnterOf} maxLength={60} className={inputCls} />
        </label>
        <label className="block text-[11px] font-black uppercase tracking-wide text-slate-500">
          Artículo (puede ir vacío)
          <input ref={articleRef} type="text" value={articleCode} onChange={(e) => setArticleCode(e.target.value)} onKeyDown={onEnterArticle} maxLength={60} className={inputCls} />
        </label>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onCancel} className="flex-1 h-12 rounded-xl bg-slate-100 text-slate-700 font-bold">Cancelar</button>
          <button type="button" onClick={confirm} disabled={!canConfirm} className="flex-[2] h-12 rounded-xl bg-emerald-600 text-white font-black disabled:opacity-40">
            Elegir celda
          </button>
        </div>
      </div>
    </div>
  );
};

export default MaterialUbicarModal;
