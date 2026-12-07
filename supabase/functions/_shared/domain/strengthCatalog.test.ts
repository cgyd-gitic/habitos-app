import { describe, expect, it } from 'vitest';
import { CATALOG, LATERAL_ID, STEP_KG, byId, optionsFor, type Slot } from './strengthCatalog';
import { GROUPS, PATTERNS } from './wodParse';

const SLOTS: Slot[] = ['principal_pierna', 'principal_gluteo', 'hombro', 'biceps', 'triceps', 'acc_pierna', 'acc_gluteo'];

describe('catálogo de fuerza', () => {
  it('cada hueco tiene al menos 3 opciones', () => {
    for (const s of SLOTS) expect(optionsFor(s, false).length, s).toBeGreaterThanOrEqual(3);
  });
  it('principales y accesorios de pierna y glúteo tienen al menos 2 no axiales', () => {
    for (const s of ['principal_pierna', 'principal_gluteo', 'acc_pierna', 'acc_gluteo'] as Slot[])
      expect(CATALOG.filter(e => e.slots.includes(s) && !e.axial).length, s).toBeGreaterThanOrEqual(2);
  });
  it('ids únicos, grupos y patrones válidos', () => {
    expect(new Set(CATALOG.map(e => e.id)).size).toBe(CATALOG.length);
    for (const e of CATALOG) {
      expect(PATTERNS).toContain(e.patron);
      for (const g of e.grupos) expect(GROUPS).toContain(g);
      expect(e.grupos.length).toBeGreaterThan(0);
    }
  });
  it('sin banco', () => {
    for (const e of CATALOG) expect(`${e.id} ${e.nombre}`.toLowerCase()).not.toMatch(/banco|bench/);
  });
  it('elevaciones laterales van en el hueco de hombro', () => {
    expect(byId(LATERAL_ID)?.slots).toContain('hombro');
  });
  it('optionsFor con nonAxial solo devuelve no axiales', () => {
    expect(optionsFor('principal_pierna', true).length).toBeGreaterThan(0);
    expect(optionsFor('principal_pierna', true).every(e => !e.axial)).toBe(true);
  });
  it('escalones de carga', () => {
    expect(STEP_KG).toEqual({ barra: 2.5, mancuerna: 2.5, kettlebell: 4, corporal: 0 });
  });
});
