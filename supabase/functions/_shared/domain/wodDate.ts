/** Día del WOD: el que dio Claude si cae en los últimos 7 días; si no, el último CrossFit planificado de esa ventana; si no, hoy. */
export function defaultWodDay(date: string | null, today: string, crossfitDays: string[]): string {
  const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 6);
  const from = d.toISOString().slice(0, 10);
  const inWindow = (x: string) => x >= from && x <= today;
  if (date && inWindow(date)) return date;
  return crossfitDays.filter(inWindow).sort().at(-1) ?? today;
}
