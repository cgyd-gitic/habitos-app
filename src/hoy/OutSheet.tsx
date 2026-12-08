import { useState } from 'react';
import { OUT_SIZES, OUT_TYPES, quickEstimate, type MealEstimate, type MealOut, type OutSize, type OutSource, type OutType } from '@domain/mealOut.ts';
import type { Slot } from '@domain/menuPlan.ts';
import { Sheet } from '../cuerpo/Sheet';
import { SLOT_LABEL } from '../comida/format';

export type EstimateInput = { text: string } | { image: File };
type Mode = 'rapida' | 'foto' | 'texto';
const MODES: { id: Mode; label: string }[] = [{ id: 'rapida', label: 'Rápida' }, { id: 'foto', label: 'Foto' }, { id: 'texto', label: 'Describir' }];

/** Hoja «Comí fuera»: estimación rápida, por foto o por descripción; los números se pueden corregir antes de guardar. */
export function OutSheet({ day, slot, onSave, onClose, estimate }: {
  day: string; slot: Slot | null; onSave: (o: MealOut) => Promise<void>; onClose: () => void; estimate?: (i: EstimateInput) => Promise<MealEstimate>;
}) {
  const [mode, setMode] = useState<Mode>('rapida');
  const [type, setType] = useState<OutType | null>(null);
  const [size, setSize] = useState<OutSize>('normal');
  const [text, setText] = useState('');
  const [est, setEst] = useState<MealEstimate | null>(null);
  const [kcal, setKcal] = useState('');
  const [prot, setProt] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const ask = async (i: EstimateInput) => {
    if (!estimate) return;
    setBusy(true); setErr(''); setEst(null);
    try { const e = await estimate(i); setEst(e); setKcal(String(e.kcal)); setProt(String(e.proteinG)); }
    catch (e) { setErr(`No se pudo estimar: ${(e as Error).message}`); }
    finally { setBusy(false); }
  };
  const quick = type ? quickEstimate(type, size) : null;
  const ready = mode === 'rapida' ? !!quick : !!est && kcal !== '' && prot !== '';
  const save = async () => {
    const source: OutSource = mode;
    const o: MealOut = mode === 'rapida'
      ? { day, slot, label: quick!.label, kcal: quick!.kcal, proteinG: quick!.proteinG, source }
      : { day, slot, label: est!.plato, kcal: Math.max(0, Math.round(Number(kcal))), proteinG: Math.max(0, Math.round(Number(prot))), source };
    setBusy(true); setErr('');
    try { await onSave(o); onClose(); }
    catch (e) { setErr(`No se guardó: ${(e as Error).message}`); setBusy(false); }
  };

  return (
    <Sheet title={slot ? `Comí fuera · ${SLOT_LABEL[slot]}` : 'Comida fuera'} onClose={onClose}>
      <div className="out-seg out-modes" role="tablist">
        {MODES.filter(m => m.id === 'rapida' || estimate).map(m => (
          <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} onClick={() => { setMode(m.id); setEst(null); setErr(''); }}>{m.label}</button>
        ))}
      </div>
      {mode === 'rapida' && <>
        <div className="out-opts" role="radiogroup" aria-label="Tipo de plato">
          {OUT_TYPES.map(t => <button key={t.id} type="button" role="radio" aria-checked={type === t.id} onClick={() => setType(t.id)}>{t.label}</button>)}
        </div>
        <div className="out-seg" role="radiogroup" aria-label="Tamaño">
          {OUT_SIZES.map(s => <button key={s.id} type="button" role="radio" aria-checked={size === s.id} onClick={() => setSize(s.id)}>{s.label}</button>)}
        </div>
        {quick && <p className="muted out-est">~{quick.kcal} kcal · {quick.proteinG} g proteína</p>}
      </>}
      {mode === 'foto' && (
        <label className="btn ghost out-photo">
          {busy ? 'Estimando…' : 'Hacer o elegir foto'}
          <input type="file" accept="image/*" capture="environment" aria-label="Hacer o elegir foto del plato" hidden
            onChange={e => { const f = e.target.files?.[0]; if (f) void ask({ image: f }); e.target.value = ''; }} />
        </label>
      )}
      {mode === 'texto' && <>
        <textarea className="out-text" aria-label="Qué comiste" rows={3} maxLength={500} placeholder="Menú del día: lentejas, pollo con patatas, pan y flan" value={text} onChange={e => setText(e.target.value)} />
        <button type="button" className="btn ghost" disabled={busy || !text.trim()} onClick={() => void ask({ text: text.trim() })}>{busy ? 'Estimando…' : 'Estimar'}</button>
      </>}
      {est && mode !== 'rapida' && (
        <div className="out-result">
          <p><b>{est.plato}</b> · confianza {est.confianza}</p>
          <label>kcal <input type="number" inputMode="numeric" min={0} aria-label="kcal" value={kcal} onChange={e => setKcal(e.target.value)} /></label>
          <label>proteína (g) <input type="number" inputMode="numeric" min={0} aria-label="Proteína en gramos" value={prot} onChange={e => setProt(e.target.value)} /></label>
        </div>
      )}
      {mode === 'foto' && <p className="muted out-note">La foto solo se usa para estimar: no se guarda.</p>}
      {err && <p className="cm-err" role="alert">{err}</p>}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
        <button type="button" className="btn" disabled={!ready || busy} onClick={() => void save()}>Guardar</button>
      </div>
    </Sheet>
  );
}
