import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Package, ScanBarcode, ScanText, Search } from 'lucide-react';
import { useGlobalSearchWithCache, type GlobalSearchResult } from '../../hooks/useGlobalSearchWithCache';
import { SHELF_DEFINITIONS } from '../../lib/firestoreSchema';
import { parseScanInput, parseScanInputLenient } from '../../lib/qrParser';
import { REQUEST_SECTIONS, type RequestSection } from '../../lib/operative/requestSections';
import SoldaduraStationPicker from '../common/SoldaduraStationPicker';
// Lazy: html5-qrcode pesa ~400 KB; fuera de la carga inicial, pero se precarga en
// ocioso para que la cámara abra al instante y funcione sin conexión.
const loadCameraQRScanner = () => import('../common/CameraQRScanner');
const CameraQRScanner = React.lazy(loadCameraQRScanner);
scheduleIdlePrefetch(loadCameraQRScanner);
import { FEATURE_CAMERA_QR_SCAN } from '../../lib/featureFlags';
import { scheduleIdlePrefetch } from '../../lib/idlePrefetch';
import { useOfLookup } from '../../hooks/useOfLookup';
import OfLookupIndicator from '../erp/OfLookupIndicator';
import type { ErpOfArticle } from '../../lib/erp/ofLookupApi';
import { defaultOfPrefix } from '../../lib/erp/ofNormalize';
import { ofLabel } from '../../lib/ofLabel';
const CameraOCRScanner = React.lazy(() => import('../common/CameraOCRScanner'));

export interface TraerSelection {
  articleCode: string;
  articleOrderFab: string;
  articleShelfCode: string;
  articleShelfName: string;
  articlePositions: string[];
  /** Ubicaciones reales de origen ("SOL-044"), para retirar al entregar. */
  articleLocationIds: string[];
  destination: { code: string; name: string; section: RequestSection['section']; station: number | null };
}

interface TraerArticuloModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (selection: TraerSelection) => void;
  currentShelfCode: string;
  loading?: boolean;
  targetCarretilleroName?: string;
}

function formatPositionLabel(posStr: string): string {
  const idx = posStr.lastIndexOf('_');
  if (idx < 0) return posStr;
  const posShelfCode = posStr.slice(0, idx);
  const posNum = posStr.slice(idx + 1);
  const shelf = SHELF_DEFINITIONS.find((s) => s.code === posShelfCode);
  const shelfName = shelf?.name || posShelfCode;
  const num = parseInt(posNum, 10);
  return `${shelfName}, posición ${Number.isNaN(num) ? posNum : num}`;
}

/** Número de la posición; NaN en huecos con nombre ("URG MEC-PRE 001", "SUELO"). */
function positionNumber(posStr: string): number {
  const idx = posStr.lastIndexOf('_');
  const raw = idx >= 0 ? posStr.slice(idx + 1) : posStr;
  return parseInt(raw, 10);
}

/** Posición legible: "44" o, en huecos con nombre, el nombre sin el prefijo de estantería. */
function positionLabel(posStr: string): string {
  const num = positionNumber(posStr);
  if (!Number.isNaN(num)) return String(num);
  const idx = posStr.lastIndexOf('_');
  return idx >= 0 ? posStr.slice(idx + 1) : posStr;
}

function shelfNameFor(code: string): string {
  return SHELF_DEFINITIONS.find((s) => s.code === code)?.name || code;
}

type InputMethod = 'search' | 'manual';

type Step = 'select' | 'destination' | 'destStation';

