import { describe, expect, it } from 'vitest';
import { DEFAULT_DIET, mealItems, planMenu, type DayInfo, type MenuPlan } from './menuPlan';
import { replanFrom } from './menuReplan';

const WS = '2027-01-04'; // lunes
const DAYS = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
const week = (over: Partial<Record<number, Partial<DayInfo>>> = {}): DayInfo[] =>
  DAYS.map((day, i) => ({ day, kind: i < 5 ? 'trabajo' : 'libre', earlyBox: i === 0 || i === 3, ...over[i] }));
const T = { proteinG: 145, kcal: 2900 };
const make = (days: DayInfo[], noBatch = false): MenuPlan =>
  planMenu({ weekStart: WS, days, prefs: DEFAULT_DIET, targets: T, history: [], seed: WS, noBatch });
const TODAY = '2027-01-06'; // miércoles

describe('replanFrom', () => {
  const stored = make(week());
  it('con el batch: noBatch no cocina bases y todo lo de casa es fresco', () => {
    const fresh = make(week().filter(d => d.day >= TODAY), true);
    expect(fresh.batch.items).toEqual([]);
    expect(fresh.days.flatMap(d => d.meals).some(m => m.origen === 'nevera' || m.origen === 'congelador')).toBe(false);
  });

  it('un congreso el jueves y viernes: solo cambian esos días; lo pasado, el resto y el batch se quedan', () => {
    const changed = week({ 3: { kind: 'congreso' }, 4: { kind: 'congreso' } });
    const fresh = make(changed.filter(d => d.day >= TODAY), true);
    const r = replanFrom(stored, fresh, TODAY);
    expect(r.cambios).toEqual(['2027-01-07', '2027-01-08']);
    const p = r.plan;
    expect(p.ajustadoDesde).toBe(TODAY);
    for (const d of ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-09', '2027-01-10'])
      expect(p.days.find(x => x.day === d), d).toEqual(stored.days.find(x => x.day === d));
    expect(p.days.find(x => x.day === '2027-01-07')!.meals.find(m => m.slot === 'comida')!.origen).toBe('fuera');
    expect(p.batch).toEqual(stored.batch);
    expect(p.avisos.at(-1)).toBe('Menú reajustado desde el miércoles 6: cambian jueves 7 y viernes 8. En Compra sale solo lo que falta.');
  });

  it('un día que ya pasó no se toca aunque haya cambiado', () => {
    const changed = week({ 0: { kind: 'congreso' } });
    const fresh = make(changed.filter(d => d.day >= TODAY), true);
    const r = replanFrom(stored, fresh, TODAY);
    expect(r.cambios).toEqual([]);
    expect(r.plan).toBe(stored);
  });

  it('un congreso que se cancela: el día pasa a tener comida fresca', () => {
    const withCongress = make(week({ 3: { kind: 'congreso' } }));
    const fresh = make(week().filter(d => d.day >= TODAY), true);
    const r = replanFrom(withCongress, fresh, TODAY);
    expect(r.cambios).toEqual(['2027-01-07']);
    const comida = r.plan.days.find(x => x.day === '2027-01-07')!.meals.find(m => m.slot === 'comida')!;
    expect(comida.origen).toBe('fresco');
    expect(comida.recipeId).toBeTruthy();
  });

  it('planes antiguos sin tipos de día: compara la forma de las comidas', () => {
    const old = { ...stored, dayInfo: undefined };
    const fresh = make(week({ 4: { kind: 'congreso' } }).filter(d => d.day >= TODAY), true);
    expect(replanFrom(old, fresh, TODAY).cambios).toEqual(['2027-01-08']);
  });

  it.each([
    ['congreso', week({ 3: { kind: 'congreso' }, 4: { kind: 'congreso' } })],
    ['libre', week({ 2: { kind: 'libre' }, 3: { kind: 'libre' }, 4: { kind: 'libre' } })],
  ])('la compra incluye todo lo que piden los días nuevos (%s)', (_n, changed) => {
    const r = replanFrom(stored, make(changed.filter(d => d.day >= TODAY), true), TODAY);
    expect(r.cambios.length).toBeGreaterThan(0);
    const listed = new Set(r.plan.compra.map(c => c.ingredientId));
    for (const d of r.plan.days.filter(x => r.cambios.includes(x.day)))
      for (const m of d.meals.filter(x => x.recipeId && x.origen !== 'fuera'))
        for (const it of mealItems(m, DEFAULT_DIET)) expect(listed.has(it.ingredientId), `${d.day} ${it.ingredientId}`).toBe(true);
  });

  it('una cirugía a mitad de semana come los tuppers ya cocinados de ese día, no cocina', () => {
    const changed = week({ 3: { kind: 'cirugia_d1' }, 4: { kind: 'cirugia_seguimiento' } });
    const r = replanFrom(stored, make(changed.filter(d => d.day >= TODAY), true), TODAY);
    expect(r.cambios).toEqual(['2027-01-07', '2027-01-08']);
    const storedTuppers = stored.days.filter(d => r.cambios.includes(d.day))
      .flatMap(d => d.meals.filter(m => m.origen === 'nevera' || m.origen === 'congelador'));
    expect(storedTuppers.length).toBeGreaterThan(0);
    const newTuppers = r.plan.days.filter(d => r.cambios.includes(d.day))
      .flatMap(d => d.meals.filter(m => m.origen === 'nevera' || m.origen === 'congelador'));
    expect(newTuppers.map(m => m.recipeId).sort()).toEqual(storedTuppers.map(m => m.recipeId).sort());
    const jueves = r.plan.days.find(d => d.day === '2027-01-07')!;
    expect(jueves.meals.find(m => m.slot === 'comida')!.origen).not.toBe('fresco');
    expect(r.plan.batch).toEqual(stored.batch);
  });
});
