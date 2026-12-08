/** El ajuste corre en un Web Worker (≈0,6 s) para no congelar la pantalla. Resultados en caché por entrada. */
import type { ZoneKey } from '@domain/bodyMeasure.ts';
import type { FitInput, FitMiss } from './fit';

export type FitRequest = FitInput;
export interface FitView {
  /** Posiciones en metros, con los pies en y = 0. */
  positions: Float32Array;
  tris: Uint16Array;
  model: Record<ZoneKey, number>;
  misses: FitMiss[];
}
export type Fitter = (req: FitRequest) => Promise<FitView>;

export const MH_URL = `${import.meta.env.BASE_URL}maniqui/makehuman.bin`;

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (v: FitView) => void; reject: (e: Error) => void }>();
const cache = new Map<string, Promise<FitView>>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./fit.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<{ id: number; view?: FitView; error?: string }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.view) p.resolve(e.data.view); else p.reject(new Error(e.data.error ?? 'Error en el maniquí'));
  };
  return worker;
}

export const workerFitter: Fitter = req => {
  const key = JSON.stringify(req);
  let p = cache.get(key);
  if (!p) {
    p = new Promise<FitView>((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      getWorker().postMessage({ id, url: MH_URL, req });
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
};
