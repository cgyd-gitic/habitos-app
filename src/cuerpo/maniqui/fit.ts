/**
 * Ajusta el maniquí a las medidas con cinta (§7.5 del diseño):
 * 1. Cuerpo base de MakeHuman (sexo, musculatura y peso) que mejor encaja con las medidas, o con el peso si no hay medidas.
 * 2. Morphs de medida de cada zona, dentro de sus límites (−1…1), hasta que cada perímetro quede a ±1 cm.
 * 3. Escala uniforme a la altura exacta.
 * Si una zona no llega dentro de los límites, no se fuerza: se devuelve como aviso.
 */
import type { ZoneKey } from '@domain/bodyMeasure.ts';
import { applyTargets, macroWeights, type Macro, type MhData, type Sex } from './mhModel';
import { measureAll, meshHeight } from './tape';

export const TOLERANCE_CM = 1;
const AIM_CM = 0.2;
const MORPH_LIMIT = 1;

/** Morphs de MakeHuman que mueve cada zona (con el mismo valor). Hombros: anchura y deltoides a la vez. */
export const ZONE_MORPH: Record<ZoneKey, string[]> = {
  neck: ['neck-circ'], shoulders: ['shoulder-dist', 'shoulder-muscle'], chest: ['bust-circ'], arm: ['upperarm-circ'],
  waist: ['waist-circ'], hip: ['hips-circ'], thigh: ['thigh-circ'], calf: ['calf-circ'],
};

/** Cuánto mueve cada morph de medida su perímetro en el cuerpo medio (cm): [al reducir, al aumentar]. */
const MORPH_REACH_CM: Record<ZoneKey, [number, number]> = {
  neck: [5, 5], shoulders: [7, 14.5], chest: [14, 17.5], arm: [9.5, 9.5],
  waist: [10, 10], hip: [9.5, 19], thigh: [5.5, 8.5], calf: [9, 9.5],
};
const REACH_MARGIN = 0.85;
/** Lo bastante caro para preferir un cuerpo base que deje cada zona a su alcance, sin que una sola medida rara lo arrastre. */
const BEYOND_REACH_COST = 3;

export interface FitInput { sex: Sex; heightCm: number; weightKg: number | null; measures: Partial<Record<ZoneKey, number>> }
export interface FitMiss { key: ZoneKey; measured: number; model: number }
export interface FitResult {
  /** Posiciones sin escalar (dm de MakeHuman); multiplicar por `scale` para la altura real. */
  positions: Float32Array;
  scale: number;
  macro: Macro;
  morphs: Partial<Record<ZoneKey, number>>;
  /** Perímetros del maniquí ya escalado, en cm. */
  model: Record<ZoneKey, number>;
  misses: FitMiss[];
}

