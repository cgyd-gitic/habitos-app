// Menú semanal: una sesión de batch el domingo anterior (comidas de tupper), cenas frescas y tentempiés.
// Determinista: la misma entrada y semilla dan el mismo menú.
import { ingredientById, recipeById, RECIPES, type Recipe, type RecipeItem, type Section, type Tag } from './recipes.ts';
import { weekdayOf, type DayType } from './week.ts';

export type DayKind = DayType;
export interface DayInfo { day: string; kind: DayKind; earlyBox: boolean }
export interface DietPrefs { exclusiones: Tag[]; sinLactosa: boolean; pescadoCadaSemanas: 0 | 1 | 2 | 3; neveraTuppers: number; congeladorTuppers: number }
export const DEFAULT_DIET: DietPrefs = { exclusiones: [], sinLactosa: false, pescadoCadaSemanas: 2, neveraTuppers: 4, congeladorTuppers: 6 };
export type Slot = 'pre' | 'batido' | 'media_manana' | 'comida' | 'merienda' | 'refuerzo' | 'cena' | 'guardia';
export type Origen = 'nevera' | 'congelador' | 'fresco' | 'sin_cocinar' | 'fuera';
/** aceiteG: aceite de oliva añadido a la ración para acercarse a las kcal. */
export interface Meal { slot: Slot; recipeId?: string; variationId?: string; factor: number; hidratoFactor?: number; aceiteG?: number; origen: Origen; proteinG: number; kcal: number }
export interface MenuDay { day: string; meals: Meal[] }
export interface BatchItem { recipeId: string; variationId: string; tuppers: number; days: string[] }
export interface ShoppingItem { ingredientId: string; nombre: string; section: Section; qty: number; unit: 'g' | 'ud'; label: string }
/** kcalAdjust: lo que la revisión de raciones sumó al objetivo (ya incluido en targets.kcal). */
export interface MenuInputs { prefs: DietPrefs; targets: { proteinG: number; kcal: number | null }; kcalAdjust?: number; prevBases: string[]; lastFishWeek: string | null }
export interface MenuPlan {
  version: 1; weekStart: string; inputs: MenuInputs; days: MenuDay[];
  batch: { items: BatchItem[]; pasos: string[]; minContigo: number; minSolo: number; destino: string };
  compra: ShoppingItem[]; plantas: number; avisos: string[];
  /** Tipo de cada día con el que se planificó (para reajustar a mitad de semana). Ausente en planes antiguos. */
  dayInfo?: DayInfo[];
  /** Si se reajustó a mitad de semana, desde qué día (la compra pasa a ser solo lo que falta). */
  ajustadoDesde?: string;
}

export const SLOT_ORDER: Slot[] = ['pre', 'batido', 'media_manana', 'comida', 'merienda', 'refuerzo', 'cena', 'guardia'];
const SECTION_ORDER: Section[] = ['proteina', 'hidratos', 'verdura_congelada', 'fruta', 'lacteos', 'despensa'];
const DAY_LETTER = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const COMIDA_SHARE = 0.4, CENA_SHARE = 0.35;
/** Lo que se supone que aporta una comida fuera planificada (congreso) al cuadrar kcal y proteína del día. */
export const FUERA_ESTIMATE = { kcal: 750, proteinG: 35 };
/** Una comida o cena que ni con la ración máxima llega a este tanto de su objetivo de proteína no entra en el menú. */
const MIN_REACH = 0.8;
const TUPPER: Origen[] = ['nevera', 'congelador'];

// ── Utilidades ────────────────────────────────────────────────────────────────

