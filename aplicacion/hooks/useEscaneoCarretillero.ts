import { useCallback, useRef, useState } from 'react';
import { clasificarEscaneo, type ArticuloEscaneado } from '../lib/scan/clasificarEscaneo';
import { nombreHueco, type CodigoHueco } from '../lib/scan/codigoHueco';
import { decidirEscaneo } from '../lib/scan/decidirEscaneo';
import type { Operario } from '../lib/scan/operacionesHueco';
import { colocarEscaneados, retirarEscaneado } from './escaneoAcciones';

/** Un mismo código leído dos veces en menos de esto es un rebote de la pistola. */
const REBOTE_MS = 1000;

export interface OpcionesEscaneo {
  activo: boolean;                                         // solo CARRETILLERO
  ubicando: boolean;                                       // "Ubicar" pulsado
  operario: Operario;
  pendientes: ArticuloEscaneado[];                         // bandeja o lote de "Ubicar"
  guardarArticulo: (raw: string, articulo: ArticuloEscaneado) => void;  // a la bandeja o al lote
  fijarPendientes: (quedan: ArticuloEscaneado[]) => void;  // tras colocar: solo los que fallaron
  estaEnHueco: (a: ArticuloEscaneado, h: CodigoHueco) => boolean | null;  // null = no se sabe aún
  irAEstanteria: (shelfCode: string) => void;
  avisar: (tipo: 'success' | 'error' | 'info', texto: string, ms?: number) => void;
}

/** Escaneo del carretillero con pistola: ubicar con el QR del hueco y retirar escaneando el hueco. */
export function useEscaneoCarretillero(opciones: OpcionesEscaneo) {
  const [retiro, setRetiro] = useState<CodigoHueco | null>(null);
  const [procesando, setProcesando] = useState(false);
  // Refs: la pistola puede llamar con una función de un pintado anterior; siempre se leen los datos últimos.
  const o = useRef(opciones);
  o.current = opciones;
  const retiroActual = useRef(retiro);
  retiroActual.current = retiro;
  const ocupado = useRef(false);
  const ultimo = useRef({ texto: '', hora: 0 });

  const ejecutar = async (trabajo: () => Promise<void>) => {
    if (!navigator.onLine) return o.current.avisar('error', 'Sin conexión: no se ha hecho nada. Repite al volver la red.', 5000);
    ocupado.current = true;
    setProcesando(true);
    try { await trabajo(); } finally { ocupado.current = false; setProcesando(false); }
  };

  const alEscanear = async (raw: string) => {
    const op = o.current;
    const ahora = Date.now();
    if (!op.activo) return;
    if (raw === ultimo.current.texto && ahora - ultimo.current.hora < REBOTE_MS) return;
    ultimo.current = { texto: raw, hora: ahora };
    if (ocupado.current) return op.avisar('error', 'Espera: aún se está terminando lo anterior. Vuelve a escanear.', 4000);

    const d = decidirEscaneo(clasificarEscaneo(raw), { pendientes: op.pendientes, retiro: retiroActual.current, ubicando: op.ubicando });
    if (d.accion === 'avisar') return op.avisar('error', d.mensaje, 5000);
    if (d.accion === 'guardarArticulo') return op.guardarArticulo(raw, d.articulo);
    if (d.accion === 'abrirRetiro') {
      op.irAEstanteria(d.hueco.shelfCode);
      retiroActual.current = d.hueco;
      setRetiro(d.hueco);
      return op.avisar('info', `${nombreHueco(d.hueco)}: escanea lo que retires`);
    }
    if (d.accion === 'retirar') return ejecutar(() => retirarEscaneado(op, d.articulo, d.hueco));
    return ejecutar(() => colocarEscaneados(op, d.articulos, d.hueco));
  };

  const cerrarRetiro = useCallback(() => { retiroActual.current = null; setRetiro(null); }, []);
  return { retiro, procesando, alEscanear, cerrarRetiro };
}
