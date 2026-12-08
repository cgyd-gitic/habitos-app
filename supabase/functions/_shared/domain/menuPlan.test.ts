import { describe, expect, it } from 'vitest';
import { DEFAULT_DIET, adjustedKcal, allowedRecipes, buildShopping, countPlants, kcalTarget, mealItems, planMenu, proteinTarget, swapRecipe, type DayInfo, type DietPrefs, type MenuPlan } from './menuPlan';
import { ingredientById, recipeById } from './recipes';

const WS = '2027-01-04'; // lunes
const days = (over: Partial<Record<number, Partial<DayInfo>>> = {}): DayInfo[] =>
  ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'].map((day, i) => ({
    day, kind: i < 5 ? 'trabajo' : 'libre', earlyBox: [0, 1, 3].includes(i) && i !== 1 ? true : i === 1 ? false : false, ...over[i],
  }));
// L, J con CrossFit temprano; M sin él.
const week = (over?: Partial<Record<number, Partial<DayInfo>>>) => days({ 0: { earlyBox: true }, 1: { earlyBox: false }, 3: { earlyBox: true }, ...over });
const T = { proteinG: 145, kcal: 2900 };
const plan = (o: { days?: DayInfo[]; prefs?: Partial<DietPrefs>; history?: MenuPlan[]; seed?: string; targets?: { proteinG: number; kcal: number | null } } = {}) =>
  planMenu({ weekStart: WS, days: o.days ?? week(), prefs: { ...DEFAULT_DIET, ...o.prefs }, targets: o.targets ?? T, history: o.history ?? [], seed: o.seed ?? WS });

const meal = (p: MenuPlan, day: string, slot: string) => p.days.find(d => d.day === day)!.meals.find(m => m.slot === slot);
const allIngredients = (p: MenuPlan) => p.days.flatMap(d => d.meals).flatMap(m => mealItems(m, p.inputs.prefs).map(i => ingredientById(i.ingredientId)!));
const isFish = (id?: string) => !!id && recipeById(id)!.items.some(i => ingredientById(i.ingredientId)!.tags.includes('pescado'));
const fishDinners = (p: MenuPlan) => p.days.filter(d => isFish(d.meals.find(m => m.slot === 'cena')?.recipeId)).length;

