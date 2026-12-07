/** Medidas con cinta: zonas, rangos y comprobaciones. Los rangos coinciden con los checks de body_measure. */
export type ZoneKey = 'neck' | 'shoulders' | 'chest' | 'arm' | 'waist' | 'hip' | 'thigh' | 'calf';
export type ZoneCol = `${ZoneKey}_cm`;
export type ArmMode = 'contraido' | 'relajado';

export interface Zone { key: ZoneKey; col: ZoneCol; label: string; guide: string; min: number; max: number }

export const ZONES: Zone[] = [
  { key: 'neck', col: 'neck_cm', label: 'Cuello', guide: 'Por debajo de la nuez, cinta horizontal.', min: 25, max: 60 },
  { key: 'shoulders', col: 'shoulders_cm', label: 'Hombros', guide: 'Contorno por la parte más ancha de los hombros, brazos relajados.', min: 80, max: 160 },
  { key: 'chest', col: 'chest_cm', label: 'Pecho', guide: 'A la altura de los pezones, tras soltar el aire.', min: 60, max: 160 },
  { key: 'arm', col: 'arm_cm', label: 'Brazo', guide: 'Punto más ancho del bíceps; siempre el mismo brazo y el mismo modo.', min: 18, max: 60 },
  { key: 'waist', col: 'waist_cm', label: 'Cintura', guide: 'A la altura del ombligo, sin meter tripa ni apretar.', min: 50, max: 160 },
  { key: 'hip', col: 'hip_cm', label: 'Cadera', guide: 'Por la parte más saliente del glúteo, pies juntos.', min: 60, max: 170 },
  { key: 'thigh', col: 'thigh_cm', label: 'Muslo', guide: 'Punto medio entre ingle y rodilla, pierna relajada.', min: 30, max: 90 },
  { key: 'calf', col: 'calf_cm', label: 'Gemelo', guide: 'Punto más ancho, de pie con el peso repartido.', min: 20, max: 60 },
];

export type Measurement = { day: string; arm_mode?: ArmMode | null } & Partial<Record<ZoneCol, number | null>>;

/** Un posible error de medida: más de un 8 % de cambio frente a la vez anterior. */
export const SUSPICIOUS_RATIO = 0.08;

export function parseCm(text: string): number | null | 'invalid' {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return 'invalid';
  return Math.round(Number(t) * 10) / 10;
}

export function outOfRange(key: ZoneKey, v: number): boolean {
  const z = ZONES.find(x => x.key === key)!;
  return v < z.min || v > z.max;
}

/** Último valor no nulo de cada zona en un día anterior a beforeDay. El brazo solo cuenta si se midió en el mismo modo. */
export function previousValues(history: Measurement[], beforeDay: string, armMode: ArmMode | null): Partial<Record<ZoneKey, number>> {
  const out: Partial<Record<ZoneKey, number>> = {};
  const past = history.filter(m => m.day < beforeDay).sort((a, b) => b.day.localeCompare(a.day));
  for (const z of ZONES) {
    const hit = past.find(m => typeof m[z.col] === 'number' && (z.key !== 'arm' || (m.arm_mode ?? null) === armMode));
    if (hit) out[z.key] = hit[z.col] as number;
  }
  return out;
}

export function suspicious(values: Partial<Record<ZoneKey, number>>, prev: Partial<Record<ZoneKey, number>>): { key: ZoneKey; from: number; to: number }[] {
  return ZONES.flatMap(z => {
    const to = values[z.key], from = prev[z.key];
    return to !== undefined && from !== undefined && Math.abs(to - from) / from > SUSPICIOUS_RATIO ? [{ key: z.key, from, to }] : [];
  });
}
