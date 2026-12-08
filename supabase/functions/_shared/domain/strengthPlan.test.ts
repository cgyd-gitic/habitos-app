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

// ---- Task 4: reglas ----
import { buildSession, estimateMinutes, swapExercise, trimToTime, type PastStrength, type StrengthInputs } from './strengthPlan';
import { LATERAL_ID, byId } from './strengthCatalog';
import type { VolumeExercise } from './volume';
import type { Priority } from './volume';

const GROUP_OF: Record<Priority, VolumeExercise['groups']> = { pierna: ['cuadriceps'], gluteo: ['gluteo'], hombro_brazo: ['hombro'] };
const vol = (p: Priority, n: number, extra: Partial<VolumeExercise> = {}): VolumeExercise =>
  ({ day: TUE, blockType: 'fuerza', pattern: 'otro', groups: GROUP_OF[p], sets: n, ...extra });
const week = (pierna: number, gluteo: number, hb: number) => [vol('pierna', pierna), vol('gluteo', gluteo), vol('hombro_brazo', hb)];
const inp = (x: Partial<StrengthInputs> = {}): StrengthInputs => ({ day: THU, weekVolume: week(12, 12, 12), last48: [], history: [], sleepMin: null, longDay: null, ...x });
const h = (s: ReturnType<typeof buildSession>, hueco: number) => s.ejercicios.filter(e => e.hueco === hueco);
const one = (s: ReturnType<typeof buildSession>, hueco: number) => h(s, hueco)[0];
const past = (plan: ReturnType<typeof buildSession>, day = '2026-12-03', sets: PastStrength['sets'] = []): PastStrength => ({ day, plan, sets });

