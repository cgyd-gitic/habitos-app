import { useCallback, useEffect, useState } from 'react';
import type { Measurement } from '@domain/bodyMeasure.ts';
import type { CuerpoDeps } from './deps';
import type { CuerpoData } from '../data/cuerpoRepo';
import type { PhotoSession, PhotoStore } from './photoStore';
import { WeightCard } from './WeightCard';
import { MeasuresCard } from './MeasuresCard';
import { MeasureSheet } from './MeasureSheet';
import { PhotosCard } from './PhotosCard';
import { PhotoSheet } from './PhotoSheet';
import { CompareSheet } from './CompareSheet';
import { MannequinCard } from './maniqui/MannequinCard';
import type { Fitter } from './maniqui/fitClient';
import { madridToday } from './format';
import './cuerpo.css';

type Open = null | 'measure' | 'photo' | 'compare';

export function CuerpoScreen({ deps, photos, today = madridToday(), fitter }: { deps: CuerpoDeps; photos: PhotoStore; today?: string; fitter?: Fitter }) {
  const [data, setData] = useState<CuerpoData | null>(null);
  const [error, setError] = useState('');
  const [sessions, setSessions] = useState<PhotoSession[]>([]);
  const [open, setOpen] = useState<Open>(null);

  const loadPhotos = useCallback(async () => {
    try { setSessions(await photos.listSessions()); } catch { setSessions([]); }
  }, [photos]);

  useEffect(() => {
    let alive = true;
    deps.load(today).then(d => { if (alive) setData(d); }, e => { if (alive) setError((e as Error).message); });
    void photos.requestPersist();
    void loadPhotos();
    return () => { alive = false; };
  }, [deps, photos, today, loadPhotos]);

  const saveMeasure = async (m: Measurement) => {
    await deps.saveMeasure(m);
    setData(d => d && { ...d, measures: [...d.measures.filter(x => x.day !== m.day), m].sort((a, b) => a.day.localeCompare(b.day)) });
  };
  const saveArmMode = async (mode: NonNullable<CuerpoData['armMode']>) => {
    await deps.saveArmMode(mode);
    setData(d => d && { ...d, armMode: mode });
  };
  const deletePhotos = async (day: string) => {
    await photos.deleteSession(day);
    const left = await photos.listSessions();
    setSessions(left);
    if (left.length < 2) setOpen(null);
  };

  if (error) return <main className="screen cz"><h1 className="title">Cuerpo</h1><p className="cz-err" role="alert">No se pudo cargar: {error}</p></main>;
  if (!data) return <main className="screen cz"><h1 className="title">Cuerpo</h1><p className="muted">Cargando…</p></main>;

  return (
    <main className="screen cz">
      <h1 className="title">Cuerpo</h1>
      <WeightCard health={data.health} today={today} />
      <MeasuresCard measures={data.measures} today={today} onNew={() => setOpen('measure')} />
      <MannequinCard measures={data.measures} health={data.health} profile={data.profile ?? null} today={today} fitter={fitter} />
      <PhotosCard sessions={sessions} onNew={() => setOpen('photo')} onCompare={() => setOpen('compare')} />
      {open === 'measure' && (
        <MeasureSheet today={today} history={data.measures} armMode={data.armMode}
          onSave={saveMeasure} onSaveArmMode={saveArmMode} onClose={() => setOpen(null)} onSaved={() => setOpen(null)} />
      )}
      {open === 'photo' && <PhotoSheet today={today} photos={photos} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void loadPhotos(); }} />}
      {open === 'compare' && sessions.length >= 2 && <CompareSheet sessions={sessions} onDelete={d => void deletePhotos(d)} onClose={() => setOpen(null)} />}
    </main>
  );
}