function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle<T>(xs: T[], r: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** Comidas cuya ración de hidratos se ajusta a las kcal; el pre (antes de entrenar) y la guardia se quedan fijos. */
const ENERGY_SLOTS: Slot[] = ['comida', 'cena', 'batido', 'media_manana', 'merienda'];
const REFUERZO_MIN_GAP = 200;
const HIDRATO_MAX = 1.6;
/** Aceite extra por comida o cena, en g (20 g ≈ 180 kcal: dos cucharadas). */
const ACEITE_MAX = 20;
const per = (ingredientId: string, qty: number) => {
  const ing = ingredientById(ingredientId)!;
  const k = ing.unit === 'g' ? qty / 100 : qty;
  return { kcal: ing.kcal * k, protein: ing.proteinG * k };
};

// ── Recetas permitidas ───────────────────────────────────────────────────────

const swapLactose = (items: RecipeItem[], on: boolean): RecipeItem[] | null => {
  if (!on) return items;
  const out: RecipeItem[] = [];
  for (const i of items) {
    const ing = ingredientById(i.ingredientId)!;
    if (!ing.tags.includes('lactosa')) { out.push(i); continue; }
    if (!ing.sinLactosaAlt) { if (i.opcional) continue; return null; }
    out.push({ ...i, ingredientId: ing.sinLactosaAlt });
  }
  return out;
};
const isExcluded = (i: RecipeItem, excl: Tag[]) => ingredientById(i.ingredientId)!.tags.some(t => excl.includes(t));
const hasExcluded = (items: RecipeItem[], excl: Tag[]) => items.some(i => isExcluded(i, excl));
/** Quita los ingredientes opcionales excluidos; los obligatorios siguen y hacen caer la receta. */
const dropOptional = (items: RecipeItem[] | null, excl: Tag[]) => items && items.filter(i => !(i.opcional && isExcluded(i, excl)));

/** Una receta con la sustitución sin lactosa aplicada y sin las variaciones que llevan algo excluido; null si no se puede comer. */
export function resolveRecipe(r: Recipe, prefs: DietPrefs): Recipe | null {
  const items = dropOptional(swapLactose(r.items, prefs.sinLactosa), prefs.exclusiones);
  if (!items || hasExcluded(items, prefs.exclusiones)) return null;
  const variations = r.variations?.flatMap(v => {
    const extra = dropOptional(swapLactose(v.extra, prefs.sinLactosa), prefs.exclusiones);
    return extra && !hasExcluded(extra, prefs.exclusiones) ? [{ ...v, extra }] : [];
  });
  if (r.variations && !variations!.length) return null;
  return { ...r, items, ...(variations ? { variations } : {}) };
}

export function allowedRecipes(prefs: DietPrefs): Recipe[] {
  return RECIPES.flatMap(r => { const x = resolveRecipe(r, prefs); return x ? [x] : []; });
}

/** Los hidratos por gramos se escalan tal cual; los que van por unidades (tortillas) a unidades enteras, mínimo 1. */
const scaleHidrato = (i: RecipeItem, f: number) =>
  ingredientById(i.ingredientId)!.unit === 'ud' ? Math.max(1, Math.round(i.qty * f)) : i.qty * f;

/** Ingredientes de una comida ya escalados (para la receta, la compra y las estimaciones). */
export function mealItems(m: Pick<Meal, 'recipeId' | 'variationId' | 'factor' | 'hidratoFactor' | 'aceiteG'>, prefs: DietPrefs): RecipeItem[] {
  const base = m.recipeId ? recipeById(m.recipeId) : undefined;
  const r = base && resolveRecipe(base, prefs);
  if (!r) return [];
  const v = r.variations?.find(x => x.id === m.variationId);
  const out = [
    ...r.items.map(i => ({ ...i, qty: i.principal ? i.qty * m.factor : i.hidrato ? scaleHidrato(i, m.hidratoFactor ?? 1) : i.qty })),
    ...(v?.extra ?? []),
  ];
  if (m.aceiteG) {
    const k = out.findIndex(i => i.ingredientId === 'aceite');
    if (k >= 0) out[k] = { ...out[k], qty: out[k].qty + m.aceiteG };
    else out.push({ ingredientId: 'aceite', qty: m.aceiteG });
  }
  return out;
}

const isFishRecipe = (r: Recipe) => r.items.some(i => ingredientById(i.ingredientId)!.tags.includes('pescado'));
const planHasFish = (p: MenuPlan) => p.days.some(d => d.meals.some(m => m.recipeId && isFishRecipe(recipeById(m.recipeId)!)));

// ── Objetivos ────────────────────────────────────────────────────────────────

export const proteinTarget = (weightKg: number) => Math.round((1.8 * weightKg) / 5) * 5;
export function kcalTarget(bmr: number | null, activeAvg: number | null): number | null {
  if (!bmr) return null;
  return Math.round(((bmr * 1.1 + (activeAvg ?? 0)) * 1.1) / 50) * 50;
}

/** Objetivo con el ajuste de la revisión de raciones. */
export const adjustedKcal = (base: number | null, adjust: number | undefined): number | null => (base == null ? null : base + (adjust ?? 0));

/** Factor del ingrediente principal para acercar la proteína de una ración al objetivo, redondeado a 10 g o media unidad. */
function proteinFactor(r: Recipe, variationId: string | undefined, targetG: number, prefs: DietPrefs = DEFAULT_DIET): number {
  const main = r.items.find(i => i.principal);
  if (!main) return 1;
  const total = mealItems({ recipeId: r.id, variationId, factor: 1 }, prefs).reduce((s, i) => s + per(i.ingredientId, i.qty).protein, 0);
  const mainP = per(main.ingredientId, main.qty).protein;
  if (mainP <= 0) return 1;
  const raw = clamp(1 + (targetG - total) / mainP, 0.7, 1.6);
  const unit = ingredientById(main.ingredientId)!.unit;
  const step = unit === 'g' ? 10 : 0.5;
  const qty = Math.max(step, Math.round((main.qty * raw) / step) * step);
  return clamp(qty / main.qty, 0.7, 1.6);
}

/** kcal de una comida al cuadrar el día: la comida fuera planificada cuenta con su estimación. */
const mealKcal = (m: Meal) => (m.origen === 'fuera' && !m.recipeId ? FUERA_ESTIMATE.kcal : m.kcal);

function estimate(m: Meal, prefs: DietPrefs): Meal {
  const items = mealItems(m, prefs);
  const t = items.reduce((s, i) => { const x = per(i.ingredientId, i.qty); return { kcal: s.kcal + x.kcal, protein: s.protein + x.protein }; }, { kcal: 0, protein: 0 });
  return { ...m, proteinG: Math.round(t.protein), kcal: Math.round(t.kcal) };
}

// ── Compra y plantas ─────────────────────────────────────────────────────────

const plural = (label: string, n: number) => (n === 1 ? label : /[aeiouk]$/.test(label) ? `${label}s` : `${label}es`);
const fmtKg = (g: number) => (g >= 1000 ? `${(Math.round(g / 100) / 10).toString().replace('.', ',')} kg` : `${Math.round(g / 10) * 10} g`);

const packCount = (size: number, qty: number) => Math.max(1, Math.ceil(qty / size - 1e-9));
/** Cómo se compra una cantidad: «2 bandejas», «7 ud», «1,2 kg» o «un poco». */
export function packLabel(id: string, qty: number): string {
  const ing = ingredientById(id)!;
  if (ing.envase) { const n = packCount(ing.envase.size, qty); return `${n} ${plural(ing.envase.label, n)}`; }
  return ing.unit === 'ud' ? `${Math.ceil(qty - 1e-9)} ud` : qty < 10 ? 'un poco' : fmtKg(qty);
}
/** La cantidad que entra en casa al comprar `qty`: envases enteros o unidades enteras. */
export function packQty(id: string, qty: number): number {
  const ing = ingredientById(id)!;
  if (ing.envase) return packCount(ing.envase.size, qty) * ing.envase.size;
  return ing.unit === 'ud' ? Math.ceil(qty - 1e-9) : Math.round(qty);
}

export function buildShopping(days: MenuDay[], prefs: DietPrefs): ShoppingItem[] {
  const sum = new Map<string, number>();
  days.forEach(d => d.meals.filter(m => m.origen !== 'fuera').forEach(m =>
    mealItems(m, prefs).forEach(i => sum.set(i.ingredientId, (sum.get(i.ingredientId) ?? 0) + i.qty))));
  return [...sum.entries()].map(([id, raw]) => {
    const ing = ingredientById(id)!;
    const qty = ing.unit === 'ud' ? Math.round(raw * 10) / 10 : Math.round(raw);
    return { ingredientId: id, nombre: ing.nombre, section: ing.section, qty, unit: ing.unit, label: packLabel(id, qty) };
  }).sort((a, b) => SECTION_ORDER.indexOf(a.section) - SECTION_ORDER.indexOf(b.section) || a.nombre.localeCompare(b.nombre, 'es'));
}

export function countPlants(days: MenuDay[], prefs: DietPrefs): number {
  const ids = new Set<string>();
  days.forEach(d => d.meals.forEach(m => mealItems(m, prefs).forEach(i => { if (ingredientById(i.ingredientId)!.tags.includes('planta')) ids.add(i.ingredientId); })));
  return ids.size;
}

// ── Batch ────────────────────────────────────────────────────────────────────

const APARATO_ORDER: Recipe['aparato'][] = ['horno', 'air_fryer', 'robot', 'sarten', 'ninguno'];
const letter = (day: string) => DAY_LETTER[weekdayOf(day) - 1];

export function describeBatch(days: MenuDay[], items: BatchItem[], prefs: DietPrefs): MenuPlan['batch'] {
  if (!items.length) return { items: [], pasos: [], minContigo: 0, minSolo: 0, destino: '' };
  const bases = [...new Set(items.map(i => i.recipeId))].map(id => resolveRecipe(recipeById(id)!, prefs)!)
    .sort((a, b) => APARATO_ORDER.indexOf(a.aparato) - APARATO_ORDER.indexOf(b.aparato) || b.minSolo - a.minSolo);
  const tuppers = items.reduce((s, i) => s + i.tuppers, 0);
  const pasos: string[] = [];
  if (bases.length > 1) pasos.push(`Empieza por ${bases[0].nombre.toLowerCase()}: mientras se hace, prepara lo demás.`);
  // Con una sola base, su nombre ya encabeza la tarjeta: no se repite en cada paso.
  const several = bases.length > 1;
  bases.forEach(b => b.pasos.forEach(p => pasos.push(several ? `${b.nombre}: ${p}` : p)));
  items.forEach(i => {
    const b = bases.find(x => x.id === i.recipeId)!;
    const v = b.variations?.find(x => x.id === i.variationId);
    const what = several ? `${b.nombre.toLowerCase()} · ${v?.nombre.toLowerCase() ?? ''}` : (v?.nombre.toLowerCase() ?? '');
    pasos.push(`${i.tuppers} ${i.tuppers === 1 ? 'tupper' : 'tuppers'} ${what} (${i.days.map(letter).join(', ')}): ${v?.paso ?? ''}`);
  });
  const groups = (o: Origen) => [...new Set(days.filter(d => d.meals.some(m => m.origen === o)).map(d => letter(d.day)))];
  const destino = (['nevera', 'congelador'] as Origen[]).filter(o => groups(o).length).map(o => `${groups(o).join(', ')} → ${o}`).join(' · ');
  return {
    items, pasos, destino,
    minContigo: bases.reduce((s, b) => s + b.minContigo, 0) + 2 * tuppers,
    minSolo: Math.max(...bases.map(b => b.minSolo)),
  };
}

// ── Generador ────────────────────────────────────────────────────────────────

interface TupperSlot { day: string; slot: Slot; origen: Origen }

/** `noBatch`: sin cocinar bases (reajuste a mitad de semana): lo que iría en tupper se cocina ese día. */
export function planMenu(i: { weekStart: string; days: DayInfo[]; prefs: DietPrefs; targets: { proteinG: number; kcal: number | null }; kcalAdjust?: number; history: MenuPlan[]; seed: string; noBatch?: boolean }): MenuPlan {
  const r = rng(i.seed);
  const prefs = i.prefs;
  const allowed = allowedRecipes(prefs);
  const kind = (k: Recipe['kind']) => allowed.filter(x => x.kind === k);
  const avisos: string[] = [];
  const days = [...i.days].sort((a, b) => a.day.localeCompare(b.day));

  // 1. Estructura de cada día y huecos de tupper.
  const skeleton: { info: DayInfo; meals: Meal[] }[] = days.map(info => {
    const wd = weekdayOf(info.day);
    const surgery = info.kind === 'cirugia_d1' || info.kind === 'cirugia_seguimiento';
    const m: Meal[] = [];
    const add = (slot: Slot, origen: Origen) => m.push({ slot, origen, factor: 1, proteinG: 0, kcal: 0 });
    if (info.earlyBox && !surgery) add('pre', 'sin_cocinar');
    add('batido', 'sin_cocinar');
    add('media_manana', 'sin_cocinar');
    if (surgery) add('comida', 'congelador');
    else if (info.kind === 'congreso') add('comida', 'fuera');
    else if (info.kind === 'trabajo' && wd <= 5) add('comida', wd <= 3 ? 'nevera' : 'congelador');
    else add('comida', 'fresco');
    add('merienda', 'sin_cocinar');
    add('cena', surgery ? 'congelador' : 'fresco');
    if (info.kind === 'cirugia_d1') { add('guardia', 'sin_cocinar'); add('guardia', 'sin_cocinar'); add('guardia', 'sin_cocinar'); }
    return { info, meals: m };
  });

  // Capacidad de nevera: lo que no cabe pasa al congelador (empezando por el día más tardío).
  const nevera = skeleton.flatMap(d => d.meals.filter(m => m.origen === 'nevera'));
  nevera.slice(prefs.neveraTuppers).forEach(m => { m.origen = 'congelador'; });
  const tupperSlots: TupperSlot[] = skeleton.flatMap(d => d.meals.filter(m => TUPPER.includes(m.origen)).map(m => ({ day: d.info.day, slot: m.slot, origen: m.origen })));
  const frozen = tupperSlots.filter(t => t.origen === 'congelador').length;
  if (!i.noBatch && frozen > prefs.congeladorTuppers) avisos.push(`No caben ${frozen - prefs.congeladorTuppers} tuppers en el congelador`);

  // 2. Bases: no repiten la semana anterior; prefieren no repetir la de antes y sumar plantas.
  const prev1 = new Set(i.history[0]?.batch.items.map(b => b.recipeId) ?? []);
  const prev2 = new Set(i.history[1]?.batch.items.map(b => b.recipeId) ?? []);
  const total = tupperSlots.length;
  const nBases = i.noBatch || total === 0 ? 0 : total <= 3 ? 1 : total <= 7 ? 2 : 3;
  let pool = shuffle(kind('base').filter(b => !prev1.has(b.id)), r);
  if (pool.length < nBases) pool = shuffle(kind('base'), r);
  pool = [...pool.filter(b => !prev2.has(b.id)), ...pool.filter(b => prev2.has(b.id))];
  const chosen: Recipe[] = [];
  const plantsOf = (b: Recipe) => new Set(mealItems({ recipeId: b.id, factor: 1 }, prefs).filter(x => ingredientById(x.ingredientId)!.tags.includes('planta')).map(x => x.ingredientId));
  const seen = new Set<string>();
  while (chosen.length < nBases && pool.length) {
    const needFrozen = frozen > 0 && !chosen.some(b => b.congelable);
    const cands = pool.filter(b => !needFrozen || b.congelable);
    const pickFrom = (cands.length ? cands : pool).slice(0, 3);
    const best = pickFrom.reduce((a, b) => ([...plantsOf(b)].filter(x => !seen.has(x)).length > [...plantsOf(a)].filter(x => !seen.has(x)).length ? b : a));
    chosen.push(best);
    plantsOf(best).forEach(x => seen.add(x));
    pool = pool.filter(b => b.id !== best.id);
  }

  // 3. Reparto de tuppers: congelador solo a bases congelables; equilibrado.
  const assign = new Map<TupperSlot, Recipe>();
  const count = new Map<string, number>(chosen.map(b => [b.id, 0]));
  const least = (cands: Recipe[]) => cands.reduce((a, b) => (count.get(b.id)! < count.get(a.id)! ? b : a));
  if (chosen.length) {
    const freezable = chosen.filter(b => b.congelable);
    tupperSlots.filter(t => t.origen === 'congelador').forEach(t => { const b = least(freezable.length ? freezable : chosen); assign.set(t, b); count.set(b.id, count.get(b.id)! + 1); });
    tupperSlots.filter(t => t.origen === 'nevera').forEach(t => { const b = least(chosen); assign.set(t, b); count.set(b.id, count.get(b.id)! + 1); });
  }
  // Variaciones: rotan dentro de cada base, evitando la del día anterior.
  const used = new Map<string, Set<string>>(); // día → recipe/variation
  const rot = new Map<string, number>(chosen.map(b => [b.id, Math.floor(r() * (b.variations?.length ?? 1))]));
  const varOf = new Map<TupperSlot, string>();
  [...tupperSlots].sort((a, b) => a.day.localeCompare(b.day) || SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot)).forEach(t => {
    const b = assign.get(t);
    if (!b) return;
    const vs = b.variations ?? [];
    const prevDay = used.get(days[days.findIndex(d => d.day === t.day) - 1]?.day ?? '') ?? new Set();
    let k = rot.get(b.id)!;
    for (let n = 0; n < vs.length && prevDay.has(`${b.id}/${vs[k % vs.length].id}`); n++) k++;
    const v = vs[k % vs.length];
    rot.set(b.id, k + 1);
    varOf.set(t, v.id);
    (used.get(t.day) ?? used.set(t.day, new Set()).get(t.day)!).add(`${b.id}/${v.id}`);
  });
  const batchMap = new Map<string, BatchItem>();
  tupperSlots.forEach(t => {
    const b = assign.get(t); if (!b) return;
    const key = `${b.id}/${varOf.get(t)}`;
    const item = batchMap.get(key) ?? { recipeId: b.id, variationId: varOf.get(t)!, tuppers: 0, days: [] };
    item.tuppers++; if (!item.days.includes(t.day)) item.days.push(t.day);
    batchMap.set(key, item);
  });

  // 4. Cenas frescas (con una de pescado si toca) y comidas de fin de semana.
  const k = prefs.pescadoCadaSemanas;
  const fishDue = k > 0 && i.history.slice(0, k - 1).every(h => !planHasFish(h));
  const fishCenas = shuffle(kind('cena').filter(c => isFishRecipe(c)), r);
  const otherCenas = shuffle(kind('cena').filter(c => !isFishRecipe(c)), r);
  const freshCenaDays = skeleton.filter(d => d.meals.some(m => m.slot === 'cena' && m.origen === 'fresco'));
  const fishDay = fishDue && fishCenas.length && freshCenaDays.length ? freshCenaDays[Math.floor(r() * freshCenaDays.length)].info.day : null;
  const comidaTarget = i.targets.proteinG * COMIDA_SHARE, cenaTarget = i.targets.proteinG * CENA_SHARE;
  const maxP = (c: Recipe) => estimate({ slot: 'cena', origen: 'fresco', recipeId: c.id, factor: proteinFactor(c, undefined, 1e6, prefs), proteinG: 0, kcal: 0 }, prefs).proteinG;
  const reaching = (list: Recipe[], target: number) => { const ok = list.filter(c => maxP(c) >= MIN_REACH * target); return ok.length ? ok : list; };
  const fishOk = reaching(fishCenas, cenaTarget), otherOk = reaching(otherCenas, cenaTarget);
  let ci = 0;
  const finde = reaching(shuffle(kind('comida_finde'), r), comidaTarget);
  let fi = 0;
  const snacks = shuffle(kind('snack'), r);
  const guardias = snacks.filter(s => s.guardia).length ? snacks.filter(s => s.guardia) : snacks;
  const pres = shuffle(kind('pre'), r);
  const batido = kind('batido')[0];
  let si = 0, gi = 0, pi = 0;

  const baseFactor = new Map(chosen.map(b => [b.id, proteinFactor(b, undefined, comidaTarget, prefs)]));

  skeleton.forEach(d => d.meals.forEach(m => {
    const t = tupperSlots.find(x => x.day === d.info.day && x.slot === m.slot);
    if (t && assign.get(t)) { const b = assign.get(t)!; m.recipeId = b.id; m.variationId = varOf.get(t); m.factor = baseFactor.get(b.id)!; return; }
    if (TUPPER.includes(m.origen)) { m.origen = 'fresco'; } // sin bases posibles: se cocina en el día
    if (m.origen === 'fuera') return;
    if (m.slot === 'cena') {
      const c = d.info.day === fishDay ? fishOk[0] : otherOk[ci++ % Math.max(1, otherOk.length)];
      // Si la comida del día es fuera (congreso), la cena intenta cubrir lo que esa comida no aporta.
      const fueraGap = d.meals.some(x => x.slot === 'comida' && x.origen === 'fuera') ? Math.max(0, comidaTarget - FUERA_ESTIMATE.proteinG) : 0;
      if (c) { m.recipeId = c.id; m.factor = proteinFactor(c, undefined, cenaTarget + fueraGap, prefs); }
    } else if (m.slot === 'comida') {
      const c = finde[fi++ % Math.max(1, finde.length)];
      if (c) { m.recipeId = c.id; m.factor = proteinFactor(c, undefined, comidaTarget, prefs); }
    } else if (m.slot === 'media_manana' || m.slot === 'merienda') {
      const s = snacks[si++ % Math.max(1, snacks.length)]; if (s) m.recipeId = s.id;
    } else if (m.slot === 'guardia') {
      const s = guardias[gi++ % Math.max(1, guardias.length)]; if (s) m.recipeId = s.id;
    } else if (m.slot === 'pre') {
      const s = pres[pi++ % Math.max(1, pres.length)]; if (s) m.recipeId = s.id;
    } else if (m.slot === 'batido' && batido) m.recipeId = batido.id;
  }));
  // Huecos que se quedaron sin receta (exclusiones muy amplias) desaparecen, salvo «fuera».
  skeleton.forEach(d => { d.meals = d.meals.filter(m => m.recipeId || m.origen === 'fuera'); });

  // 5. Acercarse a las kcal: un solo factor de hidratos para la semana en comida, cena, batido y tentempiés
  //    (el pre y la guardia no se tocan); si aun así falta, aceite de oliva en comida y cena.
  let menuDays: MenuDay[] = skeleton.map(d => ({ day: d.info.day, meals: d.meals.map(m => estimate(m, prefs)) }));
  if (i.targets.kcal) {
    const target = i.targets.kcal;
    const nDays = Math.max(1, menuDays.length);
    const avgOf = (ds: MenuDay[]) => ds.reduce((s, d) => s + d.meals.reduce((a, m) => a + mealKcal(m), 0), 0) / nDays;
    const scalable = (m: Meal) => !!m.recipeId && ENERGY_SLOTS.includes(m.slot);
    const hidratoKcal = menuDays.flatMap(d => d.meals.filter(scalable)).reduce((s, m) =>
      s + mealItems(m, prefs).filter(x => x.hidrato).reduce((a, x) => a + per(x.ingredientId, x.qty).kcal, 0), 0) / nDays;
    if (hidratoKcal > 0) {
      const hf = Math.round(clamp(1 + (target - avgOf(menuDays)) / hidratoKcal, 0.7, HIDRATO_MAX) * 20) / 20;
      if (hf !== 1) menuDays = menuDays.map(d => ({ day: d.day, meals: d.meals.map(m => (scalable(m) ? estimate({ ...m, hidratoFactor: hf }, prefs) : m)) }));
    }
    const gap = target - avgOf(menuDays);
    const mains = menuDays.flatMap(d => d.meals.filter(m => m.recipeId && (m.slot === 'comida' || m.slot === 'cena'))).length / nDays;
    if (gap > 50 && mains > 0) {
      const oil = Math.min(ACEITE_MAX, Math.round(((gap / mains) * 100) / 884 / 5) * 5);
      if (oil > 0) menuDays = menuDays.map(d => ({ day: d.day, meals: d.meals.map(m => (m.recipeId && (m.slot === 'comida' || m.slot === 'cena') ? estimate({ ...m, aceiteG: oil }, prefs) : m)) }));
    }
  }

  // 6. Si aún falta, un refuerzo (~450–500 kcal) los días con menos kcal; y si ni así llega, se avisa.
  if (i.targets.kcal) {
    const target = i.targets.kcal;
    const nDays = Math.max(1, menuDays.length);
    const dayK = (d: MenuDay) => d.meals.reduce((a, m) => a + mealKcal(m), 0);
    const avg = () => menuDays.reduce((s, d) => s + dayK(d), 0) / nDays;
    const refuerzos = shuffle(kind('refuerzo'), r).map(x => estimate({ slot: 'refuerzo', origen: 'sin_cocinar', recipeId: x.id, factor: 1, proteinG: 0, kcal: 0 }, prefs));
    const gap = target - avg();
    if (gap > REFUERZO_MIN_GAP && refuerzos.length) {
      const perRef = refuerzos.reduce((s, m) => s + m.kcal, 0) / refuerzos.length;
      const n = Math.min(nDays, Math.max(1, Math.round((gap * nDays) / perRef)));
      const pick = new Set([...menuDays].sort((a, b) => dayK(a) - dayK(b) || a.day.localeCompare(b.day)).slice(0, n).map(d => d.day));
      let k = 0;
      menuDays = menuDays.map(d => (pick.has(d.day)
        ? { day: d.day, meals: [...d.meals, refuerzos[k++ % refuerzos.length]].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot)) }
        : d));
    }
    const short = target - avg();
    if (short > 150) {
      const reach = Math.round(avg() / 50) * 50;
      avisos.push(`El menú se queda en ~${reach >= 1000 ? `${Math.floor(reach / 1000)}.${String(reach % 1000).padStart(3, '0')}` : reach} kcal de media, ${Math.round(short / 50) * 50} por debajo del objetivo.`);
    }
  }

  const items = [...batchMap.values()];
  const plan: MenuPlan = {
    version: 1, weekStart: i.weekStart,
    inputs: {
      prefs, targets: i.targets, ...(i.kcalAdjust ? { kcalAdjust: i.kcalAdjust } : {}),
      prevBases: [...new Set([...prev1, ...prev2])],
      lastFishWeek: fishDay ? i.weekStart : (i.history.find(planHasFish)?.weekStart ?? null),
    },
    days: menuDays,
    batch: describeBatch(menuDays, items, prefs),
    compra: buildShopping(menuDays, prefs),
    plantas: countPlants(menuDays, prefs),
    avisos,
    dayInfo: days,
  };
  return plan;
}

