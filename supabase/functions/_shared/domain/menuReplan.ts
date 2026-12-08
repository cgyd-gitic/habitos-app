/**
 * Reajuste del menú a mitad de semana (§7.2 del diseño): si la semana cambia cuando ya ha empezado, no se rehace
 * el menú. Lo pasado, el batch ya cocinado y los días que no cambian de tipo se quedan; solo los días que
 * cambian toman las comidas de un plan sin batch. Los tuppers ya cocinados de esos días no se pierden: pasan
 * primero a los días de cirugía y después a las comidas frescas de los días que cambian. La compra se rehace con
 * los días nuevos (Compra resta la despensa y cuenta solo desde hoy, así que sale «lo que falta»).
 */
import { buildShopping, countPlants, type DayInfo, type Meal, type MenuDay, type MenuPlan } from './menuPlan.ts';
import { weekdayOf } from './week.ts';

const WEEKDAY = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const dayLabel = (day: string) => `${WEEKDAY[weekdayOf(day)]} ${Number(day.slice(8, 10))}`;
const listEs = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** Forma de un día para planes antiguos sin tipos guardados: qué comidas hay y cuáles son fuera. */
const shape = (d: MenuDay | undefined) =>
  (d?.meals ?? []).filter(m => m.slot !== 'refuerzo').map(m => `${m.slot}${m.origen === 'fuera' ? '!' : ''}`).join(',');
const sameInfo = (a: DayInfo | undefined, b: DayInfo | undefined) => !!a && !!b && a.kind === b.kind && a.earlyBox === b.earlyBox;

export function replanFrom(stored: MenuPlan, fresh: MenuPlan, from: string): { plan: MenuPlan; cambios: string[] } {
  const cambios = fresh.days
    .filter(f => f.day >= from)
    .filter(f => {
      const old = stored.days.find(d => d.day === f.day);
      if (stored.dayInfo) return !sameInfo(stored.dayInfo.find(x => x.day === f.day), fresh.dayInfo?.find(x => x.day === f.day));
      return shape(old) !== shape(f);
    })
    .map(f => f.day);
  if (!cambios.length) return { plan: stored, cambios };

  const isTupper = (m: Meal) => (m.origen === 'nevera' || m.origen === 'congelador') && !!m.recipeId;
  const freed = stored.days.filter(d => cambios.includes(d.day)).flatMap(d => d.meals.filter(isTupper));
  const days = stored.days.map(d => (cambios.includes(d.day)
    ? { ...fresh.days.find(f => f.day === d.day)!, meals: fresh.days.find(f => f.day === d.day)!.meals.map(m => ({ ...m })) }
    : d));
  const surgery = (day: string) => /^cirugia/.test(fresh.dayInfo?.find(x => x.day === day)?.kind ?? '');
  const holes = days.filter(d => cambios.includes(d.day))
    .flatMap(d => d.meals.map((m, idx) => ({ d, idx, m })))
    .filter(h => (h.m.slot === 'comida' || h.m.slot === 'cena') && h.m.origen === 'fresco')
    .sort((a, b) => Number(surgery(b.d.day)) - Number(surgery(a.d.day)) || (a.m.slot === 'comida' ? -1 : 1) - (b.m.slot === 'comida' ? -1 : 1) || a.d.day.localeCompare(b.d.day));
  holes.slice(0, freed.length).forEach((h, i) => { h.d.meals[h.idx] = { ...freed[i], slot: h.m.slot }; });
  const sobran = freed.length - Math.min(freed.length, holes.length);
  const dayInfo = stored.dayInfo
    ? stored.dayInfo.map(x => (cambios.includes(x.day) ? fresh.dayInfo?.find(f => f.day === x.day) ?? x : x))
    : undefined;
  const aviso = `Menú reajustado desde el ${dayLabel(from)}: cambian ${listEs(cambios.map(dayLabel))}. En Compra sale solo lo que falta.`;
  return {
    cambios,
    plan: {
      ...stored, days, ...(dayInfo ? { dayInfo } : {}),
      plantas: countPlants(days, stored.inputs.prefs),
      compra: buildShopping(days, stored.inputs.prefs),
      avisos: [...stored.avisos.filter(a => !a.startsWith('Menú reajustado') && !a.startsWith('Sobran')), aviso,
        ...(sobran > 0 ? [`Sobran ${sobran} ${sobran === 1 ? 'tupper ya cocinado' : 'tuppers ya cocinados'}: congélalos para la semana que viene.`] : [])],
      ajustadoDesde: from,
    },
  };
}
