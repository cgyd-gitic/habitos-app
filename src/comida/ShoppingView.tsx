import type { NeedItem } from '@domain/pantry.ts';
import type { Section } from '@domain/recipes.ts';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { SECTION_LABEL, fmtQty } from './format';

export function ShoppingView({ items, checked, onToggle, adjustedFrom }: {
  items: NeedItem[]; checked: string[]; onToggle: (id: string, on: boolean) => void;
  /** El menú se reajustó a mitad de semana desde este día: la lista es la compra extra. */
  adjustedFrom?: string;
}) {
  const buying = (i: NeedItem) => i.buy > 0 || checked.includes(i.ingredientId);
  const toBuy = items.filter(buying);
  const home = items.filter(i => !buying(i));
  const sections = [...new Set(toBuy.map(c => c.section))] as Section[];
  return (
    <>
      {adjustedFrom && (
        <section className="card cm-extra" aria-labelledby="cm-extra">
          <h3 id="cm-extra" className="cm-h">Compra extra</h3>
          <p className="muted">{`El menú se reajustó el ${format(parseISO(adjustedFrom), 'EEEE d', { locale: es })}. Aquí sale solo lo que falta desde hoy, contando lo que tienes en casa.`}</p>
        </section>
      )}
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