// ── Cambiar una base o una cena ──────────────────────────────────────────────

/** Recalcula batch, compra y plantas a partir de las comidas. */
function rebuild(p: MenuPlan, days: MenuDay[]): MenuPlan {
  const prefs = p.inputs.prefs;
  const map = new Map<string, BatchItem>();
  days.forEach(d => d.meals.filter(m => TUPPER.includes(m.origen) && m.recipeId).forEach(m => {
    const key = `${m.recipeId}/${m.variationId}`;
    const it = map.get(key) ?? { recipeId: m.recipeId!, variationId: m.variationId ?? '', tuppers: 0, days: [] };
    it.tuppers++; if (!it.days.includes(d.day)) it.days.push(d.day);
    map.set(key, it);
  }));
  return { ...p, days, batch: describeBatch(days, [...map.values()], prefs), compra: buildShopping(days, prefs), plantas: countPlants(days, prefs) };
}

export function swapRecipe(plan: MenuPlan, target: { kind: 'base'; recipeId: string } | { kind: 'cena'; day: string }, seed: string): MenuPlan {
  const r = rng(seed);
  const prefs = plan.inputs.prefs;
  const allowed = allowedRecipes(prefs);
  const inWeek = new Set(plan.days.flatMap(d => d.meals.map(m => m.recipeId)).filter(Boolean) as string[]);

  if (target.kind === 'cena') {
    const day = plan.days.find(d => d.day === target.day);
    const cur = day?.meals.find(m => m.slot === 'cena' && m.origen === 'fresco');
    if (!day || !cur?.recipeId) return plan;
    const wasFish = isFishRecipe(recipeById(cur.recipeId)!);
    const cands = shuffle(allowed.filter(c => c.kind === 'cena' && isFishRecipe(c) === wasFish && !inWeek.has(c.id)), r);
    if (!cands.length) return plan;
    const c = cands[0];
    const meal = estimate({ ...cur, recipeId: c.id, variationId: undefined, factor: proteinFactor(c, undefined, plan.inputs.targets.proteinG * CENA_SHARE, prefs) }, prefs);
    const days = plan.days.map(d => (d.day !== target.day ? d : { ...d, meals: d.meals.map(m => (m === cur ? meal : m)) }));
    return rebuild(plan, days);
  }

  const slots = plan.days.flatMap(d => d.meals.filter(m => m.recipeId === target.recipeId && TUPPER.includes(m.origen)).map(m => ({ day: d.day, m })));
  if (!slots.length) return plan;
  const needFrozen = slots.some(s => s.m.origen === 'congelador');
  const cands = shuffle(allowed.filter(b => b.kind === 'base' && !inWeek.has(b.id) && !plan.inputs.prevBases.includes(b.id) && (!needFrozen || b.congelable)), r);
  if (!cands.length) return plan;
  const b = cands[0];
  const vs = b.variations ?? [];
  const factor = proteinFactor(b, undefined, plan.inputs.targets.proteinG * COMIDA_SHARE, prefs);
  const replaced = new Map<Meal, Meal>();
  let k = Math.floor(r() * Math.max(1, vs.length));
  let prevDay = '', prevVar = '';
  slots.sort((a, c) => a.day.localeCompare(c.day)).forEach(s => {
    if (vs.length > 1 && prevDay && vs[k % vs.length].id === prevVar && s.day !== prevDay) k++;
    const v = vs[k % vs.length];
    replaced.set(s.m, estimate({ ...s.m, recipeId: b.id, variationId: v?.id, factor }, prefs));
    prevDay = s.day; prevVar = v?.id ?? ''; k++;
  });
  const days = plan.days.map(d => ({ ...d, meals: d.meals.map(m => replaced.get(m) ?? m) }));
  return rebuild(plan, days);
}
