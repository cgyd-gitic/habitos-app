import { expect, test } from 'vitest';
import { defaultWodDay } from './wodDate';

const hoy = '2026-12-10';
const cf = ['2026-12-08', '2026-12-09', '2026-12-12'];

test('conserva una fecha dentro de los últimos 7 días', () => expect(defaultWodDay('2026-12-09', hoy, [])).toBe('2026-12-09'));
test('fecha futura o antigua → último CrossFit ≤ hoy', () => {
  expect(defaultWodDay('2026-12-11', hoy, cf)).toBe('2026-12-09');
  expect(defaultWodDay('2026-12-02', hoy, cf)).toBe('2026-12-09');
});
test('sin fecha y CrossFit fuera de la ventana → hoy', () => expect(defaultWodDay(null, hoy, ['2026-12-01'])).toBe(hoy));
test('sin fecha ni CrossFit → hoy', () => expect(defaultWodDay(null, hoy, [])).toBe(hoy));
