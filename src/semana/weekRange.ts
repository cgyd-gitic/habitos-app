import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { shiftDay } from '@domain/week.ts';

/** «7–13 dic», o «30 nov–6 dic» cuando la semana cruza de mes. */
export function weekRange(weekStart: string): string {
  const a = parseISO(weekStart), b = parseISO(shiftDay(weekStart, 6));
  const sameMonth = a.getMonth() === b.getMonth();
  return `${format(a, sameMonth ? 'd' : 'd MMM', { locale: es })}–${format(b, 'd MMM', { locale: es })}`;
}
