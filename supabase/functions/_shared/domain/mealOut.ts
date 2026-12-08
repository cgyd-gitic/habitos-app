// «Comí fuera»: estimación rápida por tipo y tamaño, validación de la estimación por foto o texto,
// y sugerencia para cuadrar la proteína del resto del día.
import { mealItems, DEFAULT_DIET, type DietPrefs, type Meal, type Slot } from './menuPlan.ts';
import { ingredientById } from './recipes.ts';

export type OutSize = 'ligero' | 'normal' | 'abundante';
export type OutSource = 'rapida' | 'foto' | 'texto';
/** slot null: comida fuera que no estaba en el menú. */
export interface MealOut { day: string; slot: Slot | null; label: string; kcal: number; proteinG: number; source: OutSource }
export interface MealEstimate { plato: string; kcal: number; proteinG: number; confianza: 'baja' | 'media' | 'alta' }

/** Valores de un plato «normal» de restaurante en España; aproximados a propósito. */
export const OUT_TYPES = [
  { id: 'menu_dia', label: 'Menú del día', kcal: 950, proteinG: 45 },
  { id: 'pasta_arroz', label: 'Pasta o arroz', kcal: 750, proteinG: 25 },
  { id: 'carne_pescado', label: 'Carne o pescado con guarnición', kcal: 700, proteinG: 45 },
  { id: 'ensalada', label: 'Ensalada completa', kcal: 450, proteinG: 25 },
  { id: 'bocadillo', label: 'Bocadillo', kcal: 600, proteinG: 28 },
  { id: 'hamburguesa_pizza', label: 'Hamburguesa o pizza', kcal: 1000, proteinG: 40 },
] as const;
export type OutType = (typeof OUT_TYPES)[number]['id'];
export const OUT_SIZES: { id: OutSize; label: string; f: number }[] = [
  { id: 'ligero', label: 'Ligero', f: 0.7 }, { id: 'normal', label: 'Normal', f: 1 }, { id: 'abundante', label: 'Abundante', f: 1.35 },
];

export function quickEstimate(type: OutType, size: OutSize): { label: string; kcal: number; proteinG: number } {
  const t = OUT_TYPES.find(x => x.id === type)!;
  const f = OUT_SIZES.find(x => x.id === size)!.f;
  return { label: size === 'normal' ? t.label : `${t.label} (${size})`, kcal: Math.round((t.kcal * f) / 10) * 10, proteinG: Math.round(t.proteinG * f) };
}

/** Comprueba la estimación de Claude: plato con nombre, 0–3000 kcal, 0–250 g de proteína y confianza conocida. */
export function parseEstimate(x: unknown): MealEstimate | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const kcal = Number(o.kcal), proteinG = Number(o.proteinG);
  if (typeof o.plato !== 'string' || !o.plato.trim()) return null;
  if (!Number.isFinite(kcal) || kcal < 0 || kcal > 3000 || !Number.isFinite(proteinG) || proteinG < 0 || proteinG > 250) return null;
  if (!['baja', 'media', 'alta'].includes(String(o.confianza))) return null;
  return { plato: o.plato.trim().slice(0, 120), kcal: Math.round(kcal), proteinG: Math.round(proteinG), confianza: o.confianza as MealEstimate['confianza'] };
}

type NudgeMeal = Pick<Meal, 'slot' | 'proteinG' | 'recipeId' | 'variationId' | 'factor'>;
const MIN_GAP = 15;

/** Si con lo comido fuera faltan más de 15 g de proteína para el objetivo, una propuesta concreta para el resto del día. */
export function proteinNudge(meals: NudgeMeal[], outs: MealOut[], targetG: number, prefs: DietPrefs = DEFAULT_DIET): string | null {
  if (!outs.length) return null;
  const outSlots = new Set(outs.map(o => o.slot).filter(Boolean));
  const total = meals.filter(m => !outSlots.has(m.slot)).reduce((s, m) => s + m.proteinG, 0) + outs.reduce((s, o) => s + o.proteinG, 0);
  const gap = Math.round(targetG - total);
  if (gap <= MIN_GAP) return null;
  const head = `Te faltan ~${gap} g de proteína hoy`;
  const cena = meals.find(m => m.slot === 'cena' && m.recipeId && !outSlots.has('cena'));
  const main = cena && mealItems(cena, prefs).find(i => i.principal);
  const ing = main && ingredientById(main.ingredientId);
  if (ing && ing.proteinG > 0) {
    const perUnit = ing.unit === 'ud' ? ing.proteinG : ing.proteinG / 100;
    const qty = ing.unit === 'ud' ? Math.ceil(gap / perUnit) : Math.ceil(gap / perUnit / 10) * 10;
    return `${head}: sube la cena: +${qty} ${ing.unit} de ${ing.nombre.toLowerCase()}.`;
  }
  const wpi = ingredientById('proteina_wpi')!;
  return `${head}: añade ${Math.ceil(gap / (wpi.proteinG / 100) / 5) * 5} g de proteína en polvo al batido o a un vaso de leche${prefs.sinLactosa ? ' sin lactosa' : ''}.`;
}

// ── Estimación con Claude (función estimate-meal) ────────────────────────────

export type EstimateRequest = { image: { data: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' } } | { text: string };
const MAX_IMAGE_B64 = 3_000_000, MAX_TEXT = 500;

/** Lo que acepta la función: una foto (base64, ≤ ~2 MB) o una descripción corta. */
export function parseEstimateRequest(body: unknown): EstimateRequest | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.image === 'string') {
    if (!b.image || b.image.length > MAX_IMAGE_B64 || !['image/jpeg', 'image/png', 'image/webp'].includes(String(b.mediaType))) return null;
    return { image: { data: b.image, mediaType: b.mediaType as 'image/jpeg' } };
  }
  if (typeof b.text === 'string') {
    const t = b.text.trim();
    return t && t.length <= MAX_TEXT ? { text: t } : null;
  }
  return null;
}

export const ESTIMATE_SYSTEM = `Estimas las calorías y la proteína de una comida hecha fuera de casa, en España, a partir de una foto o una descripción.
Calcula la ración completa que se ve o se describe, incluido el pan, el aceite y la bebida si aparecen. Si la foto no deja ver bien el tamaño, supón una ración normal de restaurante.
Responde en español. «plato»: nombre corto del plato. «confianza»: alta si se ve claro, media si hay que suponer cantidades, baja si apenas se distingue.
Si no hay comida en la imagen, devuelve plato «Sin comida», 0 kcal, 0 g y confianza baja.`;

export const ESTIMATE_SCHEMA = {
  type: 'object',
  properties: {
    plato: { type: 'string' },
    kcal: { type: 'integer' },
    proteinG: { type: 'integer' },
    confianza: { type: 'string', enum: ['baja', 'media', 'alta'] },
  },
  required: ['plato', 'kcal', 'proteinG', 'confianza'],
  additionalProperties: false,
} as const;
