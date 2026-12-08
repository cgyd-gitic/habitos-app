/** Gasto energético aproximado (no se registran calorías comidas: solo orienta la planificación). */

import { shiftDay } from './week.ts';

/**
 * Metabolismo basal. Con el % de grasa de la báscula usa la masa magra (Katch-McArdle), que acierta más
 * en gente musculada; si no, Mifflin-St Jeor (sin sexo, talla, peso o edad no se calcula).
 * No usa la «energía en reposo» de Salud.
 */
export function bmrKcal(p: { sex: 'm' | 'f' | null; weightKg: number | null; heightCm: number | null; age: number | null; fatPct?: number | null }): number | null {
  if (p.weightKg && p.fatPct && p.fatPct >= 3 && p.fatPct <= 60) return Math.round(370 + 21.6 * p.weightKg * (1 - p.fatPct / 100));
  if (!p.sex || !p.weightKg || !p.heightCm || !p.age) return null;
  return Math.round(10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'm' ? 5 : -161));
}

/** kcal por paso ≈ 0,0005 × peso (≈ 0,04 kcal/paso a 80 kg). */
const KCAL_PER_STEP_PER_KG = 0.0005;
/** Digestión (efecto térmico de los alimentos) ≈ 10 % del basal. */
const TEF = 0.1;

export interface DailyEnergy { bmr: number; active: number; source: 'salud' | 'pasos' | null; total: number }

/** Basal + digestión + actividad: la energía activa de Salud (Polar, Watch) si existe; si no, una estimación por pasos. */
export function dailyEnergy(p: { bmr: number | null; activeKcal?: number | null; steps?: number | null; weightKg: number | null }): DailyEnergy | null {
  if (!p.bmr) return null;
  const fromHealth = p.activeKcal && p.activeKcal > 0 ? Math.round(p.activeKcal) : null;
  const fromSteps = p.steps && p.weightKg ? Math.round(p.steps * KCAL_PER_STEP_PER_KG * p.weightKg) : null;
  const active = fromHealth ?? fromSteps ?? 0;
  return { bmr: p.bmr, active, source: fromHealth ? 'salud' : fromSteps ? 'pasos' : null, total: Math.round(p.bmr * (1 + TEF) + active) };
}

/** % de grasa para el basal: media de las lecturas de los últimos 14 días (la bioimpedancia baila de un día a otro); con menos de 3, null. */
export function recentFatPct(rows: { day: string; fat_pct?: number | null }[], today: string): number | null {
  const from = shiftDay(today, -13);
  const v = rows.filter(r => r.day >= from && r.day <= today).map(r => Number(r.fat_pct)).filter(x => x >= 3 && x <= 60);
  if (v.length < 3) return null;
  return Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10;
}
