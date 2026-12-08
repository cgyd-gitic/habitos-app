import { bodyAt, zoneChanges, measureDays } from './bodyAt';
import type { Measurement } from '@domain/bodyMeasure.ts';

const M: Measurement[] = [
  { day: '2027-01-03', waist_cm: 88, arm_cm: 33, arm_mode: 'relajado' },
  { day: '2027-01-24', waist_cm: 86, chest_cm: 101, arm_cm: null },
  { day: '2027-02-14', waist_cm: 85 },
];

test('bodyAt toma el último valor de cada zona hasta esa fecha', () => {
  expect(bodyAt(M, [], '2027-01-30').measures).toEqual({ waist: 86, chest: 101, arm: 33 });
  expect(bodyAt(M, [], '2027-01-03').measures).toEqual({ waist: 88, arm: 33 });
  expect(bodyAt(M, [], '2027-01-01').measures).toEqual({});
});

test('bodyAt usa la media de peso de 7 días de esa fecha', () => {
  const health = ['2027-01-20', '2027-01-21', '2027-01-22', '2027-01-23', '2027-01-24'].map((day, i) => ({ day, weight_kg: 80 + i * 0.2 }));
  expect(bodyAt(M, health, '2027-01-24').weightKg).toBeCloseTo(80.4, 1);
  expect(bodyAt(M, [], '2027-01-24').weightKg).toBeNull();
});

test('measureDays: fechas con medidas hasta hoy, de la más reciente a la más antigua', () => {
  expect(measureDays(M, '2027-02-01')).toEqual(['2027-01-24', '2027-01-03']);
});

test('zoneChanges: diferencia por zona en el orden de las zonas, solo las medidas en ambas', () => {
  expect(zoneChanges({ waist: 88, arm: 33 }, { waist: 85.5, chest: 101, arm: 33 })).toEqual([
    { key: 'arm', label: 'Brazo', delta: 0 },
    { key: 'waist', label: 'Cintura', delta: -2.5 },
  ]);
});
