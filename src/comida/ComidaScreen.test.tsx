import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComidaScreen } from './ComidaScreen';
import type { ComidaDeps } from './deps';
import { DEFAULT_DIET, planMenu, type DayInfo, type MenuPlan } from '@domain/menuPlan.ts';
import { ingredientById, recipeById } from '@domain/recipes.ts';
import type { PantryMove } from '@domain/pantry.ts';

const WS = '2027-01-04';
const DAYS = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
const mk = (o: { kcal?: number | null; pescado?: 0 | 1 | 2 | 3 } = {}): MenuPlan => planMenu({
  weekStart: WS, prefs: { ...DEFAULT_DIET, pescadoCadaSemanas: o.pescado ?? 0 }, targets: { proteinG: 140, kcal: o.kcal === undefined ? 2800 : o.kcal }, history: [], seed: 'ui',
  days: DAYS.map((day, i): DayInfo => ({ day, kind: i < 5 ? 'trabajo' : 'libre', earlyBox: i === 0 })),
});
const deps = (plan: MenuPlan | null, over: Partial<ComidaDeps> = {}, moves: PantryMove[] = []): ComidaDeps => ({
  load: vi.fn(async (ws: string) => ({ weekStart: ws, plan: ws === WS ? plan : null, checked: [], moves, plans: plan ? [plan] : [], outs: [] })),
  savePlan: vi.fn(async () => []),
  toggleCheck: vi.fn(async () => {}),
  setStock: vi.fn(async () => {}),
  ...over,
});
const name = (id?: string) => recipeById(id!)!.nombre;

test('sin menú lo explica', async () => {
  render(<ComidaScreen deps={deps(null)} today="2027-01-05" />);
  expect(await screen.findByText('Aún no hay menú para esta semana. Pulsa Generar semana en Semana.')).toBeInTheDocument();
});

test('segmentos Menú · Recetas · Compra, con Menú por defecto', async () => {
  render(<ComidaScreen deps={deps(mk())} today="2027-01-05" />);
  const tabs = await screen.findAllByRole('tab');
  expect(tabs.map(t => t.textContent)).toEqual(['Menú', 'Recetas', 'Compra', 'Despensa']);
  expect(screen.getByRole('tab', { name: 'Menú' })).toHaveAttribute('aria-selected', 'true');
});

test('menú: un bloque por día con el origen de la comida, proteína y kcal, y plantas', async () => {
  const plan = mk();
  render(<ComidaScreen deps={deps(plan)} today="2027-01-05" />);
  const lunes = await screen.findByRole('region', { name: /Lunes 4/ });
  expect(within(lunes).getByText('nevera')).toBeInTheDocument();
  const jueves = screen.getByRole('region', { name: /Jueves 7/ });
  expect(within(jueves).getByText('congelador')).toBeInTheDocument();
  const p = plan.days[0].meals.reduce((s, m) => s + m.proteinG, 0);
  expect(within(lunes).getByText(new RegExp(`~${p} g proteína · ~`))).toBeInTheDocument();
  expect(screen.getByText(`${plan.plantas} plantas distintas esta semana · objetivo 30`)).toBeInTheDocument();
  expect(screen.queryByText('Completa sexo, altura y año de nacimiento para ajustar calorías')).not.toBeInTheDocument();
});

