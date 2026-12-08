import { get, set } from 'idb-keyval';
import type { MenuPlan } from '@domain/menuPlan.ts';
import type { OutMark, PantryKind, PantryMove } from '@domain/pantry.ts';
import { weekStartOf } from './hoyRepo';
import { supabaseDb, type DbPort, type Row } from './db';

/** moves: despensa; plans: menús guardados desde la semana del primer movimiento (para descontar consumo). */
export interface ComidaData { weekStart: string; plan: MenuPlan | null; checked: string[]; moves: PantryMove[]; plans: MenuPlan[]; outs: OutMark[] }

const toMove = (r: Row): PantryMove => ({
  ingredientId: String(r.ingredient_id), day: String(r.day), kind: r.kind as PantryKind, qty: Number(r.qty),
  weekStart: r.week_start == null ? null : String(r.week_start), at: String(r.at),
});

const cacheKey = (ws: string) => `comida:${ws}`;

/** Menú y casillas de la compra de una semana. Si no hay red, la última copia guardada en el dispositivo. */
export async function loadComida(weekStart: string, db: DbPort = supabaseDb): Promise<ComidaData> {
  try {
    const [plans, checks, moveRows] = await Promise.all([
      db.select('meal_plan', { eq: { week_start: weekStart } }),
      db.select('shopping_check', { eq: { week_start: weekStart } }),
      db.select('pantry_move'),
    ]);
    const moves = moveRows.map(toMove);
    const first = moves.map(m => m.day).sort()[0];
    const [history, outRows] = first ? await Promise.all([
      db.select('meal_plan', { gte: { week_start: weekStartOf(first) } }).then(rs => rs.map(r => r.plan as MenuPlan)),
      db.select('meal_out', { gte: { day: first } }).catch(() => []),
    ]) : [[], []];
    const outs: OutMark[] = outRows.filter(r => r.slot).map(r => ({ day: String(r.day), slot: String(r.slot) }));
    const data: ComidaData = { weekStart, plan: (plans[0]?.plan as MenuPlan | undefined) ?? null, checked: checks.map(c => String(c.ingredient_id)), moves, plans: history, outs };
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
  for (const id of checks.filter(c => !inList.has(c))) {
    await db.remove('shopping_check', { week_start: weekStart, ingredient_id: id });
    await db.remove('pantry_move', { week_start: weekStart, ingredient_id: id, kind: 'compra' });
  }
  const kept = checks.filter(c => inList.has(c));
  const cached = await get<ComidaData>(cacheKey(weekStart)).catch(() => undefined);
  await set(cacheKey(weekStart), { moves: [], plans: [], outs: [], ...cached, weekStart, plan, checked: kept }).catch(() => {});
  return kept;
}

/** Marca o desmarca una línea de la compra. Con `purchase`, lo comprado entra en la despensa; al desmarcar sale. */
export async function toggleCheck(weekStart: string, ingredientId: string, on: boolean, db: DbPort = supabaseDb, purchase?: { qty: number; day: string }): Promise<void> {
  if (on) {
    await db.upsert('shopping_check', { week_start: weekStart, ingredient_id: ingredientId }, 'user_id,week_start,ingredient_id');
    if (purchase && purchase.qty > 0) await db.insert('pantry_move', [{ ingredient_id: ingredientId, day: purchase.day, kind: 'compra', qty: purchase.qty, week_start: weekStart }]);
  } else {
    await db.remove('shopping_check', { week_start: weekStart, ingredient_id: ingredientId });
    await db.remove('pantry_move', { week_start: weekStart, ingredient_id: ingredientId, kind: 'compra' });
  }
  const cached = await get<ComidaData>(cacheKey(weekStart)).catch(() => undefined);
  if (cached) {
    const checked = cached.checked.filter(c => c !== ingredientId).concat(on ? [ingredientId] : []);
    await set(cacheKey(weekStart), { ...cached, checked }).catch(() => {});
  }
}

/** Cantidad real en casa (g o ud): un ajuste que manda desde ahora. */
export async function setStock(ingredientId: string, qty: number, day: string, db: DbPort = supabaseDb): Promise<void> {
  await db.insert('pantry_move', [{ ingredient_id: ingredientId, day, kind: 'ajuste', qty: Math.max(0, qty) }]);
}
