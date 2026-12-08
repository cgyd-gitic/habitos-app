import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HoyScreen, type HoyData, type HoyDeps } from './HoyScreen';
import type { Mismatch } from '@domain/today.ts';

const MOVED: Mismatch = { kind: 'moved', activityId: 'cf', from: '07:00', to: '10:12', workout: { start_at: '2026-12-08T09:12:00Z', end_at: '2026-12-08T10:05:00Z', type: 'HIIT', avg_hr: 138 } };

function renderHoy(over: Partial<HoyData & HoyDeps> = {}) {
  const data: HoyData = {
    day: '2026-12-08', dayType: 'libre', ctx: 'festivo', acts: [], mismatches: [], waterMl: 0, targetMl: 3400,
    health: { sleep_min: 430, hrv_ms: 58 }, caffeineMg: 0, supplements: [], weight: null, persons: [], meTime: [], balance: { workHours: 30, otherHours: 6 }, ...over,
  };
  const deps: HoyDeps = { acceptMove: vi.fn(), enqueueDrink: vi.fn(), markContacted: vi.fn(), markSupplement: vi.fn(), ...over };
  render(<HoyScreen data={data} deps={deps} />);
  return deps;
}

test('muestra la sugerencia de Salud y «Sí, muévelo» la acepta', async () => {
  const deps = renderHoy({ mismatches: [MOVED] });
  expect(screen.getByText(/Entreno detectado 10:12/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Sí, muévelo' }));
  expect(deps.acceptMove).toHaveBeenCalledWith(MOVED);
});

test('«No» no modifica el plan', async () => {
  const deps = renderHoy({ mismatches: [MOVED] });
  await userEvent.click(screen.getByRole('button', { name: 'No' }));
  expect(deps.acceptMove).not.toHaveBeenCalled();
  expect(screen.queryByText(/Entreno detectado/)).toBeNull();
});

test('+250 ml sin conexión se encola y suma en pantalla', async () => {
  const deps = renderHoy({ waterMl: 1000, targetMl: 3400 });
  await userEvent.click(screen.getByRole('button', { name: '+250 ml' }));
  expect(deps.enqueueDrink).toHaveBeenCalledWith('agua');
  expect(screen.getByText(/1,25 L/)).toBeVisible();
});

test('sin sueño de anoche muestra «Sin datos de anoche»', () => {
  renderHoy({ health: null });
  expect(screen.getByText('Sin datos de anoche')).toBeVisible();
});

test('Presente: persona vencida con «Hecho»', async () => {
  const deps = renderHoy({ persons: [{ id: 'a', name: 'Mamá', daysSince: 6 }] });
  expect(screen.getByText('Mamá')).toBeVisible();
  expect(screen.getByText('hace 6 días')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Hecho: Mamá' }));
  expect(deps.markContacted).toHaveBeenCalledWith('a');
  expect(screen.queryByText('Mamá')).toBeNull();
});

test('balance semanal sin juicio', () => {
  renderHoy();
  expect(screen.getByText('Trabajo 30 h · Resto 6 h')).toBeVisible();
});

test('en cirugía Hoy ofrece «Silenciar 4 h» (en iPhone los avisos no muestran botones)', async () => {
  const snooze = vi.fn(async () => {});
  renderHoy({ dayType: 'cirugia_d1', ctx: undefined, snooze });
  await userEvent.click(screen.getByRole('button', { name: 'Silenciar 4 h' }));
  expect(snooze).toHaveBeenCalledTimes(1);
  expect(await screen.findByText(/Agua y comida en silencio hasta las/)).toBeVisible();
});

test('fuera de cirugía no aparece «Silenciar 4 h»', () => {
  renderHoy({ dayType: 'trabajo', snooze: vi.fn() });
  expect(screen.queryByRole('button', { name: 'Silenciar 4 h' })).toBeNull();
});

test('otras bebidas: un café suma a la hidratación y a la cafeína del día', async () => {
  const deps = renderHoy({ waterMl: 1000, caffeineMg: 80 });
  await userEvent.click(screen.getByRole('button', { name: 'Otra bebida' }));
  await userEvent.click(screen.getByRole('button', { name: /^Café · 100 ml$/ }));
  expect(deps.enqueueDrink).toHaveBeenCalledWith('cafe');
  expect(screen.getByText(/1,1 L/)).toBeVisible();
  expect(screen.getByText('Cafeína 160 de 400 mg')).toBeVisible();
});

test('la cerveza no cuenta para la hidratación', async () => {
  renderHoy({ waterMl: 1000 });
  await userEvent.click(screen.getByRole('button', { name: 'Otra bebida' }));
  await userEvent.click(screen.getByRole('button', { name: /^Cerveza · 330 ml$/ }));
  expect(screen.getByText(/^1,0 L/)).toBeVisible();
});

test('marcar un suplemento como tomado', async () => {
  const deps = renderHoy({ supplements: [{ id: 's1', label: 'Creatina 5 g', time: '08:15', taken: false }, { id: 's2', label: 'Magnesio 300 mg', time: '21:30', taken: true }] });
  expect(screen.getByText('Creatina 5 g')).toBeVisible();
  expect(screen.getByText('Tomado: Magnesio 300 mg')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Tomado: Creatina 5 g' }));
  expect(deps.markSupplement).toHaveBeenCalledWith('s1');
  expect(screen.queryByRole('button', { name: 'Tomado: Creatina 5 g' })).toBeNull();
});

test('tendencia de peso en Hoy', () => {
  renderHoy({ weight: { avgKg: 78.3, prevAvgKg: 78, pctPerWeek: 0.38, status: 'en_rango' } });
  expect(screen.getByText('78,3 kg')).toBeVisible();
  expect(screen.getByText(/\+0,38 % semanal · en rango/)).toBeVisible();
});

const CHARTS = {
  steps: Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-0${i + 2}`, value: i === 6 ? 6500 : 9000 })),
  sleep: Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-0${i + 2}`, value: 420 })),
  rhr: Array.from({ length: 14 }, (_, i) => ({ day: `d${i}`, value: 50 + (i % 3) })),
  hrv: Array.from({ length: 14 }, (_, i) => ({ day: `d${i}`, value: i % 4 ? 55 : null })),
  weeklyWeight: [{ weekStart: '2026-11-23', kg: 78 }, { weekStart: '2026-11-30', kg: 78.3 }, { weekStart: '2026-12-07', kg: 78.5 }],
  activity: { minutes: 53, sessions: 1, avgHr: 138 },
};

test('muestra la actividad de hoy y las gráficas con tabla accesible', () => {
  renderHoy({ charts: CHARTS });
  expect(screen.getByText('53 min')).toBeVisible();
  expect(screen.getByText(/FC media 138/)).toBeVisible();
  expect(screen.getByRole('img', { name: /Pasos, últimos 7 días/ })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /Peso medio por semana/ })).toBeInTheDocument();
  expect(screen.getByRole('table', { name: /Peso medio por semana/ })).toHaveTextContent('78,5');
  expect(screen.getByText(/\+0,2 kg vs semana anterior/)).toBeVisible();
});

