import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

/** Una decimal con coma: 78,4 */
export const fmt1 = (v: number) => v.toFixed(1).replace('.', ',');
/** «▲ 0,6» / «▼ 1,0» */
export const arrow = (d: number) => `${d > 0 ? '▲' : '▼'} ${fmt1(Math.abs(d))}`;
/** «3 nov» */
export const shortDate = (day: string) => format(parseISO(day), 'd MMM', { locale: es });
export const madridToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
export const VIEW_LABEL = { front: 'Frontal', side: 'Lateral', back: 'Espalda' } as const;
