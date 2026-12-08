// Genera los avisos y el menú de una semana a partir del plan guardado.
import { admin, cors, json } from '../_shared/admin.ts';
import { userFromRequest } from '../_shared/auth.ts';
import type { Activity, ActivityKind, ContextKind } from '../_shared/domain/activities.ts';
import { expandBlocks, generationActs, shiftDay } from '../_shared/domain/week.ts';
import type { NotifKind } from '../_shared/domain/notifications.ts';
import { MENU_KINDS, dayInfos, deleteWindow, menuDeleteWindow, menuNotifications, planWeek } from '../_shared/domain/planWeek.ts';
import { DEFAULT_DIET, adjustedKcal, kcalTarget, planMenu, proteinTarget, type DietPrefs, type MenuPlan } from '../_shared/domain/menuPlan.ts';
import { replanFrom } from '../_shared/domain/menuReplan.ts';
import type { RationSettings } from '../_shared/domain/rationReview.ts';
import { recipeById } from '../_shared/domain/recipes.ts';
import { bmrKcal, dailyEnergy, recentFatPct } from '../_shared/domain/energy.ts';
import { weightTrend } from '../_shared/domain/weightTrend.ts';
import { formatInTimeZone } from 'date-fns-tz';
import type { Supplement } from '../_shared/domain/supplements.ts';

