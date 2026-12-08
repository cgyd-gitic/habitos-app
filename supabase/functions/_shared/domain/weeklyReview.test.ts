import { weeklyReview } from './weeklyReview.ts';
import type { Activity } from './activities.ts';

const a = (day: string, kind: Activity['kind'], optional = false): Activity => ({ id: `${day}-${kind}`, day, kind, start: '07:00', end: '08:00', optional, details: {} });
const WS = '2026-12-07';
const acts = [a('2026-12-07', 'crossfit'), a('2026-12-08', 'crossfit'), a('2026-12-09', 'crossfit'), a('2026-12-10', 'fuerza'), a('2026-12-11', 'gimnasticos', true), a('2026-12-07', 'trabajo')];
const base = {
  weekStart: WS, acts, wake: '06:15', disconnect: '22:00',
  healthDays: [{ day: '2026-12-07', sleep_min: 420 }, { day: '2026-12-08', sleep_min: 400 }, { day: '2026-12-01', sleep_min: 300 }],
  workouts: [
    { start_at: '2026-12-07T06:00:00Z', end_at: '2026-12-07T07:00:00Z', type: 'HIIT' },
    { start_at: '2026-12-08T06:00:00Z', end_at: '2026-12-08T06:10:00Z', type: 'Walk' },
    { start_at: '2026-12-10T18:00:00Z', end_at: '2026-12-10T18:50:00Z', type: 'Strength' },
  ],
  contacts: [{ person_id: 'p1', at: '2026-12-08T18:00:00Z' }, { person_id: 'p1', at: '2026-12-10T18:00:00Z' }, { person_id: 'p2', at: '2026-12-01T18:00:00Z' }],
  meTime: [{ day: '2026-12-09' }, { day: '2026-12-12' }],
  supplements: [{ id: 's1', name: 'Creatina', dose: '5 g', moment: 'post_entreno' as const, active: true }],
  supplementLogs: [{ supplement_id: 's1', day: '2026-12-07' }, { supplement_id: 's1', day: '2026-12-08' }],
  weight: null,
};

test('repaso: sueño medio de la semana, entrenos hechos (≥20 min) frente a planificados, personas, tiempo para ti y suplementos', () => {
  expect(weeklyReview(base)).toEqual({
    sleepAvgMin: 410, sleepNights: 2,
    trainingsDone: 2, trainingsPlanned: 4,
    personsContacted: 1, meTimeCount: 2,
    supplementsTaken: 2, supplementsExpected: 7,
    weight: null,
  });
});

test('sin datos de Salud no inventa ceros', () => {
  const r = weeklyReview({ ...base, healthDays: [], workouts: [] });
  expect(r.sleepAvgMin).toBeNull();
  expect(r.trainingsDone).toBeNull();
});

test('los WOD confirmados y la fuerza hecha cuentan como entreno aunque Salud no tenga nada', () => {
  const r = weeklyReview({ ...base, healthDays: [], workouts: [], wodDays: ['2026-12-07', '2026-12-08'], strengthDays: ['2026-12-10'] });
  expect(r.trainingsDone).toBe(3);
});

test('no cuenta dos veces el mismo entreno: WOD y entreno de Salud el mismo día son uno; fuerza y CrossFit el mismo día, dos', () => {
  const r = weeklyReview({ ...base, wodDays: ['2026-12-07', '2026-12-10'], strengthDays: ['2026-12-10'] });
  // lunes: HIIT de Salud + WOD → 1 · martes: 10 min no cuenta → 0 · jueves: fuerza de Salud, o WOD + fuerza hecha → 2
  expect(r.trainingsDone).toBe(3);
});

test('semana en curso: solo cuenta hasta hoy (planificados, hechos y sueño)', () => {
  const r = weeklyReview({ ...base, until: '2026-12-08', wodDays: ['2026-12-07', '2026-12-09'] });
  expect(r.trainingsPlanned).toBe(2);
  expect(r.trainingsDone).toBe(1);
  expect(r.sleepNights).toBe(2);
});
