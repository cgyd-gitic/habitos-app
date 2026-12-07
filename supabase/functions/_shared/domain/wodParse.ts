// Lee la respuesta de «Preguntar a Claude» (formato fijado en WOD_PROMPT) y la normaliza.

export const BLOCK_TYPES = ['fuerza', 'metcon', 'gimnasticos', 'accesorio', 'otro'] as const;
export const PATTERNS = ['sentadilla', 'bisagra', 'empuje', 'tiron', 'olimpico', 'core', 'cardio', 'otro'] as const;
export const GROUPS = ['cuadriceps', 'gluteo', 'isquios', 'gemelo', 'pecho', 'espalda', 'hombro', 'biceps', 'triceps', 'core'] as const;
export type BlockType = typeof BLOCK_TYPES[number];
export type Pattern = typeof PATTERNS[number];
export type Group = typeof GROUPS[number];

export interface WodExercise { name: string; pattern: Pattern; groups: Group[]; sets: number | null; reps: string | null; load: string | null }
export interface WodBlock { type: BlockType; format: string; exercises: WodExercise[] }
export interface ParsedWod { date: string | null; blocks: WodBlock[] }

/** Primer objeto JSON del texto, ignorando vallas de código y texto alrededor. */
export function extractJson(text: string): unknown | null {
  const t = text.replace(/```[a-zA-Z]*\s*/g, '').replace(/```/g, '');
  const start = t.indexOf('{');
  if (start < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try { return JSON.parse(t.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

const oneOf = <T extends string>(list: readonly T[], v: unknown, dflt: T): T => (list as readonly unknown[]).includes(v) ? v as T : dflt;
const str = (v: unknown): string | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s : null;
};
function sets(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v) ? Number(v) : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(30, Math.max(1, Math.round(n)));
}
// Ida y vuelta: Date.parse acepta '2026-02-30' (lo convierte en 2 de marzo); Postgres no.
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

export function parseWodText(text: string): ParsedWod | null {
  const j = extractJson(text) as { fecha?: unknown; bloques?: unknown } | null;
  if (!j || typeof j !== 'object' || !Array.isArray(j.bloques)) return null;
  const blocks: WodBlock[] = [];
  for (const b of j.bloques as Record<string, unknown>[]) {
    if (!b || typeof b !== 'object' || !Array.isArray(b.ejercicios)) continue;
    const exercises: WodExercise[] = [];
    for (const e of b.ejercicios as Record<string, unknown>[]) {
      const name = e && typeof e === 'object' ? str(e.nombre) : null;
      if (!name) continue;
      const groups = Array.isArray(e.grupos) ? [...new Set(e.grupos.filter((g): g is Group => (GROUPS as readonly unknown[]).includes(g)))] : [];
      exercises.push({ name, pattern: oneOf(PATTERNS, e.patron, 'otro'), groups, sets: sets(e.series), reps: str(e.reps), load: str(e.carga) });
    }
    if (exercises.length) blocks.push({ type: oneOf(BLOCK_TYPES, b.tipo, 'otro'), format: str(b.formato) ?? '', exercises });
  }
  return blocks.length ? { date: isDate(j.fecha) ? j.fecha : null, blocks } : null;
}
