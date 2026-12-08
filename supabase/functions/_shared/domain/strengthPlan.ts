// Sesión de fuerza semanal: día, estado, jornada larga, reglas y volumen.
import type { Activity } from './activities.ts';
import { byPriority, effectiveSets, TARGET, type Priority, type VolumeExercise } from './volume.ts';
import type { Group, Pattern } from './wodParse.ts';
import { byId, LATERAL_ID, optionsFor, type CatalogExercise, type Slot } from './strengthCatalog.ts';
import { suggestLoad, type LoggedSet, type PastSession } from './strengthProgress.ts';
import { shiftDay, weekdayOf, type Equipment } from './week.ts';

export interface PlannedExercise {
  hueco: 1 | 2 | 3 | 4 | 5; slot: Slot; id: string; nombre: string; grupos: Group[]; patron: Pattern;
  series: number; reps: [number, number]; descanso: number; kg: number | null; lastre: boolean;
  opciones: string[]; motivos: string[]; manual: boolean;
}
export interface SessionPlan { day: string; suave: string | null; cabecera: string[]; calentamiento: string; minutos: number; ejercicios: PlannedExercise[] }
export type SessionStatus = 'provisional' | 'definitiva';

export function sessionDay(today: string, weekActs: Activity[]): string {
  const days = [...new Set(weekActs.filter(a => a.kind === 'fuerza').map(a => a.day))].sort();
  if (!days.length) return shiftDay(today, 4 - weekdayOf(today));
  return days.find(d => d >= today) ?? days[days.length - 1];
}

export function sessionStatus(day: string, today: string, weekActs: Activity[], confirmedWodDays: string[]): SessionStatus {
  if (confirmedWodDays.includes(day)) return 'definitiva';
  const box = weekActs.some(a => a.day === day && (a.kind === 'crossfit' || a.kind === 'cf_equipo'));
  return today >= day && !box ? 'definitiva' : 'provisional';
}

export const LONG_WORK_END = '18:30';

export function longDayReason(day: string, acts: Activity[], workEnd: string): string | null {
  const mine = acts.filter(a => a.day === day);
  if (mine.some(a => a.kind === 'cirugia')) return 'cirugía';
  if (mine.some(a => a.kind === 'congreso')) return 'congreso';
  const ends = mine.filter(a => a.kind === 'trabajo').map(a => (a.end ?? workEnd).slice(0, 5)).sort();
  const last = ends[ends.length - 1];
  return last && last > LONG_WORK_END ? `trabajo hasta las ${last}` : null;
}

export function sessionToVolume(day: string, plan: SessionPlan, sets: LoggedSet[]): VolumeExercise[] {
  return plan.ejercicios.flatMap(e => {
    const n = sets.filter(s => s.exercise === e.id).length;
    return n ? [{ day, blockType: 'fuerza' as const, pattern: e.patron, groups: e.grupos, sets: n }] : [];
  });
}

// ---- Reglas de la sesión ----

export interface PastStrength extends PastSession { plan: SessionPlan }
export interface StrengthInputs {
  day: string; weekVolume: VolumeExercise[]; last48: VolumeExercise[]; history: PastStrength[]; sleepMin: number | null; longDay: string | null;
  /** Equipamiento del congreso de ese día; null o ausente = en el box. */
  equipment?: Equipment | null;
}

const EQUIPMENT_NOTE: Record<Equipment, string> = {
  nada: 'Congreso sin material: ejercicios con tu peso corporal.',
  mancuernas: 'Congreso con mancuernas: ejercicios con mancuernas o sin material.',
  gimnasio: 'Congreso con gimnasio de hotel: ejercicios con mancuernas o sin material.',
};

