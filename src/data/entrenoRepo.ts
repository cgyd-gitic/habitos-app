import type { BlockType, Group, Pattern } from '@domain/wodParse.ts';
import type { VolumeExercise } from '@domain/volume.ts';
import { shiftDay, weekdayOf } from '@domain/week.ts';
import { supabaseDb, type DbPort, type Row } from './db';

export interface WodExerciseRow { id: string; blockIdx: number; blockType: BlockType; blockFormat: string; ord: number; name: string; pattern: Pattern; groups: Group[]; sets: number | null; reps: string | null; load: string | null }
export interface SetRow { exerciseId: string; setIdx: number; kg: number | null; reps: number | null }
export interface WodView { id: string; day: string; status: 'pendiente' | 'confirmado'; exercises: WodExerciseRow[]; sets: SetRow[] }
export interface EntrenoData { today: string; weekStart: string; pending: WodView[]; confirmed: WodView[] }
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
  const [pend, conf] = await Promise.all([
    db.select('wod', { eq: { status: 'pendiente' } }),
    db.select('wod', { eq: { status: 'confirmado' }, gte: { day: from }, lte: { day: to } }),
  ]);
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

  return { today, weekStart, pending: views.filter(v => v.status === 'pendiente'), confirmed: views.filter(v => v.status === 'confirmado') };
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
