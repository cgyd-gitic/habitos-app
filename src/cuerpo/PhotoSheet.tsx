import { useState } from 'react';
import type { PhotoStore, View } from './photoStore';
import { Sheet } from './Sheet';
import { Photo } from './Photo';
import { VIEW_LABEL } from './format';

const INPUT_LABEL: Record<View, string> = { front: 'Foto frontal', side: 'Foto lateral', back: 'Foto de espalda' };
const VIEWS: View[] = ['front', 'side', 'back'];

export function PhotoSheet({ today, photos, onClose, onSaved }: { today: string; photos: PhotoStore; onClose: () => void; onSaved: () => void }) {
  const [picked, setPicked] = useState<Partial<Record<View, File>>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const any = VIEWS.some(v => picked[v]);

  const save = async () => {
    setBusy(true); setErr('');
    try {
      const views: Partial<Record<View, Blob>> = {};
      for (const v of VIEWS) { const f = picked[v]; if (f) views[v] = await photos.resizeImage(f); }
      await photos.saveSession(today, views);
      onSaved();
    } catch (e) {
      setErr(`No se guardaron: ${(e as Error).message}`);
    } finally { setBusy(false); }
  };

  return (
    <Sheet title="Nuevas fotos" eyebrow="Misma luz, mismo sitio, misma postura" onClose={onClose}>
      <div className="cz-pick">
        {VIEWS.map(v => (
          <label key={v} className="cz-slot">
            {picked[v] ? <Photo blob={picked[v]!} alt={VIEW_LABEL[v]} /> : <span className="cz-slot-empty">{VIEW_LABEL[v]}</span>}
            <input type="file" accept="image/*" capture="environment" aria-label={INPUT_LABEL[v]}
              onChange={e => { const f = e.target.files?.[0]; if (f) setPicked(p => ({ ...p, [v]: f })); }} />
          </label>
        ))}
      </div>
      {err && <p className="cz-err" role="alert">{err}</p>}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
        <button type="button" className="btn" disabled={!any || busy} onClick={save}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Sheet>
  );
}
