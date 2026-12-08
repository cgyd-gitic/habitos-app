// Revisión de raciones (§7.7): si la ganancia de peso sale de 0,25–0,5 % del peso por semana, propone ajustar las kcal.
import { differenceInCalendarDays, parseISO } from 'date-fns';

export const RATE_MIN = 0.25, RATE_MAX = 0.5;
const MIN_DAYS = 14, MIN_WEIGHINS = 6, WINDOW_DAYS = 28;

/** Guardado en settings.rules.ration. since: desde cuándo se cuenta (reinicio o último ajuste). */
export interface RationSettings { adjustKcal: number; since?: string; snoozeUntil?: string }
export type RationStatus = 'sin_empezar' | 'pocos_datos' | 'vas_bien' | 'lento' | 'rapido';
/** mealsOut: comidas fuera en el periodo (contexto; no cambia el cálculo). */
export interface RationState { review: RationReview; settings: RationSettings | undefined; mealsOut?: number }
export interface RationReview { status: RationStatus; from: string | null; days: number; weighIns: number; daysLeft: number; ratePct: number | null; deltaKcal: number }

/** Desde cuándo contar: el último reinicio o ajuste; si no, la primera compra marcada. */
export const rationFrom = (r: RationSettings | undefined, firstPurchase: string | null): string | null => r?.since ?? firstPurchase;

export function rationReview(weights: { day: string; weight_kg?: number | null }[], from: string | null, today: string): RationReview {
  const empty = { from, days: 0, weighIns: 0, daysLeft: MIN_DAYS, ratePct: null, deltaKcal: 0 };
  if (!from) return { status: 'sin_empezar', ...empty };
  const days = Math.max(0, differenceInCalendarDays(parseISO(today), parseISO(from)));
  const start = Math.max(0, days - WINDOW_DAYS);
  const pts = weights
    .filter(w => w.weight_kg && w.day >= from && w.day <= today)
    .map(w => ({ x: differenceInCalendarDays(parseISO(w.day), parseISO(from)), y: Number(w.weight_kg) }))
    .filter(p => p.x >= start);
  const base = { from, days, weighIns: pts.length, daysLeft: Math.max(0, MIN_DAYS - days) };
  if (days < MIN_DAYS || pts.length < MIN_WEIGHINS) return { status: 'pocos_datos', ...base, ratePct: null, deltaKcal: 0 };
  // Recta de mínimos cuadrados: kg/día → % del peso medio por semana.
  const n = pts.length, mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  const slope = sxx ? pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx : 0;
  const ratePct = Math.round(((slope * 7) / my) * 10000) / 100;
  const deltaKcal = ratePct < 0 ? 250 : ratePct < RATE_MIN ? 150 : ratePct > 0.75 ? -250 : ratePct > RATE_MAX ? -150 : 0;
  return { status: deltaKcal > 0 ? 'lento' : deltaKcal < 0 ? 'rapido' : 'vas_bien', ...base, ratePct, deltaKcal };
}