type Row = Record<string, unknown>;
const fromRow = (r: Row): Activity => ({
  id: String(r.id), day: String(r.day), kind: r.kind as ActivityKind,
  start: (r.start_time as string | null)?.slice(0, 5) ?? undefined, end: (r.end_time as string | null)?.slice(0, 5) ?? undefined,
  optional: Boolean(r.optional), blockId: (r.block_id as string | null) ?? undefined, details: (r.details as Record<string, unknown>) ?? {},
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'unauthorized' }, 401);
  // menu: false (Ajustes, Hoy, un cambio hecho a mano) rehace los avisos con el menú guardado sin generar otro.
  const { weekStart, menu: genMenu = true } = await req.json().catch(() => ({}));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart ?? '')) return json({ error: 'weekStart' }, 400);

  const db = admin();
  const q = <T = Row>(p: PromiseLike<{ data: T[] | null; error: { message: string } | null }>) =>
    Promise.resolve(p).then(({ data, error }) => { if (error) throw new Error(error.message); return data ?? []; });

  const nextStart = shiftDay(weekStart, 7);
  const today = formatInTimeZone(new Date(), 'Europe/Madrid', 'yyyy-MM-dd');
  const [plans, blockRows, ctxRows, tplRows, settingsRows, healthRows, persons, contacts, meRows, suppRows, measureRows, menuRows, health14] = await Promise.all([
    q(db.from('week_plan').select('*').eq('user_id', userId).in('week_start', [weekStart, nextStart])),
    q(db.from('activity').select('*').eq('user_id', userId).in('kind', ['cirugia', 'congreso']).gte('day', shiftDay(weekStart, -20)).lte('day', shiftDay(nextStart, 6))),
    q(db.from('day_context').select('*').eq('user_id', userId).gte('day', weekStart).lte('day', shiftDay(nextStart, 6))),
    q(db.from('week_template').select('*').eq('user_id', userId)),
    q(db.from('settings').select('*').eq('user_id', userId)),
    q(db.from('health_daily').select('day, weight_kg').eq('user_id', userId).gt('weight_kg', 0).order('day', { ascending: false }).limit(1)),
    q(db.from('person').select('*').eq('user_id', userId)),
    q(db.from('contact_log').select('*').eq('user_id', userId)),
    q(db.from('me_time').select('*').eq('user_id', userId).gte('day', weekStart).lte('day', shiftDay(nextStart, 6))),
    q(db.from('supplement').select('*').eq('user_id', userId).eq('active', true)),
    q(db.from('body_measure').select('day').eq('user_id', userId).order('day', { ascending: false }).limit(1)),
    q(db.from('meal_plan').select('week_start, plan').eq('user_id', userId).in('week_start', [weekStart, shiftDay(weekStart, -7), shiftDay(weekStart, -14)])),
    q(db.from('health_daily').select('day, weight_kg, fat_pct, active_kcal, steps').eq('user_id', userId).gte('day', shiftDay(today, -14)).lte('day', today)),
  ]);

  const template = Object.fromEntries(tplRows.map(r => [Number(r.weekday), (r.activities as Activity[]) ?? []]));
  const blocks = blockRows.map(fromRow);
  const contexts: Record<string, ContextKind> = Object.fromEntries(ctxRows.map(r => [String(r.day), r.kind as ContextKind]));
  const planIds = plans.map(p => String(p.id));
  const ownRows = planIds.length ? await q(db.from('activity').select('*').in('week_plan_id', planIds)) : [];
  const ownByPlan: Record<string, Activity[]> = {};
  ownRows.forEach(r => { (ownByPlan[String(r.week_plan_id)] ??= []).push(fromRow(r)); });
  const acts = generationActs(weekStart, plans as { id: string; week_start: string; specials_only?: boolean }[], ownByPlan, template, blocks, contexts);

  // Días a generar: la semana + los días de bloques de esta semana que caen en la siguiente.
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i));
  const ownBlockIds = new Set(blocks.filter(b => b.day >= weekStart && b.day <= days[6]).map(b => b.blockId ?? b.id));
  expandBlocks(blocks).filter(b => ownBlockIds.has(b.blockId ?? b.id) && b.day > days[6]).forEach(b => { if (!days.includes(b.day)) days.push(b.day); });

  const s = settingsRows[0] ?? {};
  const hhmm = (v: unknown, d: string) => (typeof v === 'string' ? v.slice(0, 5) : d);
  const settings = {
    wake: hhmm(s.wake_time, '06:15'), disconnect: hhmm(s.disconnect_time, '22:00'),
    workStart: hhmm(s.work_start, '08:30'), workEnd: hhmm(s.work_end, '18:00'),
    disabled: ((s.rules as { disabled?: NotifKind[] } | undefined)?.disabled ?? []),
  };
  const weight = Number(healthRows[0]?.weight_kg ?? s.fallback_weight_kg ?? 75);
  const planned = planWeek({
    days, acts, contexts, weightKg: weight, settings,
    persons: persons as { id: string; name: string; every_days: number }[],
    contacts: contacts as { person_id: string; at: string }[],
    meTime: meRows.map(m => ({ day: String(m.day), start: String(m.start_at).slice(0, 5), label: String(m.label) })),
    supplements: suppRows as unknown as Supplement[],
    lastMeasureDay: measureRows[0] ? String(measureRows[0].day) : null,
    measureEveryWeeks: Number((s.rules as { measureEveryWeeks?: number } | undefined)?.measureEveryWeeks) || undefined,
  });

  // Menú de la semana.
  const prefs: DietPrefs = { ...DEFAULT_DIET, ...((s.rules as { diet?: Partial<DietPrefs> } | undefined)?.diet ?? {}) };
  const trendKg = weightTrend(health14 as { day: string; weight_kg?: number | null }[], today)?.avgKg;
  const menuWeight = trendKg ?? weight;
  const age = s.birth_year ? Number(today.slice(0, 4)) - Number(s.birth_year) : null;
  const bmr = bmrKcal({ sex: (s.sex as 'm' | 'f' | null) ?? null, weightKg: menuWeight, heightCm: s.height_cm ? Number(s.height_cm) : null, age,
    fatPct: recentFatPct(health14 as { day: string; fat_pct?: number | null }[], today) });
  const actives = health14.map(h => Number(h.active_kcal)).filter(v => v > 0);
  const stepsAvg = health14.map(h => Number(h.steps)).filter(v => v > 0);
  const activeAvg = actives.length ? actives.reduce((a, b) => a + b, 0) / actives.length
    : stepsAvg.length ? (dailyEnergy({ bmr, steps: stepsAvg.reduce((a, b) => a + b, 0) / stepsAvg.length, weightKg: menuWeight })?.active ?? null) : null;
  const kcalAdjust = (s.rules as { ration?: RationSettings } | undefined)?.ration?.adjustKcal || undefined;
  const menuByWeek = new Map((menuRows as { week_start: string; plan: MenuPlan }[]).map(r => [r.week_start, r.plan]));
  const history = [shiftDay(weekStart, -7), shiftDay(weekStart, -14)].map(w => menuByWeek.get(w)).filter((p): p is MenuPlan => !!p);
  const weekDays = days.slice(0, 7);
  const stored = menuByWeek.get(weekStart) ?? null;
  const infos = dayInfos(weekDays, acts, contexts);
  const menuTargets = { proteinG: proteinTarget(menuWeight), kcal: adjustedKcal(kcalTarget(bmr, activeAvg), kcalAdjust) };
  // Semana ya empezada y con menú: se reajusta desde hoy (lo pasado y el batch cocinado se quedan) y la compra
  // pasa a ser solo lo que falta. Si no, menú nuevo.
  const midWeek = genMenu !== false && !!stored && today >= weekStart && today <= shiftDay(weekStart, 6);
  const replan = midWeek ? replanFrom(stored!, planMenu({
    weekStart, days: infos.filter(d => d.day >= today), prefs, history, seed: `${weekStart}/${today}`, targets: menuTargets, kcalAdjust, noBatch: true,
  }), today) : null;
  const menu: MenuPlan | null = genMenu === false ? stored
    : replan ? replan.plan
    : planMenu({ weekStart, days: infos, prefs, history, seed: weekStart, targets: menuTargets, kcalAdjust });
  if (genMenu !== false && menu) {
    const up = await db.from('meal_plan').upsert({ user_id: userId, week_start: weekStart, plan: menu, generated_at: new Date().toISOString() }, { onConflict: 'user_id,week_start' });
    if (up.error) return json({ error: up.error.message }, 500);
    const keep = menu.compra.map(c => `"${c.ingredientId}"`).join(',');
    const chk = keep
      ? await db.from('shopping_check').delete().eq('user_id', userId).eq('week_start', weekStart).not('ingredient_id', 'in', `(${keep})`)
      : await db.from('shopping_check').delete().eq('user_id', userId).eq('week_start', weekStart);
    if (chk.error) return json({ error: chk.error.message }, 500);
    // Lo apuntado como comprado de ingredientes que ya no están en la lista sale de la despensa.
    const mv = keep
      ? await db.from('pantry_move').delete().eq('user_id', userId).eq('week_start', weekStart).eq('kind', 'compra').not('ingredient_id', 'in', `(${keep})`)
      : await db.from('pantry_move').delete().eq('user_id', userId).eq('week_start', weekStart).eq('kind', 'compra');
    if (mv.error) return json({ error: mv.error.message }, 500);
  }

  const { from, to } = deleteWindow(days);
  const menuKinds = `(${MENU_KINDS.join(',')})`;
  const del = await db.from('scheduled_notification').delete().eq('user_id', userId).eq('status', 'pending').gte('fire_at', from).lt('fire_at', to).not('kind', 'in', menuKinds);
  if (del.error) return json({ error: del.error.message }, 500);
  const mw = menuDeleteWindow(weekStart);
  const delMenu = !menu ? { error: null } : await db.from('scheduled_notification').delete().eq('user_id', userId).eq('status', 'pending').gte('fire_at', mw.from).lt('fire_at', mw.to).in('kind', [...MENU_KINDS]);
  if (delMenu.error) return json({ error: delMenu.error.message }, 500);
  const now = new Date().toISOString();
  const menuNotifs = !menu ? [] : menuNotifications(menu, id => recipeById(id)?.nombre ?? id).filter(n => !settings.disabled.includes(n.kind));
  const rows = [...planned, ...menuNotifs].filter(n => n.fireAt > now).map(n => ({ user_id: userId, fire_at: n.fireAt, kind: n.kind, title: n.title, body: n.body, data: n.data ?? {} }));
  if (rows.length) {
    const ins = await db.from('scheduled_notification').upsert(rows, { onConflict: 'user_id,fire_at,kind', ignoreDuplicates: true });
    if (ins.error) return json({ error: ins.error.message }, 500);
  }
  await db.from('week_plan').update({ generated_at: now }).eq('user_id', userId).eq('week_start', weekStart);
  // A mitad de semana sin días cambiados el menú se queda igual: no se anuncia.
  const replanned = !!replan && replan.cambios.length > 0;
  return json({ count: rows.length, menu: genMenu !== false && (!replan || replanned), replanned });
});