test('arriba del menú sale el objetivo diario con el que se calculó', async () => {
  render(<ComidaScreen deps={deps(mk())} today="2027-01-05" />);
  expect(await screen.findByText('Objetivo diario: ~2.800 kcal · 140 g proteína')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Por qué esta proteína' })).toHaveAttribute('href', 'https://doi.org/10.1136/bjsports-2017-097608');
});

test('si la revisión de raciones ajustó el objetivo, lo dice', async () => {
  const plan = mk();
  render(<ComidaScreen deps={deps({ ...plan, inputs: { ...plan.inputs, kcalAdjust: 150 } })} today="2027-01-05" />);
  expect(await screen.findByText('Objetivo diario: ~2.800 kcal (+150 por la revisión) · 140 g proteína')).toBeInTheDocument();
});

test('sin objetivo de kcal no muestra kcal y lo explica una vez', async () => {
  render(<ComidaScreen deps={deps(mk({ kcal: null }))} today="2027-01-05" />);
  expect(await screen.findByText('Completa sexo, altura y año de nacimiento para ajustar calorías')).toBeInTheDocument();
  expect(screen.queryByText(/kcal/)).not.toBeInTheDocument();
});

test('tocar una receta abre su hoja con ingredientes y pasos', async () => {
  const plan = mk();
  render(<ComidaScreen deps={deps(plan)} today="2027-01-05" />);
  const cena = plan.days[0].meals.find(m => m.slot === 'cena')!;
  const lunes = await screen.findByRole('region', { name: /Lunes 4/ });
  await userEvent.click(within(lunes).getByRole('button', { name: new RegExp(name(cena.recipeId)) }));
  const sheet = screen.getByRole('dialog', { name: name(cena.recipeId) });
  recipeById(cena.recipeId!)!.pasos.forEach(p => expect(within(sheet).getByText(p)).toBeInTheDocument());
  expect(within(sheet).getByText(/contigo/)).toBeInTheDocument();
});

test('cambiar una cena guarda otra cena ese día; si falla, avisa y deja la anterior', async () => {
  const plan = mk();
  const save = vi.fn(async () => []);
  const first = render(<ComidaScreen deps={deps(plan, { savePlan: save })} today="2027-01-05" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Cambiar cena del lunes' }));
  expect(save).toHaveBeenCalledTimes(1);
  const [ws, saved] = save.mock.calls[0] as unknown as [string, MenuPlan];
  expect(ws).toBe(WS);
  const before = plan.days[0].meals.find(m => m.slot === 'cena')!.recipeId;
  expect(saved.days[0].meals.find(m => m.slot === 'cena')!.recipeId).not.toBe(before);

  first.unmount();
  const failing = vi.fn(async () => { throw new Error('sin red'); });
  render(<ComidaScreen deps={deps(plan, { savePlan: failing })} today="2027-01-05" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Cambiar cena del martes' }));
  expect(await screen.findByText('No se guardó: sin red')).toBeInTheDocument();
  const martes = screen.getByRole('region', { name: /Martes 5/ });
  const cenaMartes = plan.days[1].meals.find(m => m.slot === 'cena')!;
  expect(within(martes).getByRole('button', { name: new RegExp(name(cenaMartes.recipeId)) })).toBeInTheDocument();
});

test('recetas: el batch con sus tuppers, destino y pasos, «Cambiar» en una base, y las cenas debajo', async () => {
  const plan = mk();
  const save = vi.fn(async () => []);
  render(<ComidaScreen deps={deps(plan, { savePlan: save })} today="2027-01-05" />);
  await userEvent.click(await screen.findByRole('tab', { name: 'Recetas' }));
  expect(screen.getByText(plan.batch.destino)).toBeInTheDocument();
  expect(screen.getByText(plan.batch.pasos[1])).toBeInTheDocument();
  const base = plan.batch.items[0].recipeId;
  await userEvent.click(screen.getByRole('button', { name: `Cambiar ${name(base)}` }));
  expect(save).toHaveBeenCalledTimes(1);
  const cenaLunes = plan.days[0].meals.find(m => m.slot === 'cena')!;
  expect(screen.getByRole('button', { name: new RegExp(name(cenaLunes.recipeId)) })).toBeInTheDocument();
});

test('compra: agrupada por secciones; marcar llama a toggleCheck', async () => {
  const plan = mk();
  const toggle = vi.fn(async () => {});
  render(<ComidaScreen deps={deps(plan, { toggleCheck: toggle })} today="2027-01-04" />);
  await userEvent.click(await screen.findByRole('tab', { name: 'Compra' }));
  expect(screen.getByRole('heading', { name: 'Verdura congelada' })).toBeInTheDocument();
  const first = plan.compra.find(c => ingredientById(c.ingredientId)!.envase)!;
  await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(first.nombre) }));
  const size = ingredientById(first.ingredientId)!.envase!.size;
  expect(toggle).toHaveBeenCalledWith(WS, first.ingredientId, true, { qty: Math.ceil(first.qty / size - 1e-9) * size, day: '2027-01-04' });
});

test('compra tras reajustar a mitad de semana: lo explica como compra extra', async () => {
  const plan = { ...mk(), ajustadoDesde: '2027-01-06' };
  render(<ComidaScreen deps={deps(plan)} today="2027-01-06" />);
  await userEvent.click(await screen.findByRole('tab', { name: 'Compra' }));
  expect(screen.getByRole('heading', { name: 'Compra extra' })).toBeInTheDocument();
  expect(screen.getByText('El menú se reajustó el miércoles 6. Aquí sale solo lo que falta desde hoy, contando lo que tienes en casa.')).toBeInTheDocument();
});

