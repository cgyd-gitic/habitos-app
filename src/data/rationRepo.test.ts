import { loadRation, saveRation } from './rationRepo';
import type { DbPort, Row } from './db';

function fakeDb(seed: Record<string, Row[]> = {}) {
  const calls: { op: string; table: string; arg: unknown; extra?: unknown }[] = [];
  const db: DbPort & { calls: typeof calls } = {
    calls,
    async select(table, filter) { calls.push({ op: 'select', table, arg: filter }); return seed[table] ?? []; },
    async upsert(table, row, onConflict) { calls.push({ op: 'upsert', table, arg: row, extra: onConflict }); return row; },
    async insert() {}, async remove() {}, async rpc() { return {}; },
  };
  return db;
}
const weights = (from: string, n: number) => Array.from({ length: n }, (_, i) => ({ day: `2027-01-${String(Number(from.slice(8)) + i).padStart(2, '0')}`, weight_kg: 80 + i * 0.005 }));

test('sin compras ni inicio guardado, la revisión no ha empezado', async () => {
  const r = await loadRation('2027-01-20', fakeDb({ settings: [{ rules: {} }] }));
  expect(r.review.status).toBe('sin_empezar');
  expect(r.settings).toBeUndefined();
});

test('empieza a contar con la primera compra marcada', async () => {
  const db = fakeDb({
    settings: [{ rules: {} }],
    pantry_move: [{ day: '2027-01-05', kind: 'compra' }, { day: '2027-01-02', kind: 'compra' }],
    health_daily: weights('2027-01-02', 19),
  });
  const r = await loadRation('2027-01-20', db);
  expect(r.review.from).toBe('2027-01-02');
  expect(r.review.status).toBe('lento');
  expect(db.calls).toContainEqual({ op: 'select', table: 'pantry_move', arg: { eq: { kind: 'compra' } } });
});

test('el inicio guardado (reinicio o último ajuste) manda sobre la compra', async () => {
  const db = fakeDb({ settings: [{ rules: { ration: { adjustKcal: 150, since: '2027-01-15' } } }], pantry_move: [{ day: '2027-01-02', kind: 'compra' }] });
  const r = await loadRation('2027-01-20', db);
  expect(r.review).toMatchObject({ status: 'pocos_datos', from: '2027-01-15', daysLeft: 9 });
  expect(r.settings).toEqual({ adjustKcal: 150, since: '2027-01-15' });
});

test('guardar conserva el resto de reglas', async () => {
  const db = fakeDb({ settings: [{ user_id: 'u', sex: 'm', rules: { armMode: 'relajado', ration: { adjustKcal: 0 } } }] });
  await saveRation({ adjustKcal: 150, since: '2027-01-20' }, db);
  expect(db.calls.find(c => c.op === 'upsert')).toEqual({ op: 'upsert', table: 'settings', extra: 'user_id',
    arg: { user_id: 'u', sex: 'm', rules: { armMode: 'relajado', ration: { adjustKcal: 150, since: '2027-01-20' } } } });
});

test('cuenta las comidas fuera desde que empezó a contar', async () => {
  const db = fakeDb({
    settings: [{ rules: { ration: { adjustKcal: 0, since: '2027-01-10' } } }],
    meal_out: [{ day: '2027-01-12' }, { day: '2027-01-15' }],
  });
  const r = await loadRation('2027-01-20', db);
  expect(r.mealsOut).toBe(2);
  expect(db.calls).toContainEqual({ op: 'select', table: 'meal_out', arg: { gte: { day: '2027-01-10' }, lte: { day: '2027-01-20' } } });
});
