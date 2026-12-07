import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WodView } from '../data/entrenoRepo';
import { WodReview } from './WodReview';

const WOD: WodView = {
  id: 'w1', day: '2026-12-08', status: 'pendiente', sets: [],
  exercises: [
    { id: 'e1', blockIdx: 0, blockType: 'fuerza', blockFormat: '3x5', ord: 0, name: 'Back Squat', pattern: 'sentadilla', groups: ['cuadriceps', 'gluteo'], sets: 3, reps: '5', load: '75%' },
    { id: 'e2', blockIdx: 1, blockType: 'metcon', blockFormat: 'AMRAP 12', ord: 0, name: 'Wall Ball', pattern: 'sentadilla', groups: ['cuadriceps', 'hombro'], sets: null, reps: '15', load: '9 kg' },
  ],
};

function setup(wod: WodView = WOD) {
  const onConfirm = vi.fn().mockResolvedValue(undefined);
  const onDiscard = vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  render(<WodReview wod={wod} onConfirm={onConfirm} onDiscard={onDiscard} onCancel={onCancel} />);
  return { onConfirm, onDiscard, onCancel };
}
const squat = () => screen.getByRole('group', { name: 'Back Squat' });

describe('WodReview', () => {
  it('muestra una fila por serie con las reps rellenadas y permite añadir y quitar filas', async () => {
    setup();
    expect(within(squat()).getAllByLabelText(/serie \d+ reps/)).toHaveLength(3);
    expect(screen.getByLabelText('Back Squat serie 1 reps')).toHaveValue('5');
    await userEvent.click(within(squat()).getByRole('button', { name: 'Añadir serie' }));
    expect(within(squat()).getAllByLabelText(/serie \d+ reps/)).toHaveLength(4);
    await userEvent.click(within(squat()).getByRole('button', { name: 'Quitar serie' }));
    expect(within(squat()).getAllByLabelText(/serie \d+ reps/)).toHaveLength(3);
  });

  it('confirma con los kg por serie y el kg del metcon', async () => {
    const { onConfirm } = setup();
    await userEvent.type(screen.getByLabelText('Back Squat serie 1 kg'), '80');
    await userEvent.type(screen.getByLabelText('Wall Ball kg'), '9');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    const input = onConfirm.mock.calls[0][0];
    expect(input.wodId).toBe('w1');
    expect(input.exercises[0]).toMatchObject({ name: 'Back Squat', sets: 3, blockIdx: 0, ord: 0, load: '75%' });
    expect(input.exercises[0]).not.toHaveProperty('id');
    expect(input.sets).toEqual([
      { ex: 0, setIdx: 0, kg: 80, reps: 5 },
      { ex: 0, setIdx: 1, kg: null, reps: 5 },
      { ex: 0, setIdx: 2, kg: null, reps: 5 },
      { ex: 1, setIdx: 0, kg: 9, reps: null },
    ]);
  });

  it('acepta coma decimal en los kg', async () => {
    const { onConfirm } = setup();
    await userEvent.type(screen.getByLabelText('Back Squat serie 1 kg'), '62,5');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm.mock.calls[0][0].sets[0]).toEqual({ ex: 0, setIdx: 0, kg: 62.5, reps: 5 });
  });

  it('las filas sin kg ni reps no se guardan y sets = número de filas', async () => {
    const { onConfirm } = setup();
    await userEvent.click(within(squat()).getByRole('button', { name: 'Añadir serie' }));
    await userEvent.clear(screen.getByLabelText('Back Squat serie 4 reps'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    const input = onConfirm.mock.calls[0][0];
    expect(input.exercises[0].sets).toBe(4);
    expect(input.sets.filter((s: { ex: number }) => s.ex === 0)).toHaveLength(3);
  });

  it('quita y añade grupos', async () => {
    const { onConfirm } = setup();
    await userEvent.click(within(squat()).getByRole('button', { name: 'Quitar Glúteo' }));
    const add = within(squat()).getByLabelText('Añadir grupo');
    const opts = within(add).getAllByRole('option').map(o => o.textContent);
    expect(opts).toContain('Glúteo');
    expect(opts).not.toContain('Cuádriceps');
    await userEvent.selectOptions(add, 'isquios');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm.mock.calls[0][0].exercises[0].groups).toEqual(['cuadriceps', 'isquios']);
  });

  it('cambia la fecha', async () => {
    const { onConfirm } = setup();
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-12-07' } });
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm.mock.calls[0][0].day).toBe('2026-12-07');
  });

  it('quita un ejercicio y añade otro al bloque', async () => {
    const { onConfirm } = setup();
    await userEvent.click(within(squat()).getByRole('button', { name: 'Quitar ejercicio' }));
    const metcon = screen.getByRole('region', { name: /metcon/i });
    await userEvent.click(within(metcon).getByRole('button', { name: 'Añadir ejercicio' }));
    await userEvent.type(within(metcon).getAllByLabelText('Nombre').at(-1)!, 'Burpee');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    const ex = onConfirm.mock.calls[0][0].exercises;
    expect(ex.map((e: { name: string }) => e.name)).toEqual(['Wall Ball', 'Burpee']);
    expect(ex[1]).toMatchObject({ blockIdx: 1, blockType: 'metcon', ord: 1, pattern: 'otro', groups: [] });
  });

  it('no deja confirmar con un ejercicio sin nombre', async () => {
    const { onConfirm } = setup();
    await userEvent.clear(within(squat()).getByLabelText('Nombre'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Pon nombre a todos los ejercicios');
  });

  it('en el metcon se ven y editan las rondas, que se envían como sets (1..30)', async () => {
    const { onConfirm } = setup({ ...WOD, exercises: [WOD.exercises[0], { ...WOD.exercises[1], sets: 30 }] });
    const rounds = screen.getByLabelText('Wall Ball rondas');
    expect(rounds).toHaveValue('30');
    await userEvent.clear(rounds);
    await userEvent.type(rounds, '3');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm.mock.calls[0][0].exercises[1].sets).toBe(3);
  });

  it('no deja confirmar sin fecha', async () => {
    const { onConfirm } = setup();
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '' } });
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Pon la fecha del WOD');
  });

  it('descartar pide confirmación', async () => {
    const { onDiscard } = setup();
    const spy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(onDiscard).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('al editar un WOD confirmado precarga sus series', () => {
    setup({ ...WOD, status: 'confirmado', sets: [{ exerciseId: 'e1', setIdx: 0, kg: 70, reps: 5 }, { exerciseId: 'e2', setIdx: 0, kg: 6, reps: null }] });
    expect(screen.getByLabelText('Back Squat serie 1 kg')).toHaveValue('70');
    expect(screen.getByLabelText('Wall Ball kg')).toHaveValue('6');
  });

  it('en bloques otro/gimnásticos no hay kg', () => {
    setup({ ...WOD, exercises: [{ ...WOD.exercises[0], blockType: 'gimnasticos', name: 'Pull-up' }] });
    expect(screen.queryByLabelText(/kg/)).toBeNull();
  });
});
