import { describe, expect, it } from 'vitest';
import { byId } from './strengthCatalog';
import { suggestLoad, type PastSession } from './strengthProgress';

const BS = byId('back_squat')!;
const KB = byId('goblet_squat')!;
const BW = byId('fondos_anillas')!;
const sess = (day: string, id: string, sets: [number | null, number | null][]): PastSession =>
  ({ day, sets: sets.map(([kg, reps], i) => ({ exercise: id, setIdx: i, kg, reps })) });
const HINT = 'Elige un peso que te deje 2 repeticiones en reserva';

describe('suggestLoad', () => {
  it('todas en el máximo → sube un escalón y lo explica', () => {
    const r = suggestLoad(BS, [6, 8], [sess('2026-12-03', 'back_squat', [[80, 8], [80, 8], [80, 8], [80, 8]])], false);
    expect(r.kg).toBe(82.5);
    expect(r.motivo).toContain('82,5 kg');
    expect(r.motivo).toContain('4 × 8 con 80 kg');
  });
  it('noSubir mantiene el peso', () => {
    expect(suggestLoad(BS, [6, 8], [sess('2026-12-03', 'back_squat', [[80, 8], [80, 8], [80, 8], [80, 8]])], true).kg).toBe(80);
  });
  it('no todas en el máximo → mismo peso', () => {
    expect(suggestLoad(BS, [6, 8], [sess('2026-12-03', 'back_squat', [[80, 8], [80, 7], [80, 8], [80, 8]])], false).kg).toBe(80);
  });
  it('más de la mitad por debajo del mínimo → baja un escalón', () => {
    expect(suggestLoad(BS, [6, 8], [sess('2026-12-03', 'back_squat', [[80, 5], [80, 5], [80, 5], [80, 8]])], false).kg).toBe(77.5);
  });
  it('peso de referencia: el más repetido y, si empatan, el mayor', () => {
    expect(suggestLoad(BS, [6, 8], [sess('d', 'back_squat', [[80, 8], [80, 8], [85, 8], [85, 8]])], false).kg).toBe(87.5);
    expect(suggestLoad(BS, [6, 8], [sess('d', 'back_squat', [[80, 8], [80, 8], [80, 8], [85, 5]])], false).kg).toBe(82.5);
  });
  it('kettlebell sube 4 kg', () => {
    expect(suggestLoad(KB, [10, 15], [sess('d', 'goblet_squat', [[24, 15], [24, 15], [24, 15]])], false).kg).toBe(28);
  });
  it('sin historial → sin peso y la pista de 2 RIR', () => {
    expect(suggestLoad(BS, [6, 8], [], false)).toEqual({ kg: null, lastre: false, motivo: HINT });
    expect(suggestLoad(BS, [6, 8], [sess('d', 'otro', [[50, 5]])], false)).toEqual({ kg: null, lastre: false, motivo: HINT });
  });
  it('historial sin kg en un ejercicio con barra → igual que sin historial', () => {
    expect(suggestLoad(BS, [6, 8], [sess('d', 'back_squat', [[null, 8], [null, 8]])], false)).toEqual({ kg: null, lastre: false, motivo: HINT });
  });
  it('peso corporal: máximo en todas → lastre; si no, sumar repeticiones', () => {
    const a = suggestLoad(BW, [10, 15], [sess('d', 'fondos_anillas', [[null, 15], [null, 15], [null, 15]])], false);
    expect(a.kg).toBeNull(); expect(a.lastre).toBe(true); expect(a.motivo).toMatch(/lastre/i);
    const b = suggestLoad(BW, [10, 15], [sess('d', 'fondos_anillas', [[null, 12], [null, 12], [null, 12]])], false);
    expect(b.lastre).toBe(false); expect(b.motivo).toMatch(/repeticiones/i);
  });
  it('manda la sesión más reciente (primera del array)', () => {
    const h = [sess('2026-12-03', 'back_squat', [[90, 6], [90, 7], [90, 6], [90, 6]]), sess('2026-11-26', 'back_squat', [[80, 8], [80, 8], [80, 8], [80, 8]])];
    expect(suggestLoad(BS, [6, 8], h, false).kg).toBe(90);
  });
});

it('exactamente la mitad por debajo del mínimo no baja', () => {
  expect(suggestLoad(BS, [6, 8], [sess('d', 'back_squat', [[80, 5], [80, 5], [80, 6], [80, 8]])], false).kg).toBe(80);
});

describe('series marcadas sin repeticiones', () => {
  it('no cuentan como 0: sin reps apuntadas se repite el peso y se pide apuntarlas', () => {
    const r = suggestLoad(BS, [6, 8], [sess('d', 'back_squat', [[80, null], [80, null], [80, null], [80, null]])], false);
    expect(r.kg).toBe(80);
    expect(r.motivo).toMatch(/apunta las repeticiones/i);
  });
  it('se ignoran las que no tienen reps al decidir', () => {
    expect(suggestLoad(BS, [6, 8], [sess('d', 'back_squat', [[80, 8], [80, null], [80, 8], [80, null]])], false).kg).toBe(82.5);
  });
  it('peso corporal sin reps: no dice «hiciste 0»', () => {
    const r = suggestLoad(BW, [10, 15], [sess('d', 'fondos_anillas', [[null, null], [null, null]])], false);
    expect(r.motivo).not.toMatch(/\b0\b/);
    expect(r.lastre).toBe(false);
  });
});
