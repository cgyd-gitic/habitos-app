import { rollingAvg, weightCard } from './bodyTrend.ts';
import { weightTrend } from './weightTrend.ts';
import { shiftDay } from './week.ts';

const TODAY = '2027-03-01';
const v = (day: string, value: number) => ({ day, value });

test('rollingAvg necesita 3 valores en los 7 días', () => {
  expect(rollingAvg([v('2027-02-27', 80), v('2027-03-01', 81)], TODAY)).toBeNull();
  expect(rollingAvg([v('2027-02-22', 70), v('2027-02-27', 80), v('2027-02-28', 80.5), v('2027-03-01', 81)], TODAY)).toBe(80.5);
});

test('rollingAvg ignora ceros y valores fuera de la ventana', () => {
  expect(rollingAvg([v('2027-02-25', 0), v('2027-02-26', 80), v('2027-02-27', 80), v('2027-02-28', 0)], TODAY)).toBeNull();
});

test('weightCard sin pesos es null', () => {
  expect(weightCard([{ day: TODAY, fat_pct: 18 }], TODAY)).toBeNull();
});

// 60 días inventados: 80,0 kg subiendo 0,1 kg cada 5 días, pesando casi a diario.
const DAYS = Array.from({ length: 60 }, (_, k) => {
  const day = shiftDay(TODAY, k - 59);
  return { day, weight_kg: k % 7 === 3 ? null : Math.round((80 + Math.floor(k / 5) * 0.1) * 10) / 10, fat_pct: 18 };
});

test('weightCard: media igual a la de Hoy, cambio en 4 semanas y serie de 90 días', () => {
  const c = weightCard(DAYS, TODAY)!;
  expect(c.avgKg).toBe(weightTrend(DAYS, TODAY)!.avgKg);
  expect(c.deltaKg).toBe(Math.round((c.avgKg! - rollingAvg(DAYS.map(d => ({ day: d.day, value: d.weight_kg })), shiftDay(TODAY, -28))!) * 10) / 10);
  expect(c.deltaKg).toBeGreaterThan(0.4);
  expect(c.fatPct).toBe(18);
  expect(c.series).toHaveLength(90);
  expect(c.series[0]).toEqual({ label: shiftDay(TODAY, -89), value: null });
  expect(c.series[89].value).not.toBeNull();
});

test('weightCard sin media de hace 28 días no da cambio', () => {
  const recent = DAYS.slice(-10);
  expect(weightCard(recent, TODAY)!.deltaKg).toBeNull();
});

test('weightCard con pesos antiguos pero ninguno esta semana: hay serie y no hay media', () => {
  const old = DAYS.slice(0, 40);
  const c = weightCard(old, TODAY)!;
  expect(c).not.toBeNull();
  expect(c.avgKg).toBeNull();
  expect(c.deltaKg).toBeNull();
  expect(c.series.some(p => p.value !== null)).toBe(true);
});

test('weightCard con el último peso hace más de 90 días es null', () => {
  expect(weightCard([{ day: shiftDay(TODAY, -95), weight_kg: 80 }, { day: shiftDay(TODAY, -94), weight_kg: 80 }, { day: shiftDay(TODAY, -93), weight_kg: 80 }], TODAY)).toBeNull();
});
