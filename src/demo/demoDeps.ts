import { daysWithData, findInsights, type DayFeatures } from '@domain/patterns.ts';
import type { Activity, ContextKind } from '@domain/activities.ts';
import { DEFAULT_SETTINGS, type AjustesDeps, type Person, type Settings } from '../ajustes/AjustesScreen';
import type { SemanaDeps, MeTime } from '../semana/SemanaScreen';
import type { WeekPlanRow } from '../data/weekRepo';
import { buildWeek, shiftDay } from '@domain/week.ts';
import { planDay } from '@domain/notifications.ts';
import { drinkById } from '@domain/drinks.ts';
import { weeklyReview } from '@domain/weeklyReview.ts';
import type { Supplement } from '@domain/supplements.ts';
import { USER_TEMPLATE } from './template';
import type { HoySource } from '../hoy/HoyContainer';
import { weekStartOf } from '../data/hoyRepo';
import type { EntrenoDeps } from '../entreno/EntrenoScreen';
import type { CuerpoDeps } from '../cuerpo/deps';
import type { ComidaDeps } from '../comida/deps';
import type { PantryMove } from '@domain/pantry.ts';
import { rationReview, type RationSettings } from '@domain/rationReview.ts';
import type { MealOut } from '@domain/mealOut.ts';
import { replanFrom } from '@domain/menuReplan.ts';
import { DEFAULT_DIET, planMenu, type MenuPlan } from '@domain/menuPlan.ts';
import { dayInfos } from '@domain/planWeek.ts';
import type { ArmMode, Measurement } from '@domain/bodyMeasure.ts';
import type { StrengthSessionView, WodExerciseRow, WodView } from '../data/entrenoRepo';
import { weekdayOf } from '@domain/week.ts';

/** Datos en memoria para ver la app sin Supabase (modo demostración). */
const store = {
  weeks: new Map<string, { acts: Activity[]; ctx: Record<string, ContextKind>; version: number; specialsOnly?: boolean }>(),
  meTime: new Map<string, MeTime[]>(),
};

