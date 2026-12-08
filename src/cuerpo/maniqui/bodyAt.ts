/** Qué cuerpo representar en cada fecha: medidas vigentes y peso medio. */
import { ZONES, type Measurement, type ZoneKey } from '@domain/bodyMeasure.ts';
import { weightTrend } from '@domain/weightTrend.ts';

export interface BodyAt { measures: Partial<Record<ZoneKey, number>>; weightKg: number | null }

/** Último valor de cada zona en o antes de `day` (las medidas llegan ordenadas por fecha). */
export function bodyAt(measures: Measurement[], health: { day: string; weight_kg?: number | null }[], day: string): BodyAt {
  const out: Partial<Record<ZoneKey, number>> = {};
  for (const m of measures) {
    if (m.day > day) break;
    for (const z of ZONES) {
      const v = m[z.col];
      if (typeof v === 'number') out[z.key] = v;
    }
  }
  return { measures: out, weightKg: weightTrend(health, day)?.avgKg ?? null };
}

/** Días con medidas hasta hoy, del más reciente al más antiguo. */
export function measureDays(measures: Measurement[], today: string): string[] {
  return measures.filter(m => m.day <= today && ZONES.some(z => typeof m[z.col] === 'number')).map(m => m.day).reverse();
}

export interface ZoneChange { key: ZoneKey; label: string; delta: number }

export function zoneChanges(before: Partial<Record<ZoneKey, number>>, after: Partial<Record<ZoneKey, number>>): ZoneChange[] {
  return ZONES.filter(z => before[z.key] !== undefined && after[z.key] !== undefined)
    .map(z => ({ key: z.key, label: z.label, delta: Math.round(((after[z.key] as number) - (before[z.key] as number)) * 10) / 10 }));
}
