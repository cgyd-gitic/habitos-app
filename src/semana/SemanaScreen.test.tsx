import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SemanaScreen, type SemanaDeps } from './SemanaScreen';
import type { Activity, ActivityKind } from '@domain/activities.ts';

let n = 0;
const a = (kind: ActivityKind, extra: Partial<Activity> = {}): Activity =>
  ({ id: `t${n++}`, day: '', kind, optional: false, details: {}, ...extra });
const TEMPLATE: Record<number, Activity[]> = {
  1: [a('crossfit'), a('trabajo'), a('clase')], 2: [a('crossfit'), a('trabajo')], 3: [a('crossfit'), a('trabajo'), a('clase')],
  4: [a('crossfit'), a('trabajo'), a('fuerza')], 5: [a('cf_equipo'), a('crossfit', { start: '08:00', end: '09:00' }), a('trabajo'), a('clase')],
  6: [a('cf_equipo', { optional: true })], 7: [],
};
interface Fixture { template: Record<number, Activity[]>; blocks: Activity[] }
const EMPTY_WEEK: Fixture = { template: {}, blocks: [] };
const TEMPLATE_WEEK: Fixture = { template: TEMPLATE, blocks: [] };
const WEEK_WITH_SURGERY_WED: Fixture = { template: TEMPLATE, blocks: [a('cirugia', { day: '2026-12-09', blockId: 'b1', details: { followUpDays: 6 } })] };

function renderSemana(f: Fixture, over: Partial<SemanaDeps> = {}, props: { weekStart?: string; today?: string } = {}) {
  const deps: SemanaDeps = {
    loadWeek: async () => ({ plan: null, activities: [], blocks: f.blocks, contexts: {} }),
    loadTemplate: async () => f.template,
    saveWeek: vi.fn().mockResolvedValue({ id: 'p', week_start: '2026-12-07', version: 1 }),
    saveSpecialDays: vi.fn().mockResolvedValue({ id: 'p', week_start: '2026-12-14', version: 1 }),
    generateWeek: vi.fn().mockResolvedValue({ count: 0 }),
    ...over,
  };
  render(<SemanaScreen weekStart={props.weekStart ?? '2026-12-07'} today={props.today ?? '2026-12-07'} deps={deps} />);
  return deps;
}

// Colocar = tocar la etiqueta de la bandeja y después el día (mismo manejador que el arrastre con el dedo).
async function keyboardDrag(source: HTMLElement, target: HTMLElement) {
  await userEvent.click(source);
  await userEvent.click(target);
}

test('arrastrar CrossFit al martes crea la etiqueta sin hora visible', async () => {
  renderSemana(EMPTY_WEEK);
  await keyboardDrag(await screen.findByRole('button', { name: 'CrossFit' }), screen.getByTestId('day-2026-12-08'));
  const day = within(screen.getByTestId('day-2026-12-08'));
  expect(day.getByText('CrossFit')).toBeVisible();
  expect(day.queryByText('07:00')).toBeNull();
  expect(day.getByRole('button', { name: 'Detalles de CrossFit' })).toBeVisible();
});

