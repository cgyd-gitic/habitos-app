import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrengthLog } from './StrengthLog';
import { draftFromPlan, type StrengthDraft } from './strengthDraft';
import { HISTORY, PLAN } from './strengthFixture';

function setup(over: Partial<Parameters<typeof StrengthLog>[0]> = {}) {
  let last: StrengthDraft = draftFromPlan('s1', PLAN);
  const onChange = vi.fn((d: StrengthDraft) => { last = d; });
  const props = { draft: last, history: HISTORY, onChange, onFinish: vi.fn().mockResolvedValue(undefined), onDiscard: vi.fn().mockResolvedValue(undefined), ...over };
  const r = render(<StrengthLog {...props} />);
  const rerender = () => r.rerender(<StrengthLog {...props} draft={last} />);
  return { props, onChange, rerender, get last() { return last; } };
}

afterEach(() => vi.useRealTimers());

test('una fila por serie con el kg sugerido', () => {
  setup();
  expect(screen.getByLabelText('Hip thrust con barra · serie 1 · kg')).toHaveValue('82,5');
  expect(screen.getAllByLabelText(/Hip thrust con barra · serie \d · kg/)).toHaveLength(4);
});

test('kg con coma y ✓ → serie hecha con 82.5 y arranca el descanso', () => {
  const s = setup();
  fireEvent.change(screen.getByLabelText('Hip thrust con barra · serie 1 · kg'), { target: { value: '85,5' } });
  s.rerender();
  fireEvent.change(screen.getByLabelText('Hip thrust con barra · serie 1 · reps'), { target: { value: '8' } });
  s.rerender();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar serie 1 de Hip thrust con barra' }));
  expect(s.last.sets[0]).toEqual({ exercise: 'hip_thrust', setIdx: 0, kg: 85.5, reps: 8, done: true });
  expect(screen.getByRole('timer')).toHaveTextContent('2:30');
});

test('el descanso acaba, vibra y desaparece', () => {
  vi.useFakeTimers();
  const vibrate = vi.fn();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar serie 1 de Hip thrust con barra' }));
  act(() => { vi.advanceTimersByTime(150_000); });
  expect(screen.queryByRole('timer')).toBeNull();
  expect(vibrate).toHaveBeenCalled();
});

test('Cambiar rota el ejercicio y reinicia sus series', () => {
  const s = setup();
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar Hip thrust con barra' }));
  const next = PLAN.ejercicios[0].opciones[1];
  expect(s.last.plan.ejercicios[0].id).toBe(next);
  expect(s.last.plan.ejercicios[0].manual).toBe(true);
  expect(s.last.sets.filter(x => x.exercise === 'hip_thrust')).toHaveLength(0);
  expect(s.last.sets.filter(x => x.exercise === next)).toHaveLength(4);
});

test('Terminar llama a onFinish; si falla, avisa y deja reintentar', async () => {
  const onFinish = vi.fn().mockRejectedValueOnce(new Error('red')).mockResolvedValue(undefined);
  setup({ onFinish });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Terminar sesión' })); });
  expect(onFinish).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo guardar. Vuelve a intentarlo.');
  expect(screen.getByRole('button', { name: 'Terminar sesión' })).toBeEnabled();
});

test('Descartar pide confirmación', async () => {
  const s = setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Descartar sesión' })); });
  expect(s.props.onDiscard).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Descartar sesión' })); });
  expect(s.props.onDiscard).toHaveBeenCalled();
  confirm.mockRestore();
});

test('Cambiar con series marcadas pide confirmación; volver a la opción no enseña textos viejos', () => {
  const s = setup();
  fireEvent.change(screen.getByLabelText('Hip thrust con barra · serie 1 · reps'), { target: { value: '8' } });
  s.rerender();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar serie 1 de Hip thrust con barra' }));
  s.rerender();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar Hip thrust con barra' }));
  expect(s.last.plan.ejercicios[0].id).toBe('hip_thrust');
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar Hip thrust con barra' }));
  s.rerender();
  expect(s.last.plan.ejercicios[0].id).not.toBe('hip_thrust');
  const n = PLAN.ejercicios[0].opciones.length;
  for (let k = 1; k < n; k++) { fireEvent.click(screen.getByRole('button', { name: `Cambiar ${s.last.plan.ejercicios[0].nombre}` })); s.rerender(); }
  expect(s.last.plan.ejercicios[0].id).toBe('hip_thrust');
  expect(screen.getByLabelText('Hip thrust con barra · serie 1 · reps')).toHaveValue('');
  confirm.mockRestore();
});

test('al editar hay «Cancelar» y no «Descartar sesión»', () => {
  const onCancel = vi.fn();
  setup({ onCancel });
  expect(screen.queryByRole('button', { name: 'Descartar sesión' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(onCancel).toHaveBeenCalled();
});

test('marcar una serie prepara el sonido dentro del toque (iPhone lo exige)', async () => {
  const { resetAudioForTests } = await import('./restAlert');
  const resume = vi.fn().mockResolvedValue(undefined);
  class Ctx { currentTime = 0; state = 'suspended'; destination = {}; resume = resume;
    createOscillator() { return { frequency: { value: 0 }, connect() { return this; }, start() {}, stop() {}, disconnect() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() { return this; }, disconnect() {} }; }
    createBuffer() { return {}; } createBufferSource() { return { buffer: null, connect() {}, start() {} }; } }
  vi.stubGlobal('AudioContext', Ctx);
  resetAudioForTests();
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar serie 1 de Hip thrust con barra' }));
  expect(resume).toHaveBeenCalled();
  vi.unstubAllGlobals();
});

test('la nota de superserie va en su propia línea, fuera del título', () => {
  setup();
  const note = screen.getByText('Superserie con el siguiente');
  expect(note.closest('.t')).toBeNull();
  expect(screen.getByText('Curl con barra', { selector: '.t' })).toBeInTheDocument();
});
