import { useState } from 'react';
import type { MenuPlan } from '@domain/menuPlan.ts';
import type { PantryMove } from '@domain/pantry.ts';
import { INGREDIENTS, ingredientById, type Section } from '@domain/recipes.ts';
import { SECTION_LABEL, fmtQty } from './format';

const SECTIONS: Section[] = ['proteina', 'hidratos', 'verdura_congelada', 'fruta', 'lacteos', 'despensa'];
const show = (id: string, q: number) => (ingredientById(id)!.unit === 'ud' ? Math.round(q * 10) / 10 : Math.round(q));

/** Lo que hay en casa: lo del menú de la semana y lo que tenga stock, con su cantidad editable. */
export function PantryView({ plan, stock, moves, onSet }: { plan: MenuPlan; stock: Map<string, number>; moves: PantryMove[]; onSet: (id: string, qty: number) => void }) {
  const [extra, setExtra] = useState<string[]>([]);
  const ids = [...new Set([...plan.compra.map(c => c.ingredientId), ...[...stock].filter(([, q]) => q > 0).map(([id]) => id), ...extra])];
  const others = INGREDIENTS.filter(i => !ids.includes(i.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const bought = moves.filter(m => m.kind === 'compra' && m.weekStart === plan.weekStart);
  return (
    <>
      <p className="muted cm-note">Corrige lo que tengas en casa antes de comprar. Cada día se descuenta lo que lleva el menú.</p>
      {SECTIONS.map(s => {
        const rows = ids.filter(id => ingredientById(id)?.section === s).sort((a, b) => ingredientById(a)!.nombre.localeCompare(ingredientById(b)!.nombre, 'es'));
        if (!rows.length) return null;
        return (
          <section className="card" key={s} aria-labelledby={`cm-p-${s}`}>
            <h3 id={`cm-p-${s}`} className="cm-h">{SECTION_LABEL[s]}</h3>
            {rows.map(id => {
              const ing = ingredientById(id)!;
              const cur = show(id, stock.get(id) ?? 0);
              return (
                <label className="cm-stock" key={`${id}:${cur}`}>
                  <span>{ing.nombre}</span>
                  <input type="number" inputMode="decimal" min={0} step={ing.unit === 'ud' ? 1 : 10} defaultValue={cur} aria-label={`${ing.nombre}, en ${ing.unit}`}
                    onBlur={e => { const v = Number(e.target.value); if (e.target.value !== '' && v >= 0 && v !== cur) onSet(id, v); }}
                    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
                  <span className="muted">{ing.unit}</span>
                </label>
              );
            })}
          </section>
        );
      })}
      <div className="card">
        <select className="cm-add" aria-label="Añadir otro producto" value="" onChange={e => e.target.value && setExtra(x => [...x, e.target.value])}>
          <option value="">Añadir otro producto…</option>
          {others.map(i => <option key={i.id} value={i.id}>{i.nombre}</option>)}
        </select>
      </div>
      {bought.length > 0 && (
        <section className="card" aria-labelledby="cm-bought">
          <h3 id="cm-bought" className="cm-h">Comprado para esta semana</h3>
          <ul className="cm-home">{bought.map(m => <li key={`${m.ingredientId}${m.at}`}>{ingredientById(m.ingredientId)?.nombre ?? m.ingredientId} · {fmtQty(m.qty, ingredientById(m.ingredientId)?.unit ?? 'g')}</li>)}</ul>
        </section>
      )}
    </>
  );
}