test('los avisos del plan salen arriba', async () => {
  const plan = { ...mk(), avisos: ['No caben 2 tuppers en el congelador'] };
  render(<ComidaScreen deps={deps(plan)} today="2027-01-05" />);
  expect(await screen.findByText('No caben 2 tuppers en el congelador')).toBeInTheDocument();
});

test('las flechas cambian de semana', async () => {
  const d = deps(mk());
  render(<ComidaScreen deps={d} today="2027-01-05" />);
  await screen.findByRole('region', { name: /Lunes 4/ });
  await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
  expect(d.load).toHaveBeenLastCalledWith('2027-01-11');
  expect(await screen.findByText('Aún no hay menú para esta semana. Pulsa Generar semana en Semana.')).toBeInTheDocument();
});

const at = '2027-01-04T09:00:00Z';
test('compra: lo que ya tienes no se compra y lo que tienes a medias se resta', async () => {
  const plan = mk();
  const [full, half] = plan.compra.filter(c => c.unit === 'g' && c.qty >= 100);
  const moves: PantryMove[] = [
    { ingredientId: full.ingredientId, day: '2027-01-04', kind: 'ajuste', qty: full.qty, at },
    { ingredientId: half.ingredientId, day: '2027-01-04', kind: 'ajuste', qty: Math.round(half.qty / 2), at },
  ];
  render(<ComidaScreen deps={deps(plan, {}, moves)} today="2027-01-04" />);
  await userEvent.click(await screen.findByRole('tab', { name: 'Compra' }));
  const casa = screen.getByRole('region', { name: 'Ya lo tienes en casa' });
  expect(within(casa).getByText(full.nombre)).toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: new RegExp(full.nombre) })).toBeNull();
  const line = screen.getByRole('checkbox', { name: new RegExp(half.nombre) }).closest('label')!;
  expect(within(line).getByText(/tienes/)).toBeInTheDocument();
});

test('despensa: corregir una cantidad guarda un ajuste y la compra lo resta', async () => {
  const plan = mk();
  const c = plan.compra.find(x => x.unit === 'g' && x.qty >= 100)!;
  const setStock = vi.fn(async () => {});
  render(<ComidaScreen deps={deps(plan, { setStock })} today="2027-01-04" />);
  await userEvent.click(await screen.findByRole('tab', { name: 'Despensa' }));
  const input = screen.getByRole('spinbutton', { name: new RegExp(`^${c.nombre}`) });
  await userEvent.clear(input);
  await userEvent.type(input, String(c.qty));
  await userEvent.tab();
  expect(setStock).toHaveBeenCalledWith(c.ingredientId, c.qty, '2027-01-04');
  await userEvent.click(screen.getByRole('tab', { name: 'Compra' }));
  expect(within(screen.getByRole('region', { name: 'Ya lo tienes en casa' })).getByText(c.nombre)).toBeInTheDocument();
});

test('despensa: añadir otro producto que no está en el menú', async () => {
  const plan = mk();
  render(<ComidaScreen deps={deps(plan)} today="2027-01-04" />);
  await userEvent.click(await screen.findByRole('tab', { name: 'Despensa' }));
  const select = screen.getByRole('combobox', { name: 'Añadir otro producto' });
  const option = within(select).getAllByRole('option')[1] as HTMLOptionElement;
  await userEvent.selectOptions(select, option.value);
  expect(screen.getByRole('spinbutton', { name: new RegExp(`^${option.textContent}`) })).toBeInTheDocument();
});

test('despensa: muestra lo comprado esta semana', async () => {
  const plan = mk();
  const c = plan.compra[0];
  const moves: PantryMove[] = [{ ingredientId: c.ingredientId, day: '2027-01-02', kind: 'compra', qty: 500, weekStart: WS, at }];
  render(<ComidaScreen deps={deps(plan, {}, moves)} today="2027-01-04" />);
  await userEvent.click(await screen.findByRole('tab', { name: 'Despensa' }));
  expect(within(screen.getByRole('region', { name: 'Comprado para esta semana' })).getByText(new RegExp(c.nombre))).toBeInTheDocument();
});
