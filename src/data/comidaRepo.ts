import { get, set } from 'idb-keyval';
import type { MenuPlan } from '@domain/menuPlan.ts';
import { supabaseDb, type DbPort } from './db';

export interface ComidaData { weekStart: string; plan: MenuPlan | null; checked: string[] }

const cacheKey = (ws: string) => `comida:${ws}`;

/** Menú y casillas de la compra de una semana. Si no hay red, la última copia guardada en el dispositivo. */
export async function loadComida(weekStart: string, db: DbPort = supabaseDb): Promise<ComidaData> {
  try {
    const [plans, checks] = await Promise.all([
      db.select('meal_plan', { eq: { week_start: weekStart } }),
      db.select('shopping_check', { eq: { week_start: weekStart } }),
    ]);
    const data: ComidaData = { weekStart, plan: (plans[0]?.plan as MenuPlan | undefined) ?? null, checked: checks.map(c => String(c.ingredient_id)) };
    await set(cacheKey(weekStart), data).catch(() => {});
    return data;
  } catch (e) {
    const cached = await get<ComidaData>(cacheKey(weekStart)).catch(() => undefined);
    if (cached) return cached;
    throw e;
  }
}

/** Guarda un menú cambiado a mano y quita las casillas de ingredientes que ya no están en la compra. Devuelve las que quedan. */
export async function savePlan(weekStart: string, plan: MenuPlan, db: DbPort = supabaseDb): Promise<string[]> {
  await db.upsert('meal_plan', { week_start: weekStart, plan }, 'user_id,week_start');
  const inList = new Set(plan.compra.map(c => c.ingredientId));
  const checks = (await db.select('shopping_check', { eq: { week_start: weekStart } })).map(c => String(c.ingredient_id));
  for (const id of checks.filter(c => !inList.has(c))) await db.remove('shopping_check', { week_start: weekStart, ingredient_id: id });
  const kept = checks.filter(c => inList.has(c));
  await set(cacheKey(weekStart), { weekStart, plan, checked: kept }).catch(() => {});
  return kept;
}

export async function toggleCheck(weekStart: string, ingredientId: string, on: boolean, db: DbPort = supabaseDb): Promise<void> {
  if (on) await db.upsert('shopping_check', { week_start: weekStart, ingredient_id: ingredientId }, 'user_id,week_start,ingredient_id');
  else await db.remove('shopping_check', { week_start: weekStart, ingredient_id: ingredientId });
  const cached = await get<ComidaData>(cacheKey(weekStart)).catch(() => undefined);
  if (cached) {
    const checked = cached.checked.filter(c => c !== ingredientId).concat(on ? [ingredientId] : []);
    await set(cacheKey(weekStart), { ...cached, checked }).catch(() => {});
  }
}
