// Junta los datos de Entreno en las entradas del planificador de fuerza.
import { between, type VolumeExercise } from '@domain/volume.ts';
import { longDayReason, sessionToVolume, type StrengthInputs } from '@domain/strengthPlan.ts';
import { shiftDay } from '@domain/week.ts';
import { toVolume, type EntrenoData, type StrengthSessionView } from '../data/entrenoRepo';

const weekEnd = (d: EntrenoData) => shiftDay(d.weekStart, 6);

export function weekStrength(data: EntrenoData): StrengthSessionView | null {
  return data.strength.find(s => s.day >= data.weekStart && s.day <= weekEnd(data)) ?? null;
}

/** WOD confirmados y sesiones de fuerza hechas, de la semana y del domingo previo (para las 48 h del lunes). */
function allVolume(data: EntrenoData): VolumeExercise[] {
  const done = data.strength.filter(s => s.status === 'hecha' && s.day >= shiftDay(data.weekStart, -1));
  return [...toVolume(data.confirmed), ...done.flatMap(s => sessionToVolume(s.day, s.plan, s.sets))];
}

export function weekVolumeWithStrength(data: EntrenoData): VolumeExercise[] {
  return between(allVolume(data), data.weekStart, weekEnd(data));
}

export function strengthInputs(day: string, data: EntrenoData): StrengthInputs {
  const vol = allVolume(data);
  return {
    day,
    weekVolume: between(vol, data.weekStart, weekEnd(data)),
    last48: between(vol, shiftDay(day, -1), day),
    history: data.strength.filter(s => s.status === 'hecha').map(s => ({ day: s.day, plan: s.plan, sets: s.sets })),
    sleepMin: data.sleepByDay[day] ?? null,
    longDay: longDayReason(day, data.acts, data.workEnd),
  };
}