const TraerArticuloModal: React.FC<TraerArticuloModalProps> = ({
  open,
  onClose,
  onConfirm,
  currentShelfCode,
  loading = false,
  targetCarretilleroName,
}) => {
  const [step, setStep] = useState<Step>('select');
  const [destination, setDestination] = useState<RequestSection | null>(null);
  const [inputMethod, setInputMethod] = useState<InputMethod>('search');
  const [query, setQuery] = useState('');
  const [manualArticleCode, setManualArticleCode] = useState('');
  const [manualOrderFab, setManualOrderFab] = useState(defaultOfPrefix);

  // Autorrelleno del artículo desde el ERP al teclear la OF (entrada manual).
  // Solo pisa el artículo si sigue vacío o si es el que puso el autorrelleno
  // anterior: cambiar de OF refresca el artículo, pero nunca se pisa lo que
  // el operario haya escrito a mano.
  //
  // El chequeo se hace fuera del updater de setState a propósito: React (en
  // desarrollo/StrictMode) invoca dos veces la función de un updater
  // funcional, y mutar la ref ahí dentro hacía que la 2ª invocación viera la
  // ref ya cambiada por la 1ª y deshiciera la actualización.
  const manualArticleCodeRef = useRef(manualArticleCode);
  useEffect(() => {
    manualArticleCodeRef.current = manualArticleCode;
  }, [manualArticleCode]);

  const lastAutoFilledRef = useRef<string | null>(null);

  const applyErpArticle = useCallback((article: ErpOfArticle) => {
    const code = article.code.toUpperCase();
    lastAutoFilledRef.current = code;
    setManualArticleCode(code);
  }, []);

  const ofLookup = useOfLookup(manualOrderFab, {
    enabled: open,
    onResolved: (article) => {
      const code = article.code.toUpperCase();
      const current = manualArticleCodeRef.current;
      const untouched = current.trim() === '' || current === lastAutoFilledRef.current;
      if (untouched) {
        lastAutoFilledRef.current = code;
        setManualArticleCode(code);
      }
    },
  });
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selected, setSelected] = useState<GlobalSearchResult | null>(null);
  const [scannerBuffer, setScannerBuffer] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const scannerInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);
  const [showCameraQR, setShowCameraQR] = useState(false);
  const [showCameraOCR, setShowCameraOCR] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const { results, loading: searching } = useGlobalSearchWithCache(debouncedQuery, currentShelfCode);

  useEffect(() => {
    if (open) {
      setStep('select');
      setDestination(null);
      setQuery('');
      setDebouncedQuery('');
      setSelected(null);
      setManualArticleCode('');
      setManualOrderFab(defaultOfPrefix());
      lastAutoFilledRef.current = null;
      setScannerBuffer('');
      setScanError(null);
      setInputMethod('search');
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open]);

  const handleQueryChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    setSelected(null);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedQuery(val), 200);
  }, []);

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  const handleSelect = useCallback((result: GlobalSearchResult) => {
    setSelected(result);
    setQuery(`${result.articleCode} ${result.orderFab}`.trim());
    setDebouncedQuery('');
  }, []);

  // Tras elegir el artículo ubicado → pasar a elegir destino.
  const handleGoToDestination = useCallback(() => {
    if (!selected) return;
    setStep('destination');
  }, [selected]);

  const submit = useCallback((dest: RequestSection, destStation: number | null) => {
    if (!selected) return;
    const articleShelfName = shelfNameFor(selected.shelfCode);
    const humanPositions = selected.positions
      .map(positionLabel)
      .filter((v, i, arr) => arr.indexOf(v) === i);
    onConfirm({
      articleCode: selected.articleCode,
      articleOrderFab: selected.orderFab,
      articleShelfCode: selected.shelfCode,
      articleShelfName,
      articlePositions: humanPositions,
      articleLocationIds: selected.locationIds,
      destination: { code: dest.code, name: dest.name, section: dest.section, station: destStation },
    });
  }, [selected, onConfirm]);

  const buscarArticuloManual = useCallback((articleCode: string, orderFab: string) => {
    const q = `${articleCode} ${orderFab}`.trim();
    setDebouncedQuery(q);
    setQuery(q);
  }, []);

  const handleScannerKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const raw = scannerBuffer.trim();
      if (!raw) return;

      const parsed = parseScanInput(raw);
      if (parsed.success) {
        setManualArticleCode(parsed.data.articleCode);
        setManualOrderFab(parsed.data.orderFab);
        setScannerBuffer('');
        setScanError(null);
        buscarArticuloManual(parsed.data.articleCode, parsed.data.orderFab);
        return;
      }

      const lenient = parseScanInputLenient(raw);
      if (lenient.success) {
        setManualArticleCode(lenient.data.articleCode);
        setManualOrderFab(lenient.data.orderFab);
        setScannerBuffer('');
        setScanError(null);
        buscarArticuloManual(lenient.data.articleCode, lenient.data.orderFab);
        return;
      }

      setScanError('error' in lenient ? lenient.error : 'Formato no reconocido');
      setScannerBuffer('');
    }
  }, [scannerBuffer, buscarArticuloManual]);

  const handleManualSearch = useCallback(() => {
    if (!manualArticleCode.trim()) return;
    const ofRaw = manualOrderFab.trim().toUpperCase();
    // El prefijo precargado ("OF26-") sin dígitos detrás cuenta como vacío.
    const of = ofRaw === defaultOfPrefix() ? '' : ofRaw;
    buscarArticuloManual(manualArticleCode.trim().toUpperCase(), of);
  }, [manualArticleCode, manualOrderFab, buscarArticuloManual]);

  const handleCameraQRScan = useCallback((qrCode: string) => {
    setShowCameraQR(false);
    const parsed = parseScanInput(qrCode);
    if (parsed.success) {
      setManualArticleCode(parsed.data.articleCode);
      setManualOrderFab(parsed.data.orderFab);
      setScanError(null);
      buscarArticuloManual(parsed.data.articleCode, parsed.data.orderFab);
      return;
    }
    const lenient = parseScanInputLenient(qrCode);
    if (lenient.success) {
      setManualArticleCode(lenient.data.articleCode);
      setManualOrderFab(lenient.data.orderFab);
      setScanError(null);
      buscarArticuloManual(lenient.data.articleCode, lenient.data.orderFab);
    } else {
      setScanError('QR no reconocido. Escanea un código con artículo y OF.');
    }
  }, [buscarArticuloManual]);

  const handleCameraOCRResult = useCallback((text: string) => {
    setShowCameraOCR(false);
    const result = parseScanInputLenient(text);
    if (result.success) {
      setManualArticleCode(result.data.articleCode);
      setManualOrderFab(result.data.orderFab);
      setScanError(null);
      buscarArticuloManual(result.data.articleCode, result.data.orderFab);
    } else {
      setScanError('OCR no reconoció artículo+OF. Corrige el texto manualmente.');
      setManualArticleCode(text);
    }
  }, [buscarArticuloManual]);

  const showResults = debouncedQuery.trim().length > 0 && !selected;

  const renderSearchResults = () => {
    if (!showResults) return null;
    return (
      <div className="space-y-2 mt-2">
        {searching && (
          <div className="flex items-center justify-center py-8">
            <div className="w-8 h-8 border-3 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        {!searching && results.length === 0 && debouncedQuery.trim() && (
          <div className="text-center py-10 bg-slate-900/60 rounded-2xl border border-slate-800">
            <p className="text-slate-400">No se encontró ningún artículo para <span className="text-white font-mono">"{debouncedQuery}"</span></p>
          </div>
        )}
        {!searching && results.map((result, idx) => {
          const shelf = shelfNameFor(result.shelfCode);
          const positions = result.positions
            .map(positionLabel)
            .filter((v, i, arr) => arr.indexOf(v) === i);

          return (
            <button
              key={`${result.aggregateKey}-${result.shelfCode}-${idx}`}
              onClick={() => handleSelect(result)}
              className={`w-full text-left rounded-2xl border p-4 transition-all active:scale-[0.98] ${
                result.matchesCurrentShelf
                  ? 'bg-emerald-950/40 border-emerald-500/40 hover:border-emerald-400/60'
                  : 'bg-slate-900/60 border-slate-700 hover:border-slate-500'}
              `}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-black text-white text-lg font-mono leading-tight truncate">
                    {result.articleCode}
                  </p>
                  {result.orderFab && (
                    <p className="text-sm text-slate-400 font-mono mt-0.5">{ofLabel(result.orderFab)}</p>
                  )}
                </div>
                {result.matchesCurrentShelf && (
                  <span className="shrink-0 text-[11px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full px-2 py-0.5 font-bold mt-1">
                    Esta estant.
                  </span>
                )}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-700/50">
                <p className="text-xs text-slate-500 mb-1">Ubicación:</p>
                <p className="text-sm text-slate-300 font-medium">{shelf}</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {positions.length === 1 ? `Posición ${positions[0]}` : `Posiciones: ${positions.join(', ')}`}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const renderSelectedCard = () => {
    if (!selected || showResults) return null;
    return (
      <div className="mt-4 space-y-4">
        <div className="bg-slate-900 border border-cyan-500/40 rounded-3xl p-5">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 flex items-center justify-center shrink-0">
              <Package className="w-7 h-7 text-cyan-400" aria-hidden />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-black text-white text-2xl font-mono leading-tight">
                {selected.articleCode}
              </p>
              {selected.orderFab && (
                <p className="text-base text-slate-400 font-mono mt-1">{ofLabel(selected.orderFab)}</p>
              )}
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-700">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Ubicación actual</p>
            <div className="bg-slate-800/60 rounded-xl p-3">
              <p className="text-sm font-bold text-white">{shelfNameFor(selected.shelfCode)}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {selected.positions.map((p, i) => (
                  <span key={i} className="text-xs bg-slate-700 text-slate-200 rounded-lg px-2 py-1 font-mono">
                    Pos. {positionLabel(p)}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
            <p className="text-xs text-amber-300">
              El carretillero recibirá un aviso para traer el artículo desde su ubicación hasta tu sección.
            </p>
          </div>
        </div>

        <button
          onClick={handleGoToDestination}
          disabled={loading}
          className="w-full h-16 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600
            text-white font-black text-xl shadow-lg shadow-amber-950/40
            active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-3"
        >
          Siguiente: elegir destino →
        </button>

        <button
          onClick={() => { setSelected(null); setQuery(''); setDebouncedQuery(''); setInputMethod('search'); }}
          disabled={loading}
          className="w-full h-12 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all text-sm font-bold"
        >
          ← Buscar otro artículo
        </button>
      </div>
    );
  };

  const renderEmptyState = () => {
    if (showResults || selected) return null;
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <p className="text-slate-400 font-medium">Escribe el artículo que necesitas</p>
        <p className="text-slate-600 text-sm mt-1">Busca por código de artículo o número de OF</p>
      </div>
    );
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-sm">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-4 border-b border-slate-800">
        <button
          onClick={step === 'select' ? onClose : () => setStep('select')}
          disabled={loading}
          className="text-rose-400 hover:text-white transition-colors min-h-11 px-3 -ml-1 flex items-center"
        >
          ← {step === 'select' ? 'Cancelar' : 'Volver'}
        </button>
        <h2 className="text-lg font-black text-white flex-1 text-center">
          {step === 'select' ? 'Traer artículo' : '¿A dónde traerlo?'}
        </h2>
        <div className="w-20" />
      </div>

      {targetCarretilleroName && (
        <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-center">
          <span className="text-xs font-bold text-amber-300">Carretillero: {targetCarretilleroName}</span>
        </div>
      )}

      {/* ── Paso destino ── */}
      {step === 'destination' && (
        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-safe">
          {selected && (
            <div className="bg-slate-800/60 rounded-2xl px-4 py-3 mb-3 flex items-center gap-3">
              <div className="min-w-0">
                <p className="font-black text-white font-mono truncate">{selected.articleCode}</p>
                <p className="text-xs text-slate-400 font-mono">
                  {selected.orderFab ? `${ofLabel(selected.orderFab)} · ` : ''}{shelfNameFor(selected.shelfCode)}
                </p>
              </div>
            </div>
          )}
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">¿A qué sección traerlo?</p>
          <div className="grid grid-cols-2 gap-2">
            {REQUEST_SECTIONS.map((opt) => (
              <button
                key={opt.code}
                onClick={() => {
                  setDestination(opt);
                  if (opt.isSoldadura) setStep('destStation');
                  else submit(opt, null);
                }}
                disabled={loading}
                className={`rounded-2xl border-2 px-3 py-4 min-h-16 flex items-center justify-center text-center font-bold transition-all active:scale-95 disabled:opacity-50 ${
                  destination?.code === opt.code
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-500'
                }`}
              >
                <span className="block text-base font-black leading-tight">{opt.name}</span>
              </button>
            ))}
          </div>
          {loading && (
            <div className="flex items-center justify-center gap-2 mt-4 text-amber-300 text-sm font-bold">
              <div className="w-5 h-5 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
              Enviando…
            </div>
          )}
        </div>
      )}

      <SoldaduraStationPicker
        open={step === 'destStation'}
        variant="destino"
        selected={null}
        processing={loading}
        onBack={() => setStep('destination')}
        onSelect={(n) => { if (destination) submit(destination, n); }}
      />

      {/* ─── Tabs: Buscar / Escanear ─── */}
      {step === 'select' && (<>
      <div className="flex border-b border-slate-800">
        <button
          onClick={() => { setInputMethod('search'); setScanError(null); }}
          className={`flex-1 py-3 text-sm font-bold text-center transition-colors ${
            inputMethod === 'search'
              ? 'text-cyan-400 border-b-2 border-cyan-400 bg-cyan-950/20'
              : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          Buscar
        </button>
        <button
          onClick={() => { setInputMethod('manual'); setScanError(null); if (scannerInputRef.current) scannerInputRef.current.focus(); }}
          className={`flex-1 py-3 text-sm font-bold text-center transition-colors ${
            inputMethod === 'manual'
              ? 'text-cyan-400 border-b-2 border-cyan-400 bg-cyan-950/20'
              : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          Escanear / Escribir
        </button>
      </div>

      {/* ─── Content area ─── */}
      <div className="flex-1 overflow-y-auto px-4 pb-safe">
        {inputMethod === 'search' && (
          <>
            {/* Search input */}
            <div className="pt-4 pb-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" aria-hidden />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={handleQueryChange}
                  placeholder="Buscar artículo o número de OF..."
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  disabled={loading}
                  className="w-full pl-10 pr-10 py-3 bg-slate-800 border border-slate-600 rounded-2xl
                    text-base text-white placeholder-slate-500 font-mono
                    focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none
                    transition-all disabled:opacity-50"
                />
                {query && (
                  <button onClick={() => { setQuery(''); setDebouncedQuery(''); setSelected(null); inputRef.current?.focus(); }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-rose-500 hover:text-white text-lg"
                  >
                    ✕
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1 ml-1">Escribe el código o número de OF para encontrar el artículo</p>
            </div>
            {renderSearchResults()}
            {renderSelectedCard()}
            {renderEmptyState()}
          </>
        )}

        {inputMethod === 'manual' && (
          <>
            {/* Scanner input oculto para pistola USB */}
            <input
              ref={scannerInputRef}
              type="text"
              value={scannerBuffer}
              onChange={(e) => setScannerBuffer(e.target.value)}
              onKeyDown={handleScannerKeyDown}
              className="fixed -top-[100px] -left-[100px] w-1 h-1 opacity-0 pointer-events-none"
              autoComplete="off"
              autoCapitalize="characters"
            />

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">Código del artículo</label>
                <input
                  type="text"
                  value={manualArticleCode}
                  onChange={(e) => setManualArticleCode(e.target.value.toUpperCase())}
                  placeholder="Ej: CL34712023"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl
                    text-base text-white placeholder-slate-500 font-mono
                    focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">OF (orden de fabricación)</label>
                <input
                  type="text"
                  value={manualOrderFab}
                  onChange={(e) => setManualOrderFab(e.target.value.toUpperCase())}
                  onFocus={(e) => {
                    const el = e.target;
                    const end = el.value.length;
                    requestAnimationFrame(() => el.setSelectionRange(end, end));
                  }}
                  placeholder="Ej: OF25-07221"
                  autoComplete="off"
                  autoCorrect="off"
                  className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl
                    text-base text-white placeholder-slate-500 font-mono
                    focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none"
                />
                <div className="mt-2">
                  <OfLookupIndicator
                    status={ofLookup.status}
                    article={ofLookup.article}
                    articles={ofLookup.articles}
                    normalizedOf={ofLookup.normalizedOf}
                    typedArticle={manualArticleCode}
                    onPickArticle={applyErpArticle}
                    tone="dark"
                  />
                </div>
              </div>

              {scanError && (
                <p className="text-red-400 text-xs bg-red-950/30 border border-red-800/40 rounded-xl px-3 py-2">
                  {scanError}
                </p>
              )}

              <button
                onClick={handleManualSearch}
                disabled={!manualArticleCode.trim() || loading}
                className="w-full h-12 rounded-xl bg-cyan-600 text-white font-bold hover:bg-cyan-500 transition-colors disabled:opacity-50"
              >
                Buscar artículo
              </button>

              <div className="flex items-center gap-2 my-2">
                <div className="flex-1 h-px bg-slate-700" />
                <span className="text-xs text-slate-500">O escanea con la cámara</span>
                <div className="flex-1 h-px bg-slate-700" />
              </div>

              <div className="flex gap-2">
                {/* Cámara QR oculta tras FEATURE_CAMERA_QR_SCAN — el ERP no puede
                    imprimir etiquetas con OF + artículo. La pistola USB sigue activa. */}
                {FEATURE_CAMERA_QR_SCAN && (
                  <button
                    onClick={() => setShowCameraQR(true)}
                    disabled={loading}
                    className="flex-1 h-14 rounded-xl bg-cyan-700/40 border border-cyan-600/40 text-white font-bold
                      hover:bg-cyan-700/60 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <ScanBarcode className="w-5 h-5" aria-hidden /> QR/Barras
                  </button>
                )}
                <button
                  onClick={() => setShowCameraOCR(true)}
                  disabled={loading}
                  className="flex-1 h-14 rounded-xl bg-purple-700/40 border border-purple-600/40 text-white font-bold
                    hover:bg-purple-700/60 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <ScanText className="w-5 h-5" aria-hidden /> OCR
                </button>
              </div>

              <p className="text-xs text-slate-500 text-center">También puedes usar la pistola USB — escanea directamente</p>

              {renderSearchResults()}
              {renderSelectedCard()}
            </div>
          </>
        )}
      </div>
      </>)}

      {/* Camera scanners */}
      {showCameraQR && (
        <React.Suspense fallback={<div className="p-4 text-center">Cargando escáner…</div>}>
          <CameraQRScanner onScan={handleCameraQRScan} onClose={() => setShowCameraQR(false)} />
        </React.Suspense>
      )}
      {showCameraOCR && (
        <React.Suspense fallback={<div className="p-4 text-center">Cargando escáner OCR...</div>}>
          <CameraOCRScanner onResult={handleCameraOCRResult} onClose={() => setShowCameraOCR(false)} />
        </React.Suspense>
      )}
    </div>
  );
};

export default TraerArticuloModal;

