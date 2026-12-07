/**
 * iOS ignora `user-scalable=no`, así que el pellizco se bloquea a mano:
 * `gesturestart` (Safari) y cualquier `touchmove` con dos o más dedos.
 * El doble toque se evita con `touch-action: manipulation` en theme.css.
 */
export function installNoZoom(doc: Document): () => void {
  const block = (e: Event) => e.preventDefault();
  const multi = (e: Event) => { if (((e as TouchEvent).touches?.length ?? 0) > 1) e.preventDefault(); };
  doc.addEventListener('gesturestart', block, { passive: false });
  doc.addEventListener('touchmove', multi, { passive: false });
  return () => {
    doc.removeEventListener('gesturestart', block);
    doc.removeEventListener('touchmove', multi);
  };
}
