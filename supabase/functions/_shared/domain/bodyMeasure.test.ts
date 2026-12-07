import { ZONES, parseCm, outOfRange, previousValues, suspicious, type Measurement } from './bodyMeasure.ts';

test('las 8 zonas en orden con su columna', () => {
  expect(ZONES.map(z => z.col)).toEqual(['neck_cm', 'shoulders_cm', 'chest_cm', 'arm_cm', 'waist_cm', 'hip_cm', 'thigh_cm', 'calf_cm']);
  expect(ZONES.find(z => z.key === 'waist')!.guide).toBe('A la altura del ombligo, sin meter tripa ni apretar.');
});

test('parseCm admite coma, redondea a 0,1 y distingue vacío de inválido', () => {
  expect(parseCm('84,26')).toBe(84.3);
  expect(parseCm(' 84.0 ')).toBe(84);
  expect(parseCm('')).toBeNull();
  expect(parseCm('abc')).toBe('invalid');
});

test('rangos por zona', () => {
  expect(outOfRange('waist', 45)).toBe(true);
  expect(outOfRange('waist', 84)).toBe(false);
  expect(outOfRange('calf', 61)).toBe(true);
});

const H: Measurement[] = [
  { day: '2027-01-01', waist_cm: 85, arm_cm: 34, arm_mode: 'relajado', neck_cm: 38 },
  { day: '2027-01-22', waist_cm: 84, arm_cm: 36, arm_mode: 'contraido' },
  { day: '2027-02-12', waist_cm: 83 },
];

test('previousValues: último valor no nulo por zona antes del día', () => {
  expect(previousValues(H, '2027-02-12', 'contraido')).toEqual({ waist: 84, arm: 36, neck: 38 });
});

test('previousValues: el brazo solo cuenta en el mismo modo', () => {
  expect(previousValues(H, '2027-02-12', 'relajado')).toEqual({ waist: 84, arm: 34, neck: 38 });
  expect(previousValues(H, '2027-01-22', 'contraido')).toEqual({ waist: 85, neck: 38 });
});

test('suspicious marca cambios de más del 8 %', () => {
  expect(suspicious({ waist: 92 }, { waist: 84 })).toEqual([{ key: 'waist', from: 84, to: 92 }]);
  expect(suspicious({ waist: 86, neck: 38 }, { waist: 84 })).toEqual([]);
});