const WARMUP_MIN = 8, WORK_S = 40, MAX_MIN = 60, MIN_SETS = 2, MAX_SETS = 5, HEAVY_48 = 3, SLEEP_SOFT_MIN = 360;
const LABEL: Record<Priority, string> = { pierna: 'Pierna', gluteo: 'Glúteo', hombro_brazo: 'Hombro/brazo' };
const n = (x: number) => (Math.round(x * 10) / 10).toLocaleString('es-ES');
type Leg = 'pierna' | 'gluteo';
const MAIN: Record<Leg, Slot> = { pierna: 'principal_pierna', gluteo: 'principal_gluteo' };
const ACC: Record<Leg, Slot> = { pierna: 'acc_pierna', gluteo: 'acc_gluteo' };
const SPEC: Record<PlannedExercise['hueco'], { series: number; reps: [number, number]; descanso: number }> = {
  1: { series: 4, reps: [6, 8], descanso: 150 }, 2: { series: 3, reps: [8, 12], descanso: 120 }, 3: { series: 3, reps: [8, 12], descanso: 90 },
  4: { series: 3, reps: [10, 15], descanso: 60 }, 5: { series: 3, reps: [10, 15], descanso: 75 },
};

export function estimateMinutes(ex: PlannedExercise[]): number {
  return WARMUP_MIN + Math.ceil(ex.reduce((t, e) => t + e.series * (WORK_S + e.descanso), 0) / 60);
}

/** Regla 6: quita series del hueco 5 y después del 4 (los dos a la vez), sin bajar de 2, hasta caber en maxMin. */
export function trimToTime(ex: PlannedExercise[], maxMin = MAX_MIN): PlannedExercise[] {
  let out = ex.map(e => ({ ...e, motivos: [...e.motivos] }));
  const note = 'Una serie menos para no pasar de 60 min.';
  for (const hueco of [5, 4] as const) {
    while (estimateMinutes(out) > maxMin && out.some(e => e.hueco === hueco && e.series > MIN_SETS)) {
      out = out.map(e => (e.hueco === hueco && e.series > MIN_SETS
        ? { ...e, series: e.series - 1, motivos: e.motivos.includes(note) ? e.motivos : [...e.motivos, note] } : e));
    }
  }
  return out;
}

const sumSets = (ex: VolumeExercise[], pred: (e: VolumeExercise) => boolean) => ex.filter(pred).reduce((t, e) => t + effectiveSets(e), 0);

function sleepText(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `dormiste ${h} h ${m}` : `dormiste ${h} h`;
}

function plannedFrom(c: CatalogExercise, hueco: PlannedExercise['hueco'], slot: Slot, opciones: string[], motivos: string[]): PlannedExercise {
  const sp = SPEC[hueco];
  return { hueco, slot, id: c.id, nombre: c.nombre, grupos: c.grupos, patron: c.patron, series: sp.series, reps: sp.reps,
    descanso: slot === 'biceps' ? 0 : sp.descanso, kg: null, lastre: false, opciones, motivos, manual: false };
}