test('las tarjetas principales llevan icono decorativo', () => {
  const { container } = (renderHoy(), { container: document.body });
  expect(container.querySelectorAll('.t svg[aria-hidden="true"]').length).toBeGreaterThanOrEqual(4);
});

test('recuperación baja: lo dice con texto y sugiere bajar intensidad', () => {
  renderHoy({ readiness: { status: 'baja', hrvDelta: -9, rhrDelta: 3, baselineDays: 28 } });
  expect(screen.getByText('Recuperación baja')).toBeVisible();
  expect(screen.getByText(/VFC 9 ms por debajo de tu nivel/)).toBeVisible();
  expect(screen.getByText(/técnica o intensidad moderada/)).toBeVisible();
});

test('mientras aprende tu nivel, dice cuántos días lleva', () => {
  renderHoy({ readiness: { status: 'faltan_datos', hrvDelta: null, rhrDelta: null, baselineDays: 3 } });
  expect(screen.getByText(/Aprendiendo tu nivel: 3 de 7 días con VFC/)).toBeVisible();
});

test('muestra el gasto aproximado del día', () => {
  renderHoy({ charts: CHARTS, energy: { bmr: 1743, active: 600, source: 'salud', total: 2517 } });
  expect(screen.getByText(/Gasto aproximado/)).toBeVisible();
  expect(screen.getByText('Gasto aproximado: 2.517 kcal')).toBeVisible();
  expect(screen.getByText(/basal 1\.743 \+ actividad 600/)).toBeVisible();
});

