// Registro en curso de la sesión de fuerza: se guarda en el dispositivo a cada cambio.
import type { SessionPlan } from '@domain/strengthPlan.ts';
import type { LoggedSet } from '@domain/strengthProgress.ts';

export interface DraftSet extends LoggedSet { done: boolean }
export interface StrengthDraft { sessionId: string; plan: SessionPlan; sets: DraftSet[] }

const KEY = 'habitos.fuerza.borrador';

export function saveDraft(d: StrengthDraft): void {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* sin espacio o modo privado: seguimos en memoria */ }
}

export function loadDraft(sessionId: string): StrengthDraft | null {
  let d: StrengthDraft | null = null;
  try { d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as StrengthDraft | null; } catch { d = null; }
  if (!d || d.sessionId !== sessionId) { if (d) clearDraft(); return null; }
  return d;
}

export function clearDraft(): void {
  try { localStorage.removeItem(KEY); } catch { /* nada */ }
}

/** Borrador nuevo desde el plan (series objetivo con el kg sugerido) o, al editar, desde las series guardadas. */
export function draftFromPlan(sessionId: string, plan: SessionPlan, saved?: LoggedSet[]): StrengthDraft {
  const sets: DraftSet[] = saved
    ? saved.map(s => ({ ...s, done: true }))
    : plan.ejercicios.flatMap(e => Array.from({ length: e.series }, (_, i) => ({ exercise: e.id, setIdx: i, kg: e.kg, reps: null, done: false })));
  return { sessionId, plan, sets };
}
