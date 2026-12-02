import { inventoryApi } from '../api/inventoryApi';
import { findArticleGlobal, type GlobalArticleLocation } from '../findArticleGlobal';
import { getOperationalSession } from '../operationalSession';
import type { ArticuloEscaneado } from './clasificarEscaneo';
import type { CodigoHueco } from './codigoHueco';
import { estanteriaFisica } from './estanteriaFisica';
import { claveOperacion, opIdDe, opIdTerminada } from './opIdPendiente';

/** Quién hace la operación (lo guarda el servidor en el histórico). */
export interface Operario {
  operarioId: string;
  operarioName: string;
}

export type ResultadoColocar =
  | { ok: true; como: 'ubicado' | 'yaEstaba' }
  | { ok: true; como: 'movido'; desde: string }
  | { ok: false; motivo: string };

const huecoDe = (l: GlobalArticleLocation) => `${l.shelfCode} ${l.position}`;
const mismoHueco = (l: GlobalArticleLocation, h: CodigoHueco) => l.shelfCode === h.shelfCode && l.position === h.position;

/**
 * Pone un artículo en el hueco. Si ya estaba en otro hueco, lo MUEVE (decisión del 01/12/2026);
 * si está repartido en varios huecos, no adivina: pide hacerlo desde la pantalla.
 * El servidor valida permisos y datos en cada llamada.
 */
export async function colocarEnHueco(
  articulo: ArticuloEscaneado, destino: CodigoHueco, operario: Operario,
  buscar: typeof findArticleGlobal = findArticleGlobal,
): Promise<ResultadoColocar> {
  const { articleCode, orderFab } = articulo;
  // Sin OF no se puede saber si ya estaba ubicada: se haría un duplicado. Mejor desde la pantalla.
  if (articulo.subcontratacion) return { ok: false, motivo: 'pieza de subcontratación: ubícala desde la pantalla' };
  const base = { articleCode, orderFab, ...operario };
  const sesion = getOperationalSession();
  try {
    const actuales = await buscar(articleCode, orderFab);
    const clave = (op: string) => claveOperacion(op, articleCode, orderFab, destino.shelfCode, destino.position);
    const terminada = <T extends { ok?: boolean }>(op: string, r: T): T => { if (r?.ok) opIdTerminada(clave(op)); return r; };
    if (actuales.length === 0) {
      const r = terminada('ubicar', await inventoryApi.ubicar(
        { ...base, shelfCode: destino.shelfCode, position: destino.position }, sesion, opIdDe(clave('ubicar'))));
      return r?.ok ? { ok: true, como: 'ubicado' } : { ok: false, motivo: 'el servidor no lo aceptó' };
    }
    if (actuales.length > 1) {
      return { ok: false, motivo: `está en ${actuales.length} huecos (${actuales.map(huecoDe).join(', ')}): muévelo desde la pantalla` };
    }
    const origen = actuales[0];
    if (mismoHueco(origen, destino)) return { ok: true, como: 'yaEstaba' };

    // El destino va con su estantería física (PRE 014-046 vive en MEC); el servidor hace lo mismo en reubicar.
    const fisica = estanteriaFisica(destino.shelfCode, destino.position);
    const r = origen.shelfCode === destino.shelfCode
      ? terminada('mover', await inventoryApi.mover({ ...base, shelfCode: destino.shelfCode, newPositions: [destino.position],
        newLocations: [{ shelfCode: fisica, position: destino.position }] }, sesion, opIdDe(clave('mover'))))
      : terminada('reubicar', await inventoryApi.reubicar({ ...base, shelfCode: origen.shelfCode, fromShelfCode: origen.shelfCode,
        toShelfCode: destino.shelfCode, newPositions: [destino.position] }, sesion, opIdDe(clave('reubicar'))));
    return r?.ok ? { ok: true, como: 'movido', desde: huecoDe(origen) } : { ok: false, motivo: 'el servidor no lo aceptó' };
  } catch (error) {
    const motivo = error instanceof Error ? error.message : 'error desconocido';
    // "Quedó a medias": no se sabe si se hizo. Se olvida el opId; al repetir se vuelve a mirar dónde está la pieza.
    if (/procesando|a medias/i.test(motivo)) ['ubicar', 'mover', 'reubicar'].forEach((op) => opIdTerminada(claveOperacion(op, articleCode, orderFab, destino.shelfCode, destino.position)));
    return { ok: false, motivo };
  }
}