test('sin perfil completo explica qué falta para el gasto', () => {
  renderHoy({ charts: CHARTS, energy: null });
  expect(screen.getByText(/Para estimar el gasto/)).toBeVisible();
});

test('la tarjeta de Claude aparece solo si hay deps.ask', () => {
  renderHoy();
  expect(screen.queryByLabelText('Pregunta a Claude')).toBeNull();
});

test('con deps.ask se ve la tarjeta de Claude', () => {
  renderHoy({ ask: vi.fn() });
  expect(screen.getByLabelText('Pregunta a Claude')).toBeInTheDocument();
});

const MEALS: NonNullable<HoyData['meals']> = [
  { slot: 'comida', nombre: 'Pasta con boloñesa de pavo', origen: 'nevera', recipeId: 'bolonesa_pavo', factor: 1, proteinG: 50 },
  { slot: 'cena', nombre: 'Salmón en papillote con judías verdes', origen: 'fresco', recipeId: 'salmon_papillote', factor: 1, proteinG: 40 },
];

test('con menú, «Comidas de hoy» lista las comidas con su origen y abre la receta', async () => {
  renderHoy({ meals: MEALS });
  const card = screen.getByRole('region', { name: 'Comidas de hoy' });
  expect(card).toHaveTextContent('Comida');
  expect(card).toHaveTextContent('nevera');
  expect(card).toHaveTextContent('fresco');
  await userEvent.click(screen.getByRole('button', { name: /Salmón en papillote/ }));
  expect(screen.getByRole('dialog', { name: 'Salmón en papillote con judías verdes' })).toBeInTheDocument();
});

test('sin menú no hay tarjeta de comidas', () => {
  renderHoy({ meals: null });
  expect(screen.queryByRole('region', { name: 'Comidas de hoy' })).toBeNull();
});

test('si mañana toca tupper congelado, avisa esta noche', () => {
  renderHoy({ meals: MEALS, thawTonight: true });
  expect(screen.getByText('Esta noche: pasa el tupper de mañana al frigorífico')).toBeInTheDocument();
});

test('la fecha de arriba solo lleva mayúscula al principio', () => {
  renderHoy({});
  const eyebrow = document.querySelector('.eyebrow')!;
  expect(eyebrow.textContent).toMatch(/^[A-ZÁÉÍÓÚ][a-záéíóú]+ \d+ [a-z]{3}/);
  expect(getComputedStyle(eyebrow).textTransform).not.toBe('capitalize');
});

const outDeps = () => ({ saveMealOut: vi.fn(async () => {}), removeMealOut: vi.fn(async () => {}), estimateMeal: vi.fn(async () => ({ plato: 'Lentejas con chorizo', kcal: 720, proteinG: 34, confianza: 'media' as const })) });

test('«Comí fuera» rápido: tipo y tamaño, guarda y avisa del tupper que queda', async () => {
  const d = outDeps();
  renderHoy({ meals: MEALS, proteinTargetG: 160, ...d });
  await userEvent.click(screen.getByRole('button', { name: 'Comí fuera: Comida' }));
  const sheet = screen.getByRole('dialog', { name: 'Comí fuera · Comida' });
  await userEvent.click(within(sheet).getByRole('radio', { name: 'Menú del día' }));
  await userEvent.click(within(sheet).getByRole('radio', { name: 'Abundante' }));
  await userEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));
  expect(d.saveMealOut).toHaveBeenCalledWith({ day: '2026-12-08', slot: 'comida', label: 'Menú del día (abundante)', kcal: 1280, proteinG: 61, source: 'rapida' });
  const card = screen.getByRole('region', { name: 'Comidas de hoy' });
  expect(card).toHaveTextContent('Fuera · Menú del día (abundante) · ~1.280 kcal · 61 g');
  expect(screen.getByText('El tupper de hoy queda: cómelo mañana o congélalo.')).toBeInTheDocument();
});

