import { useEffect, useRef, useState } from 'react';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Cuenta atrás del descanso. Al llegar a 0 vibra (si el móvil lo permite) y avisa. */
export function RestTimer({ seconds, onDone }: { seconds: number; onDone(): void }) {
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    const id = setInterval(() => {
      const l = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) { clearInterval(id); navigator.vibrate?.(300); done.current(); }
    }, 1000);
    return () => clearInterval(id);
  }, [seconds]);
  return (
    <div className="fz-timer" role="timer" aria-live="off" aria-label="Descanso">
      <span>Descanso</span>
      <b>{mmss(left)}</b>
      <button type="button" className="btn ghost sm" onClick={onDone}>Saltar</button>
    </div>
  );
}
