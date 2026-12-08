import type { MenuPlan } from '@domain/menuPlan.ts';
import type { Section } from '@domain/recipes.ts';
import { SECTION_LABEL } from './format';

export function ShoppingView({ plan, checked, onToggle }: { plan: MenuPlan; checked: string[]; onToggle: (id: string, on: boolean) => void }) {
  const sections = [...new Set(plan.compra.map(c => c.section))] as Section[];
  return (
    <>
      {sections.map(s => (
        <section className="card" key={s} aria-labelledby={`cm-s-${s}`}>
          <h3 id={`cm-s-${s}`} className="cm-h">{SECTION_LABEL[s]}</h3>
          {plan.compra.filter(c => c.section === s).map(c => {
            const on = checked.includes(c.ingredientId);
            return (
              <label className={`cm-buy ${on ? 'on' : ''}`} key={c.ingredientId}>
                <input type="checkbox" checked={on} onChange={e => onToggle(c.ingredientId, e.target.checked)} />
                <span>{c.nombre}</span>
                <span className="muted">{c.label}</span>
              </label>
            );
          })}
        </section>
      ))}
      <p className="muted cm-note">La lista aún no resta lo que ya tienes en casa.</p>
    </>
  );
}