describe('planMenu', () => {
  it('es determinista con la misma semilla y varía con otras', () => {
    expect(plan()).toEqual(plan());
    const bases = (s: string) => plan({ seed: s }).batch.items.map(b => b.recipeId).sort().join();
    const variants = new Set(Array.from({ length: 10 }, (_, i) => bases(`s${i}`)));
    expect(variants.size).toBeGreaterThan(1);
  });

  it('estructura de comidas según el entreno temprano', () => {
    const p = plan();
    expect(meal(p, '2027-01-04', 'pre')).toBeDefined();
    expect(meal(p, '2027-01-04', 'batido')).toBeDefined();
    expect(meal(p, '2027-01-05', 'pre')).toBeUndefined();
    expect(meal(p, '2027-01-05', 'batido')).toBeDefined();
    p.days.forEach(d => ['media_manana', 'comida', 'merienda', 'cena'].forEach(s =>
      expect(d.meals.some(m => m.slot === s), `${d.day} ${s}`).toBe(true)));
  });

  it('nevera de lunes a miércoles, congelador después y fresco el fin de semana', () => {
    const p = plan();
    ['2027-01-04', '2027-01-05', '2027-01-06'].forEach(d => expect(meal(p, d, 'comida')!.origen).toBe('nevera'));
    ['2027-01-07', '2027-01-08'].forEach(d => {
      const m = meal(p, d, 'comida')!;
      expect(m.origen).toBe('congelador');
      expect(recipeById(m.recipeId!)!.congelable).toBe(true);
    });
    ['2027-01-09', '2027-01-10'].forEach(d => expect(meal(p, d, 'comida')!.origen).toBe('fresco'));
    p.days.filter(d => d.day > '2027-01-06').forEach(d => d.meals.forEach(m => expect(m.origen).not.toBe('nevera')));
  });

  it('2 bases que no repiten la semana anterior y variaciones distintas en días seguidos', () => {
    const prev = plan({ seed: 'prev' });
    const p = plan({ history: [prev] });
    const bases = [...new Set(p.batch.items.map(b => b.recipeId))];
    expect(bases).toHaveLength(2);
    bases.forEach(b => expect(prev.batch.items.map(x => x.recipeId)).not.toContain(b));
    for (let i = 0; i < 4; i++) {
      const a = p.days[i].meals.find(m => m.slot === 'comida')!, b = p.days[i + 1].meals.find(m => m.slot === 'comida')!;
      expect(`${a.recipeId}/${a.variationId}`).not.toBe(`${b.recipeId}/${b.variationId}`);
    }
    expect(p.inputs.prevBases).toEqual(expect.arrayContaining(prev.batch.items.map(x => x.recipeId)));
  });

  it('con más de 7 tuppers usa 3 bases', () => {
    const p = plan({ days: week({ 1: { kind: 'cirugia_d1' }, 2: { kind: 'cirugia_seguimiento' }, 5: { kind: 'cirugia_seguimiento' } }) });
    expect(p.batch.items.reduce((s, b) => s + b.tuppers, 0)).toBeGreaterThan(7);
    expect(new Set(p.batch.items.map(b => b.recipeId)).size).toBe(3);
  });

  it('exclusiones: nada con la etiqueta excluida, tampoco en variaciones', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const p = plan({ prefs: { exclusiones: ['cerdo', 'frutos_secos'] }, seed });
      allIngredients(p).forEach(i => expect(i.tags, i.id).not.toContain('frutos_secos'));
      allIngredients(p).forEach(i => expect(i.tags, i.id).not.toContain('cerdo'));
      p.compra.forEach(c => expect(ingredientById(c.ingredientId)!.tags).not.toContain('frutos_secos'));
    }
    const sat = allowedRecipes({ ...DEFAULT_DIET, exclusiones: ['frutos_secos'] }).find(r => r.id === 'ternera_salteada')!;
    expect(sat).toBeDefined();
    expect(sat.variations!.map(v => v.id)).not.toContain('satay');
  });

  it('excluir setas quita los champiñones de todo el menú y de la compra', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const p = plan({ prefs: { exclusiones: ['setas'] }, seed });
      allIngredients(p).forEach(i => expect(i.id).not.toBe('champinones'));
      p.compra.forEach(c => expect(c.ingredientId).not.toBe('champinones'));
    }
    expect(allowedRecipes({ ...DEFAULT_DIET, exclusiones: ['setas'] }).some(r => r.items.some(i => i.ingredientId === 'champinones'))).toBe(false);
  });

  it('sin lactosa: la compra lleva las versiones sin lactosa', () => {
    const p = plan({ prefs: { sinLactosa: true } });
    p.compra.forEach(c => expect(ingredientById(c.ingredientId)!.tags, c.ingredientId).not.toContain('lactosa'));
    expect(p.compra.some(c => c.ingredientId === 'leche_sl')).toBe(true);
    const batido = allowedRecipes({ ...DEFAULT_DIET, sinLactosa: true }).find(r => r.kind === 'batido')!;
    expect(batido.items.map(i => i.ingredientId)).toContain('leche_sl');
  });

  it('pescado: una cena cuando toca, ninguna si no', () => {
    expect(fishDinners(plan({ prefs: { pescadoCadaSemanas: 2 } }))).toBe(1);
    const withFish = plan({ prefs: { pescadoCadaSemanas: 1 } });
    expect(fishDinners(withFish)).toBe(1);
    expect(withFish.inputs.lastFishWeek).toBe(WS);
    expect(fishDinners(plan({ prefs: { pescadoCadaSemanas: 2 }, history: [withFish] }))).toBe(0);
    expect(fishDinners(plan({ prefs: { pescadoCadaSemanas: 1 }, history: [withFish] }))).toBe(1);
    expect(fishDinners(plan({ prefs: { pescadoCadaSemanas: 0 } }))).toBe(0);
    for (const seed of ['a', 'b', 'c', 'd']) {
      const p = plan({ prefs: { pescadoCadaSemanas: 1 }, seed, days: week({ 2: { kind: 'cirugia_d1' } }) });
      p.days.forEach(d => d.meals.forEach(m => { if (m.slot !== 'cena') expect(isFish(m.recipeId)).toBe(false); }));
      expect(isFish(meal(p, '2027-01-06', 'cena')!.recipeId)).toBe(false);
    }
  });

  it('cirugía: comida y cena de tupper, snacks de guardia; congreso come fuera', () => {
    const p = plan({ days: week({ 1: { kind: 'cirugia_d1' }, 2: { kind: 'cirugia_seguimiento' }, 3: { kind: 'congreso' } }) });
    ['2027-01-05', '2027-01-06'].forEach(d => {
      expect(meal(p, d, 'comida')!.origen).toBe('congelador');
      expect(meal(p, d, 'cena')!.origen).toBe('congelador');
    });
    const guardia = p.days[1].meals.filter(m => m.slot === 'guardia');
    expect(guardia).toHaveLength(3);
    guardia.forEach(g => expect(recipeById(g.recipeId!)!.guardia).toBe(true));
    expect(p.days[2].meals.filter(m => m.slot === 'guardia')).toHaveLength(0);
    expect(meal(p, '2027-01-07', 'comida')!.origen).toBe('fuera');
  });

  it('si no caben en el congelador, avisa sin fallar', () => {
    const p = plan({ prefs: { congeladorTuppers: 2 }, days: week({ 1: { kind: 'cirugia_d1' } }) });
    const frozen = p.days.flatMap(d => d.meals).filter(m => m.origen === 'congelador').length;
    expect(p.avisos).toContain(`No caben ${frozen - 2} tuppers en el congelador`);
  });

  it('una semana sin trabajo no tiene batch', () => {
    const p = plan({ days: days({ 0: { kind: 'libre' }, 1: { kind: 'libre' }, 2: { kind: 'libre' }, 3: { kind: 'libre' }, 4: { kind: 'libre' } }) });
    expect(p.batch.items).toEqual([]);
    p.days.forEach(d => d.meals.forEach(m => expect(['nevera', 'congelador']).not.toContain(m.origen)));
  });

  it('raciones', () => {
    expect(proteinTarget(80)).toBe(145);
    expect(kcalTarget(null, 500)).toBeNull();
    expect(kcalTarget(1700, 500)).toBe(2600); // (1700·1,1 + 500)·1,1 = 2607 → 2600
    const p = plan();
    p.days.forEach(d => d.meals.filter(m => m.slot === 'comida' || m.slot === 'cena').forEach(m => {
      expect(m.factor).toBeGreaterThanOrEqual(0.7);
      expect(m.factor).toBeLessThanOrEqual(1.6);
    }));
    const noKcal = plan({ targets: { proteinG: 145, kcal: null } });
    noKcal.days.forEach(d => d.meals.forEach(m => expect(m.hidratoFactor ?? 1).toBe(1)));
    expect(p.days[0].meals.reduce((s, m) => s + m.proteinG, 0)).toBeGreaterThan(80);
  });

  const dayKcal = (p: MenuPlan) => p.days.map(d => d.meals.reduce((s, m) => s + m.kcal, 0));
  const avgKcal = (p: MenuPlan) => dayKcal(p).reduce((a, b) => a + b, 0) / p.days.length;

  it('kcal: el menú se acerca al objetivo, también si es alto', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      for (const kcal of [2500, 2900, 3200]) {
        const avg = avgKcal(plan({ seed, targets: { proteinG: 145, kcal } }));
        expect(avg, `${seed} ${kcal}`).toBeGreaterThanOrEqual(kcal * 0.93);
        expect(avg, `${seed} ${kcal}`).toBeLessThanOrEqual(kcal * 1.07);
      }
    }
  });

  it('kcal: con un objetivo bajo se recortan hidratos y no se añade aceite', () => {
    const p = plan({ targets: { proteinG: 145, kcal: 1900 } });
    p.days.forEach(d => d.meals.forEach(m => expect(m.aceiteG ?? 0).toBe(0)));
    expect(p.days.flatMap(d => d.meals).some(m => (m.hidratoFactor ?? 1) < 1)).toBe(true);
  });

  it('kcal: cena, tentempiés y batido también ajustan su ración', () => {
    const p = plan({ targets: { proteinG: 145, kcal: 3000 } });
    const meals = p.days.flatMap(d => d.meals);
    for (const slot of ['cena', 'batido', 'media_manana', 'merienda']) {
      expect(meals.some(m => m.slot === slot && (m.hidratoFactor ?? 1) > 1), slot).toBe(true);
    }
    meals.filter(m => m.slot === 'pre' || m.slot === 'guardia').forEach(m => expect(m.hidratoFactor ?? 1).toBe(1));
    meals.forEach(m => expect(m.hidratoFactor ?? 1).toBeLessThanOrEqual(1.6));
  });

  it('kcal: el aceite extra va solo en comida y cena, como mucho 20 g', () => {
    const p = plan({ targets: { proteinG: 145, kcal: 3400 } });
    const meals = p.days.flatMap(d => d.meals);
    expect(meals.some(m => (m.aceiteG ?? 0) > 0)).toBe(true);
    meals.forEach(m => {
      expect(m.aceiteG ?? 0).toBeLessThanOrEqual(20);
      if (m.aceiteG) expect(['comida', 'cena']).toContain(m.slot);
    });
  });

  it('kcal: si hidratos y aceite no bastan, añade un refuerzo los días que hace falta', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      for (const kcal of [3500, 3600]) {
        const p = plan({ seed, targets: { proteinG: 145, kcal } });
        const refuerzos = p.days.flatMap(d => d.meals.filter(m => m.slot === 'refuerzo'));
        expect(refuerzos.length, `${seed} ${kcal}`).toBeGreaterThan(0);
        p.days.forEach(d => expect(d.meals.filter(m => m.slot === 'refuerzo').length).toBeLessThanOrEqual(1));
        refuerzos.forEach(m => expect(recipeById(m.recipeId!)!.kind).toBe('refuerzo'));
        expect(avgKcal(p), `${seed} ${kcal}`).toBeGreaterThanOrEqual(kcal * 0.93);
      }
    }
  });

  it('kcal: sin hueco no hay refuerzo', () => {
    for (const kcal of [2500, 2900, 3200]) expect(plan({ targets: { proteinG: 145, kcal } }).days.flatMap(d => d.meals).some(m => m.slot === 'refuerzo')).toBe(false);
  });

  it('kcal: si ni con refuerzo llega, lo avisa con la media que alcanza', () => {
    const p = plan({ targets: { proteinG: 145, kcal: 6000 } });
    expect(p.avisos.some(a => /se queda en ~[\d.]+ kcal/.test(a))).toBe(true);
  });

  it('kcal: el refuerzo respeta las exclusiones', () => {
    const p = plan({ prefs: { exclusiones: ['frutos_secos', 'gluten'] }, targets: { proteinG: 145, kcal: 4000 } });
    expect(allIngredients(p).some(i => i.tags.includes('frutos_secos') || i.tags.includes('gluten'))).toBe(false);
  });

  it('guarda en el menú el ajuste de la revisión de raciones', () => {
    const p = planMenu({ weekStart: WS, days: week(), prefs: DEFAULT_DIET, targets: { proteinG: 145, kcal: 3050 }, kcalAdjust: 150, history: [], seed: WS });
    expect(p.inputs.kcalAdjust).toBe(150);
    expect(plan().inputs.kcalAdjust).toBeUndefined();
  });

  it('adjustedKcal suma el ajuste solo si hay objetivo', () => {
    expect(adjustedKcal(3200, 150)).toBe(3350);
    expect(adjustedKcal(3200, undefined)).toBe(3200);
    expect(adjustedKcal(null, 150)).toBeNull();
  });

  it('los hidratos que van por unidades se redondean a unidades enteras', () => {
    const tortillas = (hidratoFactor: number) => mealItems({ recipeId: 'fajitas_ternera', factor: 1, hidratoFactor }, DEFAULT_DIET).find(i => i.ingredientId === 'tortilla_trigo')!.qty;
    expect(tortillas(1.6)).toBe(3);
    expect(tortillas(1.8)).toBe(4);
    expect(tortillas(0.7)).toBe(1);
  });

  it('el aceite extra se suma al aceite de la receta', () => {
    const items = mealItems({ recipeId: 'pollo_arroz', variationId: 'pimenton_limon', factor: 1, aceiteG: 10 }, DEFAULT_DIET);
    expect(items.filter(i => i.ingredientId === 'aceite')).toEqual([expect.objectContaining({ qty: 15 })]);
  });

  it('el batido lleva crema de cacahuete, y sin frutos secos sigue existiendo sin ella', () => {
    const ids = (prefs: DietPrefs) => mealItems({ recipeId: 'batido', factor: 1 }, prefs).map(i => i.ingredientId);
    expect(ids(DEFAULT_DIET)).toContain('crema_cacahuete');
    const sin = { ...DEFAULT_DIET, exclusiones: ['frutos_secos' as const] };
    expect(ids(sin)).not.toContain('crema_cacahuete');
    expect(ids(sin)).toContain('proteina_wpi');
    expect(plan({ prefs: { exclusiones: ['frutos_secos'] } }).days.every(d => d.meals.some(m => m.slot === 'batido'))).toBe(true);
  });

  it('batch: con una sola base los pasos no repiten su nombre; con varias, sí', () => {
    const plans = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].flatMap(seed => [1, 3].map(n => plan({ seed, days: week(n === 1 ? { 0: { kind: 'libre' }, 1: { kind: 'libre' }, 3: { kind: 'libre' }, 4: { kind: 'libre' } } : {}) })));
    const one = plans.find(p => new Set(p.batch.items.map(i => i.recipeId)).size === 1)!;
    const many = plans.find(p => new Set(p.batch.items.map(i => i.recipeId)).size > 1)!;
    expect(one).toBeDefined(); expect(many).toBeDefined();
    const name = recipeById(one.batch.items[0].recipeId)!.nombre;
    one.batch.pasos.forEach(p => expect(p.toLowerCase()).not.toContain(name.toLowerCase()));
    const n2 = recipeById(many.batch.items[0].recipeId)!.nombre;
    expect(many.batch.pasos.some(p => p.startsWith(`${n2}: `))).toBe(true);
  });

  it('cuenta plantas distintas', () => {
    const d = [{ day: WS, meals: [
      { slot: 'cena' as const, recipeId: 'tortilla_espinacas', factor: 1, origen: 'fresco' as const, proteinG: 0, kcal: 0 },
      { slot: 'merienda' as const, recipeId: 'barrita_platano', factor: 1, origen: 'sin_cocinar' as const, proteinG: 0, kcal: 0 },
    ] }];
    // espinacas, pan integral, aceite + barrita de avena, plátano, frutos secos
    expect(countPlants(d, DEFAULT_DIET)).toBe(6);
    expect(countPlants(d, { ...DEFAULT_DIET, exclusiones: ['frutos_secos'] })).toBe(5);
    expect(plan().plantas).toBeGreaterThan(10);
  });

  it('la compra suma entre días y redondea a envases', () => {
    const d = ['2027-01-04', '2027-01-05'].map(day => ({ day, meals: [{ slot: 'cena' as const, recipeId: 'tortilla_espinacas', factor: 1, origen: 'fresco' as const, proteinG: 0, kcal: 0 }] }));
    const c = buildShopping(d, DEFAULT_DIET);
    const huevo = c.find(x => x.ingredientId === 'huevo')!;
    expect(huevo.qty).toBe(6);
    expect(huevo.label).toBe('1 docena');
    const esp = c.find(x => x.ingredientId === 'espinacas')!;
    expect(esp.qty).toBe(200);
    expect(esp.label).toBe('1 bolsa');
    const big = buildShopping(Array.from({ length: 8 }, (_, i) => ({ day: `2027-01-0${i + 1}`, meals: [{ slot: 'cena' as const, recipeId: 'tortilla_espinacas', factor: 1, origen: 'fresco' as const, proteinG: 0, kcal: 0 }] })), DEFAULT_DIET);
    expect(big.find(x => x.ingredientId === 'espinacas')!.label).toBe('2 bolsas');
    const batidos = buildShopping(Array.from({ length: 5 }, (_, i) => ({ day: `2027-01-0${i + 1}`, meals: [{ slot: 'batido' as const, recipeId: 'batido', factor: 1, origen: 'sin_cocinar' as const, proteinG: 0, kcal: 0 }] })), DEFAULT_DIET);
    expect(batidos.find(x => x.ingredientId === 'leche')!.label).toBe('2 briks');
    const curry = buildShopping([{ day: WS, meals: [{ slot: 'comida' as const, recipeId: 'pollo_arroz', variationId: 'pimenton_limon', factor: 1, origen: 'nevera' as const, proteinG: 0, kcal: 0 }] }], DEFAULT_DIET);
    expect(curry.find(x => x.ingredientId === 'pimenton')!.label).toBe('un poco');
  });

  it('el batch describe a dónde va cada tupper', () => {
    const p = plan();
    expect(p.batch.destino).toBe('L, M, X → nevera · J, V → congelador');
    expect(p.batch.pasos.length).toBeGreaterThan(3);
    expect(p.batch.minContigo).toBeGreaterThan(0);
    expect(p.batch.items.reduce((s, b) => s + b.tuppers, 0)).toBe(5);
  });
});

