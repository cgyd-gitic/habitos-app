import type { ReactNode } from 'react';

export function TagChip({ label, tone, optional, muted, onInfo, children }: {
  label: string; tone?: '' | 'g' | 'k' | 'f'; optional?: boolean; muted?: boolean; onInfo?: () => void; children?: ReactNode;
}) {
  return (
    <span className={`chip ${tone ?? ''} ${optional ? 'opt' : ''} ${muted ? 'muted-chip' : ''}`}>
      {label}
      {children}
      {onInfo && (
        <button type="button" className="i" aria-label={`Detalles de ${label}`} onClick={e => { e.stopPropagation(); onInfo(); }}>
          <span>i</span>
        </button>
      )}
    </span>
  );
}
