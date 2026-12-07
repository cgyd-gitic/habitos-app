import { loadEntreno, confirmWod, deleteWod, toVolume, startStrength, finishStrength, discardStrength } from './entrenoRepo';
import type { DbPort, Filter, Row } from './db';

function fakeDb(seed: Record<string, Row[]> = {}) {
  const calls = { rpc: [] as { fn: string; args: Row }[], remove: [] as { table: string; match: Row }[], select: [] as { table: string; filter?: Filter }[], upsert: [] as { table: string; row: Row; onConflict?: string }[] };
  const db: DbPort & { calls: typeof calls } = {
    calls,
    async select(table, filter) {
      calls.select.push({ table, filter });
      let rows = seed[table] ?? [];
      for (const [k, vals] of Object.entries(filter?.in ?? {})) rows = rows.filter(r => vals.includes(r[k]));
      for (const [k, v] of Object.entries(filter?.eq ?? {})) rows = rows.filter(r => r[k] === v);
      for (const [k, v] of Object.entries(filter?.gte ?? {})) rows = rows.filter(r => String(r[k]) >= String(v));
      for (const [k, v] of Object.entries(filter?.lte ?? {})) rows = rows.filter(r => String(r[k]) <= String(v));
      return rows;
    },
    async upsert(table, row, onConflict) { calls.upsert.push({ table, row, onConflict }); return { id: 'new-id', ...row }; },
    async insert() {},
    async remove(table, match) { calls.remove.push({ table, match }); },
    async rpc(fn, args) { calls.rpc.push({ fn, args }); return {}; },
  };
  return db;
}

const ex = (id: string, wod: string, block: number, ord: number, extra: Row = {}): Row => ({
  id, wod_id: wod, block_idx: block, block_type: 'fuerza', block_format: '5x5', ord, name: `E${id}`,
  pattern: 'sentadilla', groups: ['cuadriceps', 'gluteo'], sets: 5, reps: '5', load_text: '70%', ...extra,
});

const SEED: Record<string, Row[]> = {
  wod: [
    { id: 'p2', day: '2026-12-09', status: 'pendiente' },
    { id: 'p1', day: '2026-12-01', status: 'pendiente' },
    { id: 'c1', day: '2026-12-08', status: 'confirmado' },
    { id: 'c0', day: '2026-12-06', status: 'confirmado' },
    { id: 'old', day: '2026-12-05', status: 'confirmado' },
    { id: 'next', day: '2026-12-14', status: 'confirmado' },
  ],
  wod_exercise: [ex('b', 'c1', 1, 0), ex('a2', 'c1', 0, 1), ex('a1', 'c1', 0, 0), ex('z', 'p2', 0, 0)],
  set_log: [{ wod_exercise_id: 'a1', set_idx: 0, kg: 60, reps: 5 }, { wod_exercise_id: 'zz', set_idx: 0, kg: 1, reps: 1 }],
};

test('loadEntreno: semana ISO, pendientes ordenados, confirmados de domingo previo a domingo, ejercicios ordenados', async () => {
  const d = await loadEntreno('2026-12-10', fakeDb(SEED));
  expect(d.today).toBe('2026-12-10');
  expect(d.weekStart).toBe('2026-12-07');
  expect(d.pending.map(w => w.id)).toEqual(['p1', 'p2']);
  expect(d.confirmed.map(w => w.id)).toEqual(['c0', 'c1']);
  const c1 = d.confirmed[1];
  expect(c1.exercises.map(e => e.id)).toEqual(['a1', 'a2', 'b']);
  expect(c1.exercises[0]).toEqual({ id: 'a1', blockIdx: 0, blockType: 'fuerza', blockFormat: '5x5', ord: 0, name: 'Ea1', pattern: 'sentadilla', groups: ['cuadriceps', 'gluteo'], sets: 5, reps: '5', load: '70%' });
  expect(c1.sets).toEqual([{ exerciseId: 'a1', setIdx: 0, kg: 60, reps: 5 }]);
  expect(d.pending[1].exercises.map(e => e.id)).toEqual(['z']);
});

test('loadEntreno no lee todo el histórico: filtra confirmados por fecha en la consulta', async () => {
  const db = fakeDb(SEED);
  await loadEntreno('2026-12-10', db);
  const wodCalls = db.calls.select.filter(c => c.table === 'wod');
  expect(wodCalls.every(c => c.filter?.eq?.status)).toBe(true);
  expect(wodCalls.find(c => c.filter?.eq?.status === 'confirmado')?.filter).toMatchObject({ gte: { day: '2026-12-06' }, lte: { day: '2026-12-13' } });
});

test('loadEntreno en domingo usa el lunes anterior', async () => {
  const d = await loadEntreno('2026-12-13', fakeDb());
  expect(d.weekStart).toBe('2026-12-07');
});