describe('planMenu: proteína de cada día con objetivos altos', () => {
  const HIGH = { proteinG: 175, kcal: 3500 };
  const prefs: Partial<DietPrefs> = {};
  const dayP = (p: MenuPlan, day: string) => p.days.find(d => d.day === day)!.meals.reduce((s, m) => s + m.proteinG, 0);
  const seeds = ['2027-01-04', '2027-01-11', '2027-01-18', 'a', 'b', 'c', 'd', 'e'];

  it('ningún día normal se queda por debajo del 90 % del objetivo', () => {
    for (const seed of seeds) {
      const p = plan({ prefs, targets: HIGH, seed });
      for (const d of p.days) expect(dayP(p, d.day), `${seed} ${d.day}`).toBeGreaterThanOrEqual(0.9 * HIGH.proteinG);
    }
  });

  it('congreso: la cena sube para compensar la comida fuera y los demás días no se inflan de kcal', () => {
    for (const seed of seeds) {
      const normal = plan({ prefs, targets: HIGH, seed });
      const p = plan({ prefs, targets: HIGH, seed, days: week({ 1: { kind: 'congreso' }, 2: { kind: 'congreso' } }) });
      const congreso = ['2027-01-05', '2027-01-06'];
      for (const day of congreso) expect(dayP(p, day) + 35, `${seed} ${day}`).toBeGreaterThanOrEqual(0.9 * HIGH.proteinG);
      const kcal = (q: MenuPlan) => q.days.filter(d => !congreso.includes(d.day)).reduce((s, d) => s + d.meals.reduce((a, m) => a + m.kcal, 0), 0) / 5;
      expect(kcal(p), seed).toBeLessThanOrEqual(kcal(normal) + 200);
    }
  });
});