let demoRation: RationSettings | undefined;
export const demoSemanaDeps: SemanaDeps = {
  async loadWeek(weekStart) {
    const w = store.weeks.get(weekStart);
    const allBlocks = [...store.weeks.values()].flatMap(x => x.acts.filter(a => a.kind === 'cirugia' || a.kind === 'congreso'));
    const saved = w && !w.specialsOnly ? w : null;
    return {
      plan: saved ? { id: weekStart, week_start: weekStart, version: saved.version } : null,
      activities: saved ? saved.acts.filter(a => a.kind !== 'cirugia' && a.kind !== 'congreso') : [],
      blocks: allBlocks,
      contexts: w?.ctx ?? {},
      specialsOnly: Boolean(w?.specialsOnly),
    };
  },
  async loadTemplate() { return demoTemplate; },
  async saveWeek(weekStart, acts, ctx): Promise<WeekPlanRow> {
    const v = (store.weeks.get(weekStart)?.version ?? 0) + 1;
    store.weeks.set(weekStart, { acts, ctx, version: v });
    return { id: weekStart, week_start: weekStart, version: v };
  },
  async saveSpecialDays(weekStart, blocks, ctx): Promise<WeekPlanRow> {
    const prev = store.weeks.get(weekStart);
    const v = (prev?.version ?? 0) + 1;
    const keep = prev && !prev.specialsOnly ? prev.acts.filter(a => a.kind !== 'cirugia' && a.kind !== 'congreso') : [];
    store.weeks.set(weekStart, { acts: [...keep, ...blocks], ctx, version: v, specialsOnly: prev ? prev.specialsOnly : true });
    return { id: weekStart, week_start: weekStart, version: v };
  },
  async generateWeek(weekStart) {
    const w = store.weeks.get(weekStart)!;
    const blocks = [...store.weeks.values()].flatMap(x => x.acts.filter(a => a.kind === 'cirugia' || a.kind === 'congreso'));
    const own = w.acts.filter(a => a.kind !== 'cirugia' && a.kind !== 'congreso');
    const tplFromOwn: Record<number, Activity[]> = {};
    const week = buildWeek(weekStart, tplFromOwn, blocks, w.ctx);
    const acts = [...own.filter(a => !(w.ctx[a.day] && a.kind === 'trabajo')), ...week];
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const d = shiftDay(weekStart, i);
      count += planDay(d, acts, w.ctx[d], 78, { wake: '06:15', disconnect: '22:00', workStart: '08:30', workEnd: '18:00', disabled: [] },
        { personsDue: [], meTime: (store.meTime.get(weekStart) ?? []).filter(m => m.day === d), boxToday: false }).length;
    }
    // Como en generate-week: con la semana empezada y menú, se reajusta desde hoy y se conserva lo comprado.
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    const stored = demoMenus.get(weekStart);
    const midWeek = !!stored && today >= weekStart && today <= shiftDay(weekStart, 6);
    if (midWeek) {
      const days = Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i)).filter(d => d >= today);
      const fresh = planMenu({ weekStart, days: dayInfos(days, acts, w.ctx), prefs: DEFAULT_DIET, targets: { proteinG: 140, kcal: 2800 }, history: [], seed: `${weekStart}/${today}`, noBatch: true });
      const r = replanFrom(stored!, fresh, today);
      demoMenus.set(weekStart, r.plan);
      return { count, menu: r.cambios.length > 0, replanned: r.cambios.length > 0 };
    }
    demoMenus.set(weekStart, demoMenu(weekStart, acts, w.ctx));
    demoChecks.set(weekStart, new Set());
    return { count, menu: true };
  },
  async loadMeTime(weekStart) { return store.meTime.get(weekStart) ?? []; },
  async saveMeTime(weekStart, items) { store.meTime.set(weekStart, items); },
  async loadRation(today) {
    const weights = Array.from({ length: 22 }, (_, k) => ({ day: shiftDay(today, k - 21), weight_kg: k % 3 === 1 ? null : Math.round((77.4 + k * 0.006) * 10) / 10 }));
    return { review: rationReview(weights, demoRation?.since ?? shiftDay(today, -21), today), settings: demoRation };
  },
  async saveRation(r) { demoRation = r; },
  async loadPatterns(today) {
    // 75 días inventados con efectos reales metidos a propósito: cafeína de tarde → menos sueño; entrenar → VFC algo más baja al día siguiente; 3 cirugías.
    const days: DayFeatures[] = Array.from({ length: 75 }, (_, k) => {
      const w = Math.sin(k * 1.3) * 0.5 + Math.cos(k * 0.7) * 0.5;
      return { day: shiftDay(today, k - 74), trainingMin: k % 7 < 5 ? 60 : 0, surgery: k % 23 === 10, meTime: k % 6 === 0, lateCaffeineMg: k % 3 === 0 ? 80 : 0, waterPct: 0.8 + w * 0.15 };
    });
    days.forEach((d, k) => {
      const prev = days[k - 1];
      d.sleepMin = Math.round(425 + Math.sin(k * 2.1) * 12 - (prev?.lateCaffeineMg ? 38 : 0));
      const afterSurgery = [1, 2, 3].map(n => days[k - n]?.surgery ? n : 0).find(Boolean);
      d.hrvMs = Math.round(58 + Math.cos(k * 1.7) * 3 - (prev?.trainingMin ? 4 : 0) - (afterSurgery ? 14 - afterSurgery * 4 : 0));
    });
    return { daysWithData: daysWithData(days), insights: findInsights(days) };
  },
  async loadReview(weekStart) {
    return weeklyReview({
      weekStart, acts: buildWeek(weekStart, demoTemplate, [], {}), wake: '06:15', disconnect: '22:00',
      healthDays: Array.from({ length: 6 }, (_, i) => ({ day: shiftDay(weekStart, i), sleep_min: [431, 402, 455, 380, 418, 470][i] })),
      workouts: [0, 1, 3].map(i => ({ start_at: `${shiftDay(weekStart, i)}T06:00:00Z`, end_at: `${shiftDay(weekStart, i)}T07:00:00Z`, type: 'HIIT' })),
      contacts: [{ person_id: 'p1', at: `${shiftDay(weekStart, 2)}T18:00:00Z` }],
      meTime: [{ day: shiftDay(weekStart, 5) }],
      supplements: demoSupps, supplementLogs: [0, 1, 2, 4, 5].map(i => ({ supplement_id: 'sup1', day: shiftDay(weekStart, i) })),
      weight: { avgKg: 78.3, prevAvgKg: 78, pctPerWeek: 0.38, status: 'en_rango' },
    });
  },
};

const water: { day: string; ml: number; drink: string; caffeine_mg: number }[] = [];
const contacts: { person_id: string; at: string }[] = [];
const suppLogs: { supplement_id: string; day: string }[] = [];

