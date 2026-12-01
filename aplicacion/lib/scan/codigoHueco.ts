import { generatePositions, getShelfDefinition } from '../schema/shelves';

/** Hueco leído del QR pegado en la estantería. Contenido del QR: "UB:SOL/001". */
export interface CodigoHueco {
  shelfCode: string;
  position: string;
}

// "UB" + ":" + estantería + "/" + hueco. Se aceptan "Ñ" en vez de ":" y "-" en vez de "/":
// es lo que escribe una pistola configurada con otra distribución de teclado.
const FORMATO = /^UB[:Ñ]\s*([A-Z0-9]+)\s*[/-]\s*(.+)$/i;

/** true si el texto tiene pinta de QR de hueco (aunque luego el hueco no exista). */
export const pareceCodigoHueco = (raw: string | null | undefined): boolean =>
  /^UB[:Ñ]/i.test((raw ?? '').trim());

/** El hueco del QR si existe en la fábrica; null si el texto no es un QR de hueco válido. */
export const leerCodigoHueco = (raw: string | null | undefined): CodigoHueco | null => {
  const coincide = FORMATO.exec((raw ?? '').trim());
  if (!coincide) return null;

  const shelfCode = coincide[1].toUpperCase();
  const position = coincide[2].trim();
  const estanteria = getShelfDefinition(shelfCode);
  if (!estanteria) return null;

  return generatePositions(estanteria).includes(position) ? { shelfCode, position } : null;
};

/** Texto corto para mensajes: "SOL 001". */
export const nombreHueco = (hueco: CodigoHueco): string => `${hueco.shelfCode} ${hueco.position}`;
