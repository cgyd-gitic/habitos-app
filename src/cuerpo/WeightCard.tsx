import { weightCard } from '@domain/bodyTrend.ts';
import { LineChart, longDay, dayLabel } from '../hoy/charts';
import { arrow, fmt1 } from './format';
import type { CuerpoData } from '../data/cuerpoRepo';

export function WeightCard({ health, today }: { health: CuerpoData['health']; today: string }) {
  const c = weightCard(health, today);
  return (
    <section className="card cz-card" aria-label="Peso">
      <div className="t">Peso</div>
      {!c ? (
        <div className="cz-empty">
          <p className="cz-lead">Aún no llega tu peso desde Salud.</p>
          <ul className="muted cz-checks">
            <li>Comprueba que la báscula escribe el peso en Salud.</li>
            <li>Comprueba que el atajo «Hábitos · Salud» incluye las variables «peso» y «grasa».</li>
          </ul>
        </div>
      ) : (
        <>
          <div className="cz-head">
            {c.avgKg !== null ? (
              <>
                <span className="cz-big">{fmt1(c.avgKg)} kg</span>
                <span className="muted">media 7 días</span>
              </>
            ) : <span className="cz-lead">Sin pesajes esta semana</span>}
            {c.deltaKg !== null && (
              <span className="cz-delta">{Math.abs(c.deltaKg) < 0.1 ? 'sin cambio en 4 semanas' : `${arrow(c.deltaKg)} kg en 4 semanas`}</span>
            )}
          </div>
          <LineChart title="Media de 7 días" points={c.series}
            ticks={c.series.map(p => dayLabel(p.label, 'd MMM'))} names={c.series.map(p => longDay(p.label))}
            format={v => `${fmt1(v)} kg`} />
          {c.fatPct !== null && <p className="muted cz-fat">Grasa {fmt1(c.fatPct)} % · orientativo</p>}
        </>
      )}
    </section>
  );
}
