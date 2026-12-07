import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { shiftDay } from '@domain/week.ts';
import type { Measurement } from '@domain/bodyMeasure.ts';
import { CuerpoScreen } from './CuerpoScreen';
import type { CuerpoDeps } from './deps';
import type { CuerpoData } from '../data/cuerpoRepo';
import type { PhotoSession, PhotoStore } from './photoStore';

const TODAY = '2027-03-01';

// Datos inventados: 60 días de peso casi a diario, subiendo poco a poco.
const HEALTH = Array.from({ length: 60 }, (_, k) => ({
  day: shiftDay(TODAY, k - 59),
  weight_kg: k % 7 === 3 ? null : Math.round((77.8 + Math.floor(k / 5) * 0.06) * 10) / 10,
  fat_pct: 18,
}));
const MEASURES: Measurement[] = [
  { day: '2027-01-20', waist_cm: 85, arm_cm: 35, arm_mode: 'contraido' },
  { day: '2027-02-17', waist_cm: 84, arm_cm: 35.5, arm_mode: 'contraido' },
];

function deps(data: Partial<CuerpoData> = {}, over: Partial<CuerpoDeps> = {}): CuerpoDeps {
  return {
    load: vi.fn(async () => ({ health: HEALTH, measures: MEASURES, armMode: 'contraido' as const, ...data })),
    saveMeasure: vi.fn(async () => {}),
    saveArmMode: vi.fn(async () => {}),
    ...over,
  };
}

function photos(sessions: PhotoSession[] = []): PhotoStore & { saved: unknown[] } {
  const saved: unknown[] = [];
  let list = [...sessions];
  return {
    saved,
    listSessions: vi.fn(async () => list),
    saveSession: vi.fn(async (day, views) => { saved.push({ day, views }); list = [...list.filter(s => s.day !== day), { day, ...views }]; }),
    deleteSession: vi.fn(async day => { list = list.filter(s => s.day !== day); }),
    resizeImage: vi.fn(async (b: Blob) => b),
    requestPersist: vi.fn(async () => {}),
  };
}

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }));
});

const show = (d = deps(), p = photos()) => { render(<CuerpoScreen deps={d} photos={p} today={TODAY} />); return { d, p }; };
const card = (name: string) => screen.getByRole('region', { name });

// ── Peso ────────────────────────────────────────────────────────────────────

test('peso: media de 7 días, cambio en 4 semanas y grasa orientativa', async () => {
  show();
  const c = await screen.findByRole('region', { name: 'Peso' });
  expect(within(c).getByText('media 7 días').previousElementSibling).toHaveTextContent(/^\d+,\d kg$/);
  expect(within(c).getByText(/^▲ 0,\d kg en 4 semanas$/)).toBeInTheDocument();
  expect(within(c).getByText('Grasa 18,0 % · orientativo')).toBeInTheDocument();
  expect(within(c).getByRole('img', { name: /Media de 7 días/ })).toBeInTheDocument();
});

test('peso: sin datos explica qué revisar y no dibuja gráfica', async () => {
  show(deps({ health: [] }));
  const c = await screen.findByRole('region', { name: 'Peso' });
  expect(within(c).getByText('Aún no llega tu peso desde Salud.')).toBeInTheDocument();
  expect(within(c).getByText(/la báscula escribe el peso en Salud/)).toBeInTheDocument();
  expect(within(c).queryByRole('img')).not.toBeInTheDocument();
});

// ── Medidas ─────────────────────────────────────────────────────────────────

test('medidas: sin mediciones lo dice', async () => {
  show(deps({ measures: [] }));
  expect(await screen.findByText('Medidas · aún sin medir')).toBeInTheDocument();
});

test('medidas: la última medición con su cambio', async () => {
  show();
  await screen.findByText('Medidas · hace 12 días');
  const c = card('Medidas');
  const waist = within(c).getByText('Cintura').closest('li')!;
  expect(within(waist).getByText('84,0')).toBeInTheDocument();
  expect(within(waist).getByText('▼ 1,0')).toBeInTheDocument();
  expect(within(within(c).getByText('Cuello').closest('li')!).getByText('—')).toBeInTheDocument();
});

