import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Meal, Origen, Slot } from '@domain/menuPlan.ts';
import { recipeById } from '@domain/recipes.ts';
import type { Section } from '@domain/recipes.ts';

export const SLOT_LABEL: Record<Slot, string> = {
  pre: 'Pre', batido: 'Batido', media_manana: 'Media mañana', comida: 'Comida', merienda: 'Merienda', refuerzo: 'Refuerzo', cena: 'Cena', guardia: 'Guardia',
};
export const ORIGEN_LABEL: Partial<Record<Origen, string>> = { nevera: 'nevera', congelador: 'congelador', fresco: 'fresco', fuera: 'fuera' };
export const SECTION_LABEL: Record<Section, string> = {
  proteina: 'Proteína', hidratos: 'Hidratos', verdura_congelada: 'Verdura congelada', fruta: 'Fruta', lacteos: 'Lácteos', despensa: 'Despensa',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** «Lunes 4» */
export const dayTitle = (day: string) => cap(format(parseISO(day), 'EEEE d', { locale: es }));
/** «lunes» */
export const weekdayName = (day: string) => format(parseISO(day), 'EEEE', { locale: es });
export const thousands = (v: number) => {
  const n = Math.round(v);
  return n >= 1000 ? `${Math.floor(n / 1000)}.${String(n % 1000).padStart(3, '0')}` : String(n);
};

/** Nombre de la receta de una comida, con la variación si la tiene. */
export function mealName(m: Pick<Meal, 'recipeId' | 'variationId'>): string {
  const r = m.recipeId ? recipeById(m.recipeId) : undefined;
  if (!r) return 'Fuera';
  const v = r.variations?.find(x => x.id === m.variationId);
  return v ? `${r.nombre} · ${v.nombre.toLowerCase()}` : r.nombre;
}

export function fmtQty(qty: number, unit: 'g' | 'ud'): string {
  if (unit === 'ud') return `${Number.isInteger(qty) ? qty : String(Math.round(qty * 10) / 10).replace('.', ',')} ud`;
  return `${qty < 10 ? Math.round(qty * 2) / 2 : Math.round(qty / 5) * 5} g`.replace('.', ',');
}
