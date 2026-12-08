import { ZONES, type ArmMode, type Measurement } from '@domain/bodyMeasure.ts';
import { shiftDay } from '@domain/week.ts';
import { supabaseDb, type DbPort, type Row } from './db';

export interface CuerpoData {
  health: { day: string; weight_kg?: number | null; fat_pct?: number | null }[];
  measures: Measurement[];
  armMode: ArmMode | null;
  /** Sexo y altura de Ajustes, para el maniquí; null si faltan. */
  profile?: { sex: 'm' | 'f'; heightCm: number } | null;
}

const HEALTH_DAYS = 120;
const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));

function toMeasurement(r: Row): Measurement {
  const m: Measurement = { day: String(r.day), arm_mode: (r.arm_mode as ArmMode | null) ?? null };
  ZONES.forEach(z => { m[z.col] = num(r[z.col]); });
  return m;
}

export async function loadCuerpo(today: string, db: DbPort = supabaseDb): Promise<CuerpoData> {
  const [health, measures, settings] = await Promise.all([
    db.select('health_daily', { gte: { day: shiftDay(today, -HEALTH_DAYS) } }),
    db.select('body_measure'),
    db.select('settings'),
  ]);
  const s = settings[0];
  const rules = (s?.rules ?? {}) as { armMode?: ArmMode };
  const sex = s?.sex === 'm' || s?.sex === 'f' ? s.sex : null;
  const heightCm = num(s?.height_cm);
  return {
    health: health.map(h => ({ day: String(h.day), weight_kg: num(h.weight_kg), fat_pct: num(h.fat_pct) })),
    measures: measures.map(toMeasurement).sort((a, b) => a.day.localeCompare(b.day)),
    armMode: rules.armMode ?? null,
    profile: sex && heightCm ? { sex, heightCm } : null,
  };
}

/** Reemplaza la medición del día entera: lo que no viene queda vacío. */
export async function saveMeasure(m: Measurement, db: DbPort = supabaseDb): Promise<void> {
  const row: Row = { day: m.day, arm_mode: typeof m.arm_cm === 'number' ? m.arm_mode ?? null : null };
  ZONES.forEach(z => { row[z.col] = typeof m[z.col] === 'number' ? m[z.col] : null; });
  await db.upsert('body_measure', row, 'user_id,day');
}

export async function saveArmMode(mode: ArmMode, db: DbPort = supabaseDb): Promise<void> {
  const [s] = await db.select('settings');
  if (!s) throw new Error('Completa primero tu perfil en Ajustes.');
  await db.upsert('settings', { ...s, rules: { ...((s.rules as Row) ?? {}), armMode: mode } });
}
