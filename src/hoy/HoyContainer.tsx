import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { HoyScreen } from './HoyScreen';
import { composeHoyData, type HoyRaw } from '../data/hoyRepo';
import type { Mismatch } from '@domain/today.ts';
import type { MealEstimate, MealOut } from '@domain/mealOut.ts';
import type { Slot } from '@domain/menuPlan.ts';
import type { EstimateInput } from './OutSheet';

export interface HoySource {
  loadRaw(day: string): Promise<HoyRaw>;
  acceptMove(raw: HoyRaw, m: Mismatch): Promise<void>;
  addDrink(day: string, drinkId: string): Promise<void>;
  markSupplement(day: string, supplementId: string): Promise<void>;
  markContacted(personId: string): Promise<void>;
  snooze?(): Promise<void>;
  ask?(question: string): Promise<string>;
  saveMealOut?(o: MealOut): Promise<void>;
  removeMealOut?(day: string, slot: Slot | null): Promise<void>;
  estimateMeal?(i: EstimateInput): Promise<MealEstimate>;
}

export function HoyContainer({ source, day = format(new Date(), 'yyyy-MM-dd') }: { source: HoySource; day?: string }) {
  const [raw, setRaw] = useState<HoyRaw | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => source.loadRaw(day).then(setRaw).catch(e => setError((e as Error).message)), [source, day]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [reload]);

  if (error) return <main className="screen"><p className="muted">No se pudo cargar: {error}</p></main>;
  if (!raw) return <main className="screen"><p className="muted">Cargando…</p></main>;
  return (
    <HoyScreen key={raw.day + raw.waterLogs.length} data={composeHoyData(raw)} deps={{
      acceptMove: async m => { await source.acceptMove(raw, m); await reload(); },
      enqueueDrink: id => source.addDrink(day, id),
      markSupplement: id => source.markSupplement(day, id),
      markContacted: id => source.markContacted(id),
      snooze: source.snooze ? () => source.snooze!() : undefined,
      ask: source.ask ? q => source.ask!(q) : undefined,
      saveMealOut: source.saveMealOut ? o => source.saveMealOut!(o) : undefined,
      removeMealOut: source.removeMealOut ? (d, s) => source.removeMealOut!(d, s) : undefined,
      estimateMeal: source.estimateMeal ? i => source.estimateMeal!(i) : undefined,
    }} />
  );
}
