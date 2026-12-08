import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { Activity, ContextKind } from './activities.ts';
import { classifyDay, shiftDay, weekdayOf } from './week.ts';
import type { DayInfo, MenuPlan } from './menuPlan.ts';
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

/** Tipo de día y entreno temprano (CrossFit o CF equipo antes de las 09:00) para el menú. */
export function dayInfos(days: string[], acts: Activity[], contexts: Record<string, ContextKind>): DayInfo[] {
  return days.map(day => ({
    day,
    kind: classifyDay(day, acts, contexts[day]),
    earlyBox: acts.some(a => a.day === day && (a.kind === 'crossfit' || a.kind === 'cf_equipo') && !a.optional && !!a.start && a.start < '09:00'),
  }));
}

const fmtDur = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
};

/** Avisos que dependen del menú: el batch del domingo anterior a la semana y «descongelar» la víspera de cada tupper congelado. */
export function menuNotifications(plan: MenuPlan, recipeName: (id: string) => string): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  const b = plan.batch;
  if (b.items.length) {
    const bases = [...new Set(b.items.map(i => i.recipeId))].map(id => {
      const n = b.items.filter(i => i.recipeId === id).reduce((s, i) => s + i.tuppers, 0);
      return `${recipeName(id)} (${n} ${n === 1 ? 'tupper' : 'tuppers'})`;
    });
    out.push({
      kind: 'batch', fireAt: madridToUtc(shiftDay(plan.weekStart, -1), '10:00'),
      title: `Batch cooking · ~${fmtDur(b.minContigo + b.minSolo)} (${b.minContigo} contigo)`,
      body: bases.join(' + '), data: { url: '#/comida' },
    });
  }
  plan.days.forEach(d => {
    const frozen = d.meals.filter(m => m.origen === 'congelador' && m.recipeId);
    if (!frozen.length) return;
    const names = frozen.map(m => recipeName(m.recipeId!)).join(' y ');
    const one = frozen.length === 1;
    out.push({
      kind: 'descongelar', fireAt: madridToUtc(shiftDay(d.day, -1), '21:00'),
      title: one ? 'Pasa el tupper al frigorífico' : `Pasa ${frozen.length} tuppers al frigorífico`,
      body: `Mañana comes ${names}. ${one ? 'Sácalo' : 'Sácalos'} del congelador.`,
      data: { url: '#/comida' },
    });
  });
  return out;
}

/** Avisos que pertenecen al menú y no a los días: los reemplaza solo la generación de su semana. */
export const MENU_KINDS = ['batch', 'descongelar'] as const;

/** Ventana de los avisos del menú de una semana: del domingo anterior a las 00:00 al domingo de la semana a las 00:00. */
export function menuDeleteWindow(weekStart: string): { from: string; to: string } {
  return { from: madridToUtc(shiftDay(weekStart, -1), '00:00'), to: madridToUtc(shiftDay(weekStart, 6), '00:00') };
}
