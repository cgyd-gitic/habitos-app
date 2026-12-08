import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RationReview } from '@domain/rationReview.ts';
import { RationCard } from './RationCard';

const TODAY = '2027-01-20'; // miércoles
const rv = (o: Partial<RationReview>): RationReview => ({ status: 'vas_bien', from: '2027-01-02', days: 18, weighIns: 15, daysLeft: 0, ratePct: 0.32, deltaKcal: 0, ...o });

test('sin empezar: lo explica y deja empezar hoy', async () => {
  const onSave = vi.fn(async () => {});
  render(<RationCard state={{ review: rv({ status: 'sin_empezar', from: null, ratePct: null }), settings: undefined }} today={TODAY} onSave={onSave} />);
  expect(screen.getByText(/Empieza a contar con tu primera compra marcada/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Empezar a contar hoy' }));
  expect(onSave).toHaveBeenCalledWith({ adjustKcal: 0, since: TODAY });
});

test('pocos datos: desde cuándo cuenta y cuántos días faltan', () => {
  render(<RationCard state={{ review: rv({ status: 'pocos_datos', days: 10, daysLeft: 4, ratePct: null }), settings: undefined }} today={TODAY} onSave={vi.fn()} />);
  expect(screen.getByText('Contando desde el 2 ene · faltan 4 días')).toBeInTheDocument();
});

test('pocos datos con los días cumplidos: faltan pesadas', () => {
  render(<RationCard state={{ review: rv({ status: 'pocos_datos', days: 15, daysLeft: 0, weighIns: 3, ratePct: null }), settings: undefined }} today={TODAY} onSave={vi.fn()} />);
  expect(screen.getByText('Contando desde el 2 ene · faltan pesadas (3 de 6)')).toBeInTheDocument();
});

test('en rango: vas bien, sin botones', () => {
  render(<RationCard state={{ review: rv({}), settings: undefined }} today={TODAY} onSave={vi.fn()} />);
  expect(screen.getByText((_, el) => el?.tagName === 'P' && /\+0,32 %\/sem.*Vas bien/.test(el.textContent ?? ''))).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull();
});

test('lento: propone subir; aplicar suma al ajuste y vuelve a contar desde hoy', async () => {
  const onSave = vi.fn(async () => {});
  render(<RationCard state={{ review: rv({ status: 'lento', ratePct: 0.1, deltaKcal: 150 }), settings: { adjustKcal: 150, since: '2027-01-02' } }} today={TODAY} onSave={onSave} />);
  expect(screen.getByText('Propuesta: +150 kcal al día')).toBeInTheDocument();
  expect(screen.getByText('Ajuste actual: +150 kcal al día')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
  expect(onSave).toHaveBeenCalledWith({ adjustKcal: 300, since: TODAY });
  expect(await screen.findByText(/se nota al generar la próxima semana/)).toBeInTheDocument();
});

test('rápido: «Ahora no» la aparca hasta el lunes siguiente', async () => {
  const onSave = vi.fn(async () => {});
  render(<RationCard state={{ review: rv({ status: 'rapido', ratePct: 0.8, deltaKcal: -250 }), settings: undefined }} today={TODAY} onSave={onSave} />);
  expect(screen.getByText('Propuesta: −250 kcal al día')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
  expect(onSave).toHaveBeenCalledWith({ adjustKcal: 0, snoozeUntil: '2027-01-25' });
  expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull();
});

test('aparcada: muestra el ritmo pero no la propuesta', () => {
  render(<RationCard state={{ review: rv({ status: 'rapido', ratePct: 0.8, deltaKcal: -250 }), settings: { adjustKcal: 0, snoozeUntil: '2027-01-25' } }} today={TODAY} onSave={vi.fn()} />);
  expect(screen.getByText(/\+0,8 %\/sem/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull();
});

test('muestra cuántas comidas fuera hubo en el periodo, como contexto', () => {
  render(<RationCard state={{ review: rv({}), settings: undefined, mealsOut: 3 }} today={TODAY} onSave={vi.fn()} />);
  expect(screen.getByText('3 comidas fuera en este periodo')).toBeInTheDocument();
});
