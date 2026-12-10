/**
 * useGlobalSearchWithCache.ts — Búsqueda global con fallback a caché offline
 * Gestor de Estanterías WMS v3.0
 *
 * Usa queries on-demand con debounce. Fallback a caché local cuando offline.
 */

import { useEffect, useRef, useState } from 'react';
import { collection, query, where, limit, getDocs, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { COLLECTIONS, type ItemDoc, type HistoryEntryDoc } from '../lib/firestoreSchema';
import { parseLocationId } from '../lib/schema/shelves';
import { listenForCacheUpdates } from '../lib/offline/bidirectionalSync';
import { canonicalizeShelfCode } from '../domain/auth/sectionShelf';
import { comparePositions, orderFabPrefixes, scoreItem, searchTermsOf } from '../lib/search/itemSearch';
import { getLiveItems, subscribeLiveItems } from '../lib/offline/liveItems';

export type GlobalSearchResult = {
  articleCode: string;
  orderFab: string;
  aggregateKey: string;
  shelfCode: string;
  positions: string[];
  locationIds: string[];
  matchesCurrentShelf: boolean;
  matchLabel: string;
  /** true si el artículo es de SUBCONTRATACIÓN (código amarillo, sin OF) */
  subcontratacion?: boolean;
  // Ghost result (fallback a última ubicación conocida)
  isGhost?: boolean;
  lastLocation?: { shelfCode: string; position: string; timestamp: number; operarioName?: string };
  lastWithdrawal?: { shelfCode: string; position: string; timestamp: number; operarioName?: string };
  hasMultipleLocations?: boolean;
};

type UseGlobalSearchReturn = {
  results: GlobalSearchResult[];
  loading: boolean;
  hasQuery: boolean;
  hasExactShelfMatch: boolean;
  isCached: boolean;
  cacheInfo?: { age: number | null; itemCount: number };
  clear: () => void;
};

const SEARCH_DEBOUNCE_MS = 300;
const LIVE_SEARCH_DEBOUNCE_MS = 100;
const MAX_RESULTS = 50;

export const groupAndFilter = (
  items: ItemDoc[],
  searchTerms: string[],
  currentShelfCode: string,
): GlobalSearchResult[] => {
  const groupedResults = new Map<string, {
    articleCode: string;
    orderFab: string;
    aggregateKey: string;
    shelfCode: string;
    locationIds: string[];
    subcontratacion?: boolean;
    score: number;
  }>();

  items.forEach((item) => {
    const score = scoreItem(item, searchTerms);
    if (score === 0) return;
    // Códigos legacy (MEC/PME) se fusionan en su vista canónica (PRE) para que
    // un artículo ubicado antes de la consolidación PRENSAS-MECANIZADO siga
    // siendo navegable: la estantería 'MEC' ya no existe en SHELF_DEFINITIONS.
    const canonicalShelfCode = canonicalizeShelfCode(item.shelfCode) ?? item.shelfCode;
    const aggregateKey = `${item.articleCode}|${item.orderFab}`;
    const groupKey = `${aggregateKey}|${canonicalShelfCode}`;

    const existing = groupedResults.get(groupKey);
    if (existing) {
      const combinedLocationIds = Array.from(new Set([...existing.locationIds, ...item.locationIds]));
      groupedResults.set(groupKey, { ...existing, locationIds: combinedLocationIds, subcontratacion: existing.subcontratacion || item.subcontratacion, score: Math.max(existing.score, score) });
    } else {
      groupedResults.set(groupKey, {
        articleCode: item.articleCode,
        orderFab: item.orderFab,
        aggregateKey,
        shelfCode: canonicalShelfCode,
        locationIds: [...item.locationIds],
        subcontratacion: item.subcontratacion,
        score,
      });
    }
  });

  const filteredResults: Array<GlobalSearchResult & { score: number }> = [];

  groupedResults.forEach((group) => {
    const { articleCode, orderFab, aggregateKey, shelfCode, locationIds, subcontratacion, score } = group;

    const positionObjects = locationIds
      .map((id) => parseLocationId(id))
      .filter((pos): pos is { shelfCode: string; position: string } => pos !== null)
      .map((pos) => ({ ...pos, shelfCode: canonicalizeShelfCode(pos.shelfCode) ?? pos.shelfCode }))
      .sort((a, b) => {
        if (a.shelfCode !== b.shelfCode) return a.shelfCode.localeCompare(b.shelfCode);
        return comparePositions(a.position, b.position);
      });

    const positions = positionObjects.map((pos) => `${pos.shelfCode}_${pos.position}`);
    const uniquePositions = Array.from(new Set(positions));
    const matchesCurrentShelf = shelfCode === currentShelfCode;
    const matchLabel = `${articleCode} ${orderFab}`.trim();

    filteredResults.push({
      articleCode, orderFab, aggregateKey, shelfCode,
      positions: uniquePositions, locationIds, matchesCurrentShelf, matchLabel,
      ...(subcontratacion ? { subcontratacion: true } : {}),
      score,
    });
  });

  filteredResults.sort((a, b) => {
    // No-ghost results primero
    if (!a.isGhost && b.isGhost) return -1;
    if (a.isGhost && !b.isGhost) return 1;
    // Entre los del mismo tipo, current shelf first
    if (a.matchesCurrentShelf && !b.matchesCurrentShelf) return -1;
    if (!a.matchesCurrentShelf && b.matchesCurrentShelf) return 1;
    if (a.score !== b.score) return b.score - a.score;
    return a.matchLabel.localeCompare(b.matchLabel, 'es', { numeric: true });
  });

  return filteredResults.slice(0, MAX_RESULTS).map(({ score: _score, ...result }) => result);
};

export const useGlobalSearchWithCache = (
  queryText: string,
  currentShelfCode: string
): UseGlobalSearchReturn => {
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [isCached, setIsCached] = useState(false);
  const [cacheAge, setCacheAge] = useState<number | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef(0);
  // Sube cuando llegan o se paran los datos en vivo: repite la búsqueda con la fuente nueva.
  const [liveVersion, setLiveVersion] = useState(0);
  useEffect(() => subscribeLiveItems(() => setLiveVersion((v) => v + 1)), []);

  const tryLoadFromCache = (): ItemDoc[] | null => {
    try {
      const cached = localStorage.getItem('wms-items-cache');
      const timestamp = localStorage.getItem('wms-items-cache-timestamp');
      if (cached) {
        const items = JSON.parse(cached) as ItemDoc[];
        if (timestamp) {
          setCacheAge((Date.now() - new Date(timestamp).getTime()) / (1000 * 60 * 60));
        }
        return items;
      }
    } catch (e) {
      console.warn('[useGlobalSearchWithCache] Error loading cache', e);
    }
    return null;
  };

  // Búsqueda on-demand con debounce + fallback a caché offline
  useEffect(() => {
    const trimmed = queryText.trim().toUpperCase();
    const searchTerms = searchTermsOf(trimmed);
    if (searchTerms.length === 0) {
      setResults([]);
      setLoading(false);
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    const searchGeneration = ++abortRef.current;

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        // Con datos en vivo (listener de toda la nave) se busca en memoria: instantáneo,
        // sin lecturas y por cualquier trozo del código. Si no hay, se consulta al servidor.
        const live = getLiveItems();
        let items: ItemDoc[];
        const lead = trimmed.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), '');
        if (live) {
          items = live;
        } else {
        const articleQuery = query(
          collection(db, COLLECTIONS.ITEMS),
          where('active', '==', true),
          where('articleCode', '>=', lead),
          where('articleCode', '<=', lead + '\uf8ff'),
          limit(MAX_RESULTS),
        );

        const orderQueries = orderFabPrefixes(lead).map((prefix) => query(
          collection(db, COLLECTIONS.ITEMS),
          where('active', '==', true),
          where('orderFab', '>=', prefix),
          where('orderFab', '<=', prefix + '\uf8ff'),
          limit(MAX_RESULTS),
        ));

        const [articleSnap, ...orderSnaps] = await Promise.all([
          getDocs(articleQuery),
          ...orderQueries.map((q) => getDocs(q)),
        ]);

        if (searchGeneration !== abortRef.current) return;

        const docMap = new Map<string, ItemDoc>();
        for (const doc of [...articleSnap.docs, ...orderSnaps.flatMap((snap) => snap.docs)]) {
          if (!docMap.has(doc.id)) docMap.set(doc.id, doc.data() as ItemDoc);
        }

          items = Array.from(docMap.values());
        }
        let results = groupAndFilter(items, searchTerms, currentShelfCode);

        // Si no hay resultados activos, buscar en history (fallback)
        if (results.length === 0) {
          try {
            const historyArticleQuery = query(
              collection(db, COLLECTIONS.HISTORY),
              where('articleCode', '>=', lead),
              where('articleCode', '<=', lead + '\uf8ff'),
              orderBy('timestamp', 'desc'),
              limit(20),
            );

            const historySnap = await getDocs(historyArticleQuery);
            if (historySnap.docs.length > 0) {
              const ghostMap = new Map<string, {
                articleCode: string;
                orderFab: string;
                lastLocation?: { shelfCode: string; position: string; timestamp: number; operarioName?: string };
                lastWithdrawal?: { shelfCode: string; position: string; timestamp: number; operarioName?: string };
                locationHistory: Set<string>;
              }>();

              historySnap.docs.forEach((historyDoc) => {
                const data = historyDoc.data() as HistoryEntryDoc;
                if (scoreItem(data, searchTerms) === 0) return;

                const key = `${data.articleCode}|${data.orderFab}`;
                let entry = ghostMap.get(key);

                if (!entry) {
                  entry = {
                    articleCode: data.articleCode,
                    orderFab: data.orderFab,
                    locationHistory: new Set(),
                  };
                  ghostMap.set(key, entry);
                }

                const timestamp = new Date(data.timestamp).getTime();

                if ((data.action === 'UBICAR' || data.action === 'UBICAR_MULTI') && data.toLocation && !entry.lastLocation) {
                  const parsed = parseLocationId(data.toLocation);
                  if (parsed) {
                    const shelfCode = canonicalizeShelfCode(parsed.shelfCode) ?? parsed.shelfCode;
                    entry.lastLocation = {
                      shelfCode,
                      position: parsed.position,
                      timestamp,
                      operarioName: data.operarioName,
                    };
                    entry.locationHistory.add(shelfCode);
                  }
                }

                if ((data.action === 'RETIRAR' || data.action === 'RETIRAR_DE_UBICACION') && data.fromLocation && !entry.lastWithdrawal) {
                  const parsed = parseLocationId(data.fromLocation);
                  if (parsed) {
                    entry.lastWithdrawal = {
                      shelfCode: canonicalizeShelfCode(parsed.shelfCode) ?? parsed.shelfCode,
                      position: parsed.position,
                      timestamp,
                      operarioName: data.operarioName,
                    };
                  }
                }
              });

              ghostMap.forEach((entry) => {
                if (entry.lastLocation || entry.lastWithdrawal) {
                  const shelfCode = entry.lastLocation?.shelfCode || entry.lastWithdrawal?.shelfCode || '';
                  const position = entry.lastLocation?.position || entry.lastWithdrawal?.position || '';
                  const matchLabel = `${entry.articleCode} ${entry.orderFab}`.trim();

                  results.push({
                    articleCode: entry.articleCode,
                    orderFab: entry.orderFab,
                    aggregateKey: `${entry.articleCode}|${entry.orderFab}`,
                    shelfCode,
                    positions: position ? [`${shelfCode}_${position}`] : [],
                    locationIds: [],
                    matchesCurrentShelf: shelfCode === currentShelfCode,
                    matchLabel,
                    isGhost: true,
                    lastLocation: entry.lastLocation,
                    lastWithdrawal: entry.lastWithdrawal,
                    hasMultipleLocations: entry.locationHistory.size > 1,
                  });
                }
              });
            }
          } catch (historyErr) {
            console.warn('[useGlobalSearchWithCache] History fallback failed', historyErr);
          }
        }

        setResults(results);
        setIsCached(false);
        setCacheAge(null);

        // La caché offline la mantiene solo bidirectionalSync: aquí no se pisa con resultados parciales.
      } catch (err) {
        if (searchGeneration !== abortRef.current) return;
        console.warn('[useGlobalSearchWithCache] Online search failed, trying cache', err);
        // Fallback a caché offline
        const cached = tryLoadFromCache();
        if (cached && cached.length > 0) {
          setResults(groupAndFilter(cached, searchTerms, currentShelfCode));
          setIsCached(true);
        } else {
          setResults([]);
        }
      } finally {
        if (searchGeneration === abortRef.current) setLoading(false);
      }
    }, getLiveItems() ? LIVE_SEARCH_DEBOUNCE_MS : SEARCH_DEBOUNCE_MS);

    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [queryText, currentShelfCode, liveVersion]);

  // Escuchar actualizaciones de caché desde sincronización bidireccional
  useEffect(() => {
    const unsubscribeCache = listenForCacheUpdates((event) => {
      if (event.type === 'items' && isCached) {
        const cached = tryLoadFromCache();
        if (cached) {
          const searchTerms = searchTermsOf(queryText);
          if (searchTerms.length > 0) {
            setResults(groupAndFilter(cached, searchTerms, currentShelfCode));
          }
        }
      }
    });
    return unsubscribeCache;
  }, [isCached, queryText, currentShelfCode]);

  const hasQuery = queryText.trim().length > 0;
  const hasExactShelfMatch = results.some((r) => r.matchesCurrentShelf);

  return {
    results,
    loading,
    hasQuery,
    hasExactShelfMatch,
    isCached,
    cacheInfo: cacheAge !== null ? { age: cacheAge, itemCount: results.length } : undefined,
    clear: () => setResults([]),
  };
};
