import { readFileSync } from 'node:fs';
import { parseMh, type MhData } from './mhModel';
import { fitBody, TOLERANCE_CM } from './fit';
import { meshHeight } from './tape';
import type { ZoneKey } from '@domain/bodyMeasure.ts';

let data: MhData;
beforeAll(() => {
  const buf = readFileSync('public/maniqui/makehuman.bin');
  data = parseMh(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
});

// Cuerpos inventados, de delgado a muy musculado.
const BODIES: { name: string; sex: 'm' | 'f'; heightCm: number; measures: Partial<Record<ZoneKey, number>> }[] = [
  { name: 'hombre medio', sex: 'm', heightCm: 178, measures: { neck: 39, shoulders: 118, chest: 100, arm: 32, waist: 86, hip: 98, thigh: 56, calf: 38 } },
  { name: 'hombre delgado', sex: 'm', heightCm: 185, measures: { neck: 35, shoulders: 108, chest: 88, arm: 27, waist: 74, hip: 90, thigh: 50, calf: 35 } },
  { name: 'hombre musculado', sex: 'm', heightCm: 176, measures: { neck: 42, shoulders: 128, chest: 112, arm: 40, waist: 84, hip: 100, thigh: 62, calf: 41 } },
  { name: 'mujer media', sex: 'f', heightCm: 165, measures: { neck: 32, shoulders: 104, chest: 92, arm: 28, waist: 72, hip: 100, thigh: 56, calf: 36 } },
  { name: 'hombre muy musculado', sex: 'm', heightCm: 180, measures: { neck: 45, shoulders: 138, chest: 122, arm: 45, waist: 88, hip: 104, thigh: 68, calf: 44 } },
  { name: 'hombre con sobrepeso', sex: 'm', heightCm: 172, measures: { neck: 43, shoulders: 122, chest: 112, arm: 35, waist: 108, hip: 112, thigh: 64, calf: 42 } },
  { name: 'mujer con cintura estrecha', sex: 'f', heightCm: 162, measures: { neck: 34, shoulders: 108, chest: 104, arm: 32, waist: 80, hip: 112, thigh: 64, calf: 39 } },
  { name: 'solo algunas zonas', sex: 'm', heightCm: 172, measures: { waist: 90, arm: 34 } },
];

describe('fitBody', () => {
  it.each(BODIES)('$name: cada perímetro queda a ±1 cm y sin avisos', b => {
    const r = fitBody(data, { sex: b.sex, heightCm: b.heightCm, weightKg: null, measures: b.measures });
    for (const [k, v] of Object.entries(b.measures)) {
      expect(Math.abs(r.model[k as ZoneKey] - v), k).toBeLessThanOrEqual(TOLERANCE_CM);
    }
    expect(r.misses).toEqual([]);
  });

  it('respeta la altura exacta', () => {
    const r = fitBody(data, { sex: 'm', heightCm: 181, weightKg: null, measures: BODIES[0].measures });
    const h = meshHeight(r.positions, data.tris);
    expect((h.max - h.min) * r.scale * 10).toBeCloseTo(181, 1);
  });

  it('una medida incoherente con las demás se avisa en vez de deformar', () => {
    const r = fitBody(data, { sex: 'm', heightCm: 178, weightKg: null, measures: { ...BODIES[0].measures, calf: 58 } });
    expect(r.misses.map(m => m.key)).toEqual(['calf']);
    expect(r.misses[0].measured).toBe(58);
    expect(r.misses[0].model).toBeLessThan(57);
    for (const v of Object.values(r.morphs)) expect(Math.abs(v)).toBeLessThanOrEqual(1);
  });

  it('sin medidas usa el peso para elegir el cuerpo base', () => {
    const flaco = fitBody(data, { sex: 'm', heightCm: 178, weightKg: 62, measures: {} });
    const pesado = fitBody(data, { sex: 'm', heightCm: 178, weightKg: 98, measures: {} });
    expect(pesado.model.waist).toBeGreaterThan(flaco.model.waist + 8);
    expect(flaco.misses).toEqual([]);
  });
});
