import { rationReview } from './rationReview.ts';
import { shiftDay } from './week.ts';

const FROM = '2027-01-02';
/** Pesadas diarias desde FROM con un ritmo en %/semana sobre 80 kg y un poco de ruido. */
const series = (days: number, pctWeek: number, every = 1, noise = 0.3) =>
  Array.from({ length: days + 1 }, (_, i) => i).filter(i => i % every === 0)
    .map(i => ({ day: shiftDay(FROM, i), weight_kg: 80 * (1 + (pctWeek / 100) * (i / 7)) + (i % 2 ? noise : -noise) }));

test('sin fecha de inicio no empieza', () => {
  expect(rationReview(series(20, 0.3), null, shiftDay(FROM, 20)).status).toBe('sin_empezar');
});

test('con menos de 14 días dice cuántos faltan', () => {
  const r = rationReview(series(10, 0.3), FROM, shiftDay(FROM, 10));
  expect(r).toMatchObject({ status: 'pocos_datos', daysLeft: 4, ratePct: null, deltaKcal: 0 });
});

test('con 14 días pero pocas pesadas espera', () => {
  const r = rationReview(series(14, 0.3, 4), FROM, shiftDay(FROM, 14));
  expect(r.status).toBe('pocos_datos');
  expect(r.weighIns).toBe(4);
});

test('las pesadas de antes del inicio no cuentan', () => {
  const before = [{ day: shiftDay(FROM, -5), weight_kg: 70 }];
  const r = rationReview([...before, ...series(14, 0.35)], FROM, shiftDay(FROM, 14));
  expect(r.status).toBe('vas_bien');
});

test.each([
  [0.35, 'vas_bien', 0],
  [0.1, 'lento', 150],
  [-0.2, 'lento', 250],
  [0.6, 'rapido', -150],
  [1.0, 'rapido', -250],
])('ritmo %s %%/sem → %s (%s kcal)', (pct, status, delta) => {
  const r = rationReview(series(21, pct), FROM, shiftDay(FROM, 21));
  expect(r.status).toBe(status);
  expect(r.deltaKcal).toBe(delta);
  expect(r.ratePct!).toBeCloseTo(pct, 1);
});
