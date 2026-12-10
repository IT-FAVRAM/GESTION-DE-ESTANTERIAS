/**
 * Resuelve una OF a partir solo de su número de 5 dígitos (el que lleva el
 * código de barras de la hoja de ruta: sin año y sin artículo).
 *
 * Regla: se busca ese número en el año actual y los dos anteriores. Primero
 * entre las OF abiertas; si ninguna lo está, entre las cerradas. Si queda una
 * sola candidata se da por buena; si hay varias, o algún año no respondió,
 * se pregunta al operario en vez de adivinar.
 */

import { lookupArticleByOf, type ErpOfArticle, type OfLookupResult } from './ofLookupApi';
import { normalizeOf } from './ofNormalize';

/** Años anteriores al actual en los que se busca el número. */
const YEARS_BACK = 2;

/** Estados del ERP en los que la OF ya no está en fábrica (4 terminada, 5 anulada). */
const CLOSED_ESTADOS = new Set([4, 5]);

export interface OfCandidate {
  of: string;
  article: ErpOfArticle;
  closed: boolean;
}

export type OfNumberResult =
  | { kind: 'found'; candidate: OfCandidate }
  | { kind: 'choose'; candidates: OfCandidate[] }
  | { kind: 'not_found' }
  | { kind: 'unavailable' };

type Lookup = (of: string, options: { signal?: AbortSignal }) => Promise<OfLookupResult>;

/** Estado desconocido o ilegible cuenta como abierta: nunca se esconde una OF viva. */
export const isClosedEstado = (estado: string | null | undefined): boolean =>
  CLOSED_ESTADOS.has(Number.parseInt(String(estado ?? ''), 10));

/** Devuelve los 5 dígitos si el texto es solo el número de la OF (admite los * del Code39). */
export const extractBareOfDigits = (raw: string | null | undefined): string | null => {
  const match = /^\*?(\d{5})\*?$/.exec((raw ?? '').trim());
  return match ? match[1] : null;
};

/** OF canónicas (OFyy-nnnnn) con ese número: año actual primero y luego los anteriores. */
export const ofsForNumber = (digits: string, now: Date = new Date()): string[] => {
  const year = now.getFullYear();
  const ofs: string[] = [];
  for (let back = 0; back <= YEARS_BACK; back++) {
    const of = normalizeOf(`OF${String((year - back) % 100).padStart(2, '0')}-${digits}`);
    if (of) ofs.push(of);
  }
  return ofs;
};

export async function resolveOfByNumber(
  digits: string,
  options: { signal?: AbortSignal; now?: Date; lookup?: Lookup } = {},
): Promise<OfNumberResult> {
  const { signal, now, lookup = lookupArticleByOf } = options;
  const ofs = ofsForNumber(digits, now);
  if (ofs.length === 0) return { kind: 'not_found' };

  const results = await Promise.all(ofs.map((of) => lookup(of, { signal })));

  const candidates: OfCandidate[] = [];
  let failures = 0;
  for (const result of results) {
    if (result.kind === 'found') {
      candidates.push({ of: result.of, article: result.article, closed: isClosedEstado(result.article.estado) });
    } else if (result.kind === 'ambiguous') {
      for (const article of result.articles) {
        candidates.push({ of: result.of, article, closed: isClosedEstado(article.estado) });
      }
    } else if (result.kind === 'error' || result.kind === 'timeout') {
      failures++;
    }
  }

  if (candidates.length === 0) return failures > 0 ? { kind: 'unavailable' } : { kind: 'not_found' };

  const open = candidates.filter((c) => !c.closed);
  const pool = open.length > 0 ? open : candidates;
  // Con un año sin respuesta no se puede asegurar que sea la única: que lo confirme el operario.
  if (pool.length === 1 && failures === 0) return { kind: 'found', candidate: pool[0] };
  return { kind: 'choose', candidates: pool };
}
