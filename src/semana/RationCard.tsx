import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { RATE_MAX, RATE_MIN, type RationSettings, type RationState } from '@domain/rationReview.ts';
import { shiftDay, weekdayOf } from '@domain/week.ts';

const kcal = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)} kcal al día`;
const rate = (p: number) => `${p > 0 ? '+' : ''}${p.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %/sem`;
const range = `${RATE_MIN.toLocaleString('es-ES')}–${RATE_MAX.toLocaleString('es-ES')} %`;

/** Revisión de raciones (§7.7): ritmo de peso desde que empezó a contar y, si se sale del rango, una propuesta. */
export function RationCard({ state, today, onSave }: { state: RationState; today: string; onSave: (r: RationSettings) => Promise<void> }) {
  const [settings, setSettings] = useState(state.settings);
  const [done, setDone] = useState('');
  const { review: r } = state;
  const adjust = settings?.adjustKcal ?? 0;
  const save = async (next: RationSettings, msg: string) => { await onSave(next); setSettings(next); setDone(msg); };
  const startToday = () => save({ adjustKcal: adjust, since: today }, 'Empieza a contar hoy.');
  const snoozed = !!settings?.snoozeUntil && settings.snoozeUntil > today;
  const from = r.from ? format(parseISO(r.from), 'd MMM', { locale: es }) : '';

  let body: React.ReactNode;
  if (r.status === 'sin_empezar') body = <p className="muted">Empieza a contar con tu primera compra marcada en la lista.</p>;
  else if (r.status === 'pocos_datos') body = <p>Contando desde el {from} · {r.daysLeft > 0 ? `faltan ${r.daysLeft} días` : `faltan pesadas (${r.weighIns} de 6)`}</p>;
  else if (r.status === 'vas_bien') body = <p>Ganas <b>{rate(r.ratePct!)}</b>, dentro de {range}. Vas bien.</p>;
  else body = (
    <>
      <p>{r.ratePct! < 0 ? 'Pierdes' : 'Ganas'} <b>{rate(r.ratePct!)}</b> desde el {from}; el objetivo es {range}.</p>
      {!snoozed && !done && <>
        <p><b>Propuesta: {kcal(r.deltaKcal)}</b></p>
        <div className="row">
          <button type="button" className="btn" onClick={() => save({ adjustKcal: adjust + r.deltaKcal, since: today }, 'Aplicado: se nota al generar la próxima semana.')}>Aplicar</button>
          <button type="button" className="link" onClick={() => save({ adjustKcal: adjust, snoozeUntil: shiftDay(today, 8 - weekdayOf(today)) }, 'Te lo vuelvo a proponer la semana que viene.')}>Ahora no</button>
        </div>
      </>}
    </>
  );
  return (
    <div className="card ration">
      <div className="t">Revisión de raciones</div>
      {body}
      {adjust !== 0 && <p className="muted">Ajuste actual: {kcal(adjust)}</p>}
      {!!state.mealsOut && r.status !== 'sin_empezar' && <p className="muted">{state.mealsOut === 1 ? '1 comida fuera' : `${state.mealsOut} comidas fuera`} en este periodo</p>}
      {done && <p className="muted" role="status">{done}</p>}
      {!done && r.status !== 'lento' && r.status !== 'rapido' && <button type="button" className="link" onClick={startToday}>Empezar a contar hoy</button>}
    </div>
  );
}
