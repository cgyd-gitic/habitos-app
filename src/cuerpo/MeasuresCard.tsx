import { differenceInCalendarDays, parseISO } from 'date-fns';
import { ZONES, previousValues, type Measurement } from '@domain/bodyMeasure.ts';
import { arrow, fmt1 } from './format';

function measuresHeading(measures: Measurement[], today: string): string {
  const last = measures[measures.length - 1];
  if (!last) return 'Medidas · aún sin medir';
  const n = differenceInCalendarDays(parseISO(today), parseISO(last.day));
  return n <= 0 ? 'Medidas · hoy' : n === 1 ? 'Medidas · hace 1 día' : `Medidas · hace ${n} días`;
}

export function MeasuresCard({ measures, today, onNew }: { measures: Measurement[]; today: string; onNew: () => void }) {
  const last = measures[measures.length - 1];
  const prev = last ? previousValues(measures, last.day, last.arm_mode ?? null) : {};
  return (
    <section className="card cz-card" aria-label="Medidas">
      <div className="t">{measuresHeading(measures, today)}</div>
      {last && (
        <ul className="cz-list">
          {ZONES.map(z => {
            const v = last[z.col];
            const p = prev[z.key];
            const d = typeof v === 'number' && p !== undefined ? Math.round((v - p) * 10) / 10 : null;
            return (
              <li key={z.key}>
                <span>{z.label}</span>
                <b>{typeof v === 'number' ? fmt1(v) : '—'}</b>
                <span className="cz-d">{d !== null && d !== 0 ? arrow(d) : ''}</span>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="btn" onClick={onNew}>Nuevas medidas</button>
    </section>
  );
}
