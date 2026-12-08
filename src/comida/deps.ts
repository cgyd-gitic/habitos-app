import type { MenuPlan } from '@domain/menuPlan.ts';
import type { ComidaData } from '../data/comidaRepo';

/** Lo que la pestaña Comida necesita de los datos (Supabase o demo). */
export interface ComidaDeps {
  load(weekStart: string): Promise<ComidaData>;
  savePlan(weekStart: string, plan: MenuPlan): Promise<string[]>;
  toggleCheck(weekStart: string, ingredientId: string, on: boolean): Promise<void>;
}
