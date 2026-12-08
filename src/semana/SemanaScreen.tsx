import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { DndContext, PointerSensor, TouchSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import type { Activity, ActivityKind, ContextKind } from '@domain/activities.ts';
import { ACTIVITY_DEFAULTS, newId } from '@domain/activities.ts';
import { applyBlocks, expandBlocks, expandCongress, buildWeek, ownBlocksOf, shiftDay, SURGERY } from '@domain/week.ts';
import type { LoadedWeek, WeekPlanRow } from '../data/weekRepo';
import { DayRow } from './DayRow';
import { ReviewCard } from './ReviewCard';
import { RationCard } from './RationCard';
import type { RationSettings, RationState } from '@domain/rationReview.ts';
import { weekRange } from './weekRange';
import type { WeeklyReview } from '@domain/weeklyReview.ts';
import { Tray, TRAY, type TrayItem } from './Tray';
import { PatternsCard, type PatternsSummary } from './PatternsCard';
import { ActivitySheet, CongressSheet, MeTimeSheet, SimpleSheet, SurgerySheet } from './DetailSheet';
import './semana.css';

export interface MeTime { id: string; day: string; start: string; label: string }

export interface SemanaDeps {
  loadWeek(weekStart: string): Promise<LoadedWeek>;
  loadTemplate(): Promise<Record<number, Activity[]>>;
  saveWeek(weekStart: string, acts: Activity[], ctx: Record<string, ContextKind>): Promise<WeekPlanRow>;
  generateWeek(weekStart: string): Promise<{ count: number; menu?: boolean; replanned?: boolean }>;
  /** Semanas lejanas: guarda solo cirugías, congresos, festivos y vacaciones. */
  saveSpecialDays(weekStart: string, blocks: Activity[], ctx: Record<string, ContextKind>): Promise<WeekPlanRow>;
  loadMeTime?(weekStart: string): Promise<MeTime[]>;
  saveMeTime?(weekStart: string, items: MeTime[]): Promise<void>;
  /** Repaso de la semana anterior a la que se planifica. */
  loadReview?(weekStart: string, until?: string): Promise<WeeklyReview>;
  /** Revisión de raciones por el ritmo de peso. */
  loadRation?(today: string): Promise<RationState>;
  saveRation?(r: RationSettings): Promise<void>;
  /** Patrones personales de los últimos 90 días. */
  loadPatterns?(today: string): Promise<PatternsSummary>;
}

/** Sábado y domingo se planifica la semana siguiente. */
export function defaultWeekStart(today = new Date()): string {
  const monday = startOfWeek(today, { weekStartsOn: 1 });
  const dow = today.getDay();
  return format(dow === 6 || dow === 0 ? addDays(monday, 7) : monday, 'yyyy-MM-dd');
}

const madridToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
/** Lo único que se puede apuntar en una semana lejana. */
const SPECIAL_KINDS: TrayItem['kind'][] = ['festivo', 'vacaciones', 'cirugia', 'congreso'];
const FAR_TRAY = TRAY.filter(t => SPECIAL_KINDS.includes(t.kind));
const LEAVE_UNSAVED = 'Tienes cambios sin guardar en esta semana. ¿Salir sin guardar?';
const MAX_WEEKS_AHEAD = 52;

type Sheet =
  | { type: 'activity'; id: string }
  | { type: 'surgery'; blockId: string }
  | { type: 'congress'; blockId: string }
  | { type: 'ctx'; day: string }
  | { type: 'me'; id: string }
  | { type: 'newMe'; day: string }
  | null;

export function SemanaScreen({ weekStart: initialWeek, today = madridToday(), deps }: { weekStart?: string; today?: string; deps: SemanaDeps }) {
  const thisMonday = format(startOfWeek(parseISO(today), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const lastGenerable = defaultWeekStart(parseISO(today));
  const [weekStart, setWeekStart] = useState(initialWeek ?? lastGenerable);
  /** Semana generable: la actual, o la siguiente en fin de semana. Las demás son lejanas: solo días especiales. */
  const generable = weekStart <= lastGenerable;
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i)), [weekStart]);
  const weekEnd = days[6];
  const [loaded, setLoaded] = useState(false);
  const [items, setItemsRaw] = useState<Activity[]>([]);
  const [blocks, setBlocksRaw] = useState<Activity[]>([]);
  const [contexts, setContextsRaw] = useState<Record<string, ContextKind>>({});
  const [meTime, setMeTimeRaw] = useState<MeTime[]>([]);
  const [dirty, setDirty] = useState(false);
  // Cualquier edición marca la semana con cambios sin guardar.
  const setItems: typeof setItemsRaw = v => { setDirty(true); setItemsRaw(v); };
  const setBlocks: typeof setBlocksRaw = v => { setDirty(true); setBlocksRaw(v); };
  const setContexts: typeof setContextsRaw = v => { setDirty(true); setContextsRaw(v); };
  const setMeTime: typeof setMeTimeRaw = v => { setDirty(true); setMeTimeRaw(v); };
  const [selected, setSelected] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<WeeklyReview | null>(null);
  const [patterns, setPatterns] = useState<PatternsSummary | null>(null);
  const [ration, setRation] = useState<RationState | null>(null);

  useEffect(() => {
    let alive = true;
    setReview(null); setPatterns(null); setRation(null);
    if (!generable) return;
    // Repaso de la semana en curso, hasta hoy: se ve en ella y al planificar la siguiente.
    if (weekStart === thisMonday || weekStart === shiftDay(thisMonday, 7)) deps.loadReview?.(thisMonday, today).then(r => { if (alive) setReview(r); }).catch(() => undefined);
    if (weekStart === thisMonday || weekStart === shiftDay(thisMonday, 7)) deps.loadRation?.(today).then(r => { if (alive) setRation(r); }).catch(() => undefined);
    deps.loadPatterns?.(today).then(p => { if (alive) setPatterns(p); }).catch(() => undefined);
    return () => { alive = false; };
  }, [weekStart, generable, today, thisMonday, deps]);

  useEffect(() => {
    let alive = true;
    setLoaded(false); setStatus(''); setSelected(null); setSheet(null);
    (async () => {
      const [w, tpl, me] = await Promise.all([deps.loadWeek(weekStart), deps.loadTemplate(), deps.loadMeTime?.(weekStart) ?? []]);
      if (!alive) return;
      setItemsRaw(w.plan ? w.activities : buildWeek(weekStart, tpl, [], {}).map(a => ({ ...a, id: newId() })));
      setBlocksRaw(w.blocks);
      setContextsRaw(w.contexts);
      setMeTimeRaw(me);
      setDirty(false);
      setLoaded(true);
    })();
    return () => { alive = false; };
  }, [weekStart, deps]);

  const display = useMemo(() => {
    const bd = expandBlocks(blocks).filter(b => b.day >= weekStart && b.day <= weekEnd);
    const base = items.filter(a => !(contexts[a.day] && a.kind === 'trabajo'));
    return applyBlocks(base, bd);
  }, [items, blocks, contexts, weekStart, weekEnd]);

  const place = (trayId: string, day: string) => {
    const item = TRAY.find(t => t.id === trayId);
    setSelected(null);
    // Mientras carga la semana, lo colocado se perdería al llegar los datos.
    if (!item || !loaded) return;
    if (item.kind === 'festivo' || item.kind === 'vacaciones') { setContexts(c => ({ ...c, [day]: item.kind as ContextKind })); return; }
    if (item.kind === 'tiempo_para_ti') { setSheet({ type: 'newMe', day }); return; }
    if (item.kind === 'cirugia') {
      const blockId = newId();
      setBlocks(b => [...b, { id: blockId, day, kind: 'cirugia', optional: false, blockId, details: { followUpDays: SURGERY.defaultFollowUp } }]);
      return;
    }
    if (item.kind === 'congreso') { setBlocks(b => [...b, ...expandCongress(day, day, 'nada', false)]); return; }
    const d = ACTIVITY_DEFAULTS[item.kind];
    setItems(xs => [...xs, { id: newId(), day, kind: item.kind as ActivityKind, start: d.start, end: d.end, optional: false, details: {} }]);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const onDragEnd = (e: DragEndEvent) => {
    const id = String(e.active.id).replace(/^tray:/, '');
    if (e.over) place(id, String(e.over.id));
  };

  const onInfo = (a: Activity) => {
    if (a.kind === 'cirugia') setSheet({ type: 'surgery', blockId: a.blockId! });
    else if (a.kind === 'congreso') setSheet({ type: 'congress', blockId: a.blockId! });
    else setSheet({ type: 'activity', id: a.id });
  };

  const ownBlocks = () => ownBlocksOf(blocks, weekStart);

  const go = (delta: number) => {
    if (dirty && !window.confirm(LEAVE_UNSAVED)) return;
    setWeekStart(w => shiftDay(w, 7 * delta));
  };

  const saveSpecial = async () => {
    setBusy(true); setStatus('');
    try {
      await deps.saveSpecialDays(weekStart, ownBlocks(), contexts);
      setDirty(false);
      setStatus('Días especiales guardados');
    } catch (e) {
      setStatus(`No se pudo guardar: ${(e as Error).message}`);
    } finally { setBusy(false); }
  };

  const generate = async () => {
    setBusy(true); setStatus('');
    try {
      await deps.saveWeek(weekStart, [...items, ...ownBlocks()], contexts);
      await deps.saveMeTime?.(weekStart, meTime);
      const { count, menu, replanned } = await deps.generateWeek(weekStart);
      setDirty(false);
      setStatus(replanned ? `Semana lista · ${count} avisos y menú reajustado desde hoy (mira Compra)`
        : menu ? `Semana lista · ${count} avisos y menú` : `Semana lista · ${count} avisos programados`);
    } catch (e) {
      setStatus(`No se pudo generar: ${(e as Error).message}`);
    } finally { setBusy(false); }
  };

  const range = weekRange(weekStart);
  const close = () => setSheet(null);

  let sheetEl: ReactNode = null;
  if (sheet?.type === 'activity') {
    const act = items.find(x => x.id === sheet.id);
    if (act) sheetEl = <ActivitySheet act={act} onClose={close}
      onSave={a => { setItems(xs => xs.map(x => (x.id === a.id ? a : x))); close(); }}
      onDelete={() => { setItems(xs => xs.filter(x => x.id !== act.id)); close(); }} />;
  } else if (sheet?.type === 'surgery') {
    const head = blocks.find(b => b.kind === 'cirugia' && (b.blockId ?? b.id) === sheet.blockId);
    if (head) sheetEl = <SurgerySheet head={head} editable={head.day >= weekStart} onClose={close}
      onSave={h => { setBlocks(bs => bs.map(b => (b === head ? h : b))); close(); }}
      onDelete={() => { setBlocks(bs => bs.filter(b => b !== head)); close(); }} />;
  } else if (sheet?.type === 'congress') {
    const cd = blocks.filter(b => b.kind === 'congreso' && b.blockId === sheet.blockId).sort((x, y) => x.day.localeCompare(y.day));
    if (cd.length) sheetEl = <CongressSheet days={cd} editable={String(cd[0].details.startDay ?? cd[0].day) >= weekStart} onClose={close}
      onSave={v => { setBlocks(bs => [...bs.filter(b => b.blockId !== sheet.blockId), ...expandCongress(v.start, v.end, v.equipment, v.travel)]); close(); }}
      onDelete={() => { setBlocks(bs => bs.filter(b => b.blockId !== sheet.blockId)); close(); }} />;
  } else if (sheet?.type === 'ctx') {
    const k = contexts[sheet.day];
    if (k) sheetEl = <SimpleSheet title={k === 'festivo' ? 'Festivo' : 'Vacaciones'} onClose={close}
      onDelete={() => { setContexts(c => { const n = { ...c }; delete n[sheet.day]; return n; }); close(); }} />;
  } else if (sheet?.type === 'newMe') {
    sheetEl = <MeTimeSheet initial={{ start: '19:00', label: '' }} onClose={close}
      onSave={v => { setMeTime(m => [...m, { id: newId(), day: sheet.day, ...v }]); close(); }} />;
  } else if (sheet?.type === 'me') {
    const m = meTime.find(x => x.id === sheet.id);
    if (m) sheetEl = <MeTimeSheet initial={m} onClose={close}
      onSave={v => { setMeTime(ms => ms.map(x => (x.id === m.id ? { ...x, ...v } : x))); close(); }}
      onDelete={() => { setMeTime(ms => ms.filter(x => x.id !== m.id)); close(); }} />;
  }

  return (
    <main className="screen">
      <div className="week-nav">
        <button type="button" className="week-arrow" aria-label="Semana anterior" disabled={busy || !loaded || weekStart <= thisMonday} onClick={() => go(-1)}>‹</button>
        <div className="eyebrow">Planifica {range}</div>
        <button type="button" className="week-arrow" aria-label="Semana siguiente" disabled={busy || !loaded || weekStart >= shiftDay(thisMonday, 7 * MAX_WEEKS_AHEAD)} onClick={() => go(1)}>›</button>
      </div>
      <h1 className="title">Tu semana.</h1>
      {!generable && <p className="t muted far-note">Solo días especiales. El sábado anterior la generas con tu plantilla de ese momento.</p>}
      {review && <ReviewCard r={review} range={weekRange(thisMonday)} />}
      {ration && deps.saveRation && <RationCard state={ration} today={today} onSave={deps.saveRation} />}
      {patterns && <PatternsCard p={patterns} />}
      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <div className="card week">
          {days.map((d, i) => (
            <DayRow key={d} day={d} index={i}
              acts={display.filter(a => a.day === d).sort((x, y) => (x.start ?? '99').localeCompare(y.start ?? '99'))}
              ctx={contexts[d]} meTime={generable ? meTime.filter(m => m.day === d) : []} readOnly={!generable}
              placing={selected !== null} onPlace={() => selected && place(selected, d)}
              onInfo={onInfo} onInfoCtx={() => setSheet({ type: 'ctx', day: d })} onInfoMe={id => setSheet({ type: 'me', id })} />
          ))}
        </div>
        {generable
          ? <button type="button" className="btn" onClick={generate} disabled={!loaded || busy}>{busy ? 'Generando…' : 'Generar semana →'}</button>
          : <button type="button" className="btn" onClick={saveSpecial} disabled={!loaded || busy}>{busy ? 'Guardando…' : 'Guardar días especiales'}</button>}
        {status && <p className="status-ok" role="status">{status}</p>}
        <Tray selected={selected} onSelect={setSelected} items={generable ? TRAY : FAR_TRAY} />
      </DndContext>
      {sheetEl}
    </main>
  );
}
