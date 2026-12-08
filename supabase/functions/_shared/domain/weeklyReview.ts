import { formatInTimeZone } from 'date-fns-tz';
import type { Activity } from './activities.ts';
import { isTraining } from './activities.ts';
import { shiftDay } from './week.ts';
import { supplementsForDay, type Supplement } from './supplements.ts';
import type { WeightTrend } from './weightTrend.ts';

const TZ = 'Europe/Madrid';
const MIN_WORKOUT_MIN = 20;

export interface WeeklyReview {
  sleepAvgMin: number | null; sleepNights: number;
  trainingsDone: number | null; trainingsPlanned: number;
  personsContacted: number; meTimeCount: number;
  supplementsTaken: number; supplementsExpected: number;
  weight: WeightTrend | null;
}

/**
 * Resumen de la semana; con `until`, solo hasta ese día (semana en curso). Sin datos no se inventan ceros.
 * Entrenos hechos: por día, lo que diga más entre Salud (≥20 min) y lo registrado en la app (WOD confirmado + fuerza hecha).
 */
export function weeklyReview(i: {
  weekStart: string; acts: Activity[]; wake: string; disconnect: string; until?: string;
  wodDays?: string[]; strengthDays?: string[];
  healthDays: { day: string; sleep_min?: number | null }[];
  workouts: { start_at: string; end_at: string; type: string }[];
  contacts: { person_id: string; at: string }[];
  meTime: { day: string }[];
  supplements: Supplement[]; supplementLogs: { supplement_id: string; day: string }[];
  weight: WeightTrend | null;
}): WeeklyReview {
  const days = Array.from({ length: 7 }, (_, k) => shiftDay(i.weekStart, k)).filter(d => !i.until || d <= i.until);
  const inWeek = (d: string) => days.length > 0 && d >= days[0] && d <= days[days.length - 1];
  const localDay = (iso: string) => formatInTimeZone(iso, TZ, 'yyyy-MM-dd');

  const sleeps = i.healthDays.filter(h => inWeek(h.day) && typeof h.sleep_min === 'number' && h.sleep_min > 0).map(h => h.sleep_min!);
  const weekWorkouts = i.workouts.filter(w => inWeek(localDay(w.start_at)));
  const longWorkouts = weekWorkouts.filter(w => (Date.parse(w.end_at) - Date.parse(w.start_at)) / 60000 >= MIN_WORKOUT_MIN);
  const wod = new Set((i.wodDays ?? []).filter(inWeek)), fuerza = new Set((i.strengthDays ?? []).filter(inWeek));
  const hasData = weekWorkouts.length > 0 || i.healthDays.some(h => inWeek(h.day)) || wod.size > 0 || fuerza.size > 0;
  const done = days.reduce((t, d) => t + Math.max(
    longWorkouts.filter(w => localDay(w.start_at) === d).length,
    (wod.has(d) ? 1 : 0) + (fuerza.has(d) ? 1 : 0),
  ), 0);
  const expected = days.flatMap(d => supplementsForDay(i.supplements, i.acts.filter(a => a.day === d), i.wake, i.disconnect, [], d).map(s => `${s.id}|${d}`));
  const takenSet = new Set(i.supplementLogs.map(l => `${l.supplement_id}|${l.day}`));

  return {
    sleepAvgMin: sleeps.length ? Math.round(sleeps.reduce((s, x) => s + x, 0) / sleeps.length) : null,
    sleepNights: sleeps.length,
    trainingsDone: hasData ? done : null,
    trainingsPlanned: i.acts.filter(a => inWeek(a.day) && isTraining(a.kind) && !a.optional).length,
    personsContacted: new Set(i.contacts.filter(c => inWeek(localDay(c.at))).map(c => c.person_id)).size,
    meTimeCount: i.meTime.filter(m => inWeek(m.day)).length,
    supplementsTaken: expected.filter(k => takenSet.has(k)).length,
    supplementsExpected: expected.length,
    weight: i.weight,
  };
}
