import type { Meal, MenuPlan } from '@domain/menuPlan.ts';
import { recipeById } from '@domain/recipes.ts';
import { dayTitle, mealName, weekdayName } from './format';

const LETTER = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const letter = (day: string) => LETTER[(new Date(`${day}T12:00:00`).getDay() + 6) % 7];

export function RecipesView({ plan, onOpen, onSwapBase, onSwapCena, busy }: {
  plan: MenuPlan; onOpen: (m: Meal) => void; onSwapBase: (recipeId: string) => void; onSwapCena: (day: string) => void; busy: boolean;
}) {
  const b = plan.batch;
  const bases = [...new Set(b.items.map(i => i.recipeId))];
  const tupperOf = (id: string) => plan.days.flatMap(d => d.meals).find(m => m.recipeId === id)!;
  const fresh = plan.days.flatMap(d => d.meals.filter(m => m.origen === 'fresco' && m.recipeId && (m.slot === 'cena' || m.slot === 'comida')).map(m => ({ day: d.day, m })));
  return (
    <>
      <section className="card" aria-labelledby="cm-batch">
        <h2 id="cm-batch" className="cm-dayt">Batch del domingo</h2>
        {!b.items.length && <p className="muted">Esta semana no hay tuppers que preparar.</p>}
        {bases.map(id => (
          <div className="cm-base" key={id}>
            <div className="cm-meal">
              <button type="button" className="cm-name" onClick={() => onOpen(tupperOf(id))}>{recipeById(id)!.nombre}</button>
              <button type="button" className="link cm-swap" disabled={busy} aria-label={`Cambiar ${recipeById(id)!.nombre}`} onClick={() => onSwapBase(id)}>Cambiar</button>
            </div>
            <ul className="cm-vars">
              {b.items.filter(i => i.recipeId === id).map(i => (
                <li key={i.variationId}>{recipeById(id)!.variations?.find(v => v.id === i.variationId)?.nombre} · {i.tuppers} {i.tuppers === 1 ? 'tupper' : 'tuppers'} ({i.days.map(letter).join(', ')})</li>
              ))}
            </ul>
          </div>
        ))}
        {b.items.length > 0 && <>
          <p className="cm-dest">{b.destino}</p>
          <p className="muted">~{b.minContigo} min contigo · el horno, el robot y la air fryer trabajan a la vez</p>
          <ol className="cm-steps">{b.pasos.map(p => <li key={p}>{p}</li>)}</ol>
        </>}
      </section>
      <section className="card" aria-labelledby="cm-fresh">
        <h2 id="cm-fresh" className="cm-dayt">Cenas y comidas frescas</h2>
        {fresh.map(({ day, m }) => (
          <div className="cm-meal" key={`${day}-${m.slot}`}>
            <span className="cm-slot">{dayTitle(day).split(' ')[0].slice(0, 3)} · {m.slot === 'cena' ? 'cena' : 'comida'}</span>
            <button type="button" className="cm-name" onClick={() => onOpen(m)}>{mealName(m)}</button>
            {m.slot === 'cena' && <button type="button" className="link cm-swap" disabled={busy} aria-label={`Cambiar cena del ${weekdayName(day)}`} onClick={() => onSwapCena(day)}>Cambiar</button>}
          </div>
        ))}
      </section>
    </>
  );
}
