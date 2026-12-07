import { formatInTimeZone } from 'date-fns-tz';
import { planWeek, deleteWindow, measureDueOn } from './planWeek.ts';
import type { NotifSettings } from './notifications.ts';

const S: NotifSettings = { wake: '06:15', disconnect: '22:00', workStart: '08:30', workEnd: '18:00', disabled: [] };
const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
const base = { days, acts: [], contexts: {}, weightKg: 78, settings: S, persons: [], contacts: [], meTime: [], supplements: [] };
const personDays = (n: ReturnType<typeof planWeek>) => n.filter(x => x.kind === 'persona').map(x => formatInTimeZone(x.fireAt, 'Europe/Madrid', 'yyyy-MM-dd'));

test('una persona se recuerda el día en que le toca, no el lunes', () => {
  const n = planWeek({ ...base, persons: [{ id: 'p1', name: 'Mamá', every_days: 7 }], contacts: [{ person_id: 'p1', at: '2026-12-03T18:00:00Z' }] });
  expect(personDays(n)).toEqual(['2026-12-10', '2026-12-13']);
});

test('como mucho un recordatorio cada 3 días por persona', () => {
  const n = planWeek({ ...base, persons: [{ id: 'p1', name: 'Luis', every_days: 2 }] });
  expect(personDays(n)).toEqual(['2026-12-07', '2026-12-10', '2026-12-13']);
});

test('sin contacto previo se recuerda el primer día', () => {
  const n = planWeek({ ...base, persons: [{ id: 'p1', name: 'Ana', every_days: 30 }] });
  expect(personDays(n)[0]).toBe('2026-12-07');
});

test('ventana de borrado en hora local: verano empieza a las 00:00 de Madrid (22:00 UTC)', () => {
  expect(deleteWindow(['2026-06-01', '2026-06-07'])).toEqual({ from: '2026-05-31T22:00:00.000Z', to: '2026-06-08T01:00:00.000Z' });
  expect(deleteWindow(['2026-12-07', '2026-12-13'])).toEqual({ from: '2026-12-06T23:00:00.000Z', to: '2026-12-14T02:00:00.000Z' });
});

const act = (day: string, kind: import('./activities.ts').ActivityKind, optional = false) => ({ id: `${day}-${kind}`, day, kind, optional, details: {} });
const wodDays = (n: ReturnType<typeof planWeek>) => n.filter(x => x.kind === 'subir_wod').map(x => formatInTimeZone(x.fireAt, 'Europe/Madrid', 'yyyy-MM-dd'));

test('«Sube el WOD» a las 9:15 del mismo día de CrossFit o CF equipo, para el WOD de esa mañana', () => {
  const n = planWeek({ ...base, acts: [act('2026-12-07', 'crossfit'), act('2026-12-08', 'cf_equipo'), act('2026-12-09', 'piscina'), act('2026-12-10', 'fuerza'), act('2026-12-11', 'crossfit', true)] });
  expect(wodDays(n)).toEqual(['2026-12-07', '2026-12-08']);
  const w = n.find(x => x.kind === 'subir_wod')!;
  expect(formatInTimeZone(w.fireAt, 'Europe/Madrid', 'HH:mm')).toBe('09:15');
  expect(w.title).toBe('Sube el WOD de hoy');
  expect(w.body).toBe('Comparte la captura del WOD de hoy con el atajo «Hábitos · WOD».');
});

test('measureDueOn: el sábado, sin medidas o pasado el intervalo', () => {
  expect(measureDueOn('2026-12-12', null)).toBe(true);
  expect(measureDueOn('2026-12-12', '2026-11-21')).toBe(true);
  expect(measureDueOn('2026-12-12', '2026-11-28')).toBe(false);
  expect(measureDueOn('2026-12-11', null)).toBe(false);
  expect(measureDueOn('2026-12-12', '2026-11-28', 2)).toBe(true);
});

test('«Medidas y fotos» el sábado a las 09:00 cuando toca', () => {
  const n = planWeek({ ...base, lastMeasureDay: null }).filter(x => x.kind === 'medidas');
  expect(n).toHaveLength(1);
  expect(formatInTimeZone(n[0].fireAt, 'Europe/Madrid', 'yyyy-MM-dd HH:mm')).toBe('2026-12-12 09:00');
  expect(n[0].title).toBe('Medidas y fotos');
  expect(n[0].body).toBe('Toca medir con la cinta y hacer las fotos de progreso.');
});

test('«Medidas y fotos» no sale si se midió hace poco o está desactivado', () => {
  expect(planWeek({ ...base, lastMeasureDay: '2026-12-01', measureEveryWeeks: 3 }).some(x => x.kind === 'medidas')).toBe(false);
  expect(planWeek({ ...base, lastMeasureDay: null, settings: { ...S, disabled: ['medidas'] } }).some(x => x.kind === 'medidas')).toBe(false);
});
