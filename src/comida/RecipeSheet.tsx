import type { DietPrefs, Meal } from '@domain/menuPlan.ts';
import { mealItems } from '@domain/menuPlan.ts';
import { ingredientById, recipeById } from '@domain/recipes.ts';
import { Sheet } from '../cuerpo/Sheet';
import { fmtQty } from './format';

const SPOONS: Record<number, string> = { 5: 'una cucharadita', 10: 'una cucharada', 15: 'cucharada y media', 20: 'dos cucharadas' };

/** Receta de una comida: ingredientes de una ración ya escalados, tiempos y pasos. */
export function RecipeSheet({ meal, prefs, onClose }: { meal: Pick<Meal, 'recipeId' | 'variationId' | 'factor' | 'hidratoFactor' | 'aceiteG'>; prefs: DietPrefs; onClose: () => void }) {
  const r = recipeById(meal.recipeId ?? '');
  if (!r) return null;
  const v = r.variations?.find(x => x.id === meal.variationId);
  const time = `${r.minContigo} min contigo${r.minSolo ? ` · ${r.minSolo} min solo` : ''}`;
  return (
    <Sheet title={r.nombre} eyebrow={v ? `Variación: ${v.nombre}` : undefined} onClose={onClose}>
      <p className="muted cm-time">{time}{r.kind === 'base' ? ' · para todo el lote' : ''}</p>
      <h3 className="cm-h">Ingredientes (1 ración)</h3>
      <ul className="cm-ings">
        {mealItems(meal, prefs).map(i => {
          const ing = ingredientById(i.ingredientId)!;
          return <li key={i.ingredientId}><span>{ing.nombre}</span><b>{fmtQty(i.qty, ing.unit)}</b></li>;
        })}
      </ul>
      <h3 className="cm-h">Pasos</h3>
      <ol className="cm-steps">
        {r.pasos.map(p => <li key={p}>{p}</li>)}
        {v && <li>{v.paso}</li>}
        {!!meal.aceiteG && <li>{`Al servir, riega con ${meal.aceiteG} g más de aceite de oliva en crudo (${SPOONS[meal.aceiteG] ?? 'a ojo'}; ya está en los ingredientes).`}</li>}
      </ol>
      <button type="button" className="btn ghost" onClick={onClose}>Cerrar</button>
    </Sheet>
  );
}