export function buildSession(i: StrengthInputs): SessionPlan {
  const prio = byPriority(i.weekVolume);
  const lastPlan = i.history[0]?.plan;
  const lastMain = lastPlan?.ejercicios.find(e => e.hueco === 1);

  // Regla 1: grupo más retrasado.
  let behind: Leg, why: string;
  if (prio.pierna !== prio.gluteo) {
    behind = prio.pierna < prio.gluteo ? 'pierna' : 'gluteo';
    why = `${LABEL[behind]} lleva ${n(prio[behind])} series esta semana (objetivo ${TARGET.min}–${TARGET.max}): va como principal.`;
  } else {
    behind = lastMain?.slot === 'principal_gluteo' ? 'pierna' : 'gluteo';
    why = lastMain
      ? `Pierna y glúteo empatan a ${n(prio.pierna)} series: va ${LABEL[behind].toLowerCase()} porque la última vez fue el otro.`
      : `Pierna y glúteo empatan a ${n(prio.pierna)} series: empieza glúteo.`;
  }
  const other: Leg = behind === 'pierna' ? 'gluteo' : 'pierna';

  // Regla 3: 48 h.
  const heavy = sumSets(i.last48, e => e.blockType === 'fuerza' && (e.pattern === 'sentadilla' || e.pattern === 'bisagra'));
  const shoulder = sumSets(i.last48, e => e.groups.includes('hombro'));
  const nonAxial = heavy >= HEAVY_48;
  const backNote = `En las últimas 48 h hubo ${n(heavy)} series pesadas de sentadilla o bisagra: ejercicio sin carga en la espalda.`;

  const equipment = i.equipment ?? null;
  const pick = (slot: Slot, hueco: PlannedExercise['hueco'], motivos: string[], avoid?: string): PlannedExercise => {
    let opts = optionsFor(slot, nonAxial && (hueco === 1 || hueco === 2 || hueco === 5), equipment).map(c => c.id);
    if (avoid && opts.length > 1 && opts[0] === avoid) opts = [...opts.slice(1), avoid];
    const m = [...motivos];
    if (nonAxial && (hueco === 1 || hueco === 2 || hueco === 5)) m.push(backNote);
    return plannedFrom(byId(opts[0])!, hueco, slot, opts, m);
  };

  // Elevaciones laterales necesitan mancuernas: sin material, el ejercicio de hombro que haya.
  const lateralOr = (hueco: PlannedExercise['hueco'], m: string): PlannedExercise =>
    equipment === 'nada' ? pick('hombro', hueco, [m.replace(/elevaciones laterales en vez de press/, 'versión sin material')])
      : plannedFrom(byId(LATERAL_ID)!, hueco, 'hombro', [LATERAL_ID], [m]);

  // Pierna y glúteo mandan; pero si los dos ya pasan de 20 y hombro/brazo no, hoy manda hombro/brazo
  // y la pierna se queda en un accesorio corto. Si solo uno pasa de 20, no lleva segundo principal.
  const upperFirst = prio.pierna > TARGET.max && prio.gluteo > TARGET.max && prio.hombro_brazo <= TARGET.max;
  const otherOver = !upperFirst && prio[other] > TARGET.max && prio[behind] <= TARGET.max;
  const arms = 'Superserie de bíceps y tríceps: más brazo en poco tiempo.';
  const h4b = pick('biceps', 4, [arms]);
  const h4t = pick('triceps', 4, [arms]);
  const h5 = pick(ACC[behind], 5, [`Accesorio de ${LABEL[behind].toLowerCase()}, el grupo con menos series.`]);
  const plusOne = (e: PlannedExercise, motivo: string) => { e.series = Math.min(MAX_SETS, e.series + 1); e.motivos.push(motivo); };
  let ex: PlannedExercise[];
  let h1: PlannedExercise;
  if (upperFirst) {
    const upperWhy = `Pierna (${n(prio.pierna)}) y glúteo (${n(prio.gluteo)}) ya pasan de ${TARGET.max} series esta semana: hoy manda hombro/brazo (${n(prio.hombro_brazo)}).`;
    const lateral = (hueco: PlannedExercise['hueco'], m: string) => lateralOr(hueco, m);
    const upper = shoulder >= HEAVY_48
      ? [lateral(3, `${upperWhy} El hombro ya hizo ${n(shoulder)} series en las últimas 48 h: elevaciones laterales en vez de press.`)]
      : [pick('hombro', 1, [upperWhy]), lateral(3, 'Segundo de hombro, más ligero.')];
    h1 = upper[0];
    for (const e of [h4b, h4t]) plusOne(e, '+1 serie: hombro/brazo es el grupo con menos series esta semana.');
    h5.series = MIN_SETS;
    h5.motivos.push(`Solo ${MIN_SETS} series: pierna y glúteo ya pasan de ${TARGET.max}, pero no se dejan del todo.`);
    ex = [...upper, h4b, h4t, h5];
    const below = prio.hombro_brazo < TARGET.min;
    if (below && h1.hueco === 1) plusOne(h1, `+1 serie: hombro/brazo está en ${n(prio.hombro_brazo)}, lejos de ${TARGET.min}.`);
  } else {
    // Regla 4: variedad en el hueco 1.
    const avoid = lastMain && lastMain.slot === MAIN[behind] ? lastMain.id : undefined;
    h1 = pick(MAIN[behind], 1, [why], avoid);
    if (avoid && h1.id !== avoid) h1.motivos.push(`No repite ${lastMain!.nombre}, el principal de la última sesión.`);
    const h2 = pick(MAIN[other], 2, [`${LABEL[other]} lleva ${n(prio[other])} series esta semana: segundo principal.`]);
    const h3 = shoulder >= HEAVY_48
      ? lateralOr(3, `El hombro ya hizo ${n(shoulder)} series en las últimas 48 h: elevaciones laterales en vez de press.`)
      : pick('hombro', 3, [`Hombro/brazo lleva ${n(prio.hombro_brazo)} series esta semana (objetivo ${TARGET.min}–${TARGET.max}).`]);
    ex = otherOver ? [h1, h3, h4b, h4t, h5] : [h1, h2, h3, h4b, h4t, h5];
    if (otherOver) plusOne(h3, `+1 serie: ${LABEL[other].toLowerCase()} ya pasa de ${TARGET.max} esta semana y hoy no lleva segundo principal.`);

    // Regla 2: ajuste de series con el volumen previo a la sesión.
    const below = (Object.keys(prio) as Priority[]).filter(p => prio[p] < TARGET.min).sort((a, b) => prio[a] - prio[b])[0];
    if (below) {
      const target = below === 'hombro_brazo' ? h3 : below === behind ? h1 : h2;
      if (ex.includes(target)) plusOne(target, `+1 serie: ${LABEL[below].toLowerCase()} está en ${n(prio[below])}, el más lejos de ${TARGET.min}.`);
    }
    if (prio[behind] > TARGET.max) {
      h5.series = Math.max(MIN_SETS, h5.series - 1);
      h5.motivos.push(`−1 serie: ${LABEL[behind].toLowerCase()} ya pasa de ${TARGET.max} esta semana.`);
    }
    if (prio.hombro_brazo > TARGET.max) for (const e of [h4b, h4t]) {
      e.series = Math.max(MIN_SETS, e.series - 1);
      e.motivos.push(`−1 serie: hombro/brazo ya pasa de ${TARGET.max} esta semana.`);
    }
  }

  // Regla 5: versión suave.
  const reasons = [i.sleepMin !== null && i.sleepMin < SLEEP_SOFT_MIN ? sleepText(i.sleepMin) : null, i.longDay].filter(Boolean) as string[];
  const suave = reasons.length ? reasons.join(' y ') : null;
  if (suave) for (const e of ex) if (e.series > MIN_SETS) { e.series -= 1; e.motivos.push('Versión suave: una serie menos.'); }

  // Regla 6: tiempo.
  ex = trimToTime(ex);

  // Cargas.
  for (const e of ex) {
    const l = suggestLoad(byId(e.id)!, e.reps, i.history, suave !== null);
    e.kg = l.kg; e.lastre = l.lastre; e.motivos.push(l.motivo);
  }

  const cabecera: string[] = [];
  if (suave) cabecera.push(`Versión suave: ${suave}.`);
  if (equipment) cabecera.push(EQUIPMENT_NOTE[equipment]);
  cabecera.push(i.weekVolume.length
    ? `Semana: pierna ${n(prio.pierna)} · glúteo ${n(prio.gluteo)} · hombro/brazo ${n(prio.hombro_brazo)} series.`
    : 'Sin WOD esta semana: volumen 0.');
  if (upperFirst) cabecera.push(`Pierna y glúteo ya pasan de ${TARGET.max} series: hoy manda hombro/brazo.`);
  cabecera.push(nonAxial ? `En las 48 h antes de la sesión: ${n(heavy)} series pesadas de sentadilla o bisagra.` : 'En las 48 h antes de la sesión: sin carga pesada de pierna.');

  return {
    day: i.day, suave, cabecera,
    calentamiento: `8 min: movilidad de cadera y hombros, y 3–4 series de aproximación de ${h1.nombre}.`,
    minutos: estimateMinutes(ex), ejercicios: ex,
  };
}

export function swapExercise(plan: SessionPlan, index: number, history: PastStrength[]): SessionPlan {
  const cur = plan.ejercicios[index];
  if (!cur || cur.opciones.length < 2) return plan;
  const nextId = cur.opciones[(cur.opciones.indexOf(cur.id) + 1) % cur.opciones.length];
  const c = byId(nextId);
  if (!c) return plan;
  const l = suggestLoad(c, cur.reps, history, plan.suave !== null);
  const swapped: PlannedExercise = { ...cur, id: c.id, nombre: c.nombre, grupos: c.grupos, patron: c.patron, kg: l.kg, lastre: l.lastre, manual: true,
    motivos: [`Cambio manual: ${c.nombre} en lugar de ${cur.nombre}.`, l.motivo] };
  return { ...plan, ejercicios: plan.ejercicios.map((e, k) => (k === index ? swapped : e)) };
}
