// Sesión de fuerza semanal: día, estado, jornada larga, reglas y volumen.
import type { Activity } from './activities.ts';
import type { VolumeExercise } from './volume.ts';
import type { Group, Pattern } from './wodParse.ts';
import type { Slot } from './strengthCatalog.ts';
import type { LoggedSet } from './strengthProgress.ts';
import { shiftDay, weekdayOf } from './week.ts';

export interface PlannedExercise {
  hueco: 1 | 2 | 3 | 4 | 5; slot: Slot; id: string; nombre: string; grupos: Group[]; patron: Pattern;
  series: number; reps: [number, number]; descanso: number; kg: number | null; lastre: boolean;
  opciones: string[]; motivos: string[]; manual: boolean;
}
export interface SessionPlan { day: string; suave: string | null; cabecera: string[]; calentamiento: string; minutos: number; ejercicios: PlannedExercise[] }
export type SessionStatus = 'provisional' | 'definitiva';

export function sessionDay(today: string, weekActs: Activity[]): string {
  const days = [...new Set(weekActs.filter(a => a.kind === 'fuerza').map(a => a.day))].sort();
  if (!days.length) return shiftDay(today, 4 - weekdayOf(today));
  return days.find(d => d >= today) ?? days[days.length - 1];
}

export function sessionStatus(day: string, today: string, weekActs: Activity[], confirmedWodDays: string[]): SessionStatus {
  if (confirmedWodDays.includes(day)) return 'definitiva';
  const box = weekActs.some(a => a.day === day && (a.kind === 'crossfit' || a.kind === 'cf_equipo'));
  return today >= day && !box ? 'definitiva' : 'provisional';
}

export const LONG_WORK_END = '18:30';

export function longDayReason(day: string, acts: Activity[], workEnd: string): string | null {
  const mine = acts.filter(a => a.day === day);
  if (mine.some(a => a.kind === 'cirugia')) return 'cirugía';
  if (mine.some(a => a.kind === 'congreso')) return 'congreso';
  const ends = mine.filter(a => a.kind === 'trabajo').map(a => (a.end ?? workEnd).slice(0, 5)).sort();
  const last = ends[ends.length - 1];
  return last && last > LONG_WORK_END ? `trabajo hasta las ${last}` : null;
}

export function sessionToVolume(day: string, plan: SessionPlan, sets: LoggedSet[]): VolumeExercise[] {
  return plan.ejercicios.flatMap(e => {
    const n = sets.filter(s => s.exercise === e.id).length;
    return n ? [{ day, blockType: 'fuerza' as const, pattern: e.patron, groups: e.grupos, sets: n }] : [];
  });
}
