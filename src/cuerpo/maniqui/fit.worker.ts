/// <reference lib="webworker" />
import { parseMh, type MhData } from './mhModel';
import { fitBody } from './fit';
import { meshHeight } from './tape';
import type { FitRequest, FitView } from './fitClient';

let data: Promise<MhData> | null = null;

self.onmessage = async (e: MessageEvent<{ id: number; url: string; req: FitRequest }>) => {
  const { id, url, req } = e.data;
  try {
    data ??= fetch(url).then(r => { if (!r.ok) throw new Error(`No se pudo descargar el maniquí (${r.status})`); return r.arrayBuffer(); }).then(parseMh);
    const mh = await data;
    const r = fitBody(mh, req);
    const { min } = meshHeight(r.positions, mh.tris);
    const k = r.scale * 0.1; // dm → m a la altura real
    const positions = new Float32Array(r.positions.length);
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = r.positions[i] * k;
      positions[i + 1] = (r.positions[i + 1] - min) * k;
      positions[i + 2] = r.positions[i + 2] * k;
    }
    const tris = new Uint16Array(mh.tris);
    const view: FitView = { positions, tris, model: r.model, misses: r.misses };
    (self as unknown as Worker).postMessage({ id, view }, [positions.buffer, tris.buffer]);
  } catch (err) {
    data = null;
    (self as unknown as Worker).postMessage({ id, error: (err as Error).message });
  }
};
