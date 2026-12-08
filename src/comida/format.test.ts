import { expect, test } from 'vitest';
import { thousands } from './format';

test('miles con punto y redondeando antes de partir', () => {
  expect(thousands(3116)).toBe('3.116');
  expect(thousands(1999.6)).toBe('2.000');
  expect(thousands(12034)).toBe('12.034');
  expect(thousands(950.4)).toBe('950');
});
