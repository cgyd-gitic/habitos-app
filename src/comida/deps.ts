import type { MenuPlan } from '@domain/menuPlan.ts';
import type { ComidaData } from '../data/comidaRepo';

/** Lo que la pestaña Comida necesita de los datos (Supabase o demo). */
export interface ComidaDeps {
  load(weekStart: string): Promise<ComidaData>;
  savePlan(weekStart: string, plan: MenuPlan): Promise<string[]>;
  /** Con `purchase`, lo comprado entra en la despensa; al desmarcar, sale. */
  toggleCheck(weekStart: string, ingredientId: string, on: boolean, purchase?: { qty: number; day: string }): Promise<void>;
  /** Cantidad real en casa (g o ud) desde `day`. */
  setStock(ingredientId: string, qty: number, day: string): Promise<void>;
}
