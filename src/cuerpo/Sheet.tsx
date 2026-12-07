import type { ReactNode } from 'react';
import '../semana/semana.css';

/** Hoja inferior con las mismas clases que las de Semana. */
export function Sheet({ title, eyebrow, children, onClose }: { title: string; eyebrow?: string; children: ReactNode; onClose: () => void }) {
  return (
    <>
      <div className="sheet-dim" onClick={onClose} />
      <div className="sheet cz-sheet" role="dialog" aria-label={title}>
        <div className="grab" />
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2 className="title" style={{ fontSize: 22 }}>{title}</h2>
        {children}
      </div>
    </>
  );
}
