import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { swapRecipe, type Meal, type MenuPlan } from '@domain/menuPlan.ts';
import { shiftDay } from '@domain/week.ts';
import type { ComidaDeps } from './deps';
import { weekStartOf } from '../data/hoyRepo';
import { madridToday } from '../cuerpo/format';
import { MenuView } from './MenuView';
import { RecipesView } from './RecipesView';
import { ShoppingView } from './ShoppingView';
import { RecipeSheet } from './RecipeSheet';
import './comida.css';

type Tab = 'menu' | 'recetas' | 'compra';
const TABS: { id: Tab; label: string }[] = [{ id: 'menu', label: 'Menú' }, { id: 'recetas', label: 'Recetas' }, { id: 'compra', label: 'Compra' }];

export function ComidaScreen({ deps, today = madridToday() }: { deps: ComidaDeps; today?: string }) {
  const [ws, setWs] = useState(() => weekStartOf(today));
  const [plan, setPlan] = useState<MenuPlan | null | undefined>(undefined);
  const [checked, setChecked] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>('menu');
  const [open, setOpen] = useState<Meal | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setPlan(undefined); setErr('');
    deps.load(ws).then(d => { if (alive) { setPlan(d.plan); setChecked(d.checked); } }, e => { if (alive) { setPlan(null); setErr(`No se pudo cargar: ${(e as Error).message}`); } });
    return () => { alive = false; };
  }, [deps, ws]);

  const swap = async (target: Parameters<typeof swapRecipe>[1]) => {
    if (!plan) return;
    const next = swapRecipe(plan, target, String(Math.random()));
    if (next === plan) { setErr('No hay otra opción que cumpla tus preferencias.'); return; }
    setBusy(true); setErr('');
    try { setChecked(await deps.savePlan(ws, next)); setPlan(next); }
    catch (e) { setErr(`No se guardó: ${(e as Error).message}`); }
    finally { setBusy(false); }
  };
  const toggle = async (id: string, on: boolean) => {
    setChecked(c => (on ? [...c, id] : c.filter(x => x !== id)));
    try { await deps.toggleCheck(ws, id, on); }
    catch (e) { setChecked(c => (on ? c.filter(x => x !== id) : [...c, id])); setErr(`No se guardó: ${(e as Error).message}`); }
  };

  const end = shiftDay(ws, 6);
  const range = `${format(parseISO(ws), 'd', { locale: es })}–${format(parseISO(end), 'd MMM', { locale: es })}`;
  return (
    <main className="screen cm">
      <h1 className="title">Comida</h1>
      <div className="cm-week">
        <button type="button" className="link" aria-label="Semana anterior" onClick={() => setWs(shiftDay(ws, -7))}>‹</button>
        <span>Semana {range}</span>
        <button type="button" className="link" aria-label="Semana siguiente" onClick={() => setWs(shiftDay(ws, 7))}>›</button>
      </div>
      <div className="cm-tabs" role="tablist">
        {TABS.map(t => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>
      {err && <p className="cm-err" role="alert">{err}</p>}
      {plan === undefined && <p className="muted">Cargando…</p>}
      {plan === null && <div className="card"><p className="muted">Aún no hay menú para esta semana. Pulsa Generar semana en Semana.</p></div>}
      {plan && <>
        {plan.avisos.map(a => <p key={a} className="cm-warn">{a}</p>)}
        {tab === 'menu' && <MenuView plan={plan} busy={busy} onOpen={setOpen} onSwapCena={day => swap({ kind: 'cena', day })} />}
        {tab === 'recetas' && <RecipesView plan={plan} busy={busy} onOpen={setOpen} onSwapBase={id => swap({ kind: 'base', recipeId: id })} onSwapCena={day => swap({ kind: 'cena', day })} />}
        {tab === 'compra' && <ShoppingView plan={plan} checked={checked} onToggle={toggle} />}
        {open && <RecipeSheet meal={open} prefs={plan.inputs.prefs} onClose={() => setOpen(null)} />}
      </>}
    </main>
  );
}