async function openMeasures() {
  await userEvent.click(await screen.findByRole('button', { name: 'Nuevas medidas' }));
  return screen.getByRole('dialog', { name: 'Nuevas medidas' });
}

test('nuevas medidas: sin modo de brazo, pide elegirlo y lo guarda', async () => {
  const { d } = show(deps({ armMode: null }));
  const dlg = await openMeasures();
  await userEvent.click(within(dlg).getByRole('radio', { name: 'Relajado' }));
  await userEvent.type(within(dlg).getByLabelText('Brazo'), '34');
  await userEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
  expect(d.saveArmMode).toHaveBeenCalledWith('relajado');
  expect(d.saveMeasure).toHaveBeenCalledWith(expect.objectContaining({ day: TODAY, arm_cm: 34, arm_mode: 'relajado' }));
});

test('nuevas medidas: fuera de rango no se guarda', async () => {
  const { d } = show();
  const dlg = await openMeasures();
  expect(within(dlg).getByText('Brazo (contraído)')).toBeInTheDocument();
  await userEvent.type(within(dlg).getByLabelText('Cintura'), '45');
  await userEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
  expect(within(dlg).getByText('Cintura: entre 50 y 160 cm.')).toBeInTheDocument();
  expect(d.saveMeasure).not.toHaveBeenCalled();
});

test('nuevas medidas: sin ninguna medida no se guarda', async () => {
  const { d } = show();
  const dlg = await openMeasures();
  await userEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
  expect(within(dlg).getByText('Apunta al menos una medida.')).toBeInTheDocument();
  expect(d.saveMeasure).not.toHaveBeenCalled();
});

test('nuevas medidas: un salto de más del 8 % pide confirmación', async () => {
  const { d } = show();
  const dlg = await openMeasures();
  await userEvent.type(within(dlg).getByLabelText('Cintura'), '92');
  await userEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
  expect(within(dlg).getByText('¿Seguro? Cintura pasa de 84,0 a 92,0 cm.')).toBeInTheDocument();
  expect(d.saveMeasure).not.toHaveBeenCalled();
  await userEvent.click(within(dlg).getByRole('button', { name: 'Guardar igualmente' }));
  expect(d.saveMeasure).toHaveBeenCalledWith(expect.objectContaining({ waist_cm: 92 }));
  expect(await screen.findByText('Medidas · hoy')).toBeInTheDocument();
});

test('nuevas medidas: una fecha ya medida rellena el formulario', async () => {
  show();
  const dlg = await openMeasures();
  const date = within(dlg).getByLabelText('Fecha');
  await userEvent.clear(date);
  await userEvent.type(date, '2027-02-17');
  expect(within(dlg).getByLabelText('Cintura')).toHaveValue('84,0');
});

test('nuevas medidas: si falla al guardar, lo dice y conserva lo escrito', async () => {
  show(deps({}, { saveMeasure: vi.fn(async () => { throw new Error('sin conexión'); }) }));
  const dlg = await openMeasures();
  await userEvent.type(within(dlg).getByLabelText('Cintura'), '83,5');
  await userEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
  expect(await within(dlg).findByText('No se guardó: sin conexión')).toBeInTheDocument();
  expect(within(dlg).getByLabelText('Cintura')).toHaveValue('83,5');
});

// ── Fotos ───────────────────────────────────────────────────────────────────

const jpg = (t: string) => new File([t], `${t}.jpg`, { type: 'image/jpeg' });

