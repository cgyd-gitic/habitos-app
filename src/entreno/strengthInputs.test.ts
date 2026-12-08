import type { EntrenoData, StrengthSessionView, WodView } from '../data/entrenoRepo';
import type { SessionPlan } from '@domain/strengthPlan.ts';
import { strengthInputs, weekStrength, weekVolumeWithStrength } from './strengthInputs';

const plan: SessionPlan = { day: '2026-12-08', suave: null, cabecera: [], calentamiento: '', minutos: 48, ejercicios: [{
  hueco: 1, slot: 'principal_gluteo', id: 'hip_thrust', nombre: 'Hip thrust con barra', grupos: ['gluteo', 'isquios'], patron: 'bisagra', series: 4, reps: [6, 8],
  descanso: 150, kg: 80, lastre: false, opciones: ['hip_thrust'], motivos: ['x'], manual: false,
}] };
const sets = [0, 1, 2].map(i => ({ exercise: 'hip_thrust', setIdx: i, kg: 80, reps: 8 }));
const S = (id: string, day: string, status: StrengthSessionView['status']): StrengthSessionView => ({ id, day, status, plan: { ...plan, day }, sets });
const wod = (id: string, day: string): WodView => ({ id, day, status: 'confirmado', sets: [], exercises: [
  { id: `${id}e`, blockIdx: 0, blockType: 'fuerza', blockFormat: '', ord: 0, name: 'Back Squat', pattern: 'sentadilla', groups: ['cuadriceps'], sets: 3, reps: null, load: null },
] });
const data = (x: Partial<EntrenoData> = {}): EntrenoData => ({
  today: '2026-12-10', weekStart: '2026-12-07', pending: [], confirmed: [wod('a', '2026-12-06'), wod('b', '2026-12-08'), wod('c', '2026-12-09')],
  strength: [], acts: [{ id: 'w', day: '2026-12-10', kind: 'cirugia', optional: false, details: {} }], sleepByDay: { '2026-12-10': 340 }, workEnd: '18:00', ...x,
});

test('weekStrength: solo la de la semana de hoy', () => {
  expect(weekStrength(data({ strength: [S('old', '2026-12-03', 'hecha')] }))).toBeNull();
  expect(weekStrength(data({ strength: [S('cur', '2026-12-08', 'en_curso'), S('old', '2026-12-03', 'hecha')] }))?.id).toBe('cur');
});

test('weekVolumeWithStrength suma la sesión hecha de la semana', () => {
  const v = weekVolumeWithStrength(data({ strength: [S('h', '2026-12-08', 'hecha'), S('old', '2026-12-03', 'hecha')] }));
  expect(v.filter(e => e.groups.includes('gluteo'))).toEqual([{ day: '2026-12-08', blockType: 'fuerza', pattern: 'bisagra', groups: ['gluteo', 'isquios'], sets: 3 }]);
  expect(v.some(e => e.day === '2026-12-06')).toBe(false);
});

test('strengthInputs: 48 h, historial solo hechas, sueño y jornada larga', () => {
  const i = strengthInputs('2026-12-10', data({ strength: [S('cur', '2026-12-09', 'en_curso'), S('old', '2026-12-03', 'hecha')] }));
  expect(i.day).toBe('2026-12-10');
  expect([...new Set(i.last48.map(e => e.day))]).toEqual(['2026-12-09']);
  expect(i.history.map(h => h.day)).toEqual(['2026-12-03']);
  expect(i.sleepMin).toBe(340);
  expect(i.longDay).toBe('cirugía');
  expect(i.weekVolume.every(e => e.day >= '2026-12-07' && e.day <= '2026-12-13')).toBe(true);
});

test('strengthInputs: en un congreso toma su equipamiento; fuera de congreso, el del box', () => {
  const acts = [{ id: 'c', day: '2026-12-10', kind: 'congreso' as const, optional: false, blockId: 'b', details: { equipment: 'mancuernas', travel: true } }];
  expect(strengthInputs('2026-12-10', data({ acts })).equipment).toBe('mancuernas');
  expect(strengthInputs('2026-12-10', data()).equipment).toBeNull();
});
