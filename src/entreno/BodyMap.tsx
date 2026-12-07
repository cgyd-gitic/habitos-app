import { useState } from 'react';
import { GROUPS, type Group } from '@domain/wodParse.ts';
import { BACK, FRONT, VIEWBOX, type BodyView } from './bodyShapes';
import './entreno.css';

export const GROUP_LABEL: Record<Group, string> = {
  cuadriceps: 'Cuádriceps', gluteo: 'Glúteo', isquios: 'Isquios', gemelo: 'Gemelo', pecho: 'Pecho',
  espalda: 'Espalda', hombro: 'Hombro', biceps: 'Bíceps', triceps: 'Tríceps', core: 'Core',
};

const nf = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
export const fmtSets = (n: number) => nf.format(n);

/** Nivel de color: 0 nada; luego <3, <6, <10, <15 y 15 o más series efectivas. */
export function level(sets: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (sets <= 0) return 0;
  if (sets < 3) return 1;
  if (sets < 6) return 2;
  if (sets < 10) return 3;
  if (sets < 15) return 4;
  return 5;
}

function Figure({ view, title, detail, onPick }: { view: BodyView; title: string; detail: Record<Group, number>; onPick: (g: Group) => void }) {
  return (
    <figure className="bm-fig">
      <svg viewBox={VIEWBOX} role="group" aria-label={title}>
        <path d={view.outline} className="bm-outline" />
        {view.regions.map((r, i) => {
          const v = detail[r.group] ?? 0;
          return (
            <path
              key={i} d={r.d} data-group={r.group} data-level={level(v)} className={`bm-r lv${level(v)}`}
              tabIndex={0} role="button" aria-label={`${GROUP_LABEL[r.group]}: ${fmtSets(v)} series`}
              onClick={() => onPick(r.group)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(r.group); } }}
            />
          );
        })}
        {view.lines.map((d, i) => <path key={`l${i}`} d={d} className="bm-line" aria-hidden="true" />)}
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

export function BodyMap({ detail }: { detail: Record<Group, number> }) {
  const [picked, setPicked] = useState<Group | null>(null);
  return (
    <div className="bm">
      <div className="bm-figs">
        <Figure view={FRONT} title="Delante" detail={detail} onPick={setPicked} />
        <Figure view={BACK} title="Detrás" detail={detail} onPick={setPicked} />
      </div>
      <p className="bm-status" role="status">
        {picked ? `${GROUP_LABEL[picked]} · ${fmtSets(detail[picked] ?? 0)} series` : 'Toca un músculo para ver sus series.'}
      </p>
      <div className="bm-legend" aria-hidden="true">
        <span>Menos</span>
        {[1, 2, 3, 4, 5].map(l => <i key={l} className={`lv${l}`} />)}
        <span>Más series</span>
      </div>
      <details className="bm-table">
        <summary>Ver como tabla</summary>
        <table>
          <thead><tr><th scope="col">Grupo</th><th scope="col">Series efectivas</th></tr></thead>
          <tbody>
            {GROUPS.map(g => <tr key={g}><th scope="row">{GROUP_LABEL[g]}</th><td>{fmtSets(detail[g] ?? 0)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </div>
  );
}
