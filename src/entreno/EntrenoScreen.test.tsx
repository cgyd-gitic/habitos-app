import { cleanup, render, screen, within } from '@testing-library/react';
import { buildSession, type SessionPlan } from '@domain/strengthPlan.ts';
import userEvent from '@testing-library/user-event';
import type { EntrenoData, WodExerciseRow, WodView } from '../data/entrenoRepo';
import { EntrenoScreen, type EntrenoDeps } from './EntrenoScreen';

let n = 0;
const ex = (o: Partial<WodExerciseRow>): WodExerciseRow => ({
  id: `e${++n}`, blockIdx: 0, blockType: 'fuerza', blockFormat: '', ord: 0, name: `Ej${n}`, pattern: 'sentadilla', groups: [], sets: null, reps: null, load: null, ...o,
});
// Mismo conjunto que volume.test.ts (pierna 10,5 · glúteo 10,5 · hombro/brazo 6,5).
const W1: WodView = { id: 'w1', day: '2026-12-08', status: 'confirmado', sets: [], exercises: [
  ex({ name: 'Back Squat', groups: ['cuadriceps', 'gluteo'], sets: 5 }),
  ex({ name: 'Clean', pattern: 'olimpico', groups: ['gluteo', 'isquios', 'espalda', 'hombro', 'cuadriceps'], sets: 7, ord: 1 }),
] };
const W2: WodView = { id: 'w2', day: '2026-12-09', status: 'confirmado', sets: [], exercises: [
  ex({ name: 'Wall Ball', blockType: 'metcon', groups: ['cuadriceps', 'gluteo', 'hombro'], sets: 4 }),
  ex({ name: 'Remo', blockType: 'otro', pattern: 'bisagra', groups: ['isquios'], sets: 3, blockIdx: 1 }),
] };
const W3: WodView = { id: 'w3', day: '2026-12-10', status: 'confirmado', sets: [], exercises: [
  ex({ name: 'Fondos', blockType: 'accesorio', pattern: 'empuje', groups: ['triceps'] }),
] };
const P1: WodView = { id: 'p1', day: '2026-12-08', status: 'pendiente', sets: [], exercises: [ex({ name: 'Deadlift', pattern: 'bisagra', groups: ['isquios'], sets: 3, reps: '5' })] };

function deps(data: Partial<EntrenoData> = {}) {
  const full: EntrenoData = { today: '2026-12-10', weekStart: '2026-12-07', pending: [], confirmed: [], strength: [], acts: [], sleepByDay: {}, workEnd: '18:00', ...data };
  const d: EntrenoDeps = {
    load: vi.fn().mockResolvedValue(full),
    confirm: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
    startStrength: vi.fn().mockResolvedValue('s1'),
    finishStrength: vi.fn().mockResolvedValue(undefined),
    discardStrength: vi.fn().mockResolvedValue(undefined),
  };
  return d;
}

