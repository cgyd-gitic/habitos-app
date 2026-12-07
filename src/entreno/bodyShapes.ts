// Figura musculada propia (viewBox 0 0 200 400), simétrica: se dibuja la mitad
// izquierda en coordenadas absolutas (solo M, C, L, Z) y se refleja en x = 100.
import type { Group } from '@domain/wodParse.ts';

export const VIEWBOX = '0 0 200 400';

export interface BodyView {
  outline: string;
  regions: { group: Group; d: string }[];
  lines: string[];
}

type Pt = [number, number];
type Seg = [Pt, Pt, Pt]; // c1, c2, punto final

const W = 200;
const fmt = ([x, y]: Pt) => `${+x.toFixed(2)} ${+y.toFixed(2)}`;
const flip = ([x, y]: Pt): Pt => [W - x, y];

/** Refleja una ruta absoluta (pares «x y» tras M, C, L) en el eje vertical central. */
export function mirror(d: string): string {
  return d.replace(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g, (_, x, y) => fmt(flip([+x, +y])));
}

const both = (d: string) => [d, mirror(d)];
const pair = (group: Group, d: string) => both(d).map(p => ({ group, d: p }));

/** Contorno: mitad izquierda de la coronilla a la entrepierna, y su reflejo recorrido al revés. */
function outline(start: Pt, segs: Seg[]): string {
  const pts: Pt[] = [start, ...segs.map(s => s[2])];
  let d = `M${fmt(start)}`;
  for (const [c1, c2, p] of segs) d += `C${fmt(c1)} ${fmt(c2)} ${fmt(p)}`;
  for (let i = segs.length - 1; i >= 0; i--) {
    const [c1, c2] = segs[i];
    d += `C${fmt(flip(c2))} ${fmt(flip(c1))} ${fmt(flip(pts[i]))}`;
  }
  return `${d}Z`;
}

const OUTLINE = outline([100, 8], [
  // cabeza y cuello
  [[88, 8], [81, 17], [81, 30]],
  [[81, 42], [86, 51], [91, 54]],
  [[91, 57], [90, 60], [89, 63]],
  // trapecio y deltoide
  [[82, 67], [70, 68], [60, 72]],
  [[50, 76], [45, 88], [46, 101]],
  // brazo por fuera, mano, brazo por dentro
  [[46, 116], [43, 132], [42, 149]],
  [[40, 166], [36, 186], [34, 205]],
  [[31, 214], [30, 228], [35, 237]],
  [[39, 242], [44, 238], [45, 229]],
  [[46, 221], [46, 213], [47, 206]],
  [[50, 186], [56, 166], [58, 151]],
  [[60, 136], [62, 119], [65, 105]],
  // costado, cintura y cadera
  [[67, 126], [70, 150], [72, 172]],
  [[71, 186], [66, 196], [64, 210]],
  // pierna por fuera, pie, pierna por dentro
  [[61, 238], [64, 272], [70, 302]],
  [[66, 318], [63, 337], [69, 356]],
  [[72, 368], [75, 375], [74, 382]],
  [[70, 388], [73, 395], [82, 395]],
  [[90, 395], [95, 392], [94, 386]],
  [[93, 378], [92, 370], [93, 362]],
  [[96, 345], [96, 326], [93, 309]],
  [[91, 286], [95, 256], [99, 233]],
  [[99.5, 232.5], [99.8, 232.2], [100, 232]],
]);

const DELTOID = 'M60 72C50 76 45 88 46 101C51 105 57 103 61 97C65 89 67 80 66 74C64 73 62 72 60 72Z';

export const FRONT: BodyView = {
  outline: OUTLINE,
  regions: [
    ...pair('hombro', DELTOID),
    ...pair('pecho', 'M68 75C80 71 92 71 99 75L99 108C90 114 77 112 69 105C64 97 64 84 68 75Z'),
    ...pair('biceps', 'M48 105C55 104 62 108 63 116C61 131 58 142 55 148C49 146 45 132 46 116C46 111 47 108 48 105Z'),
    ...pair('core', 'M88 114C93 113 97 113 99 113L99 201C94 204 90 200 88 191C86 162 86 136 88 114Z'),
    ...pair('core', 'M70 110C76 114 82 116 86 117C84 141 84 170 86 194C79 189 74 181 72 172C70 150 69 128 70 110Z'),
    ...pair('cuadriceps', 'M68 215C78 222 88 230 95 240C96 262 93 284 89 297C86 300 81 300 78 297C71 289 66 270 65 245C65 232 66 222 68 215Z'),
  ],
  lines: [
    // abdominales, ingle y cuello
    'M88 133L112 133M88 152L112 152M88 172L112 172',
    ...both('M87 195C88 211 94 223 100 230'),
    ...both('M92 57C93 62 95 67 97 71'),
    ...both('M86 66C80 70 72 72 66 74'),
    // antebrazo
    ...both('M44 154C51 156 55 162 55 171C52 184 46 194 41 200'),
    // aductor, rodilla y tibia
    ...both('M95 240C90 253 88 266 88 279'),
    ...both('M71 226C76 250 80 274 83 299'),
    ...both('M74 305C77 300 87 300 90 305C91 311 87 316 82 316C77 316 73 311 74 305Z'),
    ...both('M72 320C70 336 72 350 78 362'),
    ...both('M91 318C93 334 92 350 88 362'),
  ],
};

export const BACK: BodyView = {
  outline: OUTLINE,
  regions: [
    ...pair('hombro', DELTOID),
    ...pair('espalda', 'M99 57L91 60C84 66 72 70 64 74C74 80 88 96 99 119Z'),
    ...pair('espalda', 'M66 102C75 97 84 102 97 125C92 150 84 168 74 179C72 160 69 130 66 106Z'),
    ...pair('triceps', 'M48 104C55 103 62 107 63 115C62 129 59 141 55 148C49 146 45 132 46 116C46 111 47 107 48 104Z'),
    ...pair('gluteo', 'M100 197C88 192 74 195 66 207C63 223 68 237 80 241C90 243 97 239 100 235Z'),
    ...pair('isquios', 'M67 246C77 246 88 246 97 242C96 263 93 284 90 296C86 300 80 300 76 297C70 284 66 266 67 246Z'),
    ...pair('gemelo', 'M71 314C77 308 88 308 93 315C96 330 93 344 87 350C84 352 80 352 77 350C72 344 68 330 71 314Z'),
  ],
  lines: [
    // columna, lumbares, omóplato y cuello
    'M100 60L100 196',
    ...both('M95 128C94 150 94 172 95 192'),
    ...both('M82 248C82 264 83 280 83 297'),
    ...both('M82 311C82 325 82 338 82 351'),
    ...both('M92 56C93 59 93 60 92 61'),
    // antebrazo, corva y tendón de Aquiles
    ...both('M44 154C51 156 55 162 55 171C52 184 46 194 41 200'),
    ...both('M74 302C80 306 86 306 90 302'),
    ...both('M82 354C82 362 83 370 84 378'),
  ],
};
