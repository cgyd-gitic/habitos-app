// Aviso sonoro del fin del descanso. iPhone no tiene navigator.vibrate y solo deja sonar audio
// desbloqueado por un toque: primeAudio() se llama al tocar ✓ y los pitidos se programan en ese momento.

interface AudioCtxLike {
  currentTime: number; destination: unknown; resume?: () => Promise<void>;
  createOscillator(): OscillatorNode; createGain(): GainNode; createBuffer(ch: number, len: number, rate: number): AudioBuffer; createBufferSource(): AudioBufferSourceNode;
}
type AudioCtor = new () => AudioCtxLike;

let ctx: AudioCtxLike | null = null;

export function resetAudioForTests(): void { ctx = null; }

function audio(): AudioCtxLike | null {
  if (ctx) return ctx;
  const g = globalThis as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  const C = g.AudioContext ?? g.webkitAudioContext;
  if (!C) return null;
  try { ctx = new C(); } catch { return null; }
  return ctx;
}

/** Llamar dentro de un toque: crea/reanuda el audio y reproduce un silencio para desbloquearlo en iOS. */
export function primeAudio(): void {
  const c = audio();
  if (!c) return;
  try {
    void c.resume?.();
    const src = c.createBufferSource();
    src.buffer = c.createBuffer(1, 1, 22050);
    src.connect(c.destination as AudioNode);
    src.start(0);
  } catch { /* sin audio: queda el aviso en pantalla */ }
}

/** Programa tres pitidos cortos dentro de `inSeconds`. Devuelve la función que los cancela. */
export function scheduleBeeps(inSeconds: number): () => void {
  const c = audio();
  if (!c) return () => {};
  const t0 = c.currentTime + inSeconds;
  const oscs: OscillatorNode[] = [];
  try {
    [0, 0.25, 0.5].forEach((d, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.5, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
      o.connect(g); g.connect(c.destination as AudioNode);
      o.start(t0 + d); o.stop(t0 + d + 0.2);
      oscs.push(o);
    });
  } catch { /* sin audio */ }
  return () => { for (const o of oscs) { try { o.stop(); o.disconnect(); } catch { /* ya parado */ } } };
}
