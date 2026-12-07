import { describe, expect, it } from 'vitest';
import type { Activity, ActivityKind } from './activities';
import { longDayReason, sessionDay, sessionStatus, sessionToVolume, type PlannedExercise, type SessionPlan } from './strengthPlan';

const act = (day: string, kind: ActivityKind, extra: Partial<Activity> = {}): Activity => ({ id: `${day}-${kind}`, day, kind, optional: false, details: {}, ...extra });
const MON = '2026-12-07', TUE = '2026-12-08', WED = '2026-12-09', THU = '2026-12-10', FRI = '2026-12-11', SAT = '2026-12-12';

describe('sessionDay', () => {
  it('el día con fuerza', () => expect(sessionDay(MON, [act(THU, 'fuerza')])).toBe(THU));
  it('sin fuerza → jueves', () => expect(sessionDay(MON, [act(TUE, 'crossfit')])).toBe(THU));
  it('varias → la primera hoy o después', () => expect(sessionDay(WED, [act(TUE, 'fuerza'), act(FRI, 'fuerza')])).toBe(FRI));
  it('todas pasadas → la última', () => expect(sessionDay(SAT, [act(TUE, 'fuerza'), act(FRI, 'fuerza')])).toBe(FRI));
});

describe('sessionStatus', () => {
  it('antes del día y sin WOD → provisional', () => expect(sessionStatus(THU, TUE, [act(THU, 'crossfit')], [])).toBe('provisional'));
  it('WOD confirmado ese día → definitiva', () => expect(sessionStatus(THU, TUE, [act(THU, 'crossfit')], [THU])).toBe('definitiva'));
  it('ya es el día y no hay crossfit → definitiva', () => expect(sessionStatus(THU, THU, [act(THU, 'fuerza')], [])).toBe('definitiva'));
  it('ya es el día, hay crossfit y aún sin WOD → provisional', () => expect(sessionStatus(THU, THU, [act(THU, 'crossfit')], [])).toBe('provisional'));
  it('cf_equipo cuenta como crossfit', () => expect(sessionStatus(THU, THU, [act(THU, 'cf_equipo')], [])).toBe('provisional'));
});

describe('longDayReason', () => {
  it('cirugía', () => expect(longDayReason(THU, [act(THU, 'cirugia')], '18:00')).toBe('cirugía'));
  it('congreso', () => expect(longDayReason(THU, [act(THU, 'congreso')], '18:00')).toBe('congreso'));
  it('trabajo hasta las 18:30 no es largo', () => expect(longDayReason(THU, [act(THU, 'trabajo', { end: '18:30' })], '18:00')).toBeNull());
  it('trabajo hasta las 19:30', () => expect(longDayReason(THU, [act(THU, 'trabajo', { end: '19:30' })], '18:00')).toBe('trabajo hasta las 19:30'));
  it('trabajo sin fin usa work_end', () => {
    expect(longDayReason(THU, [act(THU, 'trabajo')], '19:00')).toBe('trabajo hasta las 19:00');
    expect(longDayReason(THU, [act(THU, 'trabajo')], '18:00')).toBeNull();
  });
  it('solo mira ese día', () => expect(longDayReason(THU, [act(WED, 'cirugia')], '18:00')).toBeNull());
});

describe('sessionToVolume', () => {
  const pe = (id: string, extra: Partial<PlannedExercise>): PlannedExercise => ({
    hueco: 1, slot: 'principal_gluteo', id, nombre: id, grupos: ['gluteo'], patron: 'bisagra', series: 4, reps: [6, 8], descanso: 150,
    kg: null, lastre: false, opciones: [id], motivos: ['x'], manual: false, ...extra,
  });
  const plan: SessionPlan = { day: TUE, suave: null, cabecera: [], calentamiento: '', minutos: 48, ejercicios: [pe('hip_thrust', {}), pe('press_estricto', { hueco: 3, grupos: ['hombro'], patron: 'empuje' })] };
  it('una entrada por ejercicio con series registradas', () => {
    const sets = [0, 1, 2].map(i => ({ exercise: 'hip_thrust', setIdx: i, kg: 80, reps: 8 }));
    expect(sessionToVolume(TUE, plan, sets)).toEqual([{ day: TUE, blockType: 'fuerza', pattern: 'bisagra', groups: ['gluteo'], sets: 3 }]);
  });
});
