import type { ArticuloEscaneado } from '../lib/scan/clasificarEscaneo';
import { nombreHueco, type CodigoHueco } from '../lib/scan/codigoHueco';
import { colocarVarios, textoResumen } from '../lib/scan/colocarVarios';
import { retirarDeHueco } from '../lib/scan/retirarDeHueco';
import type { OpcionesEscaneo } from './useEscaneoCarretillero';

/** Retira una pieza escaneada del hueco abierto (si consta que no está ahí, no toca nada). */
export async function retirarEscaneado(o: OpcionesEscaneo, articulo: ArticuloEscaneado, hueco: CodigoHueco) {
  if (o.estaEnHueco(articulo, hueco) === false) {
    o.avisar('error', `${articulo.articleCode} no está en ${nombreHueco(hueco)}: no se retira nada`, 5000);
    return;
  }
  const fallo = await retirarDeHueco(articulo, hueco, o.operario);
  o.avisar(fallo ? 'error' : 'success', fallo
    ? `No se retiró ${articulo.articleCode}: ${fallo}`
    : `${articulo.articleCode} retirado de ${nombreHueco(hueco)}`);
}

/** Ubica (o mueve) todo lo pendiente en el hueco escaneado; lo que falla sigue pendiente. */
export async function colocarEscaneados(o: OpcionesEscaneo, articulos: ArticuloEscaneado[], hueco: CodigoHueco) {
  const resumen = await colocarVarios(articulos, hueco, o.operario);
  o.fijarPendientes(resumen.fallidos.map((f) => f.articulo));
  o.irAEstanteria(hueco.shelfCode);
  o.avisar(resumen.fallidos.length ? 'error' : 'success', textoResumen(resumen, hueco), 6000);
}
