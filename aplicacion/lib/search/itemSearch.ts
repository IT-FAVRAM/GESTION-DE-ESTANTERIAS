/**
 * Coincidencia del buscador de artículos y OF.
 *
 * - Se ignoran mayúsculas y separadores (espacios, guiones, barras, puntos):
 *   «2789405» encuentra «27894-05» y «of26 05481» encuentra «OF26-05481».
 * - Cada palabra escrita es un filtro más: «CL347 05481» pide las dos cosas.
 * - Vale cualquier trozo del código (no solo el principio): el número de la OF
 *   de la hoja de ruta («05481») encuentra «OF26-05481» y «OF25-05481».
 */

export const compactCode = (value: string | null | undefined): string =>
  (value ?? '').toUpperCase().replace(/[\s\-_./|]+/g, '');

/** Palabras de la búsqueda, en mayúsculas y sin separadores; las vacías se descartan. */
export const searchTermsOf = (raw: string): string[] =>
  raw.trim().split(/\s+/).map(compactCode).filter((t) => t.length > 0);

const scoreTerm = (term: string, article: string, order: string): number => {
  if (article === term || order === term) return 4;
  if (article.startsWith(term) || order.startsWith(term)) return 3;
  // Número de OF escrito sin año: coincide con el final de la OF (OF2605481 ← 05481).
  if (order.endsWith(term)) return 3;
  if (article.includes(term) || order.includes(term)) return 1;
  return 0;
};

/** 0 = no coincide (alguna palabra no está); mayor = mejor coincidencia. */
export const scoreItem = (
  item: { articleCode: string; orderFab: string },
  terms: string[],
): number => {
  if (terms.length === 0) return 0;
  const article = compactCode(item.articleCode);
  const order = compactCode(item.orderFab);
  let total = 0;
  for (const term of terms) {
    const score = scoreTerm(term, article, order);
    if (score === 0) return 0;
    total += score;
  }
  return total;
};

/** Orden natural de posiciones: 2 antes que 10, y «URG MEC-PRE 002» antes que «003». */
export const comparePositions = (a: string, b: string): number =>
  a.localeCompare(b, 'es', { numeric: true });

/** Años anteriores al actual en los que se busca un número de OF suelto. */
const OF_YEARS_BACK = 2;

/**
 * Prefijos de OF para consultar en el servidor (que solo busca por principio de
 * campo): un número de 5 dígitos se prueba en el año actual y los anteriores.
 */
export const orderFabPrefixes = (term: string, now: Date = new Date()): string[] => {
  const compact = compactCode(term);
  if (/^\d{5}$/.test(term.trim())) {
    const year = now.getFullYear();
    return Array.from({ length: OF_YEARS_BACK + 1 }, (_, back) =>
      `OF${String((year - back) % 100).padStart(2, '0')}-${compact}`);
  }
  const withoutPrefix = /^(?:OF)?(\d{2})(\d{1,5})$/.exec(compact);
  if (withoutPrefix) return [`OF${withoutPrefix[1]}-${withoutPrefix[2]}`];
  return [term.toUpperCase()];
};
