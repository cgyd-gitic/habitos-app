import { TARGET, type Priority } from '@domain/volume.ts';
import { fmtSets } from './BodyMap';

export const PRIORITY_LABEL: Record<Priority, string> = { pierna: 'Pierna', gluteo: 'Glúteo', hombro_brazo: 'Hombro/brazo' };
const ORDER: Priority[] = ['pierna', 'gluteo', 'hombro_brazo'];
const MAX = 25;
const pct = (v: number) => `${(Math.min(v, MAX) / MAX) * 100}%`;

/** Barras horizontales 0–25 con la franja objetivo 10–20; el desglose por día va en el tooltip. */
export function VolumeBars({ values, breakdown }: { values: Record<Priority, number>; breakdown?: Record<Priority, string> }) {
  return (
    <ul className="vb" aria-label="Series efectivas esta semana">
      {ORDER.map(p => (
        <li key={p} className="vb-row" title={breakdown?.[p] || undefined}>
          <span className="vb-label">{PRIORITY_LABEL[p]}</span>
          <span className="vb-track">
            <span className="vb-band" aria-label={`objetivo ${TARGET.min}–${TARGET.max}`} style={{ left: pct(TARGET.min), width: `calc(${pct(TARGET.max)} - ${pct(TARGET.min)})` }} />
            <span className="vb-bar" style={{ width: pct(values[p]) }} />
          </span>
          <span className="vb-val">{fmtSets(values[p])}</span>
        </li>
      ))}
    </ul>
  );
}
