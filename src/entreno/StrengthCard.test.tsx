import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrengthCard } from './StrengthCard';
import { PLAN } from './strengthFixture';

test('provisional: título, etiqueta, aviso, ejercicios con su porqué y Empezar', async () => {
  const onStart = vi.fn();
  render(<StrengthCard plan={PLAN} status="provisional" onStart={onStart} />);
  expect(screen.getByText('Sesión de fuerza · jue 10 dic')).toBeInTheDocument();
  expect(screen.getByText('Provisional')).toBeInTheDocument();
  expect(screen.getByText('Se recalcula al confirmar el WOD del jueves')).toBeInTheDocument();
  expect(screen.getByText('48 min')).toBeInTheDocument();
  const ht = screen.getByRole('listitem', { name: 'Hip thrust con barra' });
  expect(within(ht).getByText('4 × 6–8')).toBeInTheDocument();
  expect(within(ht).getByText('82,5 kg')).toBeInTheDocument();
  expect(within(ht).getByText('150 s')).toBeInTheDocument();
  expect(within(ht).getByText(/Subes a 82,5 kg/)).toBeInTheDocument();
  expect(screen.getAllByText('Elige un peso que te deje 2 repeticiones en reserva').length).toBeGreaterThan(0);
  expect(screen.getByText('Superserie')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Empezar sesión' }));
  expect(onStart).toHaveBeenCalled();
});

test('hecha: sin Empezar, con Editar y el resumen de lo hecho', async () => {
  const onEdit = vi.fn();
  render(<StrengthCard plan={PLAN} status="hecha" done={[0, 1, 2].map(i => ({ exercise: 'hip_thrust', setIdx: i, kg: 82.5, reps: 8 }))} onEdit={onEdit} />);
  expect(screen.getByText('Hecha')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Empezar sesión' })).toBeNull();
  expect(screen.getByText('Hip thrust con barra · 3 series')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
  expect(onEdit).toHaveBeenCalled();
});

test('en curso: Reanudar; definitiva sin aviso de recálculo', async () => {
  const onResume = vi.fn();
  const { unmount } = render(<StrengthCard plan={PLAN} status="en_curso" onResume={onResume} />);
  await userEvent.click(screen.getByRole('button', { name: 'Reanudar sesión' }));
  expect(onResume).toHaveBeenCalled();
  unmount();
  render(<StrengthCard plan={PLAN} status="definitiva" onStart={vi.fn()} />);
  expect(screen.getByText('Definitiva')).toBeInTheDocument();
  expect(screen.queryByText(/Se recalcula/)).toBeNull();
});
