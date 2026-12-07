import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { Activity, ContextKind } from './activities.ts';
import { shiftDay, weekdayOf } from './week.ts';
import { madridToUtc, planDay, type NotifSettings, type PlannedNotification } from './notifications.ts';
import { personsDue } from './today.ts';

export const PERSON_GAP_DAYS = 3;

export interface WeekInputs {
  days: string[]; acts: Activity[]; contexts: Record<string, ContextKind>; weightKg: number; settings: NotifSettings;
  persons: { id: string; name: string; every_days: number }[];
  contacts: { person_id: string; at: string }[];
  meTime: { day: string; start: string; label: string }[];
  supplements: import('./supplements.ts').Supplement[];
  /** Día de la última medida con cinta (null si nunca). */
  lastMeasureDay?: string | null;
  /** Cada cuántas semanas toca medir: 2, 3 o 4. */
  measureEveryWeeks?: number;
}

export const DEFAULT_MEASURE_WEEKS = 3;

/** «Medidas y fotos»: los sábados, si nunca se midió o ya pasó el intervalo. */
export function measureDueOn(day: string, lastMeasureDay: string | null | undefined, everyWeeks = DEFAULT_MEASURE_WEEKS): boolean {
  if (weekdayOf(day) !== 6) return false;
  return !lastMeasureDay || differenceInCalendarDays(parseISO(day), parseISO(lastMeasureDay)) >= everyWeeks * 7;
}

/** Avisos de varios días. Las personas se evalúan día a día y se espacian al menos 3 días. */
export function planWeek(i: WeekInputs): PlannedNotification[] {
  const lastReminded = new Map<string, string>();
  return i.days.flatMap(day => {
    // El WOD solo existe si hay clase del box (CrossFit o CF equipo); es por la mañana, así que se avisa ese mismo día.
    const boxToday = i.acts.some(a => a.day === day && (a.kind === 'crossfit' || a.kind === 'cf_equipo') && !a.optional);
    const due = personsDue(i.persons, i.contacts, day).filter(p => {
      const last = lastReminded.get(p.id);
      return !last || differenceInCalendarDays(parseISO(day), parseISO(last)) >= PERSON_GAP_DAYS;
    });
    const out = planDay(day, i.acts, i.contexts[day], i.weightKg, i.settings, {
      personsDue: due,
      meTime: i.meTime.filter(m => m.day === day).map(m => ({ start: m.start, label: m.label })),
      boxToday,
      supplements: i.supplements,
      measureDue: measureDueOn(day, i.lastMeasureDay, i.measureEveryWeeks ?? DEFAULT_MEASURE_WEEKS),
    });
    out.filter(n => n.kind === 'persona').forEach(n => lastReminded.set(String(n.data?.personId), day));
    return out;
  });
}

/** Rango de avisos pendientes que se reemplazan: desde las 00:00 del primer día hasta las 03:00 del día siguiente al último, en hora de Madrid. */
export function deleteWindow(days: string[]): { from: string; to: string } {
  const sorted = [...days].sort();
  return { from: madridToUtc(sorted[0], '00:00'), to: madridToUtc(shiftDay(sorted[sorted.length - 1], 1), '03:00') };
}
