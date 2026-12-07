import type { BlockType, Group, Pattern } from '@domain/wodParse.ts';
import type { VolumeExercise } from '@domain/volume.ts';
import { composeWeekActs, shiftDay, weekdayOf } from '@domain/week.ts';
import type { Activity } from '@domain/activities.ts';
import type { SessionPlan } from '@domain/strengthPlan.ts';
import type { LoggedSet } from '@domain/strengthProgress.ts';
import { supabaseDb, type DbPort, type Row } from './db';
import { loadTemplate, loadWeek } from './weekRepo';

export interface WodExerciseRow { id: string; blockIdx: number; blockType: BlockType; blockFormat: string; ord: number; name: string; pattern: Pattern; groups: Group[]; sets: number | null; reps: string | null; load: string | null }
export interface SetRow { exerciseId: string; setIdx: number; kg: number | null; reps: number | null }
export interface WodView { id: string; day: string; status: 'pendiente' | 'confirmado'; exercises: WodExerciseRow[]; sets: SetRow[] }
export interface StrengthSessionView { id: string; day: string; status: 'en_curso' | 'hecha'; plan: SessionPlan; sets: LoggedSet[] }
export interface EntrenoData {
  today: string; weekStart: string; pending: WodView[]; confirmed: WodView[];
  /** Sesiones de fuerza de las últimas 12 semanas, de la más reciente a la más antigua. */
  strength: StrengthSessionView[]; acts: Activity[]; sleepByDay: Record<string, number>; workEnd: string;
}
export const STRENGTH_HISTORY_DAYS = 84;
export interface ConfirmInput { wodId: string; day: string; exercises: Omit<WodExerciseRow, 'id'>[]; sets: { ex: number; setIdx: number; kg: number | null; reps: number | null }[] }

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

const exFromRow = (r: Row): WodExerciseRow => ({
  id: String(r.id), blockIdx: Number(r.block_idx), blockType: r.block_type as BlockType, blockFormat: String(r.block_format ?? ''),
  ord: Number(r.ord), name: String(r.name), pattern: r.pattern as Pattern, groups: (r.groups as Group[]) ?? [],
  sets: num(r.sets), reps: str(r.reps), load: str(r.load_text),
});

/** Pendientes (todos) y confirmados de la semana ISO de `today`, más el domingo previo para las últimas 48 h. */
export async function loadEntreno(today: string, db: DbPort = supabaseDb): Promise<EntrenoData> {
  const weekStart = shiftDay(today, 1 - weekdayOf(today));
  const from = shiftDay(weekStart, -1), to = shiftDay(weekStart, 6);
  const [pend, conf, sessions, health, settings, week, template] = await Promise.all([
    db.select('wod', { eq: { status: 'pendiente' } }),
    db.select('wod', { eq: { status: 'confirmado' }, gte: { day: from }, lte: { day: to } }),
    db.select('strength_session', { gte: { day: shiftDay(today, -STRENGTH_HISTORY_DAYS) } }),
    db.select('health_daily', { gte: { day: from }, lte: { day: to } }),
    db.select('settings'),
    loadWeek(weekStart, db), loadTemplate(db),
  ]);
  const sessionIds = sessions.map(r => String(r.id));
  const strengthSets = sessionIds.length ? await db.select('set_log', { in: { strength_session_id: sessionIds } }) : [];
  const strength: StrengthSessionView[] = sessions.map(r => ({
    id: String(r.id), day: String(r.day), status: r.status as StrengthSessionView['status'], plan: r.plan as SessionPlan,
    sets: strengthSets.filter(x => x.strength_session_id === r.id)
      .map(x => ({ exercise: String(x.exercise), setIdx: Number(x.set_idx), kg: num(x.kg), reps: num(x.reps) }))
      .sort((a, b) => a.exercise.localeCompare(b.exercise) || a.setIdx - b.setIdx),
  })).sort((a, b) => b.day.localeCompare(a.day));
  const sleepByDay = Object.fromEntries(health.filter(h => h.sleep_min != null).map(h => [String(h.day), Number(h.sleep_min)]));
  const workEnd = typeof settings[0]?.work_end === 'string' ? String(settings[0].work_end).slice(0, 5) : '18:00';
  const acts = composeWeekActs(weekStart, week.plan ? week.activities : null, template, week.blocks, week.contexts);
  const keep = [...pend, ...conf];
  const ids = keep.map(w => String(w.id));
  const exRows = ids.length ? await db.select('wod_exercise', { in: { wod_id: ids } }) : [];
  const exIds = exRows.map(r => String(r.id));
  const setRows = exIds.length ? await db.select('set_log', { in: { wod_exercise_id: exIds } }) : [];

  const views: WodView[] = keep.map(w => {
    const exercises = exRows.filter(r => r.wod_id === w.id).map(exFromRow)
      .sort((a, b) => a.blockIdx - b.blockIdx || a.ord - b.ord);
    const mine = new Set(exercises.map(e => e.id));
    const sets = setRows.filter(s => mine.has(String(s.wod_exercise_id)))
      .map(s => ({ exerciseId: String(s.wod_exercise_id), setIdx: Number(s.set_idx), kg: num(s.kg), reps: num(s.reps) }))
      .sort((a, b) => a.exerciseId.localeCompare(b.exerciseId) || a.setIdx - b.setIdx);
    return { id: String(w.id), day: String(w.day), status: w.status as WodView['status'], exercises, sets };
  }).sort((a, b) => a.day.localeCompare(b.day));

  return { today, weekStart, pending: views.filter(v => v.status === 'pendiente'), confirmed: views.filter(v => v.status === 'confirmado'), strength, acts, sleepByDay, workEnd };
}

export async function confirmWod(input: ConfirmInput, db: DbPort = supabaseDb): Promise<void> {
  await db.rpc('confirm_wod', {
    p_wod: input.wodId, p_day: input.day,
    p_exercises: input.exercises.map(e => ({
      block_idx: e.blockIdx, block_type: e.blockType, block_format: e.blockFormat, ord: e.ord, name: e.name,
      pattern: e.pattern, groups: e.groups, sets: e.sets, reps: e.reps, load_text: e.load,
    })),
    p_sets: input.sets.map(s => ({ ex: s.ex, set_idx: s.setIdx, kg: s.kg, reps: s.reps })),
  });
}

export async function deleteWod(id: string, db: DbPort = supabaseDb): Promise<void> {
  await db.remove('wod', { id });
}

export function toVolume(wods: WodView[]): VolumeExercise[] {
  return wods.flatMap(w => w.exercises.map(e => ({ day: w.day, blockType: e.blockType, pattern: e.pattern, groups: e.groups, sets: e.sets })));
}

/** Congela la sesión de hoy (una por día; si ya había una en curso ese día, la reemplaza). */
export async function startStrength(day: string, plan: SessionPlan, db: DbPort = supabaseDb): Promise<string> {
  const row = await db.upsert('strength_session', { day, plan, status: 'en_curso' }, 'user_id,day');
  return String(row.id);
}

export async function finishStrength(id: string, plan: SessionPlan, sets: LoggedSet[], db: DbPort = supabaseDb): Promise<void> {
  await db.rpc('finish_strength_session', {
    p_session: id, p_plan: plan, p_sets: sets.map(s => ({ exercise: s.exercise, set_idx: s.setIdx, kg: s.kg, reps: s.reps })),
  });
}

export async function discardStrength(id: string, db: DbPort = supabaseDb): Promise<void> {
  await db.remove('strength_session', { id });
}