describe('EntrenoScreen', () => {
  it('lista el WOD pendiente, lo abre, confirma y recarga', async () => {
    const d = deps({ pending: [P1] });
    render(<EntrenoScreen deps={d} today="2026-12-10" />);
    await userEvent.click(await screen.findByRole('button', { name: /WOD por revisar · mar 8 dic/ }));
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-12-08');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(d.confirm).toHaveBeenCalledWith(expect.objectContaining({ wodId: 'p1', day: '2026-12-08' }));
    expect(d.load).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('button', { name: /WOD por revisar/ })).toBeInTheDocument();
  });

  it('muestra las barras de la semana con la franja objetivo', async () => {
    render(<EntrenoScreen deps={deps({ confirmed: [W1, W2, W3] })} today="2026-12-10" />);
    const bars = await screen.findByRole('list', { name: 'Series efectivas esta semana' });
    const rows = within(bars).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(/Pierna.*10,5/);
    expect(rows[1]).toHaveTextContent(/Glúteo.*10,5/);
    expect(rows[2]).toHaveTextContent(/Hombro\/brazo.*6,5/);
    expect(within(rows[0]).getByLabelText('objetivo 10–20')).toBeInTheDocument();
  });

  it('las últimas 48 h suman solo hoy y ayer', async () => {
    render(<EntrenoScreen deps={deps({ confirmed: [W1, W2, W3] })} today="2026-12-10" />);
    const box = await screen.findByRole('region', { name: 'Últimas 48 h' });
    expect(box).toHaveTextContent('Pierna 2');
    expect(box).toHaveTextContent('Glúteo 2');
    expect(box).toHaveTextContent('Hombro/brazo 3');
    expect(box).toHaveTextContent('Últimas 48 h · ayer y hoy');
  });

  it('un WOD confirmado se puede editar y borrar', async () => {
    const d = deps({ confirmed: [W1] });
    render(<EntrenoScreen deps={d} today="2026-12-10" />);
    const card = await screen.findByRole('article', { name: /mar 8 dic/ });
    expect(card).toHaveTextContent('Back Squat');
    const spy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await userEvent.click(within(card).getByRole('button', { name: 'Borrar' }));
    expect(d.remove).toHaveBeenCalledWith('w1');
    spy.mockRestore();
    await userEvent.click(within(await screen.findByRole('article', { name: /mar 8 dic/ })).getByRole('button', { name: 'Editar' }));
    expect(screen.getByLabelText('Back Squat serie 1 kg')).toBeInTheDocument();
  });

  it('un WOD confirmado sale plegado y se despliega al tocarlo', async () => {
    render(<EntrenoScreen deps={deps({ confirmed: [W1] })} today="2026-12-10" />);
    const card = await screen.findByRole('article', { name: /mar 8 dic/ });
    const summary = within(card).getByText(/WOD · mar 8 dic/);
    expect(summary).toHaveTextContent("2 ejercicios");
    expect(within(card).getByText('Back Squat', { exact: false })).not.toBeVisible();
    await userEvent.click(summary);
    expect(within(card).getByText('Back Squat', { exact: false })).toBeVisible();
  });

  it('borrar no hace nada si no se confirma', async () => {
    const d = deps({ confirmed: [W1] });
    render(<EntrenoScreen deps={d} today="2026-12-10" />);
    const spy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await userEvent.click(within(await screen.findByRole('article', { name: /mar 8 dic/ })).getByRole('button', { name: 'Borrar' }));
    expect(d.remove).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('sin datos explica cómo empezar', async () => {
    render(<EntrenoScreen deps={deps()} today="2026-12-10" />);
    expect(await screen.findByText(/Comparte la captura del WOD con el atajo «Hábitos · WOD»/)).toBeInTheDocument();
  });

  it('si falla la carga lo dice', async () => {
    const d = deps(); (d.load as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('sin red'));
    render(<EntrenoScreen deps={d} today="2026-12-10" />);
    expect(await screen.findByText(/No se pudo cargar: sin red/)).toBeInTheDocument();
  });
});

describe('EntrenoScreen · sesión de fuerza', () => {
  it('Editar una sesión hecha y cancelar no borra nada', async () => {
    const plan = buildSession({ day: '2026-12-08', weekVolume: [], last48: [], history: [], sleepMin: null, longDay: null });
    const s = { id: 'h', day: '2026-12-08', status: 'hecha' as const, plan, sets: [{ exercise: 'hip_thrust', setIdx: 0, kg: 80, reps: 8 }] };
    const d = deps({ today: '2026-12-08', strength: [s] });
    render(<EntrenoScreen deps={d} today="2026-12-08" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    expect(screen.queryByRole('button', { name: 'Descartar sesión' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(d.discardStrength).not.toHaveBeenCalled();
    expect(await screen.findByText('Hecha')).toBeInTheDocument();
    expect(localStorage.getItem('habitos.fuerza.borrador')).toBeNull();
  });

  const T = '2026-12-08';
  const base = (x: Partial<EntrenoData> = {}): Partial<EntrenoData> => ({ today: T, ...x });
  beforeEach(() => localStorage.clear());

  async function start(d: EntrenoDeps) {
    render(<EntrenoScreen deps={d} today={T} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Empezar sesión' }));
    await screen.findByRole('button', { name: 'Terminar sesión' });
    const plan = (d.startStrength as ReturnType<typeof vi.fn>).mock.calls[0][1] as SessionPlan;
    return plan;
  }

  it('sin sesión: propuesta del jueves, provisional', async () => {
    render(<EntrenoScreen deps={deps(base())} today={T} />);
    expect(await screen.findByText('Sesión de fuerza · jue 10 dic')).toBeInTheDocument();
    expect(screen.getByText('Provisional')).toBeInTheDocument();
  });

  it('Empezar congela la sesión de hoy y abre el registro; reabrir la reanuda', async () => {
    const d = deps(base());
    const plan = await start(d);
    expect(d.startStrength).toHaveBeenCalledWith(T, expect.objectContaining({ day: T }));
    const first = plan.ejercicios[0].nombre;
    await userEvent.click(screen.getByRole('button', { name: `Marcar serie 1 de ${first}` }));
    cleanup();
    const again = deps(base({ strength: [{ id: 's1', day: T, status: 'en_curso', plan, sets: [] }] }));
    render(<EntrenoScreen deps={again} today={T} />);
    expect(await screen.findByText('En curso')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Empezar sesión' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Reanudar sesión' }));
    expect(screen.getByRole('button', { name: `Marcar serie 1 de ${first}` })).toHaveAttribute('aria-pressed', 'true');
  });

  it('Terminar guarda solo las series marcadas y la tarjeta queda Hecha', async () => {
    const d = deps(base());
    const plan = await start(d);
    const e = plan.ejercicios[0];
    await userEvent.type(screen.getByLabelText(`${e.nombre} · serie 1 · reps`), '8');
    await userEvent.click(screen.getByRole('button', { name: `Marcar serie 1 de ${e.nombre}` }));
    const done = { id: 's1', day: T, status: 'hecha' as const, plan, sets: [{ exercise: e.id, setIdx: 0, kg: e.kg, reps: 8 }] };
    (d.load as ReturnType<typeof vi.fn>).mockResolvedValue({ today: T, weekStart: '2026-12-07', pending: [], confirmed: [], strength: [done], acts: [], sleepByDay: {}, workEnd: '18:00' });
    await userEvent.click(screen.getByRole('button', { name: 'Terminar sesión' }));
    expect(d.finishStrength).toHaveBeenCalledWith('s1', plan, [{ exercise: e.id, setIdx: 0, kg: e.kg, reps: 8 }]);
    expect(await screen.findByText('Hecha')).toBeInTheDocument();
    expect(localStorage.getItem('habitos.fuerza.borrador')).toBeNull();
  });

  it('si falla al guardar, avisa, conserva el borrador y deja reintentar', async () => {
    const d = deps(base());
    (d.finishStrength as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('sin red'));
    await start(d);
    await userEvent.click(screen.getByRole('button', { name: 'Terminar sesión' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar. Vuelve a intentarlo.');
    expect(localStorage.getItem('habitos.fuerza.borrador')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Terminar sesión' })).toBeEnabled();
  });

  it('Descartar borra la sesión y el borrador', async () => {
    const d = deps(base());
    await start(d);
    const spy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Descartar sesión' }));
    spy.mockRestore();
    expect(d.discardStrength).toHaveBeenCalledWith('s1');
    expect(localStorage.getItem('habitos.fuerza.borrador')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Empezar sesión' })).toBeInTheDocument();
  });

  it('una sesión hecha esta semana suma en las barras y no deja empezar otra', async () => {
    const plan = buildSession({ day: T, weekVolume: [], last48: [], history: [], sleepMin: null, longDay: null });
    const ht = plan.ejercicios.find(e => e.id === 'hip_thrust')!;
    expect(ht).toBeDefined();
    const s = { id: 'h', day: T, status: 'hecha' as const, plan, sets: [0, 1, 2].map(i => ({ exercise: 'hip_thrust', setIdx: i, kg: 80, reps: 8 })) };
    render(<EntrenoScreen deps={deps(base({ strength: [s] }))} today={T} />);
    const bars = await screen.findByRole('list', { name: 'Series efectivas esta semana' });
    expect(within(bars).getAllByRole('listitem')[1]).toHaveTextContent(/Glúteo.*3/);
    expect(screen.getByText('Hecha')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Empezar sesión' })).toBeNull();
  });
});
