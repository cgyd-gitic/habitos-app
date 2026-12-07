// Series efectivas por grupo muscular a partir de los ejercicios de WODs confirmados.
import { GROUPS, type BlockType, type Group, type Pattern } from './wodParse.ts';

export interface VolumeExercise { day: string; blockType: BlockType; pattern: Pattern; groups: Group[]; sets: number | null }
export type Priority = 'pierna' | 'gluteo' | 'hombro_brazo';
export const PRIORITY_GROUPS: Record<Priority, Group[]> = {
  pierna: ['cuadriceps', 'isquios', 'gemelo'],
  gluteo: ['gluteo'],
  hombro_brazo: ['hombro', 'biceps', 'triceps'],
};
export const TARGET = { min: 10, max: 20 };

const BLOCK_FACTOR: Record<BlockType, number> = { fuerza: 1, accesorio: 1, metcon: 0.5, otro: 0, gimnasticos: 0 };
const PATTERN_FACTOR = (p: Pattern) => (p === 'olimpico' ? 0.5 : 1);

export const effectiveSets = (e: VolumeExercise) => (e.sets ?? 1) * BLOCK_FACTOR[e.blockType] * PATTERN_FACTOR(e.pattern);

export function byDetail(ex: VolumeExercise[]): Record<Group, number> {
  const out = Object.fromEntries(GROUPS.map(g => [g, 0])) as Record<Group, number>;
  for (const e of ex) { const s = effectiveSets(e); for (const g of new Set(e.groups)) out[g] += s; }
  return out;
}

export function byPriority(ex: VolumeExercise[]): Record<Priority, number> {
  const out: Record<Priority, number> = { pierna: 0, gluteo: 0, hombro_brazo: 0 };
  for (const e of ex) {
    const s = effectiveSets(e);
    for (const p of Object.keys(PRIORITY_GROUPS) as Priority[]) if (e.groups.some(g => PRIORITY_GROUPS[p].includes(g))) out[p] += s;
  }
  return out;
}

export const between = (ex: VolumeExercise[], from: string, to: string) => ex.filter(e => e.day >= from && e.day <= to);
