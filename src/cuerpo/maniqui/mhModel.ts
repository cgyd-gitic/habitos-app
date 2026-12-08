/** Malla y morphs de MakeHuman (CC0), leídos del binario que genera tools/build-maniqui.mjs. Unidades: decímetros. */
export type Sex = 'm' | 'f';

export interface MhTarget { name: string; idx: Uint16Array; d: Int16Array; scale: number }
export interface MhData {
  nVerts: number;
  base: Float32Array;
  tris: Uint16Array;
  targets: Map<string, MhTarget>;
}

const pad4 = (n: number) => (4 - (n % 4)) % 4;

export function parseMh(buf: ArrayBuffer): MhData {
  const view = new DataView(buf);
  const hl = view.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))) as {
    nVerts: number; nTris: number; targets: { name: string; count: number; scale: number }[];
  };
  let off = 4 + hl + pad4(4 + hl);
  const base = new Float32Array(buf, off, header.nVerts * 3);
  off += base.byteLength;
  const tris = new Uint16Array(buf, off, header.nTris * 3);
  off += tris.byteLength + pad4(tris.byteLength);
  const targets = new Map<string, MhTarget>();
  for (const t of header.targets) {
    const idx = new Uint16Array(buf, off, t.count);
    off += idx.byteLength + pad4(idx.byteLength);
    const d = new Int16Array(buf, off, t.count * 3);
    off += d.byteLength + pad4(d.byteLength);
    targets.set(t.name, { name: t.name, idx, d, scale: t.scale });
  }
  return { nVerts: header.nVerts, base, tris, targets };
}

/** Base + suma de morphs con su peso. Los pesos ≈ 0 se saltan. */
export function applyTargets(data: MhData, weights: Record<string, number>, out = new Float32Array(data.base.length)): Float32Array {
  out.set(data.base);
  for (const [name, w] of Object.entries(weights)) {
    if (Math.abs(w) < 1e-6) continue;
    const t = data.targets.get(name);
    if (!t) throw new Error(`Falta el morph ${name}`);
    const k = w * t.scale;
    for (let i = 0; i < t.idx.length; i++) {
      const v = t.idx[i] * 3;
      out[v] += t.d[i * 3] * k;
      out[v + 1] += t.d[i * 3 + 1] * k;
      out[v + 2] += t.d[i * 3 + 2] * k;
    }
  }
  return out;
}

/** Macros de MakeHuman entre 0 y 1 (0,5 = medio). */
export interface Macro { sex: Sex; muscle: number; weight: number; height: number }

/** Reparto de un valor 0–1 entre sus extremos y el medio, como hace MakeHuman. */
function triple(v: number): [number, number, number] {
  const c = Math.min(1, Math.max(0, v));
  return [Math.max(0, (0.5 - c) * 2), 1 - Math.abs(c - 0.5) * 2, Math.max(0, (c - 0.5) * 2)];
}

const MUSCLE = ['minmuscle', 'averagemuscle', 'maxmuscle'];
const WEIGHT = ['minweight', 'averageweight', 'maxweight'];

export function macroWeights(m: Macro): Record<string, number> {
  const g = m.sex === 'f' ? 'female' : 'male';
  const w: Record<string, number> = { [`${g}-base`]: 1 };
  const mu = triple(m.muscle);
  const we = triple(m.weight);
  MUSCLE.forEach((mn, i) => WEIGHT.forEach((wn, j) => { w[`${g}-${mn}-${wn}`] = mu[i] * we[j]; }));
  const h = triple(m.height);
  w[`${g}-minheight`] = h[0];
  w[`${g}-maxheight`] = h[2];
  return w;
}