/** 56 días de Salud inventados pero verosímiles: pasos, sueño, FC en reposo, VFC y pesajes cada 2 días con subida lenta. */
function demoHealth(day: string) {
  return Array.from({ length: 56 }, (_, k) => {
    const n = 55 - k; // días atrás
    const d = shiftDay(day, -n);
    const w = Math.sin(k * 1.7) * 0.5 + Math.cos(k * 0.9) * 0.5; // -1..1, determinista
    return {
      day: d,
      steps: n === 0 ? 6480 : Math.round(9200 + w * 2600),
      sleep_min: n === 0 ? undefined : Math.round(420 + w * 35),
      rhr: Math.round(52 - k * 0.04 + w * 2),
      hrv_ms: Math.round(56 + k * 0.08 + w * 6),
      weight_kg: k % 2 === 0 ? Math.round((77.2 + k * 0.022 + w * 0.15) * 10) / 10 : undefined,
    };
  });
}

const demoOuts: MealOut[] = [];
export const demoHoySource: HoySource = {
  async loadRaw(day) {
    const ws = weekStartOf(day);
    const week = await demoSemanaDeps.loadWeek(ws);
    return {
      day, week, template: USER_TEMPLATE,
      healthDays: demoHealth(day),
      workouts: [{ start_at: `${day}T09:12:00.000Z`, end_at: `${day}T10:05:00.000Z`, type: 'HIIT', avg_hr: 138, source: 'Polar' }],
      waterLogs: water.filter(w => w.day === day),
      persons: [{ id: 'p1', name: 'Mamá', every_days: 5 }, { id: 'p2', name: 'Luis', every_days: 10 }],
      contacts: [{ person_id: 'p1', at: `${shiftDay(day, -6)}T18:00:00Z` }, { person_id: 'p2', at: `${shiftDay(day, -3)}T18:00:00Z` }, ...contacts],
      meTime: (store.meTime.get(ws) ?? []).map(m => ({ day: m.day, start: m.start, label: m.label })),
      fallbackWeightKg: 78,
      supplements: demoSupps, supplementLogs: suppLogs,
      menu: (await demoComidaDeps.load(ws)).plan,
      nextMenu: (await demoComidaDeps.load(shiftDay(ws, 7))).plan,
      mealsOut: demoOuts.filter(o => o.day === day),
    };
  },
  async saveMealOut(o) { const i = demoOuts.findIndex(x => x.day === o.day && o.slot !== null && x.slot === o.slot); if (i >= 0) demoOuts.splice(i, 1); demoOuts.push(o); },
  async removeMealOut(day, slot) { const i = demoOuts.findIndex(x => x.day === day && x.slot === slot); if (i >= 0) demoOuts.splice(i, 1); },
  async estimateMeal() { await new Promise(r => setTimeout(r, 600)); return { plato: 'Plato de ejemplo (demo)', kcal: 750, proteinG: 35, confianza: 'media' }; },
  async acceptMove() { /* en demo no se guarda */ },
  async addDrink(day, id) { const d = drinkById(id)!; water.push({ day, ml: d.ml, drink: d.id, caffeine_mg: d.caffeineMg }); },
  async markContacted(id) { contacts.push({ person_id: id, at: new Date().toISOString() }); },
  async markSupplement(day, id) { suppLogs.push({ supplement_id: id, day }); },
};

let demoSettings: Settings | null = { ...DEFAULT_SETTINGS, sex: 'm', height_cm: 178, fallback_weight_kg: 78 };
let demoTemplate: Record<number, Activity[]> = USER_TEMPLATE;
let demoSupps: Supplement[] = [{ id: 'sup1', name: 'Creatina monohidrato', dose: '5 g', moment: 'post_entreno', active: true }];
let demoPersons: Person[] = [{ id: 'p1', name: 'Mamá', every_days: 5 }, { id: 'p2', name: 'Luis', every_days: 10 }];

export const demoAjustesDeps: AjustesDeps = {
  async loadSettings() { return demoSettings; },
  async saveSettings(s) { demoSettings = s; },
  async loadPersons() { return demoPersons; },
  async addPerson(p) { const n = { id: crypto.randomUUID(), ...p }; demoPersons = [...demoPersons, n]; return n; },
  async removePerson(id) { demoPersons = demoPersons.filter(p => p.id !== id); },
  async loadTemplate() { return demoTemplate; },
  async saveTemplate(t) { demoTemplate = t; },
  async loadSupplements() { return demoSupps; },
  async addSupplement(x) { const n = { id: crypto.randomUUID(), active: true, ...x }; demoSupps = [...demoSupps, n]; return n; },
  async removeSupplement(id) { demoSupps = demoSupps.filter(x => x.id !== id); },
  pushState: () => 'unsupported',
  async subscribe() { return 'unsupported'; },
};

