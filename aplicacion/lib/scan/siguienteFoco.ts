/**
 * Con Tab dentro de un diálogo, a qué elemento pasa el foco (índice en la lista de enfocables).
 * Da la vuelta al llegar al final o al principio; si el foco está fuera, entra por el primero (o el último con Mayús).
 * Devuelve null si no hay nada enfocable (el foco se queda en el propio diálogo).
 */
export function siguienteFoco(total: number, actual: number, conMayus: boolean): number | null {
  if (total === 0) return null;
  if (actual < 0) return conMayus ? total - 1 : 0;
  return conMayus ? (actual - 1 + total) % total : (actual + 1) % total;
}
