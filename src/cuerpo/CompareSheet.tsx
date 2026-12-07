import { useState } from 'react';
import type { PhotoSession, View } from './photoStore';
import { Sheet } from './Sheet';
import { Photo } from './Photo';
import { VIEW_LABEL, shortDate } from './format';

const VIEWS: View[] = ['front', 'side', 'back'];

export function CompareSheet({ sessions, onDelete, onClose }: { sessions: PhotoSession[]; onDelete: (day: string) => void; onClose: () => void }) {
  const [view, setView] = useState<View>('front');
  const [a, setA] = useState(sessions[0].day);
  const [b, setB] = useState(sessions[sessions.length - 1].day);
  const pick = (day: string) => sessions.find(s => s.day === day) ?? sessions[0];
  const cols = [{ s: pick(a), set: setA, label: 'Antes' }, { s: pick(b), set: setB, label: 'Después' }];

  return (
    <Sheet title="Comparar fotos" onClose={onClose}>
      <div className="cz-seg" role="group" aria-label="Vista">
        {VIEWS.map(v => (
          <button key={v} type="button" aria-pressed={view === v} className={`chip ${view === v ? '' : 'g'}`} onClick={() => setView(v)}>{VIEW_LABEL[v]}</button>
        ))}
      </div>
      <div className="cz-compare">
        {cols.map(({ s, set, label }) => {
          const blob = s[view];
          return (
            <div key={label} className="cz-col">
              <select aria-label={label} value={s.day} onChange={e => set(e.target.value)}>
                {sessions.map(x => <option key={x.day} value={x.day}>{shortDate(x.day)}</option>)}
              </select>
              {blob ? <Photo blob={blob} alt={`${VIEW_LABEL[view]} · ${shortDate(s.day)}`} /> : <div className="cz-nophoto muted">Sin foto</div>}
              <button type="button" className="btn ghost cz-del" onClick={() => {
                if (window.confirm('Se borrarán del iPhone y no se pueden recuperar.')) onDelete(s.day);
              }}>Borrar fotos del {shortDate(s.day)}</button>
            </div>
          );
        })}
      </div>
      <div className="actions"><button type="button" className="btn" onClick={onClose}>Cerrar</button></div>
    </Sheet>
  );
}
