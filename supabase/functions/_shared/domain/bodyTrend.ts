import { shiftDay } from './week.ts';
import { weightTrend } from './weightTrend.ts';

/** Mínimo de pesajes en la ventana de 7 días para dar una media. */
const MIN_IN_WINDOW = 3;
const SERIES_DAYS = 90;
const DELTA_DAYS = 28;

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Media de los valores > 0 entre day−6 y day; null con menos de 3. */
export function rollingAvg(days: { day: string; value?: number | null }[], day: string): number | null {
  const from = shiftDay(day, -6);
  const xs = days.filter(d => d.day >= from && d.day <= day && typeof d.value === 'number' && d.value > 0).map(d => d.value as number);
  return xs.length < MIN_IN_WINDOW ? null : r1(xs.reduce((s, x) => s + x, 0) / xs.length);
}

export interface WeightCardData { avgKg: number | null; deltaKg: number | null; fatPct: number | null; series: { label: string; value: number | null }[] }

/** Datos de la tarjeta de peso: la media es la misma que en Hoy (weightTrend).
 *  null solo si no hay ningún peso en los últimos 90 días; sin pesajes esta semana, avgKg es null pero la serie sigue. */
export function weightCard(days: { day: string; weight_kg?: number | null; fat_pct?: number | null }[], today: string): WeightCardData | null {
  const from = shiftDay(today, -(SERIES_DAYS - 1));
  if (!days.some(d => d.day >= from && d.day <= today && typeof d.weight_kg === 'number' && d.weight_kg > 0)) return null;
  const avgKg = weightTrend(days, today)?.avgKg ?? null;
  const kg = days.map(d => ({ day: d.day, value: d.weight_kg }));
  const before = rollingAvg(kg, shiftDay(today, -DELTA_DAYS));
  return {
    avgKg,
    deltaKg: before === null || avgKg === null ? null : r1(avgKg - before),
    fatPct: rollingAvg(days.map(d => ({ day: d.day, value: d.fat_pct })), today),
    series: Array.from({ length: SERIES_DAYS }, (_, i) => {
      const day = shiftDay(today, i - (SERIES_DAYS - 1));
      return { label: day, value: rollingAvg(kg, day) };
    }),
  };
}
