import type { NeedItem } from '@domain/pantry.ts';
import type { Section } from '@domain/recipes.ts';
import { SECTION_LABEL, fmtQty } from './format';

export function ShoppingView({ items, checked, onToggle }: { items: NeedItem[]; checked: string[]; onToggle: (id: string, on: boolean) => void }) {
  const buying = (i: NeedItem) => i.buy > 0 || checked.includes(i.ingredientId);
  const toBuy = items.filter(buying);
  const home = items.filter(i => !buying(i));
  const sections = [...new Set(toBuy.map(c => c.section))] as Section[];
  return (
    <>
      {!toBuy.length && <div className="card"><p className="muted">No hace falta comprar nada: lo tienes todo en casa.</p></div>}
      {sections.map(s => (
        <section className="card" key={s} aria-labelledby={`cm-s-${s}`}>
          <h3 id={`cm-s-${s}`} className="cm-h">{SECTION_LABEL[s]}</h3>
          {toBuy.filter(c => c.section === s).map(c => {
            const on = checked.includes(c.ingredientId);
            return (
              <label className={`cm-buy ${on ? 'on' : ''}`} key={c.ingredientId}>
                <input type="checkbox" checked={on} onChange={e => onToggle(c.ingredientId, e.target.checked)} />
                <span>{c.nombre}{c.have > 0 && <small className="cm-have">necesitas {fmtQty(c.need, c.unit)} · tienes {fmtQty(c.have, c.unit)}</small>}</span>
                <span className="muted">{c.buyLabel || c.label}</span>
              </label>
            );
          })}
        </section>
      ))}
      {home.length > 0 && (
        <section className="card" aria-labelledby="cm-home">
          <h3 id="cm-home" className="cm-h">Ya lo tienes en casa</h3>
          <ul className="cm-home">{home.map(c => <li key={c.ingredientId}>{c.nombre}</li>)}</ul>
        </section>
      )}
      <p className="muted cm-note">La lista resta lo que tienes en Despensa y lo que comerás antes de empezar la semana.</p>
    </>
  );
}
