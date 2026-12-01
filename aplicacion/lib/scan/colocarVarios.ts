import type { ArticuloEscaneado } from './clasificarEscaneo';
import { nombreHueco, type CodigoHueco } from './codigoHueco';
import { colocarEnHueco, type Operario } from './operacionesHueco';

export interface ResumenColocar {
  ubicados: number;
  movidos: string[];          // "ART desde PRE 014"
  yaEstaban: number;
  fallidos: { articulo: ArticuloEscaneado; motivo: string }[];
}

/** Coloca los artículos de uno en uno (el servidor valida cada uno). Los que fallan se devuelven. */
export async function colocarVarios(
  articulos: ArticuloEscaneado[], hueco: CodigoHueco, operario: Operario, colocar = colocarEnHueco,
): Promise<ResumenColocar> {
  const resumen: ResumenColocar = { ubicados: 0, movidos: [], yaEstaban: 0, fallidos: [] };
  for (const articulo of articulos) {
    const r = await colocar(articulo, hueco, operario);
    if ('motivo' in r) resumen.fallidos.push({ articulo, motivo: r.motivo });
    else if (r.como === 'movido') resumen.movidos.push(`${articulo.articleCode} desde ${r.desde}`);
    else if (r.como === 'yaEstaba') resumen.yaEstaban++;
    else resumen.ubicados++;
  }
  return resumen;
}

/** Mensaje para el carretillero: "3 en SOL 001 (1 movido: A desde PRE 014)". */
export function textoResumen(r: ResumenColocar, hueco: CodigoHueco): string {
  const hechos = r.ubicados + r.movidos.length;
  const partes = [`${hechos} en ${nombreHueco(hueco)}`];
  if (r.movidos.length) partes.push(`movido: ${r.movidos.join(', ')}`);
  if (r.yaEstaban) partes.push(`${r.yaEstaban} ya estaba(n) ahí`);
  if (r.fallidos.length) {
    partes.push(`NO ubicados ${r.fallidos.length}: ${r.fallidos.map((f) => `${f.articulo.articleCode} (${f.motivo})`).join('; ')}`);
  }
  return partes.join(' · ');
}
