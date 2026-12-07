// Recibe el WOD que «Preguntar a Claude» ha leído de una captura (Atajo «Hábitos · WOD») y lo deja por revisar.
import { admin, json } from '../_shared/admin.ts';
import { safeEqual } from '../_shared/domain/health.ts';
import { parseWodText } from '../_shared/domain/wodParse.ts';
import { crossfitDays, defaultWodDay } from '../_shared/domain/wodDate.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!safeEqual(token, Deno.env.get('HEALTH_INGEST_TOKEN') ?? '\u0000')) return json({ error: 'unauthorized' }, 401);

  const userId = Deno.env.get('OWNER_USER_ID')!;
  const db = admin();
  const raw = await req.text();
  const cleanup = () => db.from('wod_ingest_log').delete().lt('created_at', new Date(Date.now() - 7 * 86400000).toISOString());

  const parsed = parseWodText(raw);
  if (!parsed) {
    await db.from('wod_ingest_log').insert({ user_id: userId, raw: raw.slice(0, 200000), error: 'sin JSON válido o sin ejercicios' });
    await cleanup();
    return json({ error: 'No se pudo leer el WOD. Vuelve a intentarlo.' }, 422);
  }

  // Fecha por defecto: último CrossFit planificado de los últimos 7 días (plan guardado o semana tipo).
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
  const from = new Date(Date.parse(`${today}T12:00:00Z`) - 13 * 86400000).toISOString().slice(0, 10);
  const [plans, tpl] = await Promise.all([
    db.from('week_plan').select('id, week_start').eq('user_id', userId).eq('specials_only', false).gte('week_start', from).lte('week_start', today),
    db.from('week_template').select('weekday, activities').eq('user_id', userId),
  ]);
  const planIds = (plans.data ?? []).map(p => p.id);
  const acts = planIds.length ? await db.from('activity').select('day, kind').in('week_plan_id', planIds) : { data: [] as { day: string; kind: string }[] };
  const template = Object.fromEntries((tpl.data ?? []).map(r => [Number(r.weekday), (r.activities as { kind: string }[]) ?? []]));
  const cf = crossfitDays(
    today,
    (acts.data ?? []).map(a => ({ day: String(a.day), kind: String(a.kind) })),
    (plans.data ?? []).map(p => String(p.week_start)),
    template,
  );
  const day = defaultWodDay(parsed.date, today, cf);

  const { data: wod, error } = await db.from('wod').insert({ user_id: userId, day, status: 'pendiente', raw: parsed }).select('id').single();
  if (error || !wod) return json({ error: error?.message ?? 'no se pudo guardar' }, 500);
  const rows = parsed.blocks.flatMap((b, bi) => b.exercises.map((e, ord) => ({
    wod_id: wod.id, user_id: userId, block_idx: bi, block_type: b.type, block_format: b.format, ord,
    name: e.name, pattern: e.pattern, groups: e.groups, sets: e.sets, reps: e.reps, load_text: e.load,
  })));
  const ins = await db.from('wod_exercise').insert(rows);
  if (ins.error) {
    await db.from('wod').delete().eq('id', wod.id);
    return json({ error: ins.error.message }, 500);
  }
  await cleanup();
  return json({ mensaje: `WOD recibido: ${rows.length} ejercicios. Revísalo en Entreno.`, id: wod.id, day });
});
