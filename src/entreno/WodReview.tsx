import { useState } from 'react';
import { GROUPS, PATTERNS, type BlockType, type Group, type Pattern } from '@domain/wodParse.ts';
import type { ConfirmInput, WodView } from '../data/entrenoRepo';
import { GROUP_LABEL } from './BodyMap';

export const BLOCK_LABEL: Record<BlockType, string> = { fuerza: 'Fuerza', metcon: 'Metcon', gimnasticos: 'Gimnásticos', accesorio: 'Accesorio', otro: 'Otro' };
const PATTERN_LABEL: Record<Pattern, string> = { sentadilla: 'Sentadilla', bisagra: 'Bisagra', empuje: 'Empuje', tiron: 'Tirón', olimpico: 'Olímpico', core: 'Core', cardio: 'Cardio', otro: 'Otro' };

interface Row { kg: string; reps: string }
interface Draft { key: number; name: string; pattern: Pattern; groups: Group[]; sets: number | null; rounds: string; reps: string; load: string | null; rows: Row[]; kg: string }
interface Block { idx: number; type: BlockType; format: string; items: Draft[] }

const perSet = (t: BlockType) => t === 'fuerza' || t === 'accesorio';
const toNum = (s: string) => { const t = s.trim().replace(',', '.'); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : null; };
const toInt = (s: string) => { const n = toNum(s); return n === null ? null : Math.round(n); };
const fmt = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

/** Rondas del metcon (cuentan ×0,5 en el volumen): entero 1..30 o vacío. */
const roundsOf = (s: string) => { const n = toInt(s); return n === null || n < 1 ? null : Math.min(n, 30); };

let seq = 0;
function initBlocks(wod: WodView): Block[] {
  const blocks = new Map<number, Block>();
  for (const e of wod.exercises) {
    const b = blocks.get(e.blockIdx) ?? { idx: e.blockIdx, type: e.blockType, format: e.blockFormat, items: [] };
    blocks.set(e.blockIdx, b);
    const mine = wod.sets.filter(s => s.exerciseId === e.id);
    const repDefault = e.reps && /^\d+$/.test(e.reps.trim()) ? e.reps.trim() : '';
    const count = Math.max(e.sets ?? 1, ...mine.map(s => s.setIdx + 1));
    const rows = Array.from({ length: count }, (_, i) => {
      const s = mine.find(m => m.setIdx === i);
      return s ? { kg: fmt(s.kg), reps: s.reps === null ? '' : String(s.reps) } : { kg: '', reps: repDefault };
    });
    b.items.push({ key: ++seq, name: e.name, pattern: e.pattern, groups: [...e.groups], sets: e.sets, rounds: e.sets === null ? '' : String(e.sets), reps: e.reps ?? '', load: e.load, rows, kg: fmt(mine.find(m => m.setIdx === 0)?.kg ?? null) });
  }
  return [...blocks.values()].sort((a, b) => a.idx - b.idx);
}

