import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { SessionPlan } from '@domain/strengthPlan.ts';
import type { LoggedSet } from '@domain/strengthProgress.ts';

export type CardStatus = 'provisional' | 'definitiva' | 'en_curso' | 'hecha';
const TAG: Record<CardStatus, string> = { provisional: 'Provisional', definitiva: 'Definitiva', en_curso: 'En curso', hecha: 'Hecha' };
export const fmtDay = (d: string) => format(parseISO(d), 'EEE d MMM', { locale: es }).replace(/\./g, '');
export const kgText = (n: number) => `${n.toLocaleString('es-ES')} kg`;

export function StrengthCard({ plan, status, done = [], onStart, onResume, onEdit }: {
  plan: SessionPlan; status: CardStatus; done?: LoggedSet[]; onStart?(): void; onResume?(): void; onEdit?(): void;
}) {
  const weekday = format(parseISO(plan.day), 'EEEE', { locale: es });
  return (
    <section className="card fz" aria-labelledby="fz-title">
      <div className="fz-head">
        <div className="t" id="fz-title">Sesión de fuerza · {fmtDay(plan.day)}</div>
        <span className={`chip fz-tag fz-${status}`}>{TAG[status]}</span>
      </div>
      {status === 'provisional' && <p className="muted fz-note">Se recalcula al confirmar el WOD del {weekday}</p>}

      {status === 'hecha' ? (
        <ul className="fz-done">
          {plan.ejercicios.map(e => ({ e, n: done.filter(s => s.exercise === e.id).length })).filter(x => x.n > 0)
            .map(({ e, n }) => <li key={e.id}>{e.nombre} · {n} {n === 1 ? 'serie' : 'series'}</li>)}
        </ul>
      ) : (
        <>
          <ul className="fz-cab">{plan.cabecera.map(c => <li key={c}>{c}</li>)}</ul>
          <p className="muted fz-note">Duración estimada: <b>{plan.minutos} min</b></p>
          <p className="fz-warm"><b>Calentamiento</b> · {plan.calentamiento}</p>
          <ol className="fz-list">
            {plan.ejercicios.map(e => (
              <li key={`${e.hueco}-${e.slot}`} aria-label={e.nombre} className="fz-ex">
                <div className="fz-ex-h"><b>{e.nombre}</b>{e.slot === 'biceps' && <span className="chip g">Superserie</span>}</div>
                <div className="fz-meta">
                  <span>{e.series} × {e.reps[0]}–{e.reps[1]}</span>
                  {e.kg !== null && <span>{kgText(e.kg)}</span>}
                  {e.lastre && <span>+ lastre</span>}
                  <span>{e.descanso ? `${e.descanso} s` : 'sin descanso'}</span>
                </div>
                <ul className="fz-why">{e.motivos.map(m => <li key={m}>{m}</li>)}</ul>
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="wr-actions">
        {(status === 'provisional' || status === 'definitiva') && onStart && <button type="button" className="btn" onClick={onStart}>Empezar sesión</button>}
        {status === 'en_curso' && onResume && <button type="button" className="btn" onClick={onResume}>Reanudar sesión</button>}
        {status === 'hecha' && onEdit && <button type="button" className="btn ghost sm" onClick={onEdit}>Editar</button>}
      </div>
    </section>
  );
}
