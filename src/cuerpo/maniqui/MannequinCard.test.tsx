import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Measurement, ZoneKey } from '@domain/bodyMeasure.ts';
import { MannequinCard } from './MannequinCard';
import type { FitRequest, FitView, Fitter } from './fitClient';

const TODAY = '2027-03-01';
const MEASURES: Measurement[] = [
  { day: '2027-01-20', waist_cm: 88, chest_cm: 100 },
  { day: '2027-02-17', waist_cm: 86, chest_cm: 101.5 },
];
const PROFILE = { sex: 'm' as const, heightCm: 178 };

function view(model: Partial<Record<ZoneKey, number>>, misses: FitView['misses'] = []): FitView {
  return { positions: new Float32Array(9), tris: new Uint16Array(3), model: model as FitView['model'], misses };
}
const okFitter = () => vi.fn<Fitter>(async (req: FitRequest) => view(req.measures));
const Viewer = ({ current, previous }: { current: FitView; previous?: FitView | null }) =>
  <div data-testid="viewer">{`cintura ${current.model.waist}${previous ? ` · antes ${previous.model.waist}` : ''}`}</div>;

const show = (over: Partial<Parameters<typeof MannequinCard>[0]> = {}) => {
  const fitter = over.fitter ?? okFitter();
  render(<MannequinCard measures={MEASURES} health={[]} profile={PROFILE} today={TODAY} fitter={fitter} Viewer={Viewer} {...over} />);
  return fitter;
};

test('Hoy: ajusta con las medidas vigentes, el sexo y la altura', async () => {
  const fitter = show();
  expect(await screen.findByTestId('viewer')).toHaveTextContent('cintura 86');
  expect(fitter).toHaveBeenCalledWith({ sex: 'm', heightCm: 178, weightKg: null, measures: { waist: 86, chest: 101.5 } });
});

test('Fecha anterior y Comparar: la anterior superpuesta y los cambios por zona', async () => {
  show();
  await screen.findByTestId('viewer');
  await userEvent.click(screen.getByRole('tab', { name: 'Fecha anterior' }));
  expect(await screen.findByText('cintura 88')).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Fecha' })).toHaveValue('2027-01-20');
  await userEvent.click(screen.getByRole('tab', { name: 'Comparar' }));
  expect(await screen.findByText('cintura 86 · antes 88')).toBeInTheDocument();
  expect(screen.getByText('Pecho').closest('li')).toHaveTextContent('Pecho+1,5 cm');
  expect(screen.getByText('Cintura').closest('li')).toHaveTextContent('Cintura−2,0 cm');
});

test('con una sola fecha de medidas solo hay Hoy', async () => {
  show({ measures: [MEASURES[0]] });
  await screen.findByTestId('viewer');
  expect(screen.queryByRole('tab', { name: 'Comparar' })).not.toBeInTheDocument();
});

test('avisa de una zona que el maniquí no alcanza, sin forzarla', async () => {
  show({ fitter: vi.fn<Fitter>(async () => view({ waist: 92 }, [{ key: 'waist', measured: 96, model: 92 }])) });
  expect(await screen.findByText('Cintura: el maniquí llega a 92,0 cm y mediste 96,0. ¿Repasas la medida?')).toBeInTheDocument();
});

test('sin sexo o altura pide completarlos y no calcula', () => {
  const fitter = show({ profile: null });
  expect(screen.getByText('Completa sexo y altura en Ajustes para ver el maniquí.')).toBeInTheDocument();
  expect(fitter).not.toHaveBeenCalled();
});

test('sin medidas lo explica y usa el peso', async () => {
  const health = ['2027-02-24', '2027-02-25', '2027-02-26', '2027-02-27', '2027-02-28', '2027-03-01'].map(day => ({ day, weight_kg: 80 }));
  const fitter = show({ measures: [], health });
  await screen.findByTestId('viewer');
  expect(screen.getByText(/Aún sin medidas: el maniquí sale de tu altura y peso\./)).toBeInTheDocument();
  expect(fitter).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 80, measures: {} }));
});

test('sin medidas ni peso no promete usar el peso', async () => {
  show({ measures: [], health: [] });
  await screen.findByTestId('viewer');
  expect(screen.getByText(/el maniquí sale de tu altura\. Añade/)).toBeInTheDocument();
});

test('si falla el cálculo lo dice', async () => {
  show({ fitter: vi.fn<Fitter>(async () => { throw new Error('sin red'); }) });
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No se pudo preparar el maniquí: sin red'));
});
