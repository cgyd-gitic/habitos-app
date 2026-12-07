import { saveWeek, loadWeek, saveSpecialDays, type DbPort } from './weekRepo';
import type { Activity } from '@domain/activities.ts';

function fakeDb(seed: Record<string, Record<string, unknown>[]> = {}) {
  const calls = { upsert: [] as { table: string; row: Record<string, unknown> }[], insert: [] as { table: string; rows: Record<string, unknown>[] }[], delete: [] as { table: string; match: Record<string, unknown> }[], rpc: [] as { fn: string; args: Record<string, unknown> }[] };
  const db: DbPort & { calls: typeof calls } = {
    calls,
    async upsert(table, row) { calls.upsert.push({ table, row }); return { id: 'plan-1', ...row }; },
    async insert(table, rows) { calls.insert.push({ table, rows }); },
    async remove(table, match) { calls.delete.push({ table, match }); },
    async select(table) { return seed[table] ?? []; },
    async rpc(fn, args) { calls.rpc.push({ fn, args }); return { id: 'plan-1', week_start: args.p_week_start, version: 3 }; },
  };
  return db;
}

const ACT: Activity = { id: 'x', day: '2026-12-08', kind: 'crossfit', start: '07:00', end: '08:00', optional: false, details: {} };

test('saveWeek guarda todo en UNA llamada atómica (save_week) con las filas mapeadas', async () => {
  const db = fakeDb();
  const plan = await saveWeek('2026-12-07', [ACT], { '2026-12-08': 'festivo' }, db);
  expect(db.calls.rpc).toHaveLength(1);
  expect(db.calls.rpc[0].fn).toBe('save_week');
  expect(db.calls.rpc[0].args).toEqual({
    p_week_start: '2026-12-07',
    p_activities: [{ day: '2026-12-08', kind: 'crossfit', start_time: '07:00', end_time: '08:00', optional: false, block_id: null, details: {} }],
    p_contexts: [{ day: '2026-12-08', kind: 'festivo' }],
  });
  expect(db.calls.upsert).toEqual([]);
  expect(db.calls.delete).toEqual([]);
  expect(db.calls.insert).toEqual([]);
  expect(plan.version).toBe(3);
});

test('saveWeek no manda contextos de fuera de la semana', async () => {
  const db = fakeDb();
  await saveWeek('2026-12-07', [], { '2026-12-08': 'festivo', '2026-12-20': 'vacaciones' }, db);
  expect(db.calls.rpc[0].args.p_contexts).toEqual([{ day: '2026-12-08', kind: 'festivo' }]);
});

test('loadWeek separa cabeceras de bloque que vienen de semanas anteriores', async () => {
  const db = fakeDb({
    week_plan: [{ id: 'plan-1', week_start: '2026-12-14', version: 1 }],
    activity: [
      { id: 'a1', week_plan_id: 'plan-1', day: '2026-12-15', kind: 'trabajo', start_time: null, end_time: null, optional: false, block_id: null, details: {} },
      { id: 'b1', week_plan_id: 'plan-0', day: '2026-12-09', kind: 'cirugia', start_time: null, end_time: null, optional: false, block_id: 'b1', details: { followUpDays: 6 } },
    ],
    day_context: [],
  });
  const w = await loadWeek('2026-12-14', db);
  expect(w.activities.map(a => a.id)).toEqual(['a1']);
  expect(w.blocks.map(a => a.id)).toEqual(['b1']);
});

test('loadWeek conserva los días de un congreso propio que caen en la semana siguiente', async () => {
  const row = (id: string, day: string) => ({ id, week_plan_id: 'plan-1', day, kind: 'congreso', block_id: 'congreso-2026-12-10', details: { startDay: '2026-12-10', endDay: '2026-12-15' } });
  const db = fakeDb({
    week_plan: [{ id: 'plan-1', week_start: '2026-12-07', version: 1 }],
    activity: [row('a', '2026-12-10'), row('b', '2026-12-14'), row('c', '2026-12-15')],
  });
  const w = await loadWeek('2026-12-07', db);
  expect(w.blocks.map(b => b.day).sort()).toEqual(['2026-12-10', '2026-12-14', '2026-12-15']);
});

test('loadWeek trata un plan specials_only como sin plan, pero conserva bloques y contextos', async () => {
  const db = fakeDb({
    week_plan: [{ id: 'plan-9', week_start: '2027-01-04', version: 1, specials_only: true }],
    activity: [{ id: 's1', week_plan_id: 'plan-9', day: '2027-01-05', kind: 'cirugia', start_time: null, end_time: null, optional: false, block_id: 's1', details: { followUpDays: 6 } }],
    day_context: [{ day: '2027-01-06', kind: 'festivo' }],
  });
  const w = await loadWeek('2027-01-04', db);
  expect(w.plan).toBeNull();
  expect(w.specialsOnly).toBe(true);
  expect(w.activities).toEqual([]);
  expect(w.blocks.map(b => b.id)).toEqual(['s1']);
  expect(w.contexts).toEqual({ '2027-01-06': 'festivo' });
});

test('loadWeek marca specialsOnly=false en un plan normal y sin plan', async () => {
  expect((await loadWeek('2026-12-07', fakeDb({ week_plan: [{ id: 'p', week_start: '2026-12-07', version: 1 }] }))).specialsOnly).toBe(false);
  expect((await loadWeek('2026-12-07', fakeDb())).specialsOnly).toBe(false);
});

test('saveSpecialDays llama a save_special_days con bloques y contextos de la semana', async () => {
  const db = fakeDb();
  const surgery: Activity = { id: 'b1', day: '2027-01-05', kind: 'cirugia', optional: false, blockId: 'b1', details: { followUpDays: 6 } };
  await saveSpecialDays('2027-01-04', [surgery], { '2027-01-06': 'festivo', '2027-01-11': 'vacaciones' }, db);
  expect(db.calls.rpc).toEqual([{ fn: 'save_special_days', args: {
    p_week_start: '2027-01-04',
    p_blocks: [{ day: '2027-01-05', kind: 'cirugia', start_time: null, end_time: null, optional: false, block_id: 'b1', details: { followUpDays: 6 } }],
    p_contexts: [{ day: '2027-01-06', kind: 'festivo' }],
  } }]);
});
