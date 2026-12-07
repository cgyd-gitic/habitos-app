import { act, fireEvent, render, screen } from '@testing-library/react';
import { RestTimer } from './RestTimer';
import { primeAudio, resetAudioForTests } from './restAlert';

// Web Audio falso: registra cuándo empieza y si se para cada pitido.
class FakeOsc {
  static all: FakeOsc[] = [];
  frequency = { value: 0 }; startAt = -1; stopped = false;
  constructor() { FakeOsc.all.push(this); }
  connect() { return this; }
  start(t: number) { this.startAt = t; }
  stop(t?: number) { if (t === undefined) this.stopped = true; } // stop(t) programado no cuenta como cancelar
  disconnect() {}
}
class FakeCtx {
  static created = 0;
  currentTime = 100; state = 'suspended'; destination = {};
  constructor() { FakeCtx.created++; }
  resume = vi.fn(async () => { this.state = 'running'; });
  createOscillator() { return new FakeOsc(); }
  createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() { return this; }, disconnect() {} }; }
  createBuffer() { return {}; }
  createBufferSource() { return { buffer: null, connect() {}, start() {} }; }
}

let release: ReturnType<typeof vi.fn>;
let request: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.useFakeTimers();
  FakeOsc.all = []; FakeCtx.created = 0;
  vi.stubGlobal('AudioContext', FakeCtx);
  resetAudioForTests();
  release = vi.fn().mockResolvedValue(undefined);
  request = vi.fn().mockResolvedValue({ release });
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('primeAudio, al tocar ✓, crea y reanuda el audio (iPhone lo exige con un toque)', () => {
  primeAudio();
  expect(FakeCtx.created).toBe(1);
});

test('programa los pitidos para el final del descanso y no los repite', () => {
  primeAudio();
  render(<RestTimer seconds={90} onDone={vi.fn()} />);
  expect(FakeOsc.all.length).toBeGreaterThan(0);
  expect(Math.min(...FakeOsc.all.map(o => o.startAt))).toBe(190);
});

test('Saltar cancela los pitidos pendientes y avisa', () => {
  primeAudio();
  const onDone = vi.fn();
  render(<RestTimer seconds={90} onDone={onDone} />);
  fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
  expect(FakeOsc.all.every(o => o.stopped)).toBe(true);
  expect(onDone).toHaveBeenCalled();
});

test('al llegar a 0 enseña «¡Siguiente serie!» unos segundos y luego avisa', () => {
  const onDone = vi.fn();
  render(<RestTimer seconds={3} onDone={onDone} />);
  act(() => { vi.advanceTimersByTime(3000); });
  expect(screen.queryByRole('timer')).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('¡Siguiente serie!');
  expect(onDone).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(4000); });
  expect(onDone).toHaveBeenCalled();
});

test('mantiene la pantalla encendida durante el descanso y la suelta al acabar', async () => {
  const { unmount } = render(<RestTimer seconds={60} onDone={vi.fn()} />);
  await act(async () => {});
  expect(request).toHaveBeenCalledWith('screen');
  unmount();
  expect(release).toHaveBeenCalled();
});

test('sin Web Audio ni Wake Lock sigue funcionando', () => {
  vi.stubGlobal('AudioContext', undefined);
  resetAudioForTests();
  Object.defineProperty(navigator, 'wakeLock', { value: undefined, configurable: true });
  primeAudio();
  render(<RestTimer seconds={1} onDone={vi.fn()} />);
  act(() => { vi.advanceTimersByTime(1000); });
  expect(screen.getByRole('alert')).toBeInTheDocument();
});
