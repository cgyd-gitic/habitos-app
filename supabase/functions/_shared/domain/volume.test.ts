import { describe, expect, it } from 'vitest';
import { between, byDetail, byPriority, effectiveSets, type VolumeExercise } from './volume';

const A: VolumeExercise = { day: '2026-12-08', blockType: 'fuerza', pattern: 'sentadilla', groups: ['cuadriceps', 'gluteo'], sets: 5 };
const B: VolumeExercise = { day: '2026-12-08', blockType: 'fuerza', pattern: 'olimpico', groups: ['gluteo', 'isquios', 'espalda', 'hombro', 'cuadriceps'], sets: 7 };
const C: VolumeExercise = { day: '2026-12-09', blockType: 'metcon', pattern: 'sentadilla', groups: ['cuadriceps', 'gluteo', 'hombro'], sets: 4 };
const D: VolumeExercise = { day: '2026-12-09', blockType: 'otro', pattern: 'bisagra', groups: ['isquios'], sets: 3 };
const E: VolumeExercise = { day: '2026-12-10', blockType: 'accesorio', pattern: 'empuje', groups: ['triceps'], sets: null };
const ALL = [A, B, C, D, E];

describe('volumen', () => {
  it('series efectivas por ejercicio', () => expect(ALL.map(effectiveSets)).toEqual([5, 3.5, 2, 0, 1]));
  it('por grupo prioritario, una vez por ejercicio', () => expect(byPriority(ALL)).toEqual({ pierna: 10.5, gluteo: 10.5, hombro_brazo: 6.5 }));
  it('por grupo de detalle, con todas las claves', () => {
    const d = byDetail(ALL);
    expect(d).toMatchObject({ cuadriceps: 10.5, gluteo: 10.5, isquios: 3.5, espalda: 3.5, hombro: 5.5, triceps: 1, pecho: 0, gemelo: 0, biceps: 0, core: 0 });
    expect(Object.keys(d)).toHaveLength(10);
  });
  it('between incluye los extremos', () => expect(between(ALL, '2026-12-09', '2026-12-10')).toEqual([C, D, E]));
});
