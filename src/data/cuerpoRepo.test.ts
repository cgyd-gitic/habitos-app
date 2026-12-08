import { loadCuerpo, saveMeasure, saveArmMode } from './cuerpoRepo';
import type { DbPort, Row } from './db';

function fakeDb(seed: Record<string, Row[]> = {}) {
  const calls = { upsert: [] as { table: string; row: Row; onConflict?: string }[], select: [] as { table: string; filter: unknown }[] };
  const db: DbPort & { calls: typeof calls } = {
    calls,
    async select(table, filter) { calls.select.push({ table, filter }); return seed[table] ?? []; },
    async upsert(table, row, onConflict) { calls.upsert.push({ table, row, onConflict }); return row; },
    async insert() {}, async remove() {}, async rpc() { return {}; },
  };
  return db;
}

test('saveMeasure manda la fila completa: las 8 zonas, null en las vacías', async () => {
  const db = fakeDb();
  await saveMeasure({ day: '2027-01-05', waist_cm: 84, arm_cm: 35, arm_mode: 'contraido' }, db);
  expect(db.calls.upsert).toEqual([{ table: 'body_measure', onConflict: 'user_id,day', row: {
    day: '2027-01-05', arm_mode: 'contraido',
    neck_cm: null, shoulders_cm: null, chest_cm: null, arm_cm: 35, waist_cm: 84, hip_cm: null, thigh_cm: null, calf_cm: null,
  } }]);
});

test('saveMeasure sin brazo no guarda modo de brazo', async () => {
  const db = fakeDb();
  await saveMeasure({ day: '2027-01-05', waist_cm: 84, arm_mode: 'contraido' }, db);
  expect(db.calls.upsert[0].row.arm_mode).toBeNull();
});

test('loadCuerpo: peso desde 120 días antes, medidas ordenadas y modo del brazo', async () => {
  const db = fakeDb({
    health_daily: [{ day: '2027-01-02', weight_kg: 80.1, fat_pct: 18, steps: 9000 }],
    body_measure: [{ day: '2027-01-22', waist_cm: 84 }, { day: '2027-01-01', waist_cm: '85.0' }],
    settings: [{ rules: { armMode: 'relajado' } }],
  });
  const c = await loadCuerpo('2027-02-01', db);
  expect(db.calls.select.find(s => s.table === 'health_daily')!.filter).toEqual({ gte: { day: '2026-10-04' } });
  expect(c.health).toEqual([{ day: '2027-01-02', weight_kg: 80.1, fat_pct: 18 }]);
  expect(c.measures.map(m => m.day)).toEqual(['2027-01-01', '2027-01-22']);
  expect(c.measures[0].waist_cm).toBe(85);
  expect(c.armMode).toBe('relajado');
  expect(c.profile).toBeNull();
});

test('loadCuerpo: sexo y altura de Ajustes para el maniquí', async () => {
  const db = fakeDb({ health_daily: [], body_measure: [], settings: [{ sex: 'f', height_cm: 166, rules: {} }] });
  expect((await loadCuerpo('2027-02-01', db)).profile).toEqual({ sex: 'f', heightCm: 166 });
});

test('saveArmMode conserva el resto de reglas', async () => {
  const db = fakeDb({ settings: [{ user_id: 'u', rules: { disabled: ['agua'] } }] });
  await saveArmMode('contraido', db);
  expect(db.calls.upsert[0]).toEqual({ table: 'settings', onConflict: undefined, row: { user_id: 'u', rules: { disabled: ['agua'], armMode: 'contraido' } } });
});
