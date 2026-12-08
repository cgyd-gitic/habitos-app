/** Medir perímetros sobre la malla como una cinta: tensa, pasando por encima de los huecos (envolvente convexa). */
import type { ZoneKey } from '@domain/bodyMeasure.ts';

/** Anillos de vértices de MakeHuman (plugins/0_modeling_a_measurement.py, clase Ruler). Hombros no tiene: se corta la malla. */
export const RINGS: Record<Exclude<ZoneKey, 'shoulders'>, number[]> = {
  neck: [7514, 10358, 7631, 7496, 7488, 7489, 7474, 7475, 7531, 7537, 7543, 7549, 7555, 7561, 7743, 7722, 856, 1030, 1051, 850, 844, 838, 832, 826, 820, 756, 755, 770, 769, 777, 929, 3690, 804, 800, 808, 801, 799, 803, 7513, 7515, 7521],
  chest: [8439, 8455, 8462, 8446, 8478, 8494, 8557, 8510, 8526, 8542, 10720, 10601, 10603, 10602, 10612, 10611, 10610, 10613, 10604, 10605, 10606, 3942, 3941, 3940, 3950, 3947, 3948, 3949, 3938, 3939, 3937, 4065, 1870, 1854, 1838, 1885, 1822, 1806, 1774, 1790, 1783, 1767, 1799, 8471],
  arm: [8383, 8393, 8392, 8391, 8390, 8394, 8395, 8399, 10455, 10516, 8396, 8397, 8398, 8388, 8387, 8386, 10431, 8385, 8384, 8389],
  waist: [4121, 10760, 10757, 10777, 10776, 10779, 10780, 10778, 10781, 10771, 10773, 10772, 10775, 10774, 10814, 10834, 10816, 10817, 10818, 10819, 10820, 10821, 4181, 4180, 4179, 4178, 4177, 4176, 4175, 4196, 4173, 4131, 4132, 4129, 4130, 4128, 4138, 4135, 4137, 4136, 4133, 4134, 4108, 4113, 4118],
  hip: [4341, 10968, 10969, 10971, 10970, 10967, 10928, 10927, 10925, 10926, 10923, 10924, 10868, 10875, 10861, 10862, 4228, 4227, 4226, 4242, 4234, 4294, 4293, 4296, 4295, 4297, 4298, 4342, 4345, 4346, 4344, 4343, 4361],
  thigh: [11071, 11080, 11081, 11086, 11076, 11077, 11074, 11075, 11072, 11073, 11069, 11070, 11087, 11085, 11084, 12994, 11083, 11082, 11079],
  calf: [11339, 11336, 11353, 11351, 11350, 13008, 11349, 11348, 11345, 11337, 11344, 11346, 11347, 11352, 11342, 11343, 11340, 11341, 11338],
};

/** Punto del hombro (acromion) que usa MakeHuman para la anchura de hombros. */
export const SHOULDER_VERTEX = 8274;
/** El contorno de hombros se toma esta fracción de la altura por debajo del acromion (~3,5 cm, por el deltoides).
 * Más abajo, los brazos abiertos de la postura en A inflan el contorno; con 0,02 la relación hombros/pecho
 * del modelo medio (~1,2) es la de las tablas antropométricas. */
export const SHOULDER_DROP = 0.02;

type P2 = [number, number];

function hullPerimeter(pts: P2[]): number {
  if (pts.length < 3) return 0;
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: P2[] = [];
  for (const p of s) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  const upper: P2[] = [];
  for (let i = s.length - 1; i >= 0; i--) { const p = s[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  let per = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    per += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return per;
}

/** Perímetro de un anillo: se proyecta sobre su plano (normal de Newell) y se mide su envolvente convexa. */
export function ringPerimeter(pos: Float32Array, ring: number[]): number {
  let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] * 3, b = ring[(i + 1) % ring.length] * 3;
    nx += (pos[a + 1] - pos[b + 1]) * (pos[a + 2] + pos[b + 2]);
    ny += (pos[a + 2] - pos[b + 2]) * (pos[a] + pos[b]);
    nz += (pos[a] - pos[b]) * (pos[a + 1] + pos[b + 1]);
    cx += pos[a]; cy += pos[a + 1]; cz += pos[a + 2];
  }
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  // Base ortonormal del plano.
  let ux = 1, uy = 0, uz = 0;
  if (Math.abs(nx) > 0.9) { ux = 0; uy = 1; }
  const d = ux * nx + uy * ny + uz * nz;
  ux -= d * nx; uy -= d * ny; uz -= d * nz;
  const ul = Math.hypot(ux, uy, uz);
  ux /= ul; uy /= ul; uz /= ul;
  const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
  cx /= ring.length; cy /= ring.length; cz /= ring.length;
  const pts: P2[] = ring.map(i => {
    const x = pos[i * 3] - cx, y = pos[i * 3 + 1] - cy, z = pos[i * 3 + 2] - cz;
    return [x * ux + y * uy + z * uz, x * vx + y * vy + z * vz];
  });
  return hullPerimeter(pts);
}

/** Contorno de una sección horizontal de la malla a la altura y (incluye los brazos, como la cinta en los hombros). */
export function slicePerimeter(pos: Float32Array, tris: Uint16Array, y: number): number {
  const pts: P2[] = [];
  for (let t = 0; t < tris.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = tris[t + e] * 3, b = tris[t + ((e + 1) % 3)] * 3;
      const ya = pos[a + 1], yb = pos[b + 1];
      if ((ya - y) * (yb - y) < 0) {
        const k = (y - ya) / (yb - ya);
        pts.push([pos[a] + (pos[b] - pos[a]) * k, pos[a + 2] + (pos[b + 2] - pos[a + 2]) * k]);
      }
    }
  }
  return hullPerimeter(pts);
}

/** Altura de la malla (de la planta a la coronilla), solo vértices usados por los triángulos. */
export function meshHeight(pos: Float32Array, tris: Uint16Array): { min: number; max: number } {
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < tris.length; i++) {
    const y = pos[tris[i] * 3 + 1];
    if (y < min) min = y;
    if (y > max) max = y;
  }
  return { min, max };
}

/** Perímetros en las unidades de la malla (dm) para todas las zonas. */
export function measureAll(pos: Float32Array, tris: Uint16Array): Record<ZoneKey, number> {
  const h = meshHeight(pos, tris);
  const yShoulder = pos[SHOULDER_VERTEX * 3 + 1] - SHOULDER_DROP * (h.max - h.min);
  return {
    neck: ringPerimeter(pos, RINGS.neck),
    shoulders: slicePerimeter(pos, tris, yShoulder),
    chest: ringPerimeter(pos, RINGS.chest),
    arm: ringPerimeter(pos, RINGS.arm),
    waist: ringPerimeter(pos, RINGS.waist),
    hip: ringPerimeter(pos, RINGS.hip),
    thigh: ringPerimeter(pos, RINGS.thigh),
    calf: ringPerimeter(pos, RINGS.calf),
  };
}
