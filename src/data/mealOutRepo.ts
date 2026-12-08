import type { MealOut, OutSource } from '@domain/mealOut.ts';
import type { Slot } from '@domain/menuPlan.ts';
import { supabaseDb, type DbPort, type Row } from './db';

export const toMealOut = (r: Row): MealOut => ({
  day: String(r.day), slot: (r.slot ?? null) as Slot | null, label: String(r.label),
  kcal: Number(r.kcal), proteinG: Number(r.protein_g), source: r.source as OutSource,
});

/** Guarda «Comí fuera». Si es de un hueco del menú, sustituye la que hubiera en ese hueco. */
export async function saveMealOut(o: MealOut, db: DbPort = supabaseDb): Promise<void> {
  if (o.slot) await db.remove('meal_out', { day: o.day, slot: o.slot });
  await db.insert('meal_out', [{ day: o.day, slot: o.slot, label: o.label, kcal: o.kcal, protein_g: o.proteinG, source: o.source }]);
}

export async function removeMealOut(day: string, slot: Slot | null, db: DbPort = supabaseDb): Promise<void> {
  if (slot) await db.remove('meal_out', { day, slot });
}
