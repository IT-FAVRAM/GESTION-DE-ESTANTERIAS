import { describe, expect, it } from 'vitest';
import { canAccessShelf, canOperateShelf } from './permissionValidator';
import { getAccessibleShelvesForSection } from '../schema/sections';

describe('materiales de Mecanizado (MT1, MT2)', () => {
  it('un kiosko con PRE/MEC/PME puede operarlas', () => {
    for (const assignedShelf of ['PRE', 'MEC', 'PME']) {
      const ctx = { role: 'OPERARIO' as const, assignedShelf };
      expect(canAccessShelf(ctx, 'MT1')).toBe(true);
      expect(canOperateShelf(ctx, 'MT2')).toBe(true);
    }
  });

  it('vale tambien si PRE/MEC esta en las estanterias permitidas del dispositivo', () => {
    const ctx = { role: 'OPERARIO' as const, assignedShelf: 'PLE', allowedShelves: ['MEC'] };
    expect(canOperateShelf(ctx, 'MT1')).toBe(true);
  });

  it('el jefe de Prensas-Mecanizado las ve y opera; el de otra seccion no', () => {
    const jefe = { role: 'JEFE_SECCION' as const, assignedShelf: 'PRE' };
    expect(canOperateShelf(jefe, 'MT1')).toBe(true);
    expect(canOperateShelf(jefe, 'MT2')).toBe(true);
    expect(canAccessShelf({ role: 'JEFE_SECCION' as const, assignedShelf: 'SOL' }, 'MT1')).toBe(false);
  });

  it('las pestañas del jefe de Mecanizado incluyen MT1 y MT2', () => {
    expect(getAccessibleShelvesForSection('PRENSAS_MECANIZADO')).toEqual(expect.arrayContaining(['PRE', 'MT1', 'MT2']));
  });

  it('un kiosko sin acceso a Mecanizado no puede', () => {
    const ctx = { role: 'OPERARIO' as const, assignedShelf: 'SOL', allowedShelves: ['REP'] };
    expect(canAccessShelf(ctx, 'MT1')).toBe(false);
  });
});
