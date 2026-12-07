import type { PhotoSession } from './photoStore';
import { Photo } from './Photo';
import { shortDate } from './format';

export function PhotosCard({ sessions, onNew, onCompare }: { sessions: PhotoSession[]; onNew: () => void; onCompare: () => void }) {
  const last = sessions[sessions.length - 1];
  return (
    <section className="card cz-card" aria-label="Fotos">
      <div className="t">{last ? `Fotos · ${shortDate(last.day)}` : 'Fotos · aún no hay'}</div>
      {last && (
        <div className="cz-thumbs">
          {last.front && <Photo blob={last.front} alt={`Frontal · ${shortDate(last.day)}`} />}
          {last.side && <Photo blob={last.side} alt={`Lateral · ${shortDate(last.day)}`} />}
          {last.back && <Photo blob={last.back} alt={`Espalda · ${shortDate(last.day)}`} />}
        </div>
      )}
      <div className="actions">
        <button type="button" className="btn" onClick={onNew}>Nuevas fotos</button>
        {sessions.length >= 2 && <button type="button" className="btn ghost" onClick={onCompare}>Comparar</button>}
      </div>
      <p className="muted cz-note">Las fotos se guardan solo en este iPhone. Si borras la app, se pierden.</p>
    </section>
  );
}
