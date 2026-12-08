import { useCallback, useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { byDetail, byPriority, effectiveSets, PRIORITY_GROUPS, type Priority, type VolumeExercise } from '@domain/volume.ts';
import { buildSession, sessionDay, sessionStatus, type SessionPlan } from '@domain/strengthPlan.ts';
import type { LoggedSet } from '@domain/strengthProgress.ts';
import type { ConfirmInput, EntrenoData, WodView } from '../data/entrenoRepo';
import { StrengthCard, type CardStatus } from './StrengthCard';
import { StrengthLog } from './StrengthLog';
import { clearDraft, draftFromPlan, loadDraft, saveDraft, type StrengthDraft } from './strengthDraft';
import { strengthInputs, weekStrength, weekVolumeWithStrength } from './strengthInputs';
import { BodyMap, fmtSets } from './BodyMap';
import { VolumeBars, PRIORITY_LABEL } from './VolumeBars';
import { WodReview, BLOCK_LABEL } from './WodReview';
import './entreno.css';

export interface EntrenoDeps {
  load(today: string): Promise<EntrenoData>; confirm(i: ConfirmInput): Promise<void>; remove(id: string): Promise<void>;
  startStrength(day: string, plan: SessionPlan): Promise<string>;
  finishStrength(id: string, plan: SessionPlan, sets: LoggedSet[]): Promise<void>;
  discardStrength(id: string): Promise<void>;
}

const fmtDay = (d: string) => format(parseISO(d), 'EEE d MMM', { locale: es }).replace(/\./g, '');
const PRIOS = Object.keys(PRIORITY_GROUPS) as Priority[];

function dayBreakdown(vol: VolumeExercise[]): Record<Priority, string> {
  const out = {} as Record<Priority, string>;
  for (const p of PRIOS) {
    const per = new Map<string, number>();
    for (const e of vol) if (e.groups.some(g => PRIORITY_GROUPS[p].includes(g))) per.set(e.day, (per.get(e.day) ?? 0) + effectiveSets(e));
    out[p] = [...per].filter(([, v]) => v > 0).sort(([a], [b]) => a.localeCompare(b)).map(([d, v]) => `${fmtDay(d)}: ${fmtSets(v)}`).join(' · ');
  }
  return out;
}

export function EntrenoScreen({ deps, today = format(new Date(), 'yyyy-MM-dd') }: { deps: EntrenoDeps; today?: string }) {
  const [data, setData] = useState<EntrenoData | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<WodView | null>(null);
  const [log, setLog] = useState<StrengthDraft | null>(null);
  const [editingDone, setEditingDone] = useState(false);
  const [strErr, setStrErr] = useState('');
  const reload = useCallback(() => deps.load(today).then(d => { setData(d); setError(''); }).catch(e => setError((e as Error).message)), [deps, today]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible' && !editing && !log) void reload(); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [reload, editing, log]);

  if (error) return <main className="screen"><h1 className="title">Entreno</h1><p className="muted">No se pudo cargar: {error}</p></main>;
  if (!data) return <main className="screen"><h1 className="title">Entreno</h1><p className="muted">Cargando…</p></main>;

  if (editing) {
    return (
      <main className="screen">
        <h1 className="title">{editing.status === 'pendiente' ? 'Revisar WOD' : 'Editar WOD'}</h1>
        <WodReview
          wod={editing}
          onConfirm={async i => { await deps.confirm(i); setEditing(null); await reload(); }}
          onDiscard={async () => { await deps.remove(editing.id); setEditing(null); await reload(); }}
          onCancel={() => setEditing(null)}
        />
      </main>
    );
  }

  if (log) {
    const d = data;
    return (
      <main className="screen">
        <h1 className="title">Sesión de fuerza</h1>
        <StrengthLog
          draft={log}
          history={strengthInputs(today, d).history}
          onChange={x => { setLog(x); saveDraft(x); }}
          onFinish={async x => {
            await deps.finishStrength(x.sessionId, x.plan, x.sets.filter(s => s.done).map(s => ({ exercise: s.exercise, setIdx: s.setIdx, kg: s.kg, reps: s.reps })));
            clearDraft(); setLog(null); setEditingDone(false); await reload();
          }}
          onDiscard={async () => { await deps.discardStrength(log.sessionId); clearDraft(); setLog(null); await reload(); }}
          onCancel={editingDone ? () => { clearDraft(); setLog(null); setEditingDone(false); } : undefined}
        />
      </main>
    );
  }

  const weekVol = weekVolumeWithStrength(data);
  const last48 = byPriority(strengthInputs(today, data).last48);
  const empty = !data.pending.length && !data.confirmed.length;

  const saved = weekStrength(data);
  let plan: SessionPlan, status: CardStatus;
  if (saved) { plan = saved.plan; status = saved.status === 'hecha' ? 'hecha' : 'en_curso'; } else {
    const day = sessionDay(today, data.acts);
    plan = buildSession(strengthInputs(day, data));
    status = sessionStatus(day, today, data.acts, data.confirmed.map(w => w.day));
  }

  async function startStrength() {
    setStrErr('');
    try {
      const p = buildSession(strengthInputs(today, data!));
      const id = await deps.startStrength(today, p);
      const d = draftFromPlan(id, p);
      saveDraft(d); setLog(d);
    } catch { setStrErr('No se pudo empezar. Vuelve a intentarlo.'); }
  }
  function resume() { if (saved) setEditingDone(false); if (saved) setLog(loadDraft(saved.id) ?? draftFromPlan(saved.id, saved.plan)); }
  function editStrength() { if (saved) { const d = draftFromPlan(saved.id, saved.plan, saved.sets); saveDraft(d); setEditingDone(true); setLog(d); } }

  async function remove(w: WodView) {
    if (!window.confirm(`¿Borrar el WOD del ${fmtDay(w.day)}? Saldrá del volumen.`)) return;
    try { await deps.remove(w.id); await reload(); } catch (e) { setError((e as Error).message); }
  }

  return (
    <main className="screen">
      <h1 className="title">Entreno</h1>

      <StrengthCard plan={plan} status={status} done={saved?.sets} onStart={startStrength} onResume={resume} onEdit={editStrength} />
      {strErr && <p role="alert" className="wr-err">{strErr}</p>}

      {data.pending.map(w => (
        <button key={w.id} type="button" className="card en-pending" onClick={() => setEditing(w)}>
          <span><b>WOD por revisar · {fmtDay(w.day)}</b><span className="muted">· {w.exercises.length} ejercicios</span></span>
          <span aria-hidden="true">›</span>
        </button>
      ))}

      {empty && (
        <div className="card"><p className="muted" style={{ margin: 0 }}>Comparte la captura del WOD con el atajo «Hábitos · WOD». Aparecerá aquí para revisarlo.</p></div>
      )}

      <section className="card" aria-labelledby="en-week">
        <div className="t" id="en-week">Series efectivas · semana del {fmtDay(data.weekStart)}</div>
        <VolumeBars values={byPriority(weekVol)} breakdown={dayBreakdown(weekVol)} />
        <p className="muted en-note">Franja gris: objetivo 10–20 series por semana.</p>
      </section>

      <section className="card" aria-label="Últimas 48 h">
        <div className="t">Últimas 48 h · ayer y hoy</div>
        <p className="en-48">{PRIOS.map(p => `${PRIORITY_LABEL[p]} ${fmtSets(last48[p])}`).join(' · ')}</p>
      </section>

      <section className="card" aria-labelledby="en-map">
        <div className="t" id="en-map">Grupos trabajados esta semana</div>
        <BodyMap detail={byDetail(weekVol)} />
      </section>

      {data.confirmed.slice().reverse().map(w => (
        <article key={w.id} className="card en-wod" aria-label={`WOD del ${fmtDay(w.day)}`}>
          <details className="en-fold">
            <summary className="t">
              WOD · {fmtDay(w.day)}
              <span className="muted">· {w.exercises.length} {w.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}</span>
            </summary>
            <ul className="en-ex">
              {w.exercises.map(e => <li key={e.id}><span className="muted">{BLOCK_LABEL[e.blockType]}</span> {e.name}{e.sets ? ` · ${e.sets} series` : ''}</li>)}
            </ul>
            <div className="wr-row">
              <button type="button" className="btn ghost sm" onClick={() => setEditing(w)}>Editar</button>
              <button type="button" className="btn ghost sm" onClick={() => remove(w)}>Borrar</button>
            </div>
          </details>
        </article>
      ))}
    </main>
  );
}