function morphWeights(morphs: Partial<Record<ZoneKey, number>>): Record<string, number> {
  const w: Record<string, number> = {};
  for (const [k, v] of Object.entries(morphs)) {
    for (const name of ZONE_MORPH[k as ZoneKey]) {
      w[`${name}-incr`] = Math.max(0, v ?? 0);
      w[`${name}-decr`] = Math.max(0, -(v ?? 0));
    }
  }
  return w;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function fitBody(data: MhData, input: FitInput): FitResult {
  const buf = new Float32Array(data.base.length);
  const evaluate = (macro: Macro, morphs: Partial<Record<ZoneKey, number>>) => {
    const pos = applyTargets(data, { ...macroWeights(macro), ...morphWeights(morphs) }, buf);
    const h = meshHeight(pos, data.tris);
    const scale = input.heightCm / ((h.max - h.min) * 10);
    const raw = measureAll(pos, data.tris);
    const model = {} as Record<ZoneKey, number>;
    for (const k of Object.keys(raw) as ZoneKey[]) model[k] = raw[k] * 10 * scale;
    return { scale, model };
  };
  const rawHeightCm = (height: number) => {
    const pos = applyTargets(data, macroWeights({ sex: input.sex, muscle: 0.5, weight: 0.5, height }), buf);
    const h = meshHeight(pos, data.tris);
    return (h.max - h.min) * 10;
  };

  // Altura: proporciones de MakeHuman para esa estatura (la escala final la deja exacta).
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (rawHeightCm(mid) < input.heightCm) lo = mid; else hi = mid; }
  const height = (lo + hi) / 2;

  const keys = (Object.keys(input.measures) as ZoneKey[]).filter(k => typeof input.measures[k] === 'number');
  const meas = (k: ZoneKey) => input.measures[k] as number;
  let macro: Macro = { sex: input.sex, muscle: 0.5, weight: 0.5, height };

  if (keys.length) {
    // Error relativo absoluto (una medida rara no arrastra el cuerpo entero), más caro si la diferencia
    // pasa de lo que los morphs de esa zona pueden corregir.
    const cost = (m: Macro) => {
      const { model } = evaluate(m, {});
      return keys.reduce((s, k) => {
        const err = meas(k) - model[k];
        const reach = MORPH_REACH_CM[k][err > 0 ? 1 : 0] * REACH_MARGIN;
        return s + (Math.abs(err) + BEYOND_REACH_COST * Math.max(0, Math.abs(err) - reach)) / meas(k);
      }, 0);
    };
    let best = macro, bestCost = Infinity;
    for (let mu = 0; mu <= 1.0001; mu += 0.1) for (let we = 0; we <= 1.0001; we += 0.1) {
      const m = { ...macro, muscle: mu, weight: we };
      const c = cost(m);
      if (c < bestCost) { best = m; bestCost = c; }
    }
    for (const step of [0.05, 0.025]) {
      let improved = true;
      while (improved) {
        improved = false;
        for (const [dm, dw] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
          const m = { ...best, muscle: clamp(best.muscle + dm, 0, 1), weight: clamp(best.weight + dw, 0, 1) };
          const c = cost(m);
          if (c < bestCost - 1e-9) { best = m; bestCost = c; improved = true; }
        }
      }
    }
    macro = best;
  } else if (input.weightKg) {
    const bmi = input.weightKg / (input.heightCm / 100) ** 2;
    macro = { ...macro, weight: clamp(0.5 + (bmi - 23) / 16, 0, 1) };
  }

  // Morphs de medida: descenso por coordenadas con paso de Newton (secante), dentro de los límites.
  const morphs: Partial<Record<ZoneKey, number>> = {};
  keys.forEach(k => { morphs[k] = 0; });
  let current = evaluate(macro, morphs);
  for (let round = 0; round < 10; round++) {
    let worst = 0;
    for (const k of keys) {
      const err = current.model[k] - meas(k);
      worst = Math.max(worst, Math.abs(err));
      if (Math.abs(err) <= AIM_CM / 2) continue;
      const v = morphs[k] as number;
      const probe = clamp(v + (err > 0 ? -0.1 : 0.1), -MORPH_LIMIT, MORPH_LIMIT);
      if (probe === v) continue;
      const slope = (evaluate(macro, { ...morphs, [k]: probe }).model[k] - current.model[k]) / (probe - v);
      if (Math.abs(slope) < 1e-3) continue;
      morphs[k] = clamp(v - err / slope, -MORPH_LIMIT, MORPH_LIMIT);
      current = evaluate(macro, morphs);
    }
    if (worst <= AIM_CM) break;
  }

  current = evaluate(macro, morphs);
  const positions = applyTargets(data, { ...macroWeights(macro), ...morphWeights(morphs) });
  const misses = keys
    .filter(k => Math.abs(current.model[k] - meas(k)) > TOLERANCE_CM)
    .map(k => ({ key: k, measured: meas(k), model: Math.round(current.model[k] * 10) / 10 }));
  return { positions, scale: current.scale, macro, morphs, model: current.model, misses };
}
