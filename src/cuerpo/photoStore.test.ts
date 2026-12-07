import { clearPhotos, deleteSession, listSessions, saveSession } from './photoStore';

const blob = (t: string) => new Blob([t], { type: 'image/jpeg' });
const text = (b: Blob) => new Promise<string>(res => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(b); });
beforeEach(() => clearPhotos());

test('guardar dos veces el mismo día suma las vistas', async () => {
  await saveSession('2027-01-05', { front: blob('f') });
  await saveSession('2027-01-05', { side: blob('s') });
  const [s] = await listSessions();
  expect(s.day).toBe('2027-01-05');
  expect(Object.keys(s).sort()).toEqual(['day', 'front', 'side']);
});

test('una vista nueva reemplaza la del mismo día', async () => {
  await saveSession('2027-01-05', { front: blob('vieja') });
  await saveSession('2027-01-05', { front: blob('nueva') });
  const [s] = await listSessions();
  expect(await text(s.front!)).toBe('nueva');
  expect(s.front!.type).toBe('image/jpeg');
});

test('las sesiones vienen ordenadas y se pueden borrar', async () => {
  await saveSession('2027-02-01', { back: blob('b') });
  await saveSession('2027-01-05', { front: blob('f') });
  expect((await listSessions()).map(s => s.day)).toEqual(['2027-01-05', '2027-02-01']);
  await deleteSession('2027-01-05');
  expect((await listSessions()).map(s => s.day)).toEqual(['2027-02-01']);
});