export function WodReview({ wod, onConfirm, onDiscard, onCancel }: { wod: WodView; onConfirm(i: ConfirmInput): Promise<void>; onDiscard(): Promise<void>; onCancel(): void }) {
  const [day, setDay] = useState(wod.day);
  const [blocks, setBlocks] = useState<Block[]>(() => initBlocks(wod));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const edit = (bi: number, key: number, f: (d: Draft) => Draft) =>
    setBlocks(bs => bs.map((b, i) => (i !== bi ? b : { ...b, items: b.items.map(d => (d.key === key ? f(d) : d)) })));
  const setRow = (bi: number, key: number, ri: number, patch: Partial<Row>) =>
    edit(bi, key, d => ({ ...d, rows: d.rows.map((r, i) => (i === ri ? { ...r, ...patch } : r)) }));

  async function confirm() {
    const all = blocks.flatMap(b => b.items);
    if (!day) { setError('Pon la fecha del WOD.'); return; }
    if (all.some(d => !d.name.trim())) { setError('Pon nombre a todos los ejercicios.'); return; }
    const exercises: ConfirmInput['exercises'] = [];
    const sets: ConfirmInput['sets'] = [];
    for (const b of blocks) b.items.forEach((d, ord) => {
      const ex = exercises.length;
      exercises.push({
        blockIdx: b.idx, blockType: b.type, blockFormat: b.format, ord, name: d.name.trim(), pattern: d.pattern, groups: d.groups,
        sets: perSet(b.type) ? d.rows.length : b.type === 'metcon' ? roundsOf(d.rounds) : d.sets, reps: d.reps.trim() || null, load: d.load,
      });
      if (perSet(b.type)) d.rows.forEach((r, setIdx) => {
        const kg = toNum(r.kg), reps = toInt(r.reps);
        if (kg !== null || reps !== null) sets.push({ ex, setIdx, kg, reps });
      });
      else if (b.type === 'metcon') { const kg = toNum(d.kg); if (kg !== null) sets.push({ ex, setIdx: 0, kg, reps: null }); }
    });
    setError(null); setBusy(true);
    try { await onConfirm({ wodId: wod.id, day, exercises, sets }); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { setBusy(false); }
  }

  async function discard() {
    if (!window.confirm('¿Borrar este WOD? No se puede deshacer.')) return;
    setBusy(true);
    try { await onDiscard(); } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo borrar.'); } finally { setBusy(false); }
  }

  return (
    <div className="wr">
      <label className="wr-date">Fecha <input type="date" aria-label="Fecha" value={day} onChange={e => setDay(e.target.value)} /></label>
      {blocks.map((b, bi) => (
        <section key={b.idx} className="card wr-block" aria-label={`${BLOCK_LABEL[b.type]} · ${b.format}`}>
          <div className="t">{BLOCK_LABEL[b.type]}{b.format ? ` · ${b.format}` : ''}</div>
          {b.items.map(d => {
            const label = d.name.trim() || 'Ejercicio sin nombre';
            const missing = GROUPS.filter(g => !d.groups.includes(g));
            return (
              <fieldset key={d.key} className="wr-ex" aria-label={label}>
                <div className="wr-row">
                  <input className="wr-name" aria-label="Nombre" value={d.name} onChange={e => edit(bi, d.key, x => ({ ...x, name: e.target.value }))} placeholder="Ejercicio" />
                  <button type="button" className="wr-x" aria-label="Quitar ejercicio" onClick={() => setBlocks(bs => bs.map((x, i) => (i !== bi ? x : { ...x, items: x.items.filter(y => y.key !== d.key) })))}>×</button>
                </div>
                <div className="wr-row wr-meta">
                  <input aria-label="Reps (pauta)" value={d.reps} onChange={e => edit(bi, d.key, x => ({ ...x, reps: e.target.value }))} placeholder="Reps" />
                  <select aria-label="Patrón" value={d.pattern} onChange={e => edit(bi, d.key, x => ({ ...x, pattern: e.target.value as Pattern }))}>
                    {PATTERNS.map(p => <option key={p} value={p}>{PATTERN_LABEL[p]}</option>)}
                  </select>
                  {d.load && <span className="muted">{d.load}</span>}
                </div>
                <div className="wr-chips">
                  {d.groups.map(g => (
                    <button type="button" key={g} className="chip g" aria-label={`Quitar ${GROUP_LABEL[g]}`} onClick={() => edit(bi, d.key, x => ({ ...x, groups: x.groups.filter(y => y !== g) }))}>{GROUP_LABEL[g]} ×</button>
                  ))}
                  {missing.length > 0 && (
                    <select aria-label="Añadir grupo" className="wr-add" value="" onChange={e => { const g = e.target.value as Group; if (g) edit(bi, d.key, x => ({ ...x, groups: [...x.groups, g] })); }}>
                      <option value="">+ grupo</option>
                      {missing.map(g => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
                    </select>
                  )}
                </div>
                {perSet(b.type) && (
                  <div className="wr-sets">
                    <div className="wr-set wr-head" aria-hidden="true"><span /><span>kg</span><span>reps</span></div>
                    {d.rows.map((r, ri) => (
                      <div key={ri} className="wr-set">
                        <span className="muted">{ri + 1}</span>
                        <input inputMode="decimal" aria-label={`${label} serie ${ri + 1} kg`} value={r.kg} onChange={e => setRow(bi, d.key, ri, { kg: e.target.value })} placeholder="kg" />
                        <input inputMode="numeric" aria-label={`${label} serie ${ri + 1} reps`} value={r.reps} onChange={e => setRow(bi, d.key, ri, { reps: e.target.value })} placeholder="reps" />
                      </div>
                    ))}
                    <div className="wr-row">
                      <button type="button" className="btn ghost sm" onClick={() => edit(bi, d.key, x => ({ ...x, rows: [...x.rows, { kg: x.rows.at(-1)?.kg ?? '', reps: x.rows.at(-1)?.reps ?? '' }] }))}>Añadir serie</button>
                      <button type="button" className="btn ghost sm" disabled={d.rows.length <= 1} onClick={() => edit(bi, d.key, x => ({ ...x, rows: x.rows.slice(0, -1) }))}>Quitar serie</button>
                    </div>
                  </div>
                )}
                {b.type === 'metcon' && (
                  <div className="wr-metcon">
                    <label>Rondas <input inputMode="numeric" aria-label={`${label} rondas`} value={d.rounds} onChange={e => edit(bi, d.key, x => ({ ...x, rounds: e.target.value }))} placeholder="1" /></label>
                    <label>Peso <input inputMode="decimal" aria-label={`${label} kg`} value={d.kg} onChange={e => edit(bi, d.key, x => ({ ...x, kg: e.target.value }))} placeholder="kg" /></label>
                  </div>
                )}
              </fieldset>
            );
          })}
          <button type="button" className="btn ghost sm" onClick={() => setBlocks(bs => bs.map((x, i) => (i !== bi ? x : { ...x, items: [...x.items, { key: ++seq, name: '', pattern: 'otro', groups: [], sets: null, rounds: '', reps: '', load: null, rows: [{ kg: '', reps: '' }], kg: '' }] })))}>Añadir ejercicio</button>
        </section>
      ))}
      {error && <p role="alert" className="wr-err">{error}</p>}
      <div className="wr-actions">
        <button type="button" className="btn" disabled={busy} onClick={confirm}>Confirmar</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={discard}>Descartar</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  );
}