// ── Entreno (demo): un WOD por revisar y dos confirmados, relativos a hoy ──

let demoWods: WodView[] | null = null;
let demoStrength: StrengthSessionView[] = [];
const dx = (id: string, o: Partial<WodExerciseRow>): WodExerciseRow => ({
  id, blockIdx: 0, blockType: 'fuerza', blockFormat: '', ord: 0, name: '', pattern: 'otro', groups: [], sets: null, reps: null, load: null, ...o,
});
function seedWods(today: string): WodView[] {
  const ws = shiftDay(today, 1 - weekdayOf(today));
  const d = (n: number) => { const x = shiftDay(ws, n); return x > today ? today : x; };
  return [
    { id: 'dw1', day: d(0), status: 'confirmado', sets: [{ exerciseId: 'x1', setIdx: 0, kg: 80, reps: 5 }], exercises: [
      dx('x1', { blockFormat: '5x5 @75%', name: 'Back Squat', pattern: 'sentadilla', groups: ['cuadriceps', 'gluteo'], sets: 5, reps: '5', load: '75%' }),
      dx('x2', { blockIdx: 1, blockType: 'metcon', blockFormat: 'AMRAP 12', name: 'Wall Ball', pattern: 'sentadilla', groups: ['cuadriceps', 'gluteo', 'hombro'], sets: 4, reps: '15', load: '9 kg' }),
      dx('x3', { blockIdx: 1, blockType: 'metcon', blockFormat: 'AMRAP 12', ord: 1, name: 'Pull-up', pattern: 'tiron', groups: ['espalda', 'biceps'], sets: 4, reps: '10' }),
    ] },
    { id: 'dw2', day: d(1), status: 'confirmado', sets: [], exercises: [
      dx('y1', { blockFormat: 'EMOM 10', name: 'Power Clean', pattern: 'olimpico', groups: ['gluteo', 'isquios', 'espalda', 'hombro', 'cuadriceps'], sets: 5, reps: '2', load: '70%' }),
      dx('y2', { blockIdx: 1, blockType: 'accesorio', blockFormat: '3 series', name: 'Strict Press', pattern: 'empuje', groups: ['hombro', 'triceps'], sets: 3, reps: '8' }),
    ] },
    { id: 'dw3', day: d(2), status: 'pendiente', sets: [], exercises: [
      dx('z1', { blockFormat: '4x6', name: 'Romanian Deadlift', pattern: 'bisagra', groups: ['isquios', 'gluteo'], sets: 4, reps: '6', load: '60%' }),
      dx('z2', { blockIdx: 1, blockType: 'metcon', blockFormat: 'For time', name: 'Thruster', pattern: 'empuje', groups: ['cuadriceps', 'gluteo', 'hombro'], sets: 3, reps: '21-15-9', load: '40 kg' }),
    ] },
  ];
}

export const demoEntrenoDeps: EntrenoDeps = {
  async load(today) {
    demoWods ??= seedWods(today);
    const ws = shiftDay(today, 1 - weekdayOf(today));
    const from = shiftDay(ws, -1), to = shiftDay(ws, 6);
    const sorted = [...demoWods].sort((a, b) => a.day.localeCompare(b.day));
    return { today, weekStart: ws, pending: sorted.filter(w => w.status === 'pendiente'), confirmed: sorted.filter(w => w.status === 'confirmado' && w.day >= from && w.day <= to),
      strength: [...demoStrength].sort((a, b) => b.day.localeCompare(a.day)), acts: [], sleepByDay: {}, workEnd: '18:00' };
  },
  async confirm(i) {
    const exercises = i.exercises.map((e, k) => ({ ...e, id: `${i.wodId}-${k}` }));
    const sets = i.sets.map(s => ({ exerciseId: exercises[s.ex].id, setIdx: s.setIdx, kg: s.kg, reps: s.reps }));
    demoWods = (demoWods ?? []).map(w => (w.id === i.wodId ? { ...w, day: i.day, status: 'confirmado' as const, exercises, sets } : w));
  },
  async remove(id) { demoWods = (demoWods ?? []).filter(w => w.id !== id); },
  async startStrength(day, plan) {
    const id = `fz-${day}`;
    demoStrength = [...demoStrength.filter(s => s.day !== day), { id, day, status: 'en_curso', plan, sets: [] }];
    return id;
  },
  async finishStrength(id, plan, sets) {
    demoStrength = demoStrength.map(s => (s.id === id ? { ...s, status: 'hecha' as const, plan, sets } : s));
  },
  async discardStrength(id) { demoStrength = demoStrength.filter(s => s.id !== id); },
};

