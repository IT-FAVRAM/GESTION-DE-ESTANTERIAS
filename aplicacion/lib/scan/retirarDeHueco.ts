import { inventoryApi } from '../api/inventoryApi';
import { getOperationalSession } from '../operationalSession';
import type { ArticuloEscaneado } from './clasificarEscaneo';
import { nombreHueco, type CodigoHueco } from './codigoHueco';
import { estanteriaFisica } from './estanteriaFisica';
import type { Operario } from './operacionesHueco';

/** Retira un artículo de ese hueco concreto. Devuelve null si fue bien, o el motivo del fallo. */
export async function retirarDeHueco(articulo: ArticuloEscaneado, hueco: CodigoHueco, operario: Operario): Promise<string | null> {
  try {
    // Estantería física (PRE 014-046 vive en MEC), como hace la pantalla al retirar.
    const r = await inventoryApi.retirarDeUbicacion({ articleCode: articulo.articleCode, orderFab: articulo.orderFab,
      shelfCode: estanteriaFisica(hueco.shelfCode, hueco.position), position: hueco.position, ...operario },
      getOperationalSession());
    return r?.ok ? null : `el servidor no retiró ${articulo.articleCode} de ${nombreHueco(hueco)}`;
  } catch (error) {
    return error instanceof Error ? error.message : 'error desconocido';
  }
}
