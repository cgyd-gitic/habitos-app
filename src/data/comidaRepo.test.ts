import { clear } from 'idb-keyval';
import { loadComida, savePlan, toggleCheck } from './comidaRepo';
import type { DbPort, Row } from './db';
import { DEFAULT_DIET, planMenu, type MenuPlan } from '@domain/menuPlan.ts';

const WS = '2027-01-04';
const PLAN: MenuPlan = planMenu({
  weekStart: WS, prefs: DEFAULT_DIET, targets: { proteinG: 140, kcal: null }, history: [], seed: 't',
  days: ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'].map((day, i) => ({ day, kind: i < 5 ? 'trabajo' : 'libre', earlyBox: false })),
});

function fakeDb(seed: Record<string, Row[]> = {}) {
  const calls = { upsert: [] as { table: string; row: Row; onConflict?: string }[], remove: [] as { table: string; match: Row }[] };
  let failing = false;
  const db: DbPort & { calls: typeof calls; fail(): void } = {
    calls, fail() { failing = true; },
    async select(table) { if (failing) throw new Error('sin red'); return seed[table] ?? []; },
    async upsert(table, row, onConflict) { calls.upsert.push({ table, row, onConflict }); return row; },
    async insert() {},
    async remove(table, match) { calls.remove.push({ table, match }); },
    async rpc() { return {}; },
  };
  return db;
}

beforeEach(() => clear());

test('sin menú guardado devuelve plan null', async () => {
  expect(await loadComida(WS, fakeDb())).toEqual({ weekStart: WS, plan: null, checked: [] });
});

test('devuelve el menú y las casillas marcadas', async () => {
  const db = fakeDb({ meal_plan: [{ week_start: WS, plan: PLAN }], shopping_check: [{ ingredient_id: 'arroz' }] });
  const c = await loadComida(WS, db);
  expect(c.plan).toEqual(PLAN);
  expect(c.checked).toEqual(['arroz']);
});

test('sin red usa la última copia guardada; sin copia relanza el error', async () => {
  const db = fakeDb({ meal_plan: [{ week_start: WS, plan: PLAN }], shopping_check: [] });
  await loadComida(WS, db);
  db.fail();
  expect((await loadComida(WS, db)).plan).toEqual(PLAN);
  await expect(loadComida('2027-01-11', db)).rejects.toThrow('sin red');
});

test('savePlan guarda el menú, conserva las casillas que siguen en la compra y borra las demás', async () => {
  const still = PLAN.compra[0].ingredientId;
  const db = fakeDb({ shopping_check: [{ ingredient_id: still }, { ingredient_id: 'ya_no_esta' }] });
  const kept = await savePlan(WS, PLAN, db);
  expect(db.calls.upsert[0]).toEqual({ table: 'meal_plan', onConflict: 'user_id,week_start', row: { week_start: WS, plan: PLAN } });
  expect(kept).toEqual([still]);
  expect(db.calls.remove).toEqual([{ table: 'shopping_check', match: { week_start: WS, ingredient_id: 'ya_no_esta' } }]);
});

test('toggleCheck marca con upsert y desmarca borrando la fila', async () => {
  const db = fakeDb();
  await toggleCheck(WS, 'arroz', true, db);
  expect(db.calls.upsert[0]).toEqual({ table: 'shopping_check', onConflict: 'user_id,week_start,ingredient_id', row: { week_start: WS, ingredient_id: 'arroz' } });
  await toggleCheck(WS, 'arroz', false, db);
  expect(db.calls.remove[0]).toEqual({ table: 'shopping_check', match: { week_start: WS, ingredient_id: 'arroz' } });
});

test('tras guardar un cambio o marcar una casilla, la copia sin red queda al día', async () => {
  const other = { ...PLAN, plantas: PLAN.plantas + 1 };
  const db = fakeDb({ meal_plan: [{ week_start: WS, plan: PLAN }], shopping_check: [{ ingredient_id: PLAN.compra[0].ingredientId }] });
  await loadComida(WS, db);
  await savePlan(WS, other, db);
  await toggleCheck(WS, PLAN.compra[1].ingredientId, true, db);
  db.fail();
  const c = await loadComida(WS, db);
  expect(c.plan).toEqual(other);
  expect(c.checked).toEqual([PLAN.compra[0].ingredientId, PLAN.compra[1].ingredientId]);
});
