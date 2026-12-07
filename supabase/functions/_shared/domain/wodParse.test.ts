import { describe, expect, it } from 'vitest';
import { extractJson, parseWodText } from './wodParse';

const REAL = '{"fecha":null,"bloques":[{"tipo":"otro","formato":"Warmup, 3 rondas","ejercicios":[{"nombre":"Snatch Grip RDL (PVC)","patron":"bisagra","grupos":["isquios","gluteo","espalda"],"series":3,"reps":"6","carga":"PVC"}]},{"tipo":"accesorio","formato":"Skill","ejercicios":[{"nombre":"Trapezius work","patron":"otro","grupos":["espalda"],"series":null,"reps":null,"carga":null}]},{"tipo":"otro","formato":"Trabajo Complementario, 3 sets","ejercicios":[{"nombre":"Muscle Snatch","patron":"olimpico","grupos":["hombro","espalda","gluteo"],"series":3,"reps":"6","carga":"60%"}]},{"tipo":"fuerza","formato":"A) Power Snatch","ejercicios":[{"nombre":"Power Snatch","patron":"olimpico","grupos":["gluteo","isquios","espalda","hombro","cuadriceps"],"series":7,"reps":"1x4, 3x3, 1x2, 2x2","carga":"70%, 75%, 80%, 85%"}]},{"tipo":"fuerza","formato":"B) complex","ejercicios":[{"nombre":"Snatch Pull","patron":"tiron","grupos":["espalda","gluteo","isquios"],"series":5,"reps":"1","carga":"70%"}]},{"tipo":"metcon","formato":"For time","ejercicios":[{"nombre":"Alternating DB Step Up","patron":"sentadilla","grupos":["cuadriceps","gluteo"],"series":4,"reps":"12","carga":null}]}]}';

const wrap = (ex: Record<string, unknown>, tipo = 'fuerza', extra: Record<string, unknown> = {}) =>
  JSON.stringify({ fecha: null, ...extra, bloques: [{ tipo, formato: 'f', ejercicios: [ex] }] });
const one = (ex: Record<string, unknown>, tipo?: string) => parseWodText(wrap({ nombre: 'Back Squat', patron: 'sentadilla', grupos: ['cuadriceps'], series: 5, reps: '5', carga: null, ...ex }, tipo))!.blocks[0];

describe('extractJson', () => {
  it('quita vallas de código', () => expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 }));
  it('ignora texto alrededor y llaves anidadas', () => expect(extractJson('Aquí está: {"a":{"b":2}} ¡suerte!')).toEqual({ a: { b: 2 } }));
  it('no se confunde con llaves dentro de cadenas', () => expect(extractJson('{"a":"}{"}')).toEqual({ a: '}{' }));
  it('devuelve null sin JSON o roto', () => {
    expect(extractJson('nada')).toBeNull();
    expect(extractJson('{roto')).toBeNull();
  });
});

describe('parseWodText', () => {
  it('lee la respuesta real de la prueba', () => {
    const w = parseWodText(REAL)!;
    expect(w.date).toBeNull();
    expect(w.blocks).toHaveLength(6);
    expect(w.blocks[3].exercises[0]).toEqual({ name: 'Power Snatch', pattern: 'olimpico', groups: ['gluteo', 'isquios', 'espalda', 'hombro', 'cuadriceps'], sets: 7, reps: '1x4, 3x3, 1x2, 2x2', load: '70%, 75%, 80%, 85%' });
    expect(w.blocks[5].type).toBe('metcon');
  });
  it('normaliza tipo, patrón y grupos fuera de lista', () => {
    expect(one({}, 'cardio').type).toBe('otro');
    expect(one({ patron: 'press' }).exercises[0].pattern).toBe('otro');
    expect(one({ grupos: ['gluteo', 'glúteos', 'gluteo', 'trapecio'] }).exercises[0].groups).toEqual(['gluteo']);
  });
  it('normaliza series, reps y carga', () => {
    const s = (v: unknown) => one({ series: v }).exercises[0].sets;
    expect(s('5')).toBe(5); expect(s(0)).toBeNull(); expect(s(250)).toBe(30); expect(s('5x5')).toBeNull(); expect(s(2.6)).toBe(3);
    expect(one({ reps: 5 }).exercises[0].reps).toBe('5');
    expect(one({ carga: '' }).exercises[0].load).toBeNull();
  });
  it('descarta ejercicios sin nombre y bloques vacíos', () => {
    const w = parseWodText(JSON.stringify({ fecha: null, bloques: [
      { tipo: 'fuerza', formato: 'a', ejercicios: [{ nombre: '  ', patron: 'otro', grupos: [] }] },
      { tipo: 'metcon', formato: 'b', ejercicios: [{ nombre: 'Burpee', patron: 'cardio', grupos: [] }, { patron: 'otro' }] },
    ] }))!;
    expect(w.blocks).toHaveLength(1);
    expect(w.blocks[0].exercises.map(e => e.name)).toEqual(['Burpee']);
  });
  it('descarta fechas imposibles (30 de febrero)', () => {
    expect(parseWodText(wrap({ nombre: 'A' }, 'fuerza', { fecha: '2026-02-30' }))!.date).toBeNull();
  });
  it('conserva una fecha válida y descarta otras', () => {
    expect(parseWodText(wrap({ nombre: 'A' }, 'fuerza', { fecha: '2026-12-08' }))!.date).toBe('2026-12-08');
    expect(parseWodText(wrap({ nombre: 'A' }, 'fuerza', { fecha: '8/12' }))!.date).toBeNull();
  });
  it('devuelve null si no queda ningún ejercicio o no hay JSON', () => {
    expect(parseWodText('{"fecha":null,"bloques":[]}')).toBeNull();
    expect(parseWodText('lo siento')).toBeNull();
  });
});