describe('buildSession', () => {
  it('estructura base: 6 ejercicios, rangos, descansos y 48 min', () => {
    const s = buildSession(inp());
    expect(s.ejercicios.map(e => [e.hueco, e.series, e.reps, e.descanso])).toEqual([
      [1, 4, [6, 8], 150], [2, 3, [8, 12], 120], [3, 3, [8, 12], 90], [4, 3, [10, 15], 0], [4, 3, [10, 15], 60], [5, 3, [10, 15], 75],
    ]);
    expect(h(s, 4).map(e => e.slot)).toEqual(['biceps', 'triceps']);
    expect(s.minutos).toBe(48);
    expect(estimateMinutes(s.ejercicios)).toBe(48);
    expect(s.day).toBe(THU);
    for (const e of s.ejercicios) expect(e.motivos.length, e.id).toBeGreaterThan(0);
    expect(s.calentamiento).toContain(one(s, 1).nombre);
  });
  it('regla 1: el grupo más retrasado va al hueco 1, con su motivo', () => {
    const s = buildSession(inp({ weekVolume: week(12, 6, 12) }));
    expect(one(s, 1).slot).toBe('principal_gluteo');
    expect(one(s, 2).slot).toBe('principal_pierna');
    expect(one(s, 5).slot).toBe('acc_gluteo');
    expect(one(s, 1).motivos).toContain('Glúteo lleva 6 series esta semana (objetivo 10–20): va como principal.');
  });
  it('regla 1: empate → el que no fue principal la última vez', () => {
    const prev = buildSession(inp({ weekVolume: week(12, 6, 12) }));
    const s = buildSession(inp({ weekVolume: week(8, 8, 12), history: [past(prev)] }));
    expect(one(s, 1).slot).toBe('principal_pierna');
  });
  it('regla 2: +1 a un solo ejercicio, el del prioritario más lejos de 10', () => {
    const s = buildSession(inp({ weekVolume: week(9, 12, 2) }));
    expect(s.ejercicios.map(e => e.series)).toEqual([4, 3, 4, 3, 3, 3]);
  });
  it('regla 2: +1 en el principal de pierna o glúteo, máximo 5', () => {
    const s = buildSession(inp({ weekVolume: week(2, 12, 12) }));
    expect(one(s, 1).slot).toBe('principal_pierna');
    expect(one(s, 1).series).toBe(5);
  });
  it('pierna y glúteo por encima de 20 → manda hombro/brazo y la pierna se queda en un accesorio corto', () => {
    const s = buildSession(inp({ weekVolume: week(25, 22, 12) }));
    expect(s.ejercicios.map(e => e.slot)).toEqual(['hombro', 'hombro', 'biceps', 'triceps', 'acc_gluteo']);
    expect(one(s, 1).id).not.toBe(LATERAL_ID);
    expect(one(s, 3).id).toBe(LATERAL_ID);
    expect(h(s, 4).map(e => e.series)).toEqual([4, 4]);
    expect(one(s, 5).series).toBe(2);
    expect(one(s, 1).motivos[0]).toBe('Pierna (25) y glúteo (22) ya pasan de 20 series esta semana: hoy manda hombro/brazo (12).');
    expect(s.cabecera.some(c => /hoy manda hombro\/brazo/.test(c))).toBe(true);
    expect(s.cabecera.some(c => /^En las 48 h antes de la sesión: /.test(c))).toBe(true);
    expect(s.calentamiento).toContain(one(s, 1).nombre);
    expect(s.minutos).toBeLessThanOrEqual(60);
  });
  it('… y si el hombro viene cargado de las últimas 48 h, sin press: laterales y brazo', () => {
    const s = buildSession(inp({ weekVolume: week(25, 22, 12), last48: [vol('hombro_brazo', 4, { day: WED })] }));
    expect(s.ejercicios.map(e => e.id)).not.toContain('press_estricto');
    expect(s.ejercicios.filter(e => e.slot === 'hombro').map(e => e.id)).toEqual([LATERAL_ID]);
    expect(s.ejercicios.map(e => e.slot)).toContain('acc_gluteo');
  });
  it('solo uno de los dos pasa de 20 → sin segundo principal de ese grupo; el tiempo va a hombro', () => {
    const s = buildSession(inp({ weekVolume: week(14, 24, 12) }));
    expect(one(s, 1).slot).toBe('principal_pierna');
    expect(h(s, 2)).toEqual([]);
    expect(one(s, 3).series).toBe(4);
    expect(one(s, 3).motivos.some(m => m === '+1 serie: glúteo ya pasa de 20 esta semana y hoy no lleva segundo principal.')).toBe(true);
    expect(one(s, 5).slot).toBe('acc_pierna');
  });
  it('si todo pasa de 20, pierna y glúteo siguen mandando, con menos series', () => {
    const s = buildSession(inp({ weekVolume: week(25, 22, 23) }));
    expect(one(s, 1).slot).toBe('principal_gluteo');
    expect(one(s, 2).slot).toBe('principal_pierna');
    expect(one(s, 5).series).toBe(2);
    expect(h(s, 4).map(e => e.series)).toEqual([2, 2]);
  });
  it('regla 2: hombro/brazo por encima de 20 → −1 en los dos del hueco 4', () => {
    const s = buildSession(inp({ weekVolume: week(12, 12, 22) }));
    expect(h(s, 4).map(e => e.series)).toEqual([2, 2]);
    expect(one(s, 3).series).toBe(3);
  });
  it('regla 3: sentadilla pesada en 48 h → huecos 1, 2 y 5 no axiales, y lo explica', () => {
    const s = buildSession(inp({ last48: [vol('pierna', 3, { pattern: 'sentadilla', day: WED })] }));
    for (const n of [1, 2, 5]) {
      expect(byId(one(s, n).id)!.axial, `hueco ${n}`).toBe(false);
      expect(one(s, n).motivos.some(m => /espalda/.test(m))).toBe(true);
    }
  });
  it('regla 3: en metcon no cuenta como pesado', () => {
    const s = buildSession(inp({ last48: [vol('pierna', 2.5, { pattern: 'sentadilla', blockType: 'metcon' })] }));
    expect(s.ejercicios.some(e => byId(e.id)!.axial)).toBe(true);
  });
  it('regla 3: hombro cargado en 48 h → elevaciones laterales', () => {
    const s = buildSession(inp({ last48: [vol('hombro_brazo', 3)] }));
    expect(one(s, 3).id).toBe(LATERAL_ID);
  });
  it('regla 4: el hueco 1 no repite el principal de la última sesión', () => {
    const prev = buildSession(inp({ weekVolume: week(6, 12, 12) }));
    expect(one(prev, 1).id).toBe('back_squat');
    const s = buildSession(inp({ weekVolume: week(6, 12, 12), history: [past(prev)] }));
    expect(one(s, 1).slot).toBe('principal_pierna');
    expect(one(s, 1).id).not.toBe('back_squat');
  });
  it('regla 5: sueño corto → versión suave, −1 serie y sin subir peso', () => {
    const prev = buildSession(inp({ weekVolume: week(6, 12, 12) })); // la última vez el principal fue pierna
    const sets = [0, 1, 2, 3].map(i => ({ exercise: 'hip_thrust', setIdx: i, kg: 80, reps: 8 }));
    const hist = [past(prev, '2026-12-03', sets)];
    const s = buildSession(inp({ weekVolume: week(12, 6, 12), sleepMin: 340, history: hist }));
    expect(one(s, 1).id).toBe('hip_thrust');
    expect(s.suave).toBe('dormiste 5 h 40');
    expect(s.cabecera[0]).toContain('Versión suave');
    expect(s.ejercicios.map(e => e.series)).toEqual([4, 2, 2, 2, 2, 2]); // glúteo 6 → +1 en el hueco 1, luego −1 suave
    expect(one(s, 1).kg).toBe(80);
    const normal = buildSession(inp({ weekVolume: week(12, 6, 12), history: hist }));
    expect(one(normal, 1).kg).toBe(82.5);
  });
  it('regla 5: jornada larga y sin dato de sueño', () => {
    expect(buildSession(inp({ longDay: 'cirugía' })).suave).toBe('cirugía');
    expect(buildSession(inp({ sleepMin: null })).suave).toBeNull();
    expect(buildSession(inp({ sleepMin: 420 })).suave).toBeNull();
  });
  it('mínimos: nada baja de 2 series aunque se junten todas las reglas', () => {
    const s = buildSession(inp({ weekVolume: week(25, 25, 0), sleepMin: 300 }));
    for (const e of s.ejercicios) expect(e.series).toBeGreaterThanOrEqual(2);
    expect(s.minutos).toBeLessThanOrEqual(60);
  });
  it('regla 6: trimToTime recorta primero el hueco 5 y después el 4', () => {
    const s = buildSession(inp());
    const big = s.ejercicios.map(e => ({ ...e, series: 5, descanso: 200 }));
    const t = trimToTime(big, 60);
    const by = (n: number) => t.filter(e => e.hueco === n).map(e => e.series);
    expect(by(5)).toEqual([2]);
    expect(by(4)).toEqual([2, 2]);
    expect(by(1)).toEqual([5]);
    expect(t.find(e => e.hueco === 5)!.motivos.some(m => /60 min/.test(m))).toBe(true);
  });
  it('congreso sin material: todos los ejercicios y sus opciones a peso corporal, y lo dice', () => {
    const s = buildSession(inp({ longDay: 'congreso', equipment: 'nada', last48: [vol('hombro_brazo', 3)] }));
    for (const e of s.ejercicios) {
      expect(byId(e.id)!.kit, e.id).toBe('nada');
      for (const o of e.opciones) expect(byId(o)!.kit, o).toBe('nada');
      expect(e.kg).toBeNull();
    }
    expect(s.cabecera).toContain('Congreso sin material: ejercicios con tu peso corporal.');
    expect(s.suave).toBe('congreso');
  });
  it('congreso con mancuernas: nada de barra ni rack, y las laterales siguen valiendo', () => {
    const s = buildSession(inp({ longDay: 'congreso', equipment: 'mancuernas', last48: [vol('hombro_brazo', 3)] }));
    for (const e of s.ejercicios) expect(['mancuernas', 'nada'], e.id).toContain(byId(e.id)!.kit);
    expect(one(s, 3).id).toBe(LATERAL_ID);
    expect(s.cabecera).toContain('Congreso con mancuernas: ejercicios con mancuernas o sin material.');
  });
  it('sin material y con carga pesada en 48 h, sigue habiendo ejercicio en cada hueco', () => {
    const s = buildSession(inp({ equipment: 'nada', last48: [vol('pierna', 6, { pattern: 'sentadilla', blockType: 'fuerza' })] }));
    expect(s.ejercicios.length).toBeGreaterThanOrEqual(5);
  });
  it('sin WOD en la semana lo dice en la cabecera', () => {
    expect(buildSession(inp({ weekVolume: [] })).cabecera).toContain('Sin WOD esta semana: volumen 0.');
  });
});

describe('swapExercise', () => {
  it('pasa a la siguiente opción del hueco, con motivo manual y peso nuevo', () => {
    const s = buildSession(inp({ weekVolume: week(6, 12, 12) }));
    const i = s.ejercicios.findIndex(e => e.hueco === 1);
    const first = s.ejercicios[i];
    const next = swapExercise(s, i, []);
    const e = next.ejercicios[i];
    expect(e.id).toBe(first.opciones[1]);
    expect(e.manual).toBe(true);
    expect(e.motivos[0]).toMatch(/^Cambio manual/);
    expect(e.kg).toBeNull();
    expect(next.ejercicios.filter((_, k) => k !== i)).toEqual(s.ejercicios.filter((_, k) => k !== i));
    expect(next.day).toBe(s.day);
    let cur = s;
    for (let k = 0; k < first.opciones.length; k++) cur = swapExercise(cur, i, []);
    expect(cur.ejercicios[i].id).toBe(first.id);
  });
});
