import { useState } from 'react';
import { swapExercise, type PastStrength } from '@domain/strengthPlan.ts';
import type { DraftSet, StrengthDraft } from './strengthDraft';
import { RestTimer } from './RestTimer';
import { primeAudio } from './restAlert';

const toNum = (s: string) => { const t = s.trim().replace(',', '.'); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : null; };
const fmt = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));
const SAVE_ERROR = 'No se pudo guardar. Vuelve a intentarlo.';

export function StrengthLog({ draft, history, onChange, onFinish, onDiscard, onCancel }: {
  draft: StrengthDraft; history: PastStrength[]; onChange(d: StrengthDraft): void; onFinish(d: StrengthDraft): Promise<void>; onDiscard(): Promise<void>;
  /** Al editar una sesión ya hecha: salir sin cambios en lugar de descartarla. */
  onCancel?(): void;
}) {
  const [text, setText] = useState<Record<string, string>>({});
  const [rest, setRest] = useState<{ seconds: number; key: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const update = (s: DraftSet, patch: Partial<DraftSet>) =>
    onChange({ ...draft, sets: draft.sets.map(x => (x.exercise === s.exercise && x.setIdx === s.setIdx ? { ...x, ...patch } : x)) });

  function edit(s: DraftSet, field: 'kg' | 'reps', value: string) {
    setText(t => ({ ...t, [`${s.exercise}:${s.setIdx}:${field}`]: value }));
    const n = toNum(value);
    update(s, { [field]: field === 'reps' && n !== null ? Math.round(n) : n });
  }

  function toggle(s: DraftSet, descanso: number) {
    if (!s.done && descanso > 0) primeAudio();
    update(s, { done: !s.done });
    if (!s.done && descanso > 0) setRest({ seconds: descanso, key: Date.now() });
  }

  function swap(i: number) {
    const old = draft.plan.ejercicios[i];
    const marked = draft.sets.filter(s => s.exercise === old.id && s.done).length;
    if (marked && !window.confirm(`Tienes ${marked} ${marked === 1 ? 'serie marcada' : 'series marcadas'} de ${old.nombre}. Si cambias, no se guardarán. ¿Cambiar igualmente?`)) return;
    const plan = swapExercise(draft.plan, i, history);
    const e = plan.ejercicios[i];
    if (e.id === old.id) return;
    setText(t => Object.fromEntries(Object.entries(t).filter(([k]) => !k.startsWith(`${old.id}:`) && !k.startsWith(`${e.id}:`))));
    const fresh = Array.from({ length: e.series }, (_, k) => ({ exercise: e.id, setIdx: k, kg: e.kg, reps: null, done: false }));
    onChange({ ...draft, plan, sets: [...draft.sets.filter(s => s.exercise !== old.id), ...fresh] });
  }

  async function finish() {
    setBusy(true); setError('');
    try { await onFinish(draft); } catch { setError(SAVE_ERROR); } finally { setBusy(false); }
  }

  async function discard() {
    if (!window.confirm('¿Descartar la sesión? Se borra lo apuntado.')) return;
    setBusy(true);
    try { await onDiscard(); } catch { setError(SAVE_ERROR); } finally { setBusy(false); }
  }

  return (
    <div className="fz-log">
      {draft.plan.ejercicios.map((e, i) => {
        const sets = draft.sets.filter(s => s.exercise === e.id).sort((a, b) => a.setIdx - b.setIdx);
        return (
          <section key={`${e.hueco}-${e.slot}`} className="card" aria-label={e.nombre}>
            <div className="fz-head">
              <div className="fz-title">
                <div className="t">{e.nombre}</div>
                {e.slot === 'biceps' && <div className="muted fz-sub">Superserie con el siguiente</div>}
              </div>
              <button type="button" className="btn ghost sm fz-swap" aria-label={`Cambiar ${e.nombre}`} disabled={e.opciones.length < 2} onClick={() => swap(i)}>Cambiar</button>
            </div>
            <p className="muted fz-note">{e.series} × {e.reps[0]}–{e.reps[1]} · {e.descanso ? `${e.descanso} s de descanso` : 'sin descanso'}{e.lastre ? ' · prueba con lastre' : ''}</p>
            <div className="wr-sets">
              <div className="fz-set wr-head" aria-hidden="true"><span /><span>kg</span><span>reps</span><span /></div>
              {sets.map(s => {
                const k = `${e.nombre} · serie ${s.setIdx + 1}`;
                return (
                  <div key={s.setIdx} className={`fz-set${s.done ? ' done' : ''}`}>
                    <span className="muted">{s.setIdx + 1}</span>
                    <input aria-label={`${k} · kg`} inputMode="decimal" value={text[`${s.exercise}:${s.setIdx}:kg`] ?? fmt(s.kg)} onChange={ev => edit(s, 'kg', ev.target.value)} />
                    <input aria-label={`${k} · reps`} inputMode="numeric" placeholder={`${e.reps[0]}–${e.reps[1]}`} value={text[`${s.exercise}:${s.setIdx}:reps`] ?? fmt(s.reps)} onChange={ev => edit(s, 'reps', ev.target.value)} />
                    <button type="button" className="fz-check" aria-pressed={s.done} aria-label={`Marcar serie ${s.setIdx + 1} de ${e.nombre}`} onClick={() => toggle(s, e.descanso)}>✓</button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      {error && <p role="alert" className="wr-err">{error}</p>}
      <div className="wr-actions">
        <button type="button" className="btn" disabled={busy} onClick={finish}>Terminar sesión</button>
        {onCancel
          ? <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>Cancelar</button>
          : <button type="button" className="btn ghost" disabled={busy} onClick={discard}>Descartar sesión</button>}
      </div>
      {rest && <RestTimer key={rest.key} seconds={rest.seconds} onDone={() => setRest(null)} />}
    </div>
  );
}
