// Silueta esquemática propia (viewBox 0 0 120 260) y regiones musculares por vista.
import type { Group } from '@domain/wodParse.ts';

export interface BodyView { outline: string; regions: { group: Group; d: string }[] }

const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
const rrect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${-(w - 2 * r)}q${-r} 0 ${-r} ${-r}v${-(h - 2 * r)}q0 ${-r} ${r} ${-r}Z`;
const pair = (group: Group, f: (side: -1 | 1) => string) => [{ group, d: f(-1) }, { group, d: f(1) }];

const HEAD = ell(60, 20, 13, 13);
const BODY =
  'M54 33L66 33L67 40Q86 42 92 52L100 100L104 134L97 136L90 104L84 74L82 120Q84 130 80 140L78 200L76 244L64 246L62 200L61 146' +
  'L59 146L58 200L56 246L44 244L42 200L40 140Q36 130 38 120L36 74L30 104L23 136L16 134L20 100L28 52Q34 42 53 40Z';
const OUTLINE = `${HEAD}${BODY}`;

const shoulders = pair('hombro', s => ell(60 + s * 26, 54, 9, 8));

export const FRONT: BodyView = {
  outline: OUTLINE,
  regions: [
    ...shoulders,
    ...pair('pecho', s => ell(60 + s * 10, 66, 10, 8)),
    ...pair('biceps', s => ell(60 + s * 30, 80, 5, 13)),
    { group: 'core', d: rrect(49, 78, 22, 42, 6) },
    ...pair('cuadriceps', s => ell(60 + s * 10, 162, 8, 26)),
  ],
};

export const BACK: BodyView = {
  outline: OUTLINE,
  regions: [
    ...shoulders,
    { group: 'espalda', d: rrect(44, 56, 32, 54, 10) },
    ...pair('triceps', s => ell(60 + s * 30, 80, 5, 13)),
    ...pair('gluteo', s => ell(60 + s * 10, 130, 10, 10)),
    ...pair('isquios', s => ell(60 + s * 10, 166, 8, 22)),
    ...pair('gemelo', s => ell(60 + s * 10, 216, 6, 17)),
  ],
};
