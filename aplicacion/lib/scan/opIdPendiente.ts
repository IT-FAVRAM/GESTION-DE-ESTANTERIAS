const generateUUID = (): string =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });

/**
 * Identificador estable de una operación por QR mientras no termine bien.
 * Si la red se corta tras escribir el servidor y el carretillero repite el escaneo,
 * se manda el MISMO opId y el servidor no la ejecuta dos veces.
 */
const pendientes = new Map<string, string>();

export const opIdDe = (clave: string): string => {
  let id = pendientes.get(clave);
  if (!id) { id = generateUUID(); pendientes.set(clave, id); }
  return id;
};

export const opIdTerminada = (clave: string): void => { pendientes.delete(clave); };

export const claveOperacion = (op: string, articleCode: string, orderFab: string, shelfCode: string, position: string): string =>
  [op, articleCode, orderFab, shelfCode, position].join('|');
