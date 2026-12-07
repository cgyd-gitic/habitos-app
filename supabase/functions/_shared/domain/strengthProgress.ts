// Doble progresión: la última vez que se hizo un ejercicio decide el peso de hoy.
import { STEP_KG, type CatalogExercise } from './strengthCatalog.ts';

export interface LoggedSet { exercise: string; setIdx: number; kg: number | null; reps: number | null }
export interface PastSession { day: string; sets: LoggedSet[] }
export interface LoadSuggestion { kg: number | null; lastre: boolean; motivo: string }

export const RIR_HINT = 'Elige un peso que te deje 2 repeticiones en reserva';
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

/** «jue 3 dic» sin depender de la zona horaria. */
export function shortDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  return `${DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MESES[m - 1]}`;
}
export const kgText = (n: number) => `${n.toLocaleString('es-ES')} kg`;

function referenceKg(sets: LoggedSet[]): number | null {
  const counts = new Map<number, number>();
  for (const s of sets) if (s.kg !== null && s.kg !== undefined) counts.set(s.kg, (counts.get(s.kg) ?? 0) + 1);
  let best: number | null = null, n = 0;
  for (const [kg, c] of counts) if (c > n || (c === n && best !== null && kg > best)) { best = kg; n = c; }
  return best;
}

export function suggestLoad(ex: CatalogExercise, reps: [number, number], history: PastSession[], noSubir: boolean): LoadSuggestion {
  const [min, max] = reps;
  const last = history.find(h => h.sets.some(s => s.exercise === ex.id));
  const none: LoadSuggestion = { kg: null, lastre: false, motivo: RIR_HINT };
  if (!last) return none;
  const mine = last.sets.filter(s => s.exercise === ex.id);
  const when = shortDay(last.day);

  // Una serie marcada sin repeticiones no dice nada del rendimiento: no cuenta como 0.
  const withReps = (xs: LoggedSet[]) => xs.filter(s => s.reps !== null && s.reps !== undefined);
  if (ex.carga === 'corporal') {
    if (!withReps(mine).length) return { kg: null, lastre: false, motivo: `Apunta las repeticiones de cada serie para saber cuándo subir.` };
    const all = withReps(mine).every(s => (s.reps ?? 0) >= max);
    return all
      ? { kg: null, lastre: !noSubir, motivo: noSubir ? `Mantén las repeticiones: hoy no se sube.` : `Completaste ${mine.length} × ${max} el ${when}: añade lastre.` }
      : { kg: null, lastre: false, motivo: `Suma repeticiones hasta ${max} en todas las series (el ${when} hiciste ${withReps(mine).map(s => s.reps).join(', ')}).` };
  }

  const ref = referenceKg(mine);
  if (ref === null) return none;
  const atRef = withReps(mine.filter(s => s.kg === ref));
  const step = STEP_KG[ex.carga];
  if (!atRef.length) return { kg: ref, lastre: false, motivo: `Repites ${kgText(ref)}: apunta las repeticiones para poder subir.` };
  if (atRef.every(s => (s.reps ?? 0) >= max)) {
    if (noSubir) return { kg: ref, lastre: false, motivo: `Mantienes ${kgText(ref)}: hoy no se sube peso.` };
    const kg = ref + step;
    return { kg, lastre: false, motivo: `Subes a ${kgText(kg)}: completaste ${atRef.length} × ${max} con ${kgText(ref)} el ${when}.` };
  }
  if (atRef.filter(s => (s.reps ?? 0) < min).length > atRef.length / 2) {
    const kg = Math.max(0, ref - step);
    return { kg, lastre: false, motivo: `Bajas a ${kgText(kg)}: el ${when} la mayoría de series con ${kgText(ref)} no llegaron a ${min}.` };
  }
  return { kg: ref, lastre: false, motivo: `Repites ${kgText(ref)} y buscas sumar repeticiones hasta ${max}.` };
}
