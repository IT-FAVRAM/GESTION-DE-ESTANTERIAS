import { describe, expect, it } from 'vitest';
import { clasificarEscaneo } from './clasificarEscaneo';
import { decidirEscaneo, type EstadoEscaneo } from './decidirEscaneo';

const nada: EstadoEscaneo = { pendientes: [], retiro: null };
const articulo = { articleCode: 'CL34712023', orderFab: 'OF25-07221' };
const otro = { articleCode: 'TB10020045', orderFab: 'OF26-00388' };
const sol001 = { shelfCode: 'SOL', position: '001' };
const decidir = (raw: string, estado: EstadoEscaneo) => decidirEscaneo(clasificarEscaneo(raw), estado);

describe('escaneo del carretillero', () => {
  it('caso 1 y 2: un artículo sin nada abierto se guarda; el QR del hueco ubica lo pendiente', () => {
    expect(decidir('CL34712023 | OF25-07221', nada)).toEqual({ accion: 'guardarArticulo', articulo });
    expect(decidir('UB:SOL/001', { pendientes: [articulo], retiro: null }))
      .toEqual({ accion: 'colocar', hueco: sol001, articulos: [articulo] });
  });

  it('caso 1 con varios: el QR del hueco ubica todos a la vez', () => {
    const d = decidir('UB:SOL/001', { pendientes: [articulo, otro], retiro: null });
    expect(d).toEqual({ accion: 'colocar', hueco: sol001, articulos: [articulo, otro] });
  });

  it('caso 3: QR del hueco sin nada pendiente abre ese hueco para retirar', () => {
    expect(decidir('UB:SOL/001', nada)).toEqual({ accion: 'abrirRetiro', hueco: sol001 });
  });

  it('caso 3: con un hueco abierto, la etiqueta escaneada se retira de ese hueco', () => {
    expect(decidir('CL34712023 // OF25-07221', { pendientes: [], retiro: sol001 }))
      .toEqual({ accion: 'retirar', hueco: sol001, articulo });
  });

  it('con un hueco abierto, escanear otro hueco cambia a ese', () => {
    expect(decidir('UB:PLE/001', { pendientes: [], retiro: sol001 }))
      .toEqual({ accion: 'abrirRetiro', hueco: { shelfCode: 'PLE', position: '001' } });
  });

  it('con "Ubicar" pulsado y nada leído, el QR del hueco NO abre retirar: pide la pieza primero', () => {
    const d = decidir('UB:SOL/001', { pendientes: [], retiro: null, ubicando: true });
    expect(d.accion).toBe('avisar');
  });

  it('un hueco de reproceso no se ubica a ciegas', () => {
    expect(decidir('UB:CAL/001', { pendientes: [articulo], retiro: null }).accion).toBe('avisar');
  });

  it('lo que no se entiende solo avisa, sin hacer nada', () => {
    expect(decidir('hola', nada).accion).toBe('avisar');
    expect(decidir('UB:SOL/999', { pendientes: [articulo], retiro: null }).accion).toBe('avisar');
  });
});
