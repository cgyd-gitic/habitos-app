import { useState } from 'react';
import { ZONES, outOfRange, parseCm, previousValues, suspicious, type ArmMode, type Measurement, type ZoneKey } from '@domain/bodyMeasure.ts';
import { Sheet } from './Sheet';
import { fmt1 } from './format';

type Texts = Record<ZoneKey, string>;
const EMPTY = Object.fromEntries(ZONES.map(z => [z.key, ''])) as Texts;
const textsFor = (m?: Measurement): Texts =>
  m ? Object.fromEntries(ZONES.map(z => [z.key, typeof m[z.col] === 'number' ? fmt1(m[z.col] as number) : ''])) as Texts : { ...EMPTY };
const ARM_LABEL: Record<ArmMode, string> = { contraido: 'contraído', relajado: 'relajado' };

export function MeasureSheet({ today, history, armMode: savedArm, onSave, onSaveArmMode, onClose, onSaved }: {
  today: string; history: Measurement[]; armMode: ArmMode | null;
  onSave: (m: Measurement) => Promise<void>; onSaveArmMode: (m: ArmMode) => Promise<void>;
  onClose: () => void; onSaved: () => void;
}) {
  const [day, setDay] = useState(today);
  const [texts, setTexts] = useState<Texts>(() => textsFor(history.find(m => m.day === today)));
  const [arm, setArm] = useState<ArmMode | null>(savedArm);
  const [err, setErr] = useState('');
  const [warn, setWarn] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const changeDay = (d: string) => {
    setDay(d); setWarn(null); setErr('');
    const m = history.find(x => x.day === d);
    if (m) setTexts(textsFor(m));
  };
  const setText = (k: ZoneKey, v: string) => { setTexts(t => ({ ...t, [k]: v })); setWarn(null); };

  const save = async (confirmed: boolean) => {
    setErr('');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { setErr('Elige una fecha.'); return; }
    if (day > today) { setErr('La fecha no puede ser futura.'); return; }
    const values: Partial<Record<ZoneKey, number>> = {};
    for (const z of ZONES) {
      const v = parseCm(texts[z.key]);
      if (v === 'invalid') { setErr(`${z.label}: no es un número.`); return; }
      if (v === null) continue;
      if (outOfRange(z.key, v)) { setErr(`${z.label}: entre ${z.min} y ${z.max} cm.`); return; }
      values[z.key] = v;
    }
    if (!Object.keys(values).length) { setErr('Apunta al menos una medida.'); return; }
    if (values.arm !== undefined && !arm) { setErr('Elige si mides el brazo contraído o relajado.'); return; }
    if (!confirmed) {
      const sus = suspicious(values, previousValues(history, day, arm));
      if (sus.length) {
        setWarn(sus.map(s => `¿Seguro? ${ZONES.find(z => z.key === s.key)!.label} pasa de ${fmt1(s.from)} a ${fmt1(s.to)} cm.`));
        return;
      }
    }
    const m: Measurement = { day, arm_mode: arm };
    ZONES.forEach(z => { m[z.col] = values[z.key] ?? null; });
    setBusy(true);
    try {
      if (arm && arm !== savedArm) await onSaveArmMode(arm);
      await onSave(m);
      onSaved();
    } catch (e) {
      setErr(`No se guardó: ${(e as Error).message}`);
    } finally { setBusy(false); }
  };

  return (
    <Sheet title="Nuevas medidas" eyebrow="Con la cinta, siempre igual" onClose={onClose}>
      <div className="cz-form">
        <div className="cz-row">
          <span>Fecha</span>
          <input type="date" aria-label="Fecha" value={day} max={today} onChange={e => changeDay(e.target.value)} />
        </div>
        {!savedArm && (
          <div className="cz-row" role="radiogroup" aria-label="Cómo mides el brazo">
            <span>Brazo</span>
            <span className="cz-seg">
              {(['contraido', 'relajado'] as ArmMode[]).map(a => (
                <button key={a} type="button" role="radio" aria-checked={arm === a} className={`chip ${arm === a ? '' : 'g'}`} onClick={() => setArm(a)}>
                  {a === 'contraido' ? 'Contraído' : 'Relajado'}
                </button>
              ))}
            </span>
          </div>
        )}
        {ZONES.map(z => (
          <div key={z.key} className="cz-zone">
            <div className="cz-row">
              <span>{z.key === 'arm' && savedArm ? `Brazo (${ARM_LABEL[savedArm]})` : z.label}</span>
              <span className="cz-cm">
                <input inputMode="decimal" aria-label={z.label} value={texts[z.key]} onChange={e => setText(z.key, e.target.value)} placeholder="—" />
                <small>cm</small>
              </span>
            </div>
            <p className="muted cz-guide">{z.guide}</p>
          </div>
        ))}
      </div>
      {err && <p className="cz-err" role="alert">{err}</p>}
      {warn ? (
        <div className="cz-warn" role="alert">
          {warn.map(w => <p key={w}>{w}</p>)}
          <div className="actions">
            <button type="button" className="btn ghost" onClick={() => setWarn(null)}>Revisar</button>
            <button type="button" className="btn" disabled={busy} onClick={() => save(true)}>Guardar igualmente</button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn" disabled={busy} onClick={() => save(false)}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      )}
    </Sheet>
  );
}
