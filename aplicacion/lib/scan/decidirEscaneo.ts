import { isReprocesosLocation } from '../schema/shelves';
import type { ArticuloEscaneado, Escaneo } from './clasificarEscaneo';
import { nombreHueco, type CodigoHueco } from './codigoHueco';

/** Qué tiene el carretillero en marcha en el momento del escaneo. */
export interface EstadoEscaneo {
  /** Artículos escaneados y aún sin ubicar (bandeja, o lote tras pulsar "Ubicar"). */
  pendientes: ArticuloEscaneado[];
  /** Hueco abierto para retirar (tras escanear su QR sin nada pendiente). */
  retiro: CodigoHueco | null;
  /** true si el carretillero pulsó "Ubicar": entonces un QR de hueco nunca abre "retirar". */
  ubicando?: boolean;
}

/** La decisión: qué hacer con este escaneo. No hace nada por sí misma. */
export type Decision =
  | { accion: 'avisar'; mensaje: string }
  | { accion: 'guardarArticulo'; articulo: ArticuloEscaneado }
  | { accion: 'colocar'; hueco: CodigoHueco; articulos: ArticuloEscaneado[] }
  | { accion: 'abrirRetiro'; hueco: CodigoHueco }
  | { accion: 'retirar'; hueco: CodigoHueco; articulo: ArticuloEscaneado };

/**
 * Reglas del escaneo del carretillero (documentacion/funcional/escaneo-carretillero.md):
 * - Artículo: se guarda en pendientes; con un hueco abierto para retirar, se retira de él.
 * - QR de hueco con artículos pendientes: se colocan todos ahí.
 * - QR de hueco sin pendientes: se abre ese hueco para retirar (o se cambia a él).
 */
export const decidirEscaneo = (escaneo: Escaneo, estado: EstadoEscaneo): Decision => {
  if (escaneo.tipo === 'error') return { accion: 'avisar', mensaje: escaneo.mensaje };

  if (escaneo.tipo === 'articulo') {
    const { tipo: _tipo, ...articulo } = escaneo;
    return estado.retiro
      ? { accion: 'retirar', hueco: estado.retiro, articulo }
      : { accion: 'guardarArticulo', articulo };
  }

  const { tipo: _tipo, ...hueco } = escaneo;
  if (estado.pendientes.length === 0) {
    return estado.ubicando
      ? { accion: 'avisar', mensaje: 'Primero escanea la pieza y después el hueco.' }
      : { accion: 'abrirRetiro', hueco };
  }

  // Los huecos de reproceso piden cantidad e importe: no se ubica a ciegas.
  if (isReprocesosLocation(hueco.shelfCode, parseInt(hueco.position, 10))) {
    return { accion: 'avisar', mensaje: `${nombreHueco(hueco)} es de reproceso: ubícalo desde la pantalla (pide cantidad e importe).` };
  }
  return { accion: 'colocar', hueco, articulos: estado.pendientes };
};