test('ⓘ de cirugía: dejar 0 días de seguimiento devuelve el Trabajo al viernes', async () => {
  renderSemana(WEEK_WITH_SURGERY_WED);
  expect(await within(await screen.findByTestId('day-2026-12-11')).findByText(/seguimiento/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Detalles de Cirugía experimental' }));
  for (let i = 0; i < 6; i++) await userEvent.click(screen.getByRole('button', { name: 'Menos días' }));
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  const fri = within(screen.getByTestId('day-2026-12-11'));
  expect(fri.queryByText(/seguimiento/)).toBeNull();
  expect(fri.getByText('Trabajo')).toBeVisible();
});

test('Festivo convive con CrossFit', async () => {
  renderSemana(TEMPLATE_WEEK);
  await keyboardDrag(await screen.findByRole('button', { name: 'Festivo' }), screen.getByTestId('day-2026-12-08'));
  const d = within(screen.getByTestId('day-2026-12-08'));
  expect(d.getByText('Festivo')).toBeVisible();
  expect(d.getByText('CrossFit')).toBeVisible();
});

test('Generar semana guarda y muestra el número de avisos', async () => {
  const gen = vi.fn().mockResolvedValue({ count: 42 });
  const deps = renderSemana(TEMPLATE_WEEK, { generateWeek: gen });
  await userEvent.click(await screen.findByRole('button', { name: /Generar semana/ }));
  expect(await screen.findByText('Semana lista · 42 avisos programados')).toBeVisible();
  expect(deps.saveWeek).toHaveBeenCalledWith('2026-12-07', expect.any(Array), {});
  expect(gen).toHaveBeenCalledWith('2026-12-07');
});

test('si también se generó el menú, el estado lo dice', async () => {
  renderSemana(TEMPLATE_WEEK, { generateWeek: vi.fn().mockResolvedValue({ count: 12, menu: true }) });
  await userEvent.click(await screen.findByRole('button', { name: /Generar semana/ }));
  expect(await screen.findByText('Semana lista · 12 avisos y menú')).toBeVisible();
});

test('a mitad de semana el estado dice que el menú se reajustó desde hoy', async () => {
  renderSemana(TEMPLATE_WEEK, { generateWeek: vi.fn().mockResolvedValue({ count: 12, menu: true, replanned: true }) });
  await userEvent.click(await screen.findByRole('button', { name: /Generar semana/ }));
  expect(await screen.findByText('Semana lista · 12 avisos y menú reajustado desde hoy (mira Compra)')).toBeVisible();
});

test('una cirugía arrastrada se guarda como cabecera con 6 días de seguimiento', async () => {
  const deps = renderSemana(EMPTY_WEEK);
  await keyboardDrag(await screen.findByRole('button', { name: 'Cirugía' }), screen.getByTestId('day-2026-12-09'));
  await userEvent.click(screen.getByRole('button', { name: /Generar semana/ }));
  const saved = (deps.saveWeek as ReturnType<typeof vi.fn>).mock.calls[0][1] as Activity[];
  expect(saved.filter(x => x.kind === 'cirugia')).toEqual([expect.objectContaining({ day: '2026-12-09', details: expect.objectContaining({ followUpDays: 6 }) })]);
});

test('repaso de la semana que acaba antes de planificar la siguiente', async () => {
  const loadReview = vi.fn(async () => ({
    sleepAvgMin: 410, sleepNights: 5, trainingsDone: 4, trainingsPlanned: 5, personsContacted: 2, meTimeCount: 1,
    supplementsTaken: 6, supplementsExpected: 7, weight: { avgKg: 78.3, prevAvgKg: 78, pctPerWeek: 0.38, status: 'en_rango' as const },
  }));
  renderSemana(TEMPLATE_WEEK, { loadReview }, { weekStart: '2026-12-07', today: '2026-12-08' });
  expect(await screen.findByText('Esta semana, hasta hoy · 7–13 dic')).toBeVisible();
  expect(loadReview).toHaveBeenCalledWith('2026-12-07', '2026-12-08');
  expect(screen.getByText('6 h 50')).toBeVisible();
  expect(screen.getByText('4 de 5')).toBeVisible();
  expect(screen.getByText('6 de 7')).toBeVisible();
  expect(screen.getByText('+0,38 %')).toBeVisible();
});

test('al planificar la semana siguiente, el repaso sigue siendo el de esta semana', async () => {
  const loadReview = vi.fn(async () => ({
    sleepAvgMin: null, sleepNights: 0, trainingsDone: 2, trainingsPlanned: 3, personsContacted: 0, meTimeCount: 0,
    supplementsTaken: 0, supplementsExpected: 0, weight: null,
  }));
  renderSemana(TEMPLATE_WEEK, { loadReview }, { weekStart: '2026-12-14', today: '2026-12-12' });
  expect(await screen.findByText('Esta semana, hasta hoy · 7–13 dic')).toBeVisible();
  expect(loadReview).toHaveBeenCalledWith('2026-12-07', '2026-12-12');
  expect(screen.getByText('2 de 3')).toBeVisible();
});

test('sin datos de Salud el repaso lo dice en vez de mostrar ceros', async () => {
  renderSemana(TEMPLATE_WEEK, { loadReview: async () => ({
    sleepAvgMin: null, sleepNights: 0, trainingsDone: null, trainingsPlanned: 5, personsContacted: 0, meTimeCount: 0,
    supplementsTaken: 0, supplementsExpected: 0, weight: null,
  }) });
  expect(await screen.findByText(/^Esta semana, hasta hoy/)).toBeVisible();
  expect(screen.getAllByText('sin datos').length).toBeGreaterThanOrEqual(2);
});

test('«Lo que dicen tus datos» muestra los patrones con su solidez y en cuántos días se basan', async () => {
  const loadPatterns = vi.fn(async () => ({ daysWithData: 60, insights: [
    { id: 'cafeina_tarde', text: 'Los días con cafeína después de las 14:00 duermes 40 min menos esa noche (30 días).', diff: -40, nWith: 12, nWithout: 18, strength: 'probable' as const },
    { id: 'entreno', text: 'La mañana después de entrenar tu VFC es 4 ms más baja (40 días).', diff: -4, nWith: 20, nWithout: 20, strength: 'indicio' as const },
  ] }));
  renderSemana(TEMPLATE_WEEK, { loadPatterns });
  expect(await screen.findByText('Lo que dicen tus datos')).toBeVisible();
  expect(loadPatterns).toHaveBeenCalled();
  expect(screen.getByText(/duermes 40 min menos/)).toBeVisible();
  expect(screen.getByText('Probable')).toBeVisible();
  expect(screen.getByText('Indicio')).toBeVisible();
  expect(screen.getByText(/60 días de datos/)).toBeVisible();
});

test('con pocos datos dice cuánto lleva aprendiendo', async () => {
  renderSemana(TEMPLATE_WEEK, { loadPatterns: async () => ({ daysWithData: 5, insights: [] }) });
  expect(await screen.findByText(/Llevo 5 días aprendiendo; con 14 empiezo a buscar patrones/)).toBeVisible();
});

// ── Semanas futuras ──────────────────────────────────────────────────────────
const WED = { today: '2026-12-09' };

test('la flecha › lleva a la semana siguiente, que es lejana en miércoles', async () => {
  renderSemana(TEMPLATE_WEEK, {}, WED);
  await screen.findByRole('button', { name: 'Generar semana →' });
  await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
  expect(await screen.findByRole('button', { name: 'Guardar días especiales' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Generar semana →' })).not.toBeInTheDocument();
  expect(screen.getByText(/Planifica 14–20 dic/)).toBeInTheDocument();
  const tray = ['Festivo', 'Vacaciones', 'Cirugía', 'Congreso'];
  tray.forEach(l => expect(screen.getByRole('button', { name: l })).toBeInTheDocument());
  ['CrossFit', 'Trabajo', 'Fuerza', 'Tiempo para ti'].forEach(l => expect(screen.queryByRole('button', { name: l })).not.toBeInTheDocument());
  // La plantilla se ve, pero no se puede abrir.
  expect(within(screen.getByTestId('day-2026-12-14')).getByText('CrossFit')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Detalles de/ })).not.toBeInTheDocument();
});

test('‹ está desactivada en la semana actual', async () => {
  renderSemana(TEMPLATE_WEEK, {}, WED);
  await screen.findByRole('button', { name: 'Generar semana →' });
  expect(screen.getByRole('button', { name: 'Semana anterior' })).toBeDisabled();
});

test('en sábado la semana siguiente es generable', async () => {
  renderSemana(TEMPLATE_WEEK, {}, { today: '2026-12-12', weekStart: '2026-12-14' });
  expect(await screen.findByRole('button', { name: 'Generar semana →' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Semana anterior' })).toBeEnabled();
});

test('guardar días especiales llama a saveSpecialDays solo con bloques propios y contextos', async () => {
  const deps = renderSemana(TEMPLATE_WEEK, {}, { ...WED, weekStart: '2026-12-14' });
  await screen.findByRole('button', { name: 'Guardar días especiales' });
  await keyboardDrag(screen.getByRole('button', { name: 'Vacaciones' }), screen.getByTestId('day-2026-12-15'));
  await userEvent.click(screen.getByRole('button', { name: 'Guardar días especiales' }));
  expect(deps.saveSpecialDays).toHaveBeenCalledWith('2026-12-14', [], { '2026-12-15': 'vacaciones' });
  expect(deps.saveWeek).not.toHaveBeenCalled();
  expect(deps.generateWeek).not.toHaveBeenCalled();
  expect(await screen.findByText('Días especiales guardados')).toBeInTheDocument();
});

test('cambiar de semana con cambios sin guardar pide confirmación; cancelar se queda', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  renderSemana(TEMPLATE_WEEK, {}, WED);
  await screen.findByRole('button', { name: 'Generar semana →' });
  await keyboardDrag(screen.getByRole('button', { name: 'Festivo' }), screen.getByTestId('day-2026-12-08'));
  await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
  expect(confirm).toHaveBeenCalledWith('Tienes cambios sin guardar en esta semana. ¿Salir sin guardar?');
  expect(screen.getByText(/Planifica 7–13 dic/)).toBeInTheDocument();
  confirm.mockRestore();
});

test('sin cambios, cambiar de semana no pide confirmación', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  renderSemana(TEMPLATE_WEEK, {}, WED);
  await screen.findByRole('button', { name: 'Generar semana →' });
  await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
  expect(confirm).not.toHaveBeenCalled();
  expect(await screen.findByText(/Planifica 14–20 dic/)).toBeInTheDocument();
  confirm.mockRestore();
});

test('una semana lejana con cirugía de la semana anterior no la guarda como propia', async () => {
  const prevSurgery: Fixture = { template: TEMPLATE, blocks: [a('cirugia', { day: '2026-12-11', blockId: 'b9', details: { followUpDays: 6 } })] };
  const deps = renderSemana(prevSurgery, {}, { ...WED, weekStart: '2026-12-14' });
  await userEvent.click(await screen.findByRole('button', { name: 'Guardar días especiales' }));
  expect(deps.saveSpecialDays).toHaveBeenCalledWith('2026-12-14', [], {});
});

test('las flechas se desactivan mientras se guarda, para no mezclar semanas', async () => {
  let resolve!: (v: { id: string; week_start: string; version: number }) => void;
  const saveSpecialDays = vi.fn(() => new Promise<{ id: string; week_start: string; version: number }>(r => { resolve = r; }));
  renderSemana(TEMPLATE_WEEK, { saveSpecialDays }, { ...WED, weekStart: '2026-12-14' });
  await userEvent.click(await screen.findByRole('button', { name: 'Guardar días especiales' }));
  expect(screen.getByRole('button', { name: 'Semana siguiente' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Semana anterior' })).toBeDisabled();
  resolve({ id: 'p', week_start: '2026-12-14', version: 1 });
  expect(await screen.findByText('Días especiales guardados')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Semana siguiente' })).toBeEnabled();
});

test('aceptar la confirmación cambia de semana', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  renderSemana(TEMPLATE_WEEK, {}, WED);
  await screen.findByRole('button', { name: 'Generar semana →' });
  await keyboardDrag(screen.getByRole('button', { name: 'Festivo' }), screen.getByTestId('day-2026-12-08'));
  await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(await screen.findByText(/Planifica 14–20 dic/)).toBeInTheDocument();
  confirm.mockRestore();
});

test('una semana generable con solo días especiales muestra la plantilla más sus días especiales', async () => {
  const surgery = a('cirugia', { day: '2026-12-16', blockId: 'b5', details: { followUpDays: 0 } });
  renderSemana(TEMPLATE_WEEK, {
    loadWeek: async () => ({ plan: null, activities: [], blocks: [surgery], contexts: { '2026-12-15': 'vacaciones' }, specialsOnly: true }),
  }, { today: '2026-12-12', weekStart: '2026-12-14' });
  await screen.findByRole('button', { name: 'Generar semana →' });
  const mon = within(screen.getByTestId('day-2026-12-14'));
  expect(mon.getByText('CrossFit')).toBeInTheDocument();
  expect(mon.getByText('Trabajo')).toBeInTheDocument();
  const tue = within(screen.getByTestId('day-2026-12-15'));
  expect(tue.getByText('Vacaciones')).toBeInTheDocument();
  expect(tue.queryByText('Trabajo')).not.toBeInTheDocument();
  expect(within(screen.getByTestId('day-2026-12-16')).getByText('Cirugía experimental')).toBeInTheDocument();
});

test('los patrones se piden con la fecha de la pantalla', async () => {
  const loadPatterns = vi.fn().mockResolvedValue({ daysWithData: 5, insights: [] });
  renderSemana(TEMPLATE_WEEK, { loadPatterns }, { today: '2026-12-09' });
  await screen.findByRole('button', { name: 'Generar semana →' });
  expect(loadPatterns).toHaveBeenCalledWith('2026-12-09');
});

test('la revisión de raciones sale bajo el repaso y guarda lo que eliges', async () => {
  const loadRation = vi.fn(async () => ({
    review: { status: 'lento' as const, from: '2026-11-20', days: 18, weighIns: 14, daysLeft: 0, ratePct: 0.1, deltaKcal: 150 }, settings: undefined,
  }));
  const saveRation = vi.fn(async () => {});
  renderSemana(TEMPLATE_WEEK, { loadRation, saveRation }, { weekStart: '2026-12-07', today: '2026-12-08' });
  expect(await screen.findByText('Revisión de raciones')).toBeVisible();
  expect(loadRation).toHaveBeenCalledWith('2026-12-08');
  await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
  expect(saveRation).toHaveBeenCalledWith({ adjustKcal: 150, since: '2026-12-08' });
});
