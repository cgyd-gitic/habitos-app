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

import { crossfitDays } from './wodDate';
test('días de CrossFit: plan guardado si la semana lo tiene; si no, semana tipo', () => {
  // Ventana 2026-12-04 (vie) … 2026-12-10 (jue). Semana del 7 guardada; la del 30 nov no.
  const planned = [{ day: '2026-12-08', kind: 'crossfit' }, { day: '2026-12-09', kind: 'trabajo' }, { day: '2026-12-10', kind: 'cf_equipo' }];
  const template = { 5: [{ kind: 'crossfit' }], 6: [{ kind: 'crossfit' }], 3: [{ kind: 'crossfit' }] }; // vie, sáb, mié
  expect(crossfitDays('2026-12-10', planned, ['2026-12-07'], template)).toEqual(['2026-12-04', '2026-12-05', '2026-12-08', '2026-12-10']);
});
