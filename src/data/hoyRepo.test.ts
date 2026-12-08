import { composeHoyData } from './hoyRepo';
import type { Activity } from '@domain/activities.ts';
import { shiftDay } from '@domain/week.ts';

const tpl: Record<number, Activity[]> = { 2: [{ id: 'cf', day: '', kind: 'crossfit', optional: false, details: {} }, { id: 'tr', day: '', kind: 'trabajo', optional: false, details: {} }] };
const base = {
  day: '2026-12-08', week: { plan: null, activities: [], blocks: [], contexts: {} }, template: tpl,
  healthDays: [] as { day: string; sleep_min?: number; weight_kg?: number }[], workouts: [], waterLogs: [] as { day: string; ml: number }[],
  persons: [], contacts: [], meTime: [], fallbackWeightKg: 75,
  supplements: [] as import('@domain/supplements.ts').Supplement[], supplementLogs: [] as { supplement_id: string; day: string }[],
};

test('sin plan guardado usa la plantilla', () => {
  expect(composeHoyData(base).acts.map(a => a.kind)).toEqual(['crossfit', 'trabajo']);
});
test('el sueño se toma de hoy o, si no hay, de ayer', () => {
  expect(composeHoyData({ ...base, healthDays: [{ day: '2026-12-07', sleep_min: 410 }] }).health?.sleep_min).toBe(410);
  expect(composeHoyData(base).health).toBeNull();
});
test('objetivo de agua con el último peso de Salud y el entreno del día', () => {
  expect(composeHoyData({ ...base, healthDays: [{ day: '2026-12-01', weight_kg: 80 }] }).targetMl).toBe(3400);
  expect(composeHoyData(base).targetMl).toBe(3250);
});
test('suma el agua de hoy', () => {
  expect(composeHoyData({ ...base, waterLogs: [{ day: '2026-12-08', ml: 250 }, { day: '2026-12-08', ml: 500 }, { day: '2026-12-07', ml: 999 }] }).waterMl).toBe(750);
});

test('aceptar un movimiento conserva los días del congreso en la semana siguiente y no copia bloques ajenos', async () => {
  const { acceptMove } = await import('./hoyRepo');
  const { expandCongress } = await import('@domain/week.ts');
  const inserted: { table: string; rows: Record<string, unknown>[] }[] = [];
  const db = {
    async select() { return []; },
    async upsert(_t: string, row: Record<string, unknown>) { return { id: 'plan-1', ...row }; },
    async insert(table: string, rows: Record<string, unknown>[]) { inserted.push({ table, rows }); },
    async remove() {},
    async rpc(_fn: string, args: Record<string, unknown>) { inserted.push({ table: 'activity', rows: args.p_activities as Record<string, unknown>[] }); return { id: 'plan-1', version: 1 }; },
  };
  const own = expandCongress('2026-12-10', '2026-12-15', 'nada', false);      // empieza esta semana, acaba la siguiente
  const prev = expandCongress('2026-12-03', '2026-12-08', 'nada', false);     // empezó la semana anterior
  const raw = { ...base, day: '2026-12-08', week: { plan: { id: 'plan-1', week_start: '2026-12-07', version: 1 }, activities: [], blocks: [...own, ...prev], contexts: {} } };
  const m = { kind: 'unplanned' as const, workout: { start_at: '2026-12-08T17:00:00Z', end_at: '2026-12-08T18:00:00Z', type: 'HIIT' } };
  await acceptMove(raw as never, m as never, db);
  const days = inserted.find(c => c.table === 'activity')!.rows.filter(r => r.kind === 'congreso').map(r => String(r.day)).sort();
  expect(days).toEqual(own.map(a => a.day));
});

test('bebidas: las que tienen alcohol no hidratan y la cafeína se suma', () => {
  const d = composeHoyData({ ...base, waterLogs: [
    { day: '2026-12-08', ml: 100, drink: 'cafe', caffeine_mg: 80 },
    { day: '2026-12-08', ml: 400, drink: 'batido', caffeine_mg: 0 },
    { day: '2026-12-08', ml: 330, drink: 'cerveza', caffeine_mg: 0 },
  ] });
  expect(d.waterMl).toBe(500);
  expect(d.caffeineMg).toBe(80);
});

test('suplementos de hoy con su hora y si ya se tomaron', () => {
  const d = composeHoyData({ ...base,
    supplements: [{ id: 's1', name: 'Creatina', dose: '5 g', moment: 'post_entreno', active: true }],
    supplementLogs: [{ supplement_id: 's1', day: '2026-12-08' }],
  });
  expect(d.supplements).toEqual([{ id: 's1', label: 'Creatina 5 g', time: '08:15', taken: true }]); // CrossFit 07:00–08:00 de la plantilla
});

test('Hoy calcula la tendencia de peso con los datos de Salud', () => {
  const days = ['2026-11-25', '2026-11-27', '2026-11-29'].map(d => ({ day: d, weight_kg: 78 }))
    .concat(['2026-12-03', '2026-12-05', '2026-12-07'].map(d => ({ day: d, weight_kg: 78.3 })));
  expect(composeHoyData({ ...base, healthDays: days }).weight).toMatchObject({ avgKg: 78.3, status: 'en_rango' });
});

