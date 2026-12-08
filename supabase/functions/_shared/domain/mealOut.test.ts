import { DEFAULT_DIET } from './menuPlan.ts';
import { OUT_TYPES, parseEstimate, parseEstimateRequest, proteinNudge, quickEstimate, type MealOut } from './mealOut.ts';

test('estimación rápida: el tamaño escala kcal y proteína desde el plato normal', () => {
  const t = OUT_TYPES.find(x => x.id === 'menu_dia')!;
  expect(quickEstimate('menu_dia', 'normal')).toEqual({ label: 'Menú del día', kcal: t.kcal, proteinG: t.proteinG });
  const big = quickEstimate('menu_dia', 'abundante');
  expect(big.kcal).toBeGreaterThan(t.kcal);
  expect(big.label).toBe('Menú del día (abundante)');
  expect(quickEstimate('ensalada', 'ligero').kcal).toBeLessThan(OUT_TYPES.find(x => x.id === 'ensalada')!.kcal);
  expect(quickEstimate('ensalada', 'ligero').kcal % 10).toBe(0);
});

test('parseEstimate acepta la respuesta de Claude y rechaza lo absurdo', () => {
  expect(parseEstimate({ plato: 'Lentejas con chorizo', kcal: 720.4, proteinG: 34.6, confianza: 'media' }))
    .toEqual({ plato: 'Lentejas con chorizo', kcal: 720, proteinG: 35, confianza: 'media' });
  expect(parseEstimate({ plato: 'x', kcal: 9000, proteinG: 10, confianza: 'alta' })).toBeNull();
  expect(parseEstimate({ plato: '', kcal: 500, proteinG: 10, confianza: 'alta' })).toBeNull();
  expect(parseEstimate({ plato: 'x', kcal: 500, proteinG: 10, confianza: 'mucha' })).toBeNull();
  expect(parseEstimate(null)).toBeNull();
});

const out = (o: Partial<MealOut>): MealOut => ({ day: '2027-01-05', slot: 'comida', label: 'Menú del día', kcal: 900, proteinG: 20, source: 'rapida', ...o });
const meals = [
  { slot: 'batido' as const, proteinG: 40, recipeId: 'batido', factor: 1 },
  { slot: 'comida' as const, proteinG: 55, recipeId: 'pollo_arroz', factor: 1 },
  { slot: 'cena' as const, proteinG: 45, recipeId: 'tortilla_espinacas', factor: 1 },
];

test('sin comidas fuera no sugiere nada', () => {
  expect(proteinNudge(meals, [], 140)).toBeNull();
});

test('si la comida fuera tuvo poca proteína, propone subir la cena con su ingrediente principal', () => {
  const s = proteinNudge(meals, [out({ proteinG: 20 })], 140);
  expect(s).toMatch(/^Te faltan ~35 g de proteína hoy: sube la cena: \+\d+ (g|ud) de huevos/);
});

test('si la cena también es fuera, propone proteína en polvo', () => {
  const s = proteinNudge(meals, [out({ proteinG: 20 }), out({ slot: 'cena', proteinG: 20 })], 140);
  expect(s).toMatch(/añade \d+ g de proteína en polvo/);
});

test('sin lactosa, la propuesta de proteína en polvo habla de leche sin lactosa', () => {
  const s = proteinNudge(meals, [out({ proteinG: 20 }), out({ slot: 'cena', proteinG: 20 })], 140, { ...DEFAULT_DIET, sinLactosa: true });
  expect(s).toMatch(/vaso de leche sin lactosa\.$/);
});

test('si la diferencia es pequeña no molesta', () => {
  expect(proteinNudge(meals, [out({ proteinG: 45 })], 140)).toBeNull();
});

test('una comida fuera añadida (sin hueco del menú) suma', () => {
  expect(proteinNudge(meals.slice(0, 2), [out({ slot: null, proteinG: 50 })], 140)).toBeNull();
});

test('parseEstimateRequest: foto jpeg pequeña o texto corto; nada más', () => {
  expect(parseEstimateRequest({ image: 'QUJD', mediaType: 'image/jpeg' })).toEqual({ image: { data: 'QUJD', mediaType: 'image/jpeg' } });
  expect(parseEstimateRequest({ text: '  lentejas y pollo  ' })).toEqual({ text: 'lentejas y pollo' });
  expect(parseEstimateRequest({ image: 'QUJD', mediaType: 'image/gif' })).toBeNull();
  expect(parseEstimateRequest({ image: 'A'.repeat(3_000_001), mediaType: 'image/jpeg' })).toBeNull();
  expect(parseEstimateRequest({ text: 'x'.repeat(501) })).toBeNull();
  expect(parseEstimateRequest({})).toBeNull();
});
