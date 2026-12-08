import { removeMealOut, saveMealOut, toMealOut } from './mealOutRepo';
import type { DbPort, Row } from './db';

function fakeDb() {
  const calls: { op: string; table: string; arg: unknown }[] = [];
  const db: DbPort & { calls: typeof calls } = {
    calls,
    async select() { return []; },
    async upsert(table, row) { calls.push({ op: 'upsert', table, arg: row }); return row; },
    async insert(table, rows) { calls.push({ op: 'insert', table, arg: rows }); },
    async remove(table, match) { calls.push({ op: 'remove', table, arg: match }); },
    async rpc() { return {}; },
  };
  return db;
}
const O = { day: '2027-01-05', slot: 'comida' as const, label: 'Menú del día', kcal: 950, proteinG: 45, source: 'rapida' as const };

test('guardar una comida fuera de un hueco sustituye la anterior de ese hueco', async () => {
  const db = fakeDb();
  await saveMealOut(O, db);
  expect(db.calls).toEqual([
    { op: 'remove', table: 'meal_out', arg: { day: '2027-01-05', slot: 'comida' } },
    { op: 'insert', table: 'meal_out', arg: [{ day: '2027-01-05', slot: 'comida', label: 'Menú del día', kcal: 950, protein_g: 45, source: 'rapida' }] },
  ]);
});

test('una comida fuera extra (sin hueco) solo se añade', async () => {
  const db = fakeDb();
  await saveMealOut({ ...O, slot: null }, db);
  expect(db.calls.map(c => c.op)).toEqual(['insert']);
});

test('deshacer borra la del hueco', async () => {
  const db = fakeDb();
  await removeMealOut('2027-01-05', 'cena', db);
  expect(db.calls).toEqual([{ op: 'remove', table: 'meal_out', arg: { day: '2027-01-05', slot: 'cena' } }]);
});

test('toMealOut adapta la fila', () => {
  const r: Row = { day: '2027-01-05', slot: null, label: 'Bocadillo', kcal: 600, protein_g: 28, source: 'texto' };
  expect(toMealOut(r)).toEqual({ day: '2027-01-05', slot: null, label: 'Bocadillo', kcal: 600, proteinG: 28, source: 'texto' });
});