// ── Cuerpo (demo): 90 días de peso inventado con una subida suave, dos mediciones y un perfil inventados. ──
const demoMeasures: Measurement[] = [];
let demoArmMode: ArmMode | null = null;
export const demoCuerpoDeps: CuerpoDeps = {
  async load(today) {
    if (!demoMeasures.length) {
      demoMeasures.push(
        { day: shiftDay(today, -35), neck_cm: 38.5, shoulders_cm: 116, waist_cm: 86, chest_cm: 98, arm_cm: 34.5, arm_mode: 'contraido', hip_cm: 97, thigh_cm: 56, calf_cm: 37.5 },
        { day: shiftDay(today, -12), neck_cm: 39, shoulders_cm: 119, waist_cm: 84, chest_cm: 101, arm_cm: 36, arm_mode: 'contraido', hip_cm: 97.5, thigh_cm: 57.5, calf_cm: 38 },
      );
      demoArmMode = 'contraido';
    }
    const health = Array.from({ length: 100 }, (_, k) => {
      const day = shiftDay(today, k - 99);
      const kg = 76 + k * 0.025 + Math.sin(k * 1.7) * 0.35;
      return { day, weight_kg: k % 4 === 2 ? null : Math.round(kg * 10) / 10, fat_pct: k % 4 === 2 ? null : Math.round((17.5 + Math.cos(k) * 0.4) * 10) / 10 };
    });
    return { health, measures: [...demoMeasures].sort((a, b) => a.day.localeCompare(b.day)), armMode: demoArmMode, profile: { sex: 'm', heightCm: 178 } };
  },
  async saveMeasure(m) {
    const i = demoMeasures.findIndex(x => x.day === m.day);
    if (i >= 0) demoMeasures[i] = m; else demoMeasures.push(m);
  },
  async saveArmMode(mode) { demoArmMode = mode; },
};

// ── Comida (demo): menú generado en memoria con la semana de la demo y objetivos inventados. ──
const demoMenus = new Map<string, MenuPlan>();
const demoChecks = new Map<string, Set<string>>();
const demoMoves: PantryMove[] = [];
function demoMenu(weekStart: string, acts: Activity[], ctx: Record<string, ContextKind>): MenuPlan {
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i));
  const prev = demoMenus.get(shiftDay(weekStart, -7));
  return planMenu({ weekStart, days: dayInfos(days, acts, ctx), prefs: DEFAULT_DIET, targets: { proteinG: 140, kcal: 2800 }, history: prev ? [prev] : [], seed: weekStart });
}
export const demoComidaDeps: ComidaDeps = {
  async load(weekStart) {
    if (!demoMenus.has(weekStart)) {
      demoMenus.set(weekStart, demoMenu(weekStart, buildWeek(weekStart, USER_TEMPLATE, [], {}), {}));
    }
    return { weekStart, plan: demoMenus.get(weekStart)!, checked: [...(demoChecks.get(weekStart) ?? [])], moves: [...demoMoves], plans: [...demoMenus.values()], outs: [] };
  },
  async savePlan(weekStart, plan) {
    demoMenus.set(weekStart, plan);
    const ids = new Set(plan.compra.map(c => c.ingredientId));
    const kept = [...(demoChecks.get(weekStart) ?? [])].filter(id => ids.has(id));
    demoChecks.set(weekStart, new Set(kept));
    return kept;
  },
  async toggleCheck(weekStart, id, on, purchase) {
    const s = demoChecks.get(weekStart) ?? new Set<string>();
    if (on) s.add(id); else s.delete(id);
    demoChecks.set(weekStart, s);
    if (on && purchase) demoMoves.push({ ingredientId: id, day: purchase.day, kind: 'compra', qty: purchase.qty, weekStart, at: new Date().toISOString() });
    if (!on) for (let i = demoMoves.length - 1; i >= 0; i--) if (demoMoves[i].kind === 'compra' && demoMoves[i].weekStart === weekStart && demoMoves[i].ingredientId === id) demoMoves.splice(i, 1);
  },
  async setStock(id, qty, day) {
    demoMoves.push({ ingredientId: id, day, kind: 'ajuste', qty, at: new Date().toISOString() });
  },
};
