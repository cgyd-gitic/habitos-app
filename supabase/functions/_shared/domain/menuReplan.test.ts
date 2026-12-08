import { describe, expect, it } from 'vitest';
import { DEFAULT_DIET, planMenu, type DayInfo, type MenuPlan } from './menuPlan';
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
    expect(p.compra).toEqual(stored.compra);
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
});
