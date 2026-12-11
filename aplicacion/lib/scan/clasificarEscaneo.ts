import { canonicalOrderFab } from '../erp/ofNormalize';
import { parseScanInput } from '../qrParser';
import { leerCodigoHueco, pareceCodigoHueco, type CodigoHueco } from './codigoHueco';

/** Artículo leído de su etiqueta. */
export interface ArticuloEscaneado {
  articleCode: string;
  orderFab: string;
  subcontratacion?: boolean;
}

/** Lo que es un escaneo: un hueco, un artículo o algo que no se entiende. */
export type Escaneo =
  | ({ tipo: 'hueco' } & CodigoHueco)
  | ({ tipo: 'articulo' } & ArticuloEscaneado)
  | { tipo: 'error'; mensaje: string };

/** Lo leído se muestra recortado en los avisos (un QR erróneo puede ser muy largo). */
const MAX_TEXTO_AVISO = 60;

/** Distingue el QR de un hueco ("UB:...") de la etiqueta de un artículo ("ARTÍCULO | OF..."). */
export const clasificarEscaneo = (raw: string): Escaneo => {
  if (pareceCodigoHueco(raw)) {
    const hueco = leerCodigoHueco(raw);
    return hueco
      ? { tipo: 'hueco', ...hueco }
      : { tipo: 'error', mensaje: `Ese QR de hueco no existe en la fábrica: "${raw.trim().slice(0, MAX_TEXTO_AVISO)}"` };
  }

  const leido = parseScanInput(raw);
  if ('error' in leido) return { tipo: 'error', mensaje: leido.error };

  const { articleCode, orderFab, subcontratacion } = leido.data;
  return {
    tipo: 'articulo',
    articleCode,
    orderFab: subcontratacion ? orderFab : canonicalOrderFab(orderFab),
    ...(subcontratacion ? { subcontratacion: true } : {}),
  };
};
