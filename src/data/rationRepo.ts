import { rationFrom, rationReview, type RationSettings, type RationState } from '@domain/rationReview.ts';
import { shiftDay } from '@domain/week.ts';
import { supabaseDb, type DbPort, type Row } from './db';

/** Revisión de raciones: pesadas desde que empezó a contar (máx. 4 semanas), ajuste guardado en settings.rules.ration. */
export async function loadRation(today: string, db: DbPort = supabaseDb): Promise<RationState> {
  const [settingsRows, buys] = await Promise.all([db.select('settings'), db.select('pantry_move', { eq: { kind: 'compra' } })]);
  const settings = ((settingsRows[0]?.rules as Row | undefined)?.ration as RationSettings | undefined) ?? undefined;
  const firstBuy = buys.map(b => String(b.day)).sort()[0] ?? null;
  const from = rationFrom(settings, firstBuy);
  const since = from && from > shiftDay(today, -28) ? from : shiftDay(today, -28);
  const [health, outs] = from ? await Promise.all([
    db.select('health_daily', { gte: { day: since }, lte: { day: today } }),
    db.select('meal_out', { gte: { day: from }, lte: { day: today } }).catch(() => []),
  ]) : [[], []];
  const weights = health.map(h => ({ day: String(h.day), weight_kg: h.weight_kg == null ? null : Number(h.weight_kg) }));
  return { review: rationReview(weights, from, today), settings, mealsOut: outs.length };
}

export async function saveRation(r: RationSettings, db: DbPort = supabaseDb): Promise<void> {
  const [s] = await db.select('settings');
  await db.upsert('settings', { ...s, rules: { ...((s?.rules as Row) ?? {}), ration: r } }, 'user_id');
}
