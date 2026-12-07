import { clear, createStore, del, entries, get, set } from 'idb-keyval';

/** Fotos de progreso: viven solo en este dispositivo (IndexedDB), nunca se suben. */
export type View = 'front' | 'side' | 'back';
export interface PhotoSession { day: string; front?: Blob; side?: Blob; back?: Blob }

const store = createStore('habitos-fotos', 'fotos');
const key = (day: string) => `foto:${day}`;

/** En IndexedDB se guardan bytes + tipo (no Blob): se conservan igual en Safari y en cualquier entorno. */
interface StoredPhoto { type: string; bytes: ArrayBuffer }
type StoredSession = { day: string } & Partial<Record<View, StoredPhoto>>;
const VIEWS: View[] = ['front', 'side', 'back'];

function readBytes(b: Blob): Promise<ArrayBuffer> {
  if (typeof b.arrayBuffer === 'function') return b.arrayBuffer();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as ArrayBuffer);
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(b);
  });
}

function toSession(v: StoredSession): PhotoSession {
  const out: PhotoSession = { day: v.day };
  VIEWS.forEach(k => { const p = v[k]; if (p) out[k] = new Blob([p.bytes], { type: p.type }); });
  return out;
}

export async function listSessions(): Promise<PhotoSession[]> {
  const all = await entries<string, StoredSession>(store);
  return all.map(([, v]) => toSession(v)).sort((a, b) => a.day.localeCompare(b.day));
}

/** Añade o reemplaza las vistas dadas en la sesión de ese día; las demás se conservan. */
export async function saveSession(day: string, views: Partial<Record<View, Blob>>): Promise<void> {
  const prev = (await get<StoredSession>(key(day), store)) ?? { day };
  const next: StoredSession = { ...prev, day };
  for (const k of VIEWS) {
    const b = views[k];
    if (b) next[k] = { type: b.type || 'image/jpeg', bytes: await readBytes(b) };
  }
  await set(key(day), next, store);
}

export async function deleteSession(day: string): Promise<void> {
  await del(key(day), store);
}

/** Solo para tests y para empezar de cero. */
export async function clearPhotos(): Promise<void> {
  await clear(store);
}

/** Pide al navegador que no borre este almacenamiento si falta espacio. */
export async function requestPersist(): Promise<void> {
  try { await navigator.storage?.persist?.(); } catch { /* no disponible */ }
}

/** Reduce la foto a un lado mayor de `max` px en JPEG, para no llenar el almacenamiento. */
export async function resizeImage(file: Blob, max = 1600, quality = 0.85): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('No se pudo procesar la foto.'))), 'image/jpeg', quality));
}

export interface PhotoStore {
  listSessions: typeof listSessions;
  saveSession: typeof saveSession;
  deleteSession: typeof deleteSession;
  resizeImage: typeof resizeImage;
  requestPersist: typeof requestPersist;
}

export const photoStore: PhotoStore = { listSessions, saveSession, deleteSession, resizeImage, requestPersist };
