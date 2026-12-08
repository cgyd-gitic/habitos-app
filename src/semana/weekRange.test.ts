import { expect, test } from 'vitest';
import { weekRange } from './weekRange';

test('rango de la semana: un mes o dos', () => {
  expect(weekRange('2026-12-07')).toBe('7–13 dic');
  expect(weekRange('2026-11-30')).toBe('30 nov–6 dic');
  expect(weekRange('2026-12-28')).toBe('28 dic–3 ene');
});
