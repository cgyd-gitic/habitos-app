import { DEFAULT_DIET, planMenu, type MenuPlan } from './menuPlan.ts';
import { ingredientById } from './recipes.ts';
import { shiftDay } from './week.ts';
import { dayUse, shoppingNeeds, stockAt, type PantryMove } from './pantry.ts';

const mk = (ws: string, seed: string): MenuPlan => planMenu({
  weekStart: ws, prefs: DEFAULT_DIET, targets: { proteinG: 140, kcal: null }, history: [], seed,
  days: Array.from({ length: 7 }, (_, i) => ({ day: shiftDay(ws, i), kind: i < 5 ? 'trabajo' as const : 'libre' as const, earlyBox: false })),
});
const W1 = '2027-01-04', W2 = '2027-01-11';
const P1 = mk(W1, 'a'), P2 = mk(W2, 'b');
let n = 0;
const mv = (m: Omit<PantryMove, 'at'>): PantryMove => ({ ...m, at: `2027-01-01T00:00:${String(n++).padStart(2, '0')}Z` });
/** Un ingrediente que el menú usa ese día. */
const usedOn = (p: MenuPlan, day: string) => [...dayUse(p, day).keys()][0];

test('sin despensa, la lista es la compra entera del menú', () => {
  const items = shoppingNeeds(P2, [P1, P2], [], '2027-01-09');
  expect(items.map(i => i.ingredientId)).toEqual(P2.compra.map(c => c.ingredientId));
  for (const i of items) { expect(i.have).toBe(0); expect(i.buyLabel).toBe(P2.compra.find(c => c.ingredientId === i.ingredientId)!.label); }
});

test('lo que hay en casa se resta; si basta, no hay que comprar', () => {
  const c = P2.compra[0];
  const items = shoppingNeeds(P2, [P2], [mv({ ingredientId: c.ingredientId, day: '2027-01-09', kind: 'ajuste', qty: c.qty + 100 })], '2027-01-09');
  const it = items.find(i => i.ingredientId === c.ingredientId)!;
  expect(it.buy).toBe(0);
  expect(it.have).toBe(c.qty + 100);
});

test('compra parcial: redondea lo que falta a envases o unidades', () => {
  const c = P2.compra.find(x => ingredientById(x.ingredientId)!.envase && x.qty > ingredientById(x.ingredientId)!.envase!.size)!;
  const size = ingredientById(c.ingredientId)!.envase!.size;
  const it = shoppingNeeds(P2, [P2], [mv({ ingredientId: c.ingredientId, day: '2027-01-09', kind: 'ajuste', qty: size })], '2027-01-09')
    .find(i => i.ingredientId === c.ingredientId)!;
  expect(it.buy).toBe(c.qty - size);
  expect(it.buyQty % size).toBe(0);
  expect(it.buyQty).toBeGreaterThanOrEqual(it.buy);
});

test('el menú descuenta cada día pasado; el día de hoy todavía no', () => {
  const day = '2027-01-05';
  const id = usedOn(P1, day);
  const moves = [mv({ ingredientId: id, day, kind: 'ajuste', qty: 10000 })];
  const use = (d: string) => dayUse(P1, d).get(id) ?? 0;
  expect(stockAt(moves, [P1], day).get(id)).toBe(10000);
  expect(stockAt(moves, [P1], '2027-01-07').get(id)).toBeCloseTo(10000 - use('2027-01-05') - use('2027-01-06'));
});

test('el stock nunca baja de cero', () => {
  const id = usedOn(P1, '2027-01-05');
  expect(stockAt([mv({ ingredientId: id, day: '2027-01-05', kind: 'ajuste', qty: 0.1 })], [P1], '2027-01-10').get(id)).toBe(0);
});

test('un ajuste fija la cantidad; las compras posteriores suman', () => {
  const moves = [
    mv({ ingredientId: 'arroz', day: '2027-01-02', kind: 'compra', qty: 1000 }),
    mv({ ingredientId: 'arroz', day: '2027-01-02', kind: 'ajuste', qty: 300 }),
    mv({ ingredientId: 'arroz', day: '2027-01-02', kind: 'compra', qty: 500 }),
  ];
  expect(stockAt(moves, [], '2027-01-03').get('arroz')).toBe(800);
});

test('lo que se comerá antes del lunes de la lista no cuenta como disponible', () => {
  const today = '2027-01-08';
  const id = P2.compra.map(c => c.ingredientId).find(x => [today, '2027-01-09', '2027-01-10'].some(d => dayUse(P1, d).has(x)))!;
  const bridge = [today, '2027-01-09', '2027-01-10'].reduce((s, d) => s + (dayUse(P1, d).get(id) ?? 0), 0);
  const it = shoppingNeeds(P2, [P1, P2], [mv({ ingredientId: id, day: today, kind: 'ajuste', qty: bridge })], today).find(i => i.ingredientId === id)!;
  expect(it.have).toBe(0);
});

test('las compras ya marcadas en esta lista no la vacían', () => {
  const c = P2.compra[0];
  const before = shoppingNeeds(P2, [P2], [], '2027-01-09').find(i => i.ingredientId === c.ingredientId)!;
  const after = shoppingNeeds(P2, [P2], [mv({ ingredientId: c.ingredientId, day: '2027-01-09', kind: 'compra', qty: before.buyQty, weekStart: W2 })], '2027-01-09')
    .find(i => i.ingredientId === c.ingredientId)!;
  expect(after.buy).toBe(before.buy);
});

test('a mitad de semana solo se necesitan los días que quedan', () => {
  const today = shiftDay(W2, 5);
  const items = shoppingNeeds(P2, [P2], [], today);
  for (const i of items) {
    const rest = [today, shiftDay(W2, 6)].reduce((s, d) => s + (dayUse(P2, d).get(i.ingredientId) ?? 0), 0);
    expect(i.need).toBeCloseTo(rest, 0);
  }
});

test('las comidas fuera no gastan despensa', () => {
  const day = shiftDay(W1, 2);
  const fuera: MenuPlan = { ...P1, days: P1.days.map(d => d.day === day ? { ...d, meals: d.meals.map(m => ({ ...m, origen: 'fuera' as const })) } : d) };
  expect(dayUse(fuera, day).size).toBe(0);
});

test('lo que se marcó «Comí fuera» no gasta despensa', () => {
  const day = shiftDay(W1, 1);
  const comida = P1.days.find(d => d.day === day)!.meals.find(m => m.slot === 'comida')!;
  const all = dayUse(P1, day);
  const without = dayUse(P1, day, [{ day, slot: 'comida' }]);
  const anyId = [...all.keys()].find(id => (all.get(id) ?? 0) > (without.get(id) ?? 0));
  expect(comida.recipeId).toBeTruthy();
  expect(anyId).toBeTruthy();
  expect(dayUse(P1, day, [{ day: shiftDay(day, 1), slot: 'comida' }])).toEqual(all);
  const moves = [mv({ ingredientId: anyId!, day, kind: 'ajuste', qty: 10000 })];
  expect(stockAt(moves, [P1], shiftDay(day, 1), { outs: [{ day, slot: 'comida' }] }).get(anyId!))
    .toBeGreaterThan(stockAt(moves, [P1], shiftDay(day, 1)).get(anyId!)!);
});