test('fotos: sin sesiones, sin comparar y con el aviso de que viven en el iPhone', async () => {
  show();
  expect(await screen.findByText('Fotos · aún no hay')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Comparar' })).not.toBeInTheDocument();
  expect(screen.getByText('Las fotos se guardan solo en este iPhone. Si borras la app, se pierden.')).toBeInTheDocument();
});

test('fotos: hacer una foto frontal la reduce y la guarda en la sesión de hoy', async () => {
  const p = photos();
  show(deps(), p);
  await userEvent.click(await screen.findByRole('button', { name: 'Nuevas fotos' }));
  const dlg = screen.getByRole('dialog', { name: 'Nuevas fotos' });
  expect(within(dlg).getByRole('button', { name: 'Guardar' })).toBeDisabled();
  await userEvent.upload(within(dlg).getByLabelText('Foto frontal'), jpg('f'));
  await userEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
  expect(p.resizeImage).toHaveBeenCalled();
  expect(p.saveSession).toHaveBeenCalledWith(TODAY, { front: expect.any(File) });
  expect(await screen.findByText('Fotos · 1 mar')).toBeInTheDocument();
});

test('fotos: comparar dos fechas y borrar una con confirmación', async () => {
  const p = photos([{ day: '2027-01-03', front: jpg('a') }, { day: '2027-02-28', front: jpg('b'), side: jpg('c') }]);
  show(deps(), p);
  await userEvent.click(await screen.findByRole('button', { name: 'Comparar' }));
  const dlg = screen.getByRole('dialog', { name: 'Comparar fotos' });
  expect(within(dlg).getByRole('img', { name: 'Frontal · 3 ene' })).toBeInTheDocument();
  expect(within(dlg).getByRole('img', { name: 'Frontal · 28 feb' })).toBeInTheDocument();
  await userEvent.click(within(dlg).getByRole('button', { name: 'Lateral' }));
  expect(within(dlg).getByText('Sin foto')).toBeInTheDocument();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  await userEvent.click(within(dlg).getByRole('button', { name: 'Borrar fotos del 3 ene' }));
  expect(confirm).toHaveBeenCalledWith('Se borrarán del iPhone y no se pueden recuperar.');
  expect(p.deleteSession).toHaveBeenCalledWith('2027-01-03');
  confirm.mockRestore();
});

test('fotos: cancelar el borrado no borra nada', async () => {
  const p = photos([{ day: '2027-01-03', front: jpg('a') }, { day: '2027-02-28', front: jpg('b') }]);
  show(deps(), p);
  await userEvent.click(await screen.findByRole('button', { name: 'Comparar' }));
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Comparar fotos' })).getByRole('button', { name: 'Borrar fotos del 28 feb' }));
  expect(p.deleteSession).not.toHaveBeenCalled();
  confirm.mockRestore();
});

test('al abrir pide que el navegador conserve las fotos', async () => {
  const p = photos();
  show(deps(), p);
  await screen.findByText('Fotos · aún no hay');
  expect(p.requestPersist).toHaveBeenCalled();
});

test('peso: una semana sin pesarse no esconde la gráfica', async () => {
  show(deps({ health: HEALTH.slice(0, 45) }));
  const c = await screen.findByRole('region', { name: 'Peso' });
  expect(within(c).getByText('Sin pesajes esta semana')).toBeInTheDocument();
  expect(within(c).queryByText('Aún no llega tu peso desde Salud.')).not.toBeInTheDocument();
  expect(within(c).getByRole('img', { name: /Media de 7 días/ })).toBeInTheDocument();
});

test('nuevas medidas: cambiar a una fecha sin medir vacía el formulario', async () => {
  show(deps({ measures: [...MEASURES, { day: TODAY, waist_cm: 83, neck_cm: 38 }] }));
  const dlg = await openMeasures();
  expect(within(dlg).getByLabelText('Cuello')).toHaveValue('38,0');
  const date = within(dlg).getByLabelText('Fecha');
  await userEvent.clear(date);
  await userEvent.type(date, '2027-02-25');
  expect(within(dlg).getByLabelText('Cuello')).toHaveValue('');
  expect(within(dlg).getByLabelText('Cintura')).toHaveValue('');
});

test('fotos: la cámara que se abre es la trasera', async () => {
  show();
  await userEvent.click(await screen.findByRole('button', { name: 'Nuevas fotos' }));
  expect(within(screen.getByRole('dialog', { name: 'Nuevas fotos' })).getByLabelText('Foto frontal')).toHaveAttribute('capture', 'environment');
});
