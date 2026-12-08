import type { Meal, MenuPlan } from '@domain/menuPlan.ts';
import { ORIGEN_LABEL, SLOT_LABEL, dayTitle, mealName, thousands, weekdayName } from './format';

export function MenuView({ plan, onOpen, onSwapCena, busy }: { plan: MenuPlan; onOpen: (m: Meal) => void; onSwapCena: (day: string) => void; busy: boolean }) {
  const showKcal = plan.inputs.targets.kcal != null;
  return (
    <>
      {!showKcal && <p className="muted cm-note">Completa sexo, altura y año de nacimiento para ajustar calorías</p>}
      {showKcal && <p className="muted cm-note">Objetivo diario: ~{thousands(plan.inputs.targets.kcal!)} kcal{plan.inputs.kcalAdjust ? ` (${plan.inputs.kcalAdjust > 0 ? '+' : ''}${plan.inputs.kcalAdjust} por la revisión)` : ''} · {plan.inputs.targets.proteinG} g proteína</p>}
      <p className="muted cm-note cm-ref">
        Proteína: 1,6–2,2 g por kg al día para ganar músculo (Morton et al., Br J Sports Med 2018) ·{' '}
        <a href="https://doi.org/10.1136/bjsports-2017-097608" target="_blank" rel="noopener noreferrer">Por qué esta proteína</a>
      </p>
      {plan.days.map(d => {
        const p = d.meals.reduce((s, m) => s + m.proteinG, 0), k = d.meals.reduce((s, m) => s + m.kcal, 0);
        const id = `cm-day-${d.day}`;
        return (
          <section className="card cm-day" key={d.day} aria-labelledby={id}>
            <h2 id={id} className="cm-dayt">{dayTitle(d.day)}</h2>
            {d.meals.map((m, i) => (
              <div className="cm-meal" key={`${m.slot}-${i}`}>
                <span className="cm-slot">{SLOT_LABEL[m.slot]}</span>
                <div className="cm-main">
                {m.recipeId
                  ? <button type="button" className="cm-name" onClick={() => onOpen(m)}>{mealName(m)}</button>
                  : <span className="cm-name">Fuera</span>}
                {(m.slot === 'comida' || m.slot === 'cena') && ORIGEN_LABEL[m.origen] && m.origen !== 'fuera' && <span className={`chip cm-o-${m.origen}`}>{ORIGEN_LABEL[m.origen]}</span>}
                {m.slot === 'cena' && m.origen === 'fresco' && (
                  <button type="button" className="link cm-swap" disabled={busy} aria-label={`Cambiar cena del ${weekdayName(d.day)}`} onClick={() => onSwapCena(d.day)}>Cambiar</button>
                )}
                </div>
              </div>
            ))}
            <p className="muted cm-tot">~{p} g proteína{showKcal ? ` · ~${thousands(k)} kcal` : ''}</p>
          </section>
        );
      })}
      <p className="muted cm-note">{plan.plantas} plantas distintas esta semana · objetivo 30</p>
    </>
  );
}
