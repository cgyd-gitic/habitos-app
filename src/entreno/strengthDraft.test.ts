import { clearDraft, loadDraft, saveDraft, type StrengthDraft } from './strengthDraft';

const plan = { day: '2026-12-10', suave: null, cabecera: [], calentamiento: '', minutos: 48, ejercicios: [] };
const d: StrengthDraft = { sessionId: 's1', plan, sets: [{ exercise: 'hip_thrust', setIdx: 0, kg: 82.5, reps: 8, done: true }] };

beforeEach(() => localStorage.clear());

test('guarda y recupera el borrador de la misma sesión', () => {
  saveDraft(d);
  expect(loadDraft('s1')).toEqual(d);
});
test('un borrador de otra sesión se ignora y se borra', () => {
  saveDraft(d);
  expect(loadDraft('s2')).toBeNull();
  expect(loadDraft('s1')).toBeNull();
});
test('clearDraft y datos corruptos', () => {
  saveDraft(d); clearDraft();
  expect(loadDraft('s1')).toBeNull();
  localStorage.setItem('habitos.fuerza.borrador', '{roto');
  expect(loadDraft('s1')).toBeNull();
});