test('confirmWod llama a confirm_wod con claves snake_case', async () => {
  const db = fakeDb();
  await confirmWod({
    wodId: 'w1', day: '2026-12-08',
    exercises: [{ blockIdx: 0, blockType: 'fuerza', blockFormat: '5x5', ord: 0, name: 'Sentadilla', pattern: 'sentadilla', groups: ['cuadriceps'], sets: 5, reps: '5', load: '70%' }],
    sets: [{ ex: 0, setIdx: 1, kg: 62.5, reps: 5 }],
  }, db);
  expect(db.calls.rpc).toEqual([{ fn: 'confirm_wod', args: {
    p_wod: 'w1', p_day: '2026-12-08',
    p_exercises: [{ block_idx: 0, block_type: 'fuerza', block_format: '5x5', ord: 0, name: 'Sentadilla', pattern: 'sentadilla', groups: ['cuadriceps'], sets: 5, reps: '5', load_text: '70%' }],
    p_sets: [{ ex: 0, set_idx: 1, kg: 62.5, reps: 5 }],
  } }]);
});

test('deleteWod borra el WOD por id', async () => {
  const db = fakeDb();
  await deleteWod('w9', db);
  expect(db.calls.remove).toEqual([{ table: 'wod', match: { id: 'w9' } }]);
});

test('toVolume traduce ejercicios con el día de su WOD', () => {
  const v = toVolume([{ id: 'w', day: '2026-12-08', status: 'confirmado', sets: [], exercises: [
    { id: 'e', blockIdx: 0, blockType: 'metcon', blockFormat: 'AMRAP', ord: 0, name: 'Thruster', pattern: 'empuje', groups: ['hombro', 'cuadriceps'], sets: 3, reps: null, load: null },
  ] }]);
  expect(v).toEqual([{ day: '2026-12-08', blockType: 'metcon', pattern: 'empuje', groups: ['hombro', 'cuadriceps'], sets: 3 }]);
});

const PLAN = { day: '2026-12-10', suave: null, cabecera: [], calentamiento: '', minutos: 48, ejercicios: [] };

test('loadEntreno trae sesiones de fuerza de 12 semanas con sus series, sueño, work_end y actividades', async () => {
  const db = fakeDb({
    strength_session: [
      { id: 's1', day: '2026-12-03', status: 'hecha', plan: PLAN },
      { id: 's2', day: '2026-12-08', status: 'en_curso', plan: PLAN },
      { id: 'old', day: '2026-09-01', status: 'hecha', plan: PLAN },
    ],
    set_log: [{ strength_session_id: 's1', exercise: 'hip_thrust', set_idx: 1, kg: 80, reps: 8 }, { strength_session_id: 's1', exercise: 'hip_thrust', set_idx: 0, kg: 80, reps: 8 }],
    health_daily: [{ day: '2026-12-10', sleep_min: 340 }, { day: '2026-12-09', sleep_min: null }],
    settings: [{ work_end: '19:00:00' }],
    week_template: [{ weekday: 4, activities: [{ id: 't', day: '', kind: 'fuerza', optional: false, details: {} }] }],
  });
  const d = await loadEntreno('2026-12-10', db);
  expect(db.calls.select.find(c => c.table === 'strength_session')?.filter).toMatchObject({ gte: { day: '2026-09-17' } });
  expect(d.strength.map(s => s.id)).toEqual(['s2', 's1']);
  expect(d.strength[1].sets).toEqual([{ exercise: 'hip_thrust', setIdx: 0, kg: 80, reps: 8 }, { exercise: 'hip_thrust', setIdx: 1, kg: 80, reps: 8 }]);
  expect(d.sleepByDay).toEqual({ '2026-12-10': 340 });
  expect(d.workEnd).toBe('19:00');
  expect(d.acts.some(a => a.kind === 'fuerza' && a.day === '2026-12-10')).toBe(true);
});

test('loadEntreno sin ajustes usa work_end 18:00', async () => {
  expect((await loadEntreno('2026-12-10', fakeDb())).workEnd).toBe('18:00');
});

test('startStrength, finishStrength y discardStrength', async () => {
  const db = fakeDb();
  expect(await startStrength('2026-12-10', PLAN, db)).toBe('new-id');
  expect(db.calls.upsert).toEqual([{ table: 'strength_session', row: { day: '2026-12-10', plan: PLAN, status: 'en_curso' }, onConflict: 'user_id,day' }]);
  await finishStrength('s1', PLAN, [{ exercise: 'hip_thrust', setIdx: 0, kg: 82.5, reps: 8 }], db);
  expect(db.calls.rpc).toEqual([{ fn: 'finish_strength_session', args: { p_session: 's1', p_plan: PLAN, p_sets: [{ exercise: 'hip_thrust', set_idx: 0, kg: 82.5, reps: 8 }] } }]);
  await discardStrength('s1', db);
  expect(db.calls.remove).toEqual([{ table: 'strength_session', match: { id: 's1' } }]);
});