test('«Comí fuera» por texto: Claude estima, se puede corregir y se guarda', async () => {
  const d = outDeps();
  renderHoy({ meals: MEALS, proteinTargetG: 160, ...d });
  await userEvent.click(screen.getByRole('button', { name: 'Comí fuera: Cena' }));
  const sheet = screen.getByRole('dialog', { name: 'Comí fuera · Cena' });
  await userEvent.click(within(sheet).getByRole('tab', { name: 'Describir' }));
  await userEvent.type(within(sheet).getByRole('textbox', { name: 'Qué comiste' }), 'lentejas con chorizo y pan');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Estimar' }));
  expect(d.estimateMeal).toHaveBeenCalledWith({ text: 'lentejas con chorizo y pan' });
  const kcal = await within(sheet).findByRole('spinbutton', { name: 'kcal' });
  expect(kcal).toHaveValue(720);
  await userEvent.clear(kcal);
  await userEvent.type(kcal, '800');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));
  expect(d.saveMealOut).toHaveBeenCalledWith({ day: '2026-12-08', slot: 'cena', label: 'Lentejas con chorizo', kcal: 800, proteinG: 34, source: 'texto' });
});

test('«Comí fuera» por foto: la foto va a estimar y no se guarda', async () => {
  const d = outDeps();
  renderHoy({ meals: MEALS, ...d });
  await userEvent.click(screen.getByRole('button', { name: 'Comí fuera: Comida' }));
  const sheet = screen.getByRole('dialog', { name: 'Comí fuera · Comida' });
  await userEvent.click(within(sheet).getByRole('tab', { name: 'Foto' }));
  const file = new File(['x'], 'plato.jpg', { type: 'image/jpeg' });
  await userEvent.upload(within(sheet).getByLabelText('Hacer o elegir foto del plato'), file);
  expect(d.estimateMeal).toHaveBeenCalledWith({ image: file });
  expect(await within(sheet).findByText((_, el) => el?.tagName === 'P' && /Lentejas con chorizo · confianza media/.test(el.textContent ?? ''))).toBeInTheDocument();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));
  expect(d.saveMealOut).toHaveBeenCalledWith(expect.objectContaining({ source: 'foto', kcal: 720 }));
});

test('con lo comido fuera, si falta proteína lo dice con una propuesta', () => {
  renderHoy({ meals: MEALS, proteinTargetG: 160, mealsOut: [{ day: '2026-12-08', slot: 'comida', label: 'Ensalada', kcal: 450, proteinG: 20, source: 'rapida' }], ...outDeps() });
  expect(screen.getByText(/^Te faltan ~100 g de proteína hoy/)).toBeInTheDocument();
});

test('deshacer una comida fuera', async () => {
  const d = outDeps();
  renderHoy({ meals: MEALS, mealsOut: [{ day: '2026-12-08', slot: 'comida', label: 'Ensalada', kcal: 450, proteinG: 20, source: 'rapida' }], ...d });
  await userEvent.click(screen.getByRole('button', { name: 'Deshacer comida fuera: Comida' }));
  expect(d.removeMealOut).toHaveBeenCalledWith('2026-12-08', 'comida');
  expect(screen.getByRole('button', { name: 'Comí fuera: Comida' })).toBeInTheDocument();
});

test('añadir una comida fuera que no estaba en el menú', async () => {
  const d = outDeps();
  renderHoy({ meals: MEALS, ...d });
  await userEvent.click(screen.getByRole('button', { name: 'Añadir comida fuera' }));
  const sheet = screen.getByRole('dialog', { name: 'Comida fuera' });
  await userEvent.click(within(sheet).getByRole('radio', { name: 'Bocadillo' }));
  await userEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));
  expect(d.saveMealOut).toHaveBeenCalledWith(expect.objectContaining({ slot: null, label: 'Bocadillo' }));
});

test('«Fuera» solo en comida y cena; los tentempiés van por «Añadir comida fuera»', () => {
  renderHoy({ meals: [...MEALS, { slot: 'merienda', nombre: 'Yogur', origen: 'sin_cocinar', recipeId: 'yogur_frutos_rojos', factor: 1 }], ...outDeps() });
  expect(screen.queryByRole('button', { name: 'Comí fuera: Merienda' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Comí fuera: Cena' })).toBeInTheDocument();
});
