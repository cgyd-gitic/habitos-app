import { useEffect, useRef, useState } from 'react';
import { scheduleBeeps } from './restAlert';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const END_SHOWN_MS = 4000;

/**
 * Cuenta atrás del descanso. Mantiene la pantalla encendida, pita al final (programado al tocar ✓,
 * así suena en iPhone), vibra donde se puede y enseña «¡Siguiente serie!» unos segundos.
 */
export function RestTimer({ seconds, onDone }: { seconds: number; onDone(): void }) {
  const [left, setLeft] = useState(seconds);
  const [ended, setEnded] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const cancelBeeps = useRef<() => void>(() => {});

  useEffect(() => {
    cancelBeeps.current = scheduleBeeps(seconds);
    const end = Date.now() + seconds * 1000;
    let after: ReturnType<typeof setTimeout> | undefined;
    const id = setInterval(() => {
      const l = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        clearInterval(id);
        navigator.vibrate?.([200, 100, 200]);
        setEnded(true);
        after = setTimeout(() => done.current(), END_SHOWN_MS);
      }
    }, 1000);
    return () => { clearInterval(id); clearTimeout(after); cancelBeeps.current(); };
  }, [seconds]);

  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    let alive = true;
    const wl = (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
    wl?.request('screen').then(l => { if (alive) lock = l; else void l.release(); }).catch(() => {});
    return () => { alive = false; lock?.release().catch(() => {}); };
  }, []);

  if (ended) {
    return (
      <div className="fz-timer fz-timer-end" role="alert">
        <b>¡Siguiente serie!</b>
        <button type="button" className="btn ghost sm" onClick={() => done.current()}>Vale</button>
      </div>
    );
  }
  return (
    <div className="fz-timer" role="timer" aria-live="off" aria-label="Descanso">
      <span>Descanso</span>
      <b>{mmss(left)}</b>
      <button type="button" className="btn ghost sm" onClick={() => { cancelBeeps.current(); done.current(); }}>Saltar</button>
    </div>
  );
}
