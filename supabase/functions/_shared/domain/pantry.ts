// Despensa: stock por ingrediente a partir de compras y ajustes, menos lo que el menú guardado consume cada día pasado.
import { mealItems, packLabel, packQty, type MenuPlan, type ShoppingItem } from './menuPlan.ts';
import { ingredientById } from './recipes.ts';

export type PantryKind = 'compra' | 'ajuste';
/** compra suma; ajuste fija la cantidad real. weekStart: la lista de la compra en la que se marcó (solo compras). */
export interface PantryMove { ingredientId: string; day: string; kind: PantryKind; qty: number; weekStart?: string | null; at: string }
export interface NeedItem extends ShoppingItem { need: number; have: number; buy: number; buyQty: number; buyLabel: string }

const add = (m: Map<string, number>, id: string, q: number) => m.set(id, (m.get(id) ?? 0) + q);
const round = (id: string, q: number) => (ingredientById(id)!.unit === 'ud' ? Math.round(q * 10) / 10 : Math.round(q));

/** Una comida marcada «Comí fuera». */
export interface OutMark { day: string; slot: string | null }

/** Lo que el menú gasta un día (las comidas fuera, previstas o marcadas, no gastan). */
export function dayUse(plan: MenuPlan, day: string, outs: OutMark[] = []): Map<string, number> {
  const out = new Map<string, number>();
  const marked = new Set(outs.filter(o => o.day === day).map(o => o.slot));
  plan.days.find(d => d.day === day)?.meals.filter(m => m.origen !== 'fuera' && !marked.has(m.slot))
    .forEach(m => mealItems(m, plan.inputs.prefs).forEach(i => add(out, i.ingredientId, i.qty)));
  return out;
}

function useBetween(plans: MenuPlan[], from: string, to: string, outs: OutMark[] = []): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of plans) for (const d of p.days) if (d.day >= from && d.day < to) dayUse(p, d.day, outs).forEach((q, id) => add(out, id, q));
  return out;
}

/** Stock al empezar `today`. Cada día pasado: primero sus movimientos, después el consumo del menú. Nunca baja de 0. */
export function stockAt(moves: PantryMove[], plans: MenuPlan[], today: string, opts: { excludeWeek?: string; outs?: OutMark[] } = {}): Map<string, number> {
  const ms = moves.filter(m => m.day <= today && !(opts.excludeWeek && m.kind === 'compra' && m.weekStart === opts.excludeWeek));
  const planDays = plans.flatMap(p => p.days.filter(d => d.day < today).map(d => ({ day: d.day, plan: p })));
  const days = [...new Set([...ms.map(m => m.day), ...planDays.map(d => d.day)])].sort();
  const stock = new Map<string, number>();
  for (const day of days) {
    ms.filter(m => m.day === day).sort((a, b) => a.at.localeCompare(b.at))
      .forEach(m => stock.set(m.ingredientId, m.kind === 'ajuste' ? m.qty : (stock.get(m.ingredientId) ?? 0) + m.qty));
    if (day < today) planDays.filter(d => d.day === day).forEach(d => dayUse(d.plan, day, opts.outs).forEach((q, id) => {
      if (stock.has(id)) stock.set(id, Math.max(0, stock.get(id)! - q));
    }));
  }
  return stock;
}

/** Lista de la compra de `target` restando la despensa y lo que se comerá antes de su lunes. */
export function shoppingNeeds(target: MenuPlan, plans: MenuPlan[], moves: PantryMove[], today: string, outs: OutMark[] = []): NeedItem[] {
  const end = target.days[target.days.length - 1]?.day ?? target.weekStart;
  const need = useBetween([target], today > target.weekStart ? today : target.weekStart, end + '~', outs);
  const stock = stockAt(moves, plans, today, { excludeWeek: target.weekStart, outs });
  const bridge = useBetween(plans.filter(p => p.weekStart !== target.weekStart), today, target.weekStart, outs);
  return target.compra.flatMap(c => {
    const id = c.ingredientId;
    const n = round(id, need.get(id) ?? 0);
    if (n <= 0) return [];
    const have = round(id, Math.max(0, (stock.get(id) ?? 0) - (bridge.get(id) ?? 0)));
    const raw = round(id, Math.max(0, n - have));
    const buy = raw < (c.unit === 'ud' ? 0.1 : 1) ? 0 : raw;
    return [{ ...c, need: n, have, buy, buyQty: buy ? packQty(id, buy) : 0, buyLabel: buy ? packLabel(id, buy) : '' }];
  });
}
