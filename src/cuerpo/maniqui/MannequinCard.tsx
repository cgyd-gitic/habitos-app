import { lazy, Suspense, useEffect, useMemo, useState, type ComponentType } from 'react';
import { ZONES, type Measurement } from '@domain/bodyMeasure.ts';
import type { Sex } from './mhModel';
import { bodyAt, measureDays, zoneChanges } from './bodyAt';
import { workerFitter, type FitView, type Fitter } from './fitClient';
import { fmt1, shortDate } from '../format';
import './maniqui.css';

const LazyViewer = lazy(() => import('./Viewer3D'));
type ViewerProps = { current: FitView; previous?: FitView | null };

type Tab = 'hoy' | 'antes' | 'comparar';
const TABS: { key: Tab; label: string }[] = [
  { key: 'hoy', label: 'Hoy' }, { key: 'antes', label: 'Fecha anterior' }, { key: 'comparar', label: 'Comparar' },
];
const label = (key: string) => ZONES.find(z => z.key === key)?.label ?? key;
const signed = (d: number) => (d === 0 ? 'sin cambio' : `${d > 0 ? '+' : '−'}${fmt1(Math.abs(d))} cm`);

/** Resultado de un ajuste: cargando, listo o error. */
function useFit(fitter: Fitter, req: Parameters<Fitter>[0] | null) {
  const key = req && JSON.stringify(req);
  const [state, setState] = useState<{ key: string | null; view?: FitView; error?: string }>({ key: null });
  useEffect(() => {
    if (!req || !key) return;
    let alive = true;
    fitter(req).then(view => { if (alive) setState({ key, view }); }, e => { if (alive) setState({ key, error: (e as Error).message }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitter, key]);
  return state.key === key ? state : { key, view: undefined, error: undefined };
}

export function MannequinCard({ measures, health, profile, today, fitter = workerFitter, Viewer = LazyViewer }: {
  measures: Measurement[];
  health: { day: string; weight_kg?: number | null }[];
  profile: { sex: Sex; heightCm: number } | null;
  today: string;
  fitter?: Fitter;
  Viewer?: ComponentType<ViewerProps>;
}) {
  const days = useMemo(() => measureDays(measures, today), [measures, today]);
  const earlier = days.slice(1);
  const [tab, setTab] = useState<Tab>('hoy');
  const [prevDay, setPrevDay] = useState<string | null>(null);
  const prev = prevDay && earlier.includes(prevDay) ? prevDay : earlier[0] ?? null;
  const shownTab: Tab = prev ? tab : 'hoy';

  const now = useMemo(() => bodyAt(measures, health, today), [measures, health, today]);
  const before = useMemo(() => (prev ? bodyAt(measures, health, prev) : null), [measures, health, prev]);
  const req = (b: typeof now | null) => (profile && b ? { sex: profile.sex, heightCm: profile.heightCm, weightKg: b.weightKg, measures: b.measures } : null);
  const cur = useFit(fitter, shownTab === 'antes' ? null : req(now));
  const old = useFit(fitter, shownTab === 'hoy' ? null : req(before));

  if (!profile) {
    return (
      <section className="card cz-card" aria-label="Maniquí">
        <div className="t">Maniquí</div>
        <p className="muted cz-note">Completa sexo y altura en Ajustes para ver el maniquí.</p>
      </section>
    );
  }

  const main = shownTab === 'antes' ? old : cur;
  const ghost = shownTab === 'comparar' ? old : null;
  const error = main.error ?? ghost?.error;
  const ready = main.view && (!ghost || ghost.view);
  const misses = main.view?.misses ?? [];
  const changes = shownTab !== 'hoy' && before ? zoneChanges(before.measures, now.measures) : [];

  return (
    <section className="card cz-card" aria-label="Maniquí">
      <div className="t">Maniquí</div>
      {prev && (
        <div className="mq-tabs" role="tablist">
          {TABS.map(t => (
            <button key={t.key} type="button" role="tab" aria-selected={shownTab === t.key} className={shownTab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>{t.label}</button>
          ))}
        </div>
      )}
      {prev && shownTab !== 'hoy' && (
        <label className="mq-date">
          <span>{shownTab === 'comparar' ? 'Comparar con' : 'Fecha'}</span>
          <select aria-label="Fecha" value={prev} onChange={e => setPrevDay(e.target.value)}>
            {earlier.map(d => <option key={d} value={d}>{shortDate(d)}</option>)}
          </select>
        </label>
      )}
      {error ? (
        <p className="cz-err" role="alert">No se pudo preparar el maniquí: {error}</p>
      ) : ready ? (
        <Suspense fallback={<div className="mq-stage mq-wait">Cargando el 3D…</div>}>
          <Viewer current={main.view as FitView} previous={ghost?.view ?? null} />
        </Suspense>
      ) : (
        <div className="mq-stage mq-wait">Preparando el maniquí…</div>
      )}
      {shownTab === 'comparar' && ready && <p className="muted mq-legend">Gris: hoy · verde translúcido: {shortDate(prev as string)}</p>}
      {!days.length && <p className="muted cz-note">Aún sin medidas: el maniquí sale de tu altura{now?.weightKg != null ? ' y peso' : ''}. Añade medidas para que se parezca a ti.</p>}
      {changes.length > 0 && (
        <ul className="cz-list mq-changes" aria-label="Cambios por zona">
          {changes.map(c => <li key={c.key}><span>{c.label}</span><b>{signed(c.delta)}</b></li>)}
        </ul>
      )}
      {misses.length > 0 && (
        <div className="cz-warn" role="note">
          {misses.map(m => <p key={m.key}>{`${label(m.key)}: el maniquí llega a ${fmt1(m.model)} cm y mediste ${fmt1(m.measured)}. ¿Repasas la medida?`}</p>)}
        </div>
      )}
    </section>
  );
}
