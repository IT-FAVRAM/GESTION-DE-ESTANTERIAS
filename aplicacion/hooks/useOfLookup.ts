/**
 * useOfLookup — autorrelleno del artículo a partir de la OF.
 *
 * El operario escribe la OF y, tras una pausa breve, el artículo llega desde el
 * ERP a través del bridge local (ver `lib/erp/ofLookupApi.ts`).
 *
 * Reglas de convivencia con lo que ya existe:
 *  - Nunca pisa lo que el operario haya escrito: el `onResolved` solo se dispara
 *    y el componente decide si rellenar (típicamente, solo si el campo artículo
 *    está vacío).
 *  - Si el bridge está caído, degrada a `timeout` en silencio y el flujo manual
 *    de siempre sigue funcionando.
 *  - Con `resolveByNumber`, si el campo trae solo el prefijo del año actual y
 *    5 dígitos (lo que deja la pistola al leer la hoja de ruta), el año no se
 *    da por bueno: se busca el número en abiertas y luego en cerradas
 *    (`lib/erp/ofNumberResolver.ts`) y, si hay varias, se pregunta.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { lookupArticleByOf, type OfLookupResult, type ErpOfArticle } from '../lib/erp/ofLookupApi';
import { defaultOfPrefix, normalizeOf } from '../lib/erp/ofNormalize';
import { resolveOfByNumber, type OfCandidate, type OfNumberResult } from '../lib/erp/ofNumberResolver';

/** Pausa tras la última tecla antes de consultar. Absorbe el tecleo y las pistolas. */
const DEBOUNCE_MS = 600;

export type OfLookupStatus =
  | 'idle'
  | 'loading'
  | 'found'
  | 'ambiguous'
  | 'choose'
  | 'not_found'
  | 'error'
  | 'timeout';

export interface OfLookupState {
  status: OfLookupStatus;
  /** Artículo único encontrado (status === 'found'). */
  article: ErpOfArticle | null;
  /** Candidatos cuando la OF devuelve varios artículos (status === 'ambiguous'). */
  articles: ErpOfArticle[];
  /** Candidatas (OF + artículo) cuando el número solo no basta (status === 'choose'). */
  candidates: OfCandidate[];
  /** La OF encontrada ya está cerrada (terminada o anulada). */
  closed: boolean;
  /** OF canónica consultada, p.ej. `OF26-05315`. */
  normalizedOf: string | null;
}

const IDLE: OfLookupState = {
  status: 'idle', article: null, articles: [], candidates: [], closed: false, normalizedOf: null,
};

interface UseOfLookupOptions {
  /** Desactiva la consulta (p.ej. flujos "sin OF" o campo deshabilitado). */
  enabled?: boolean;
  /** Busca por número (abiertas y luego cerradas) cuando el campo trae el prefijo del año actual sin tocar. */
  resolveByNumber?: boolean;
  /**
   * Se invoca cuando el ERP resuelve un artículo único. El componente decide
   * si autorrellena — normalmente solo si el campo artículo está vacío.
   * `normalizedOf` puede ser de otro año que el escrito (búsqueda por número);
   * `closed` avisa de que esa OF ya está terminada o anulada.
   */
  onResolved?: (article: ErpOfArticle, normalizedOf: string, closed: boolean) => void;
}

/** Dígitos de la OF si el texto es exactamente el prefijo del año actual más 5 dígitos. */
const bareDigitsOfCurrentYear = (normalized: string): string | null => {
  const prefix = defaultOfPrefix();
  return normalized.startsWith(prefix) && normalized.length === prefix.length + 5
    ? normalized.slice(prefix.length)
    : null;
};

export function useOfLookup(rawOf: string, options: UseOfLookupOptions = {}): OfLookupState & {
  reset: () => void;
  /** El operario elige una de las candidatas: se fija esa OF y no se vuelve a buscar por número. */
  pickCandidate: (candidate: OfCandidate) => void;
} {
  const { enabled = true, resolveByNumber = false, onResolved } = options;
  const [state, setState] = useState<OfLookupState>(IDLE);

  // Ref para que cambiar el callback no reinicie la consulta en vuelo.
  const onResolvedRef = useRef(onResolved);
  useEffect(() => {
    onResolvedRef.current = onResolved;
  }, [onResolved]);

  // OF elegida a mano entre varias candidatas: se consulta exacta, sin volver a preguntar.
  const pinnedOfRef = useRef<string | null>(null);

  const reset = useCallback(() => {
    pinnedOfRef.current = null;
    setState(IDLE);
  }, []);

  // Normalizamos aquí para que el efecto dependa del valor canónico: teclear
  // "OF26-5315" y "of26 5315" es la misma consulta, no dos.
  const normalized = enabled ? normalizeOf(rawOf) : null;

  const applyNumberResult = useCallback((result: OfNumberResult, typedOf: string) => {
    switch (result.kind) {
      case 'found':
        setState({
          ...IDLE,
          status: 'found',
          article: result.candidate.article,
          articles: [result.candidate.article],
          closed: result.candidate.closed,
          normalizedOf: result.candidate.of,
        });
        onResolvedRef.current?.(result.candidate.article, result.candidate.of, result.candidate.closed);
        break;
      case 'choose':
        setState({ ...IDLE, status: 'choose', candidates: result.candidates, normalizedOf: typedOf });
        break;
      case 'not_found':
        setState({ ...IDLE, status: 'not_found', normalizedOf: typedOf });
        break;
      default:
        setState({ ...IDLE, status: 'timeout', normalizedOf: typedOf });
    }
  }, []);

  const applyExactResult = useCallback((result: OfLookupResult, of: string) => {
    switch (result.kind) {
      case 'found':
        setState({ ...IDLE, status: 'found', article: result.article, articles: [result.article], normalizedOf: of });
        onResolvedRef.current?.(result.article, of, false);
        break;
      case 'ambiguous':
        setState({ ...IDLE, status: 'ambiguous', articles: result.articles, normalizedOf: of });
        break;
      case 'not_found':
        setState({ ...IDLE, status: 'not_found', normalizedOf: of });
        break;
      case 'timeout':
        setState({ ...IDLE, status: 'timeout', normalizedOf: of });
        break;
      case 'invalid':
        setState(IDLE);
        break;
      default:
        setState({ ...IDLE, status: 'error', normalizedOf: of });
    }
  }, []);

  useEffect(() => {
    if (!normalized) {
      setState(IDLE);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const digits = resolveByNumber && pinnedOfRef.current !== normalized
      ? bareDigitsOfCurrentYear(normalized)
      : null;

    const timer = setTimeout(() => {
      setState({ ...IDLE, status: 'loading', normalizedOf: normalized });

      const run = digits
        ? resolveOfByNumber(digits, { signal: controller.signal })
          .then((result) => { if (!cancelled) applyNumberResult(result, normalized); })
        : lookupArticleByOf(normalized, { signal: controller.signal })
          .then((result) => { if (!cancelled) applyExactResult(result, normalized); });

      run.catch(() => {
        if (!cancelled) setState({ ...IDLE, status: 'error', normalizedOf: normalized });
      });
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [normalized, resolveByNumber, applyNumberResult, applyExactResult]);

  const pickCandidate = useCallback((candidate: OfCandidate) => {
    pinnedOfRef.current = candidate.of;
    setState({
      ...IDLE,
      status: 'found',
      article: candidate.article,
      articles: [candidate.article],
      closed: candidate.closed,
      normalizedOf: candidate.of,
    });
    onResolvedRef.current?.(candidate.article, candidate.of, candidate.closed);
  }, []);

  return { ...state, reset, pickCandidate };
}
