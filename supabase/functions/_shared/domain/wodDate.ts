/** Día del WOD: el que dio Claude si cae en los últimos 7 días; si no, el último CrossFit planificado de esa ventana; si no, hoy. */
export function defaultWodDay(date: string | null, today: string, crossfitDays: string[]): string {
  const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 6);
  const from = d.toISOString().slice(0, 10);
  const inWindow = (x: string) => x >= from && x <= today;
  if (date && inWindow(date)) return date;
  return crossfitDays.filter(inWindow).sort().at(-1) ?? today;
}

const CF = ['crossfit', 'cf_equipo'];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const at = (day: string, delta: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + delta); return d; };

/** Días con CrossFit en los últimos 7 días (hoy incluido): del plan guardado si su semana existe; si no, de la semana tipo (1 = lunes). */
export function crossfitDays(today: string, planned: { day: string; kind: string }[], plannedWeekStarts: string[], template: Record<number, { kind: string }[]>): string[] {
  const out: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = at(today, -i), day = iso(d);
    const wd = ((d.getUTCDay() + 6) % 7) + 1;
    const weekStart = iso(at(day, -(wd - 1)));
    const acts = plannedWeekStarts.includes(weekStart) ? planned.filter(a => a.day === day) : (template[wd] ?? []);
    if (acts.some(a => CF.includes(a.kind))) out.push(day);
  }
  return out;
}
