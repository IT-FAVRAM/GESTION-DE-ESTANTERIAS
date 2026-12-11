/**
 * PRE (Prensas) y MEC (Mecanizado) son una sola estantería en pantalla, pero en la base hay dos
 * colecciones: los huecos 001-009 viven en PRE y los 014-046 en MEC. El QR lleva siempre "PRE".
 * Misma regla que `physicalShelfFor` del servidor y `getTargetShelf` de useShelf.
 */
export const estanteriaFisica = (shelfCode: string, position: string): string => {
  if (shelfCode !== 'PRE' && shelfCode !== 'MEC') return shelfCode;
  const n = /^\d+$/.test(position.trim()) ? parseInt(position, 10) : NaN;
  if (n >= 14 && n <= 46) return 'MEC';
  if (n >= 1 && n <= 9) return 'PRE';
  return shelfCode;
};