describe('swapRecipe', () => {
  it('cambiar una base mantiene días y tuppers y actualiza la compra', () => {
    const p = plan();
    const old = p.batch.items[0].recipeId;
    const oldDays = p.batch.items.filter(b => b.recipeId === old).flatMap(b => b.days).sort();
    const q = swapRecipe(p, { kind: 'base', recipeId: old }, 'otra');
    const fresh = q.batch.items.filter(b => !p.batch.items.some(x => x.recipeId === b.recipeId));
    const neu = fresh[0].recipeId;
    expect(neu).not.toBe(old);
    expect(q.batch.items.some(b => b.recipeId === old)).toBe(false);
    expect(q.batch.items.filter(b => b.recipeId === neu).flatMap(b => b.days).sort()).toEqual(oldDays);
    expect(q.batch.items.reduce((s, b) => s + b.tuppers, 0)).toBe(p.batch.items.reduce((s, b) => s + b.tuppers, 0));
    const stillUsed = new Set(allIngredients(q).map(i => i.id));
    const onlyOld = recipeById(old)!.items.map(i => i.ingredientId).filter(id => !stillUsed.has(id));
    expect(onlyOld.length + 1).toBeGreaterThan(0);
    onlyOld.forEach(id => expect(q.compra.some(c => c.ingredientId === id), id).toBe(false));
    expect(p.inputs.prevBases).not.toContain(neu);
  });

  it('una base que sustituye tuppers de congelador es congelable', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const p = plan({ seed });
      const frozenBase = meal(p, '2027-01-08', 'comida')!.recipeId!;
      const q = swapRecipe(p, { kind: 'base', recipeId: frozenBase }, seed);
      expect(recipeById(meal(q, '2027-01-08', 'comida')!.recipeId!)!.congelable).toBe(true);
    }
  });

  it('cambiar la cena de pescado mantiene pescado; cambiar otra no lo añade', () => {
    const p = plan({ prefs: { pescadoCadaSemanas: 1 } });
    const fishDay = p.days.find(d => isFish(d.meals.find(m => m.slot === 'cena')?.recipeId))!.day;
    const q = swapRecipe(p, { kind: 'cena', day: fishDay }, 'x');
    expect(isFish(meal(q, fishDay, 'cena')!.recipeId)).toBe(true);
    expect(meal(q, fishDay, 'cena')!.recipeId).not.toBe(meal(p, fishDay, 'cena')!.recipeId);
    const other = p.days.find(d => d.day !== fishDay && d.meals.find(m => m.slot === 'cena')?.origen === 'fresco')!.day;
    const r2 = swapRecipe(p, { kind: 'cena', day: other }, 'x');
    expect(isFish(meal(r2, other, 'cena')!.recipeId)).toBe(false);
    expect(meal(r2, other, 'cena')!.recipeId).not.toBe(meal(p, other, 'cena')!.recipeId);
    expect(fishDinners(r2)).toBe(1);
  });

  it('respeta las exclusiones guardadas en el plan', () => {
    const p = plan({ prefs: { exclusiones: ['huevo'] } });
    for (const d of p.days.filter(x => x.meals.find(m => m.slot === 'cena')?.origen === 'fresco')) {
      const q = swapRecipe(p, { kind: 'cena', day: d.day }, d.day);
      allIngredients(q).forEach(i => expect(i.tags, i.id).not.toContain('huevo'));
    }
  });

  it('sin candidatas devuelve el plan igual', () => {
    const p = plan({ prefs: { pescadoCadaSemanas: 1, exclusiones: [] } });
    const fishDay = p.days.find(d => isFish(d.meals.find(m => m.slot === 'cena')?.recipeId))!.day;
    // Si se excluye el pescado después de generar, no hay otra cena de pescado posible.
    const blocked: MenuPlan = { ...p, inputs: { ...p.inputs, prefs: { ...p.inputs.prefs, exclusiones: ['pescado'] } } };
    expect(swapRecipe(blocked, { kind: 'cena', day: fishDay }, 'x')).toBe(blocked);
  });
});
