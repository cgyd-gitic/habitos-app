// Plan de ejemplo para las pruebas de la sesión de fuerza (jueves 10 dic, glúteo retrasado, hip thrust 80×8 la semana pasada).
import { buildSession, type PastStrength } from '@domain/strengthPlan.ts';
import type { VolumeExercise } from '@domain/volume.ts';

const v = (groups: VolumeExercise['groups'], sets: number): VolumeExercise => ({ day: '2026-12-08', blockType: 'fuerza', pattern: 'otro', groups, sets });
const prev = buildSession({ day: '2026-12-03', weekVolume: [v(['cuadriceps'], 6), v(['gluteo'], 12), v(['hombro'], 12)], last48: [], history: [], sleepMin: null, longDay: null });
export const HISTORY: PastStrength[] = [{ day: '2026-12-03', plan: prev, sets: [0, 1, 2, 3].map(i => ({ exercise: 'hip_thrust', setIdx: i, kg: 80, reps: 8 })) }];
export const PLAN = buildSession({ day: '2026-12-10', weekVolume: [v(['cuadriceps'], 12), v(['gluteo'], 11), v(['hombro'], 12)], last48: [], history: HISTORY, sleepMin: null, longDay: null });
