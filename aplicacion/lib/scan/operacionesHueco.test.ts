import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  ubicar: vi.fn(), mover: vi.fn(), reubicar: vi.fn(), retirarDeUbicacion: vi.fn(),
}));
vi.mock('../api/inventoryApi', () => ({ inventoryApi: api }));
vi.mock('../findArticleGlobal', () => ({ findArticleGlobal: vi.fn() }));
vi.mock('../operationalSession', () => ({ getOperationalSession: () => undefined }));

import { colocarEnHueco } from './operacionesHueco';
import { retirarDeHueco } from './retirarDeHueco';
import { colocarVarios, textoResumen } from './colocarVarios';

const art = { articleCode: 'A1', orderFab: 'OF26-00001' };
const sol001 = { shelfCode: 'SOL', position: '001' };
const op = { operarioId: 'u1', operarioName: 'Carretillero' };
const en = (shelfCode: string, position: string) => [{ shelfCode, shelfName: shelfCode, position, locationId: `${shelfCode}-${position}` }];

describe('colocar en un hueco', () => {
  beforeEach(() => Object.values(api).forEach((f) => f.mockReset().mockResolvedValue({ ok: true })));

  it('si no estaba en ningún sitio, lo ubica', async () => {
    expect(await colocarEnHueco(art, sol001, op, async () => [])).toEqual({ ok: true, como: 'ubicado' });
    expect(api.ubicar).toHaveBeenCalledWith(expect.objectContaining({ shelfCode: 'SOL', position: '001', articleCode: 'A1' }), undefined, expect.any(String));
  });

  it('si falla y se repite el escaneo, manda el MISMO opId (el servidor no duplica); al acabar bien, uno nuevo', async () => {
    const otra = { articleCode: 'B2', orderFab: 'OF26-00002' };
    api.ubicar.mockRejectedValueOnce(new Error('red cortada'));
    await colocarEnHueco(otra, sol001, op, async () => []);
    await colocarEnHueco(otra, sol001, op, async () => []);
    await colocarEnHueco(otra, sol001, op, async () => []);
    const ids = api.ubicar.mock.calls.map((c) => c[2]);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[1]);
  });

  it('si estaba en otro hueco de la misma estantería, lo mueve', async () => {
    expect(await colocarEnHueco(art, sol001, op, async () => en('SOL', '005'))).toEqual({ ok: true, como: 'movido', desde: 'SOL 005' });
    expect(api.mover).toHaveBeenCalledWith(expect.objectContaining({ shelfCode: 'SOL', newPositions: ['001'] }), undefined, expect.any(String));
  });

  it('mover a un hueco de Mecanizado (PRE 031) manda la estantería física MEC', async () => {
    await colocarEnHueco(art, { shelfCode: 'PRE', position: '031' }, op, async () => en('PRE', '017'));
    expect(api.mover).toHaveBeenCalledWith(
      expect.objectContaining({ newLocations: [{ shelfCode: 'MEC', position: '031' }] }), undefined, expect.any(String));
  });

  it('una pieza de subcontratación no se ubica con el QR (sin OF no se sabe si ya estaba)', async () => {
    const r = await colocarEnHueco({ ...art, subcontratacion: true }, sol001, op, async () => []);
    expect(r.ok).toBe(false);
    expect(api.ubicar).not.toHaveBeenCalled();
  });

  it('si estaba en otra estantería, lo reubica entre estanterías', async () => {
    await colocarEnHueco(art, sol001, op, async () => en('PRE', '014'));
    expect(api.reubicar).toHaveBeenCalledWith(expect.objectContaining({ fromShelfCode: 'PRE', toShelfCode: 'SOL', newPositions: ['001'] }), undefined, expect.any(String));
  });

  it('si ya estaba en ese hueco, no hace nada', async () => {
    expect(await colocarEnHueco(art, sol001, op, async () => en('SOL', '001'))).toEqual({ ok: true, como: 'yaEstaba' });
    expect(api.ubicar).not.toHaveBeenCalled();
  });

  it('si está repartido en varios huecos, no adivina', async () => {
    const r = await colocarEnHueco(art, sol001, op, async () => [...en('PRE', '014'), ...en('PRE', '015')]);
    expect(r.ok).toBe(false);
    expect(api.mover).not.toHaveBeenCalled();
  });

  it('si no se puede saber dónde estaba (sin red), no ubica a ciegas', async () => {
    const r = await colocarEnHueco(art, sol001, op, async () => { throw new Error('sin conexión'); });
    expect(r).toEqual({ ok: false, motivo: 'sin conexión' });
    expect(api.ubicar).not.toHaveBeenCalled();
  });

  it('varios: sigue con los demás si uno falla y lo cuenta en el mensaje', async () => {
    const colocar = vi.fn()
      .mockResolvedValueOnce({ ok: true, como: 'ubicado' })
      .mockResolvedValueOnce({ ok: false, motivo: 'sin permiso' })
      .mockResolvedValueOnce({ ok: true, como: 'movido', desde: 'PRE 014' });
    const r = await colocarVarios([art, art, art], sol001, op, colocar);
    expect(r.fallidos).toHaveLength(1);
    expect(textoResumen(r, sol001)).toBe('2 en SOL 001 · movido: A1 desde PRE 014 · NO ubicados 1: A1 (sin permiso)');
  });

  it('retirar de un hueco de Mecanizado usa la estantería física MEC', async () => {
    await retirarDeHueco(art, { shelfCode: 'PRE', position: '031' }, op);
    expect(api.retirarDeUbicacion).toHaveBeenCalledWith(expect.objectContaining({ shelfCode: 'MEC', position: '031' }), undefined);
  });

  it('retirar de un hueco devuelve el motivo si el servidor falla', async () => {
    expect(await retirarDeHueco(art, sol001, op)).toBeNull();
    api.retirarDeUbicacion.mockRejectedValueOnce(new Error('No está en esa ubicación'));
    expect(await retirarDeHueco(art, sol001, op)).toBe('No está en esa ubicación');
  });
});