test('Hoy prepara las series de las gráficas (pasos, FC reposo, peso semanal y entreno de hoy)', () => {
  const d = composeHoyData({ ...base,
    healthDays: [{ day: '2026-12-08', steps: 6500, rhr: 52 }, { day: '2026-12-07', steps: 9000, weight_kg: 78.2 }] as never,
    workouts: [{ start_at: '2026-12-08T06:00:00.000Z', end_at: '2026-12-08T07:00:00.000Z', type: 'HIIT', avg_hr: 141 }] as never,
  });
  expect(d.charts?.steps).toHaveLength(7);
  expect(d.charts?.steps.at(-1)).toEqual({ day: '2026-12-08', value: 6500 });
  expect(d.charts?.rhr).toHaveLength(14);
  expect(d.charts?.weeklyWeight.at(-1)).toEqual({ weekStart: '2026-12-07', kg: 78.2 });
  expect(d.charts?.activity).toEqual({ minutes: 60, sessions: 1, avgHr: 141 });
});

test('Hoy calcula la recuperación frente a tu línea base', () => {
  const days = Array.from({ length: 20 }, (_, k) => ({ day: shiftDay('2026-12-08', -(k + 1)), hrv_ms: 55, rhr: 52 }))
    .concat([{ day: '2026-12-08', hrv_ms: 40, rhr: 52 }]);
  expect(composeHoyData({ ...base, healthDays: days as never }).readiness).toMatchObject({ status: 'baja', hrvDelta: -15 });
});

test('Hoy calcula el gasto aproximado con el perfil y la energía activa de Salud', () => {
  const d = composeHoyData({ ...base, profile: { sex: 'm', heightCm: 178, birthYear: 1991 },
    healthDays: [{ day: '2026-12-08', steps: 9000, active_kcal: 600 }, { day: '2026-12-01', weight_kg: 80 }] as never });
  expect(d.energy).toEqual({ bmr: 1743, active: 600, source: 'salud', total: 2517 });
});

test('con la grasa de la báscula, el basal sale de la masa magra', () => {
  const d = composeHoyData({ ...base, profile: { sex: 'm', heightCm: 178, birthYear: 1991 },
    healthDays: [{ day: '2026-12-08', active_kcal: 600 }, { day: '2026-12-07', weight_kg: 80, fat_pct: 15 },
      { day: '2026-12-05', fat_pct: 14 }, { day: '2026-12-03', fat_pct: 16 }] as never });
  expect(d.energy).toMatchObject({ bmr: 1839, active: 600 });
});

describe('comidas del menú', () => {
  const DAYS = Array.from({ length: 7 }, (_, i) => shiftDay('2026-12-07', i));
  const menu = (ws: string, frozenDays: string[]) => ({
    version: 1, weekStart: ws, days: Array.from({ length: 7 }, (_, i) => {
      const day = shiftDay(ws, i);
      return { day, meals: [
        { slot: 'comida', recipeId: 'bolonesa_pavo', factor: 1, origen: frozenDays.includes(day) ? 'congelador' : 'nevera', proteinG: 40, kcal: 600 },
        { slot: 'cena', recipeId: 'salmon_papillote', factor: 1, origen: 'fresco', proteinG: 35, kcal: 500 },
      ] };
    }),
  }) as unknown as import('@domain/menuPlan.ts').MenuPlan;

  test('lista las comidas de hoy con su nombre y origen', () => {
    const d = composeHoyData({ ...base, menu: menu('2026-12-07', []) });
    expect(d.meals).toEqual([
      { slot: 'comida', nombre: 'Pasta con boloñesa de pavo', origen: 'nevera', recipeId: 'bolonesa_pavo', variationId: undefined, factor: 1, hidratoFactor: undefined, aceiteG: undefined, proteinG: 40 },
      { slot: 'cena', nombre: 'Salmón en papillote con judías verdes', origen: 'fresco', recipeId: 'salmon_papillote', variationId: undefined, factor: 1, hidratoFactor: undefined, aceiteG: undefined, proteinG: 35 },
    ]);
  });
  test('las comidas fuera de hoy y el objetivo de proteína llegan a Hoy', () => {
    const m = { ...menu('2026-12-07', []), inputs: { targets: { proteinG: 150, kcal: null } } } as unknown as import('@domain/menuPlan.ts').MenuPlan;
    const out = { day: base.day, slot: 'comida' as const, label: 'Menú del día', kcal: 950, proteinG: 45, source: 'rapida' as const };
    const d = composeHoyData({ ...base, menu: m, mealsOut: [out, { ...out, day: '2026-12-01' }] });
    expect(d.mealsOut).toEqual([out]);
    expect(d.proteinTargetG).toBe(150);
  });
  test('las raciones ajustadas (hidratos y aceite) llegan a la receta de Hoy', () => {
    const m = menu('2026-12-07', []);
    m.days[1].meals[1] = { ...m.days[1].meals[1], hidratoFactor: 1.3, aceiteG: 10 };
    expect(composeHoyData({ ...base, menu: m }).meals![1]).toMatchObject({ hidratoFactor: 1.3, aceiteG: 10 });
  });
  test('sin menú no hay comidas', () => {
    expect(composeHoyData(base).meals).toBeNull();
  });
  test('thawTonight si mañana hay comida del congelador', () => {
    expect(composeHoyData({ ...base, menu: menu('2026-12-07', [DAYS[2]]) }).thawTonight).toBe(true);
    expect(composeHoyData({ ...base, menu: menu('2026-12-07', [DAYS[3]]) }).thawTonight).toBe(false);
  });
  test('el domingo mira el menú de la semana siguiente, y sin él es false', () => {
    const sun = { ...base, day: '2026-12-13', menu: menu('2026-12-07', []) };
    expect(composeHoyData({ ...sun, nextMenu: menu('2026-12-14', ['2026-12-14']) }).thawTonight).toBe(true);
    expect(composeHoyData(sun).thawTonight).toBe(false);
  });
});
