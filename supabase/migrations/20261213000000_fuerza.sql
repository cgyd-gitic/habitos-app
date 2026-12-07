-- Entreno · entrega 2: sesión de fuerza semanal (foto fija del plan) y sus series.

create table public.strength_session (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  status text not null default 'en_curso' check (status in ('en_curso', 'hecha')),
  plan jsonb not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (user_id, day)
);

alter table public.set_log add column strength_session_id uuid references public.strength_session on delete cascade;
create index set_log_strength_session on public.set_log (strength_session_id);

alter table public.strength_session enable row level security;
create policy owner_all on public.strength_session for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.strength_session to authenticated;

-- Terminar (o reguardar al editar) una sesión en una sola transacción. RLS aplica (security invoker).
create or replace function public.finish_strength_session(p_session uuid, p_plan jsonb, p_sets jsonb)
returns void
language plpgsql security invoker set search_path = public as $$
declare
  v_day date;
begin
  select day into v_day from public.strength_session where id = p_session;
  if v_day is null then
    raise exception 'sesión no encontrada';
  end if;

  delete from public.set_log where strength_session_id = p_session;

  insert into public.set_log (day, source, strength_session_id, exercise, set_idx, kg, reps)
  select v_day, 'fuerza', p_session, s->>'exercise', (s->>'set_idx')::int,
         nullif(s->>'kg', '')::numeric, nullif(s->>'reps', '')::int
  from jsonb_array_elements(coalesce(p_sets, '[]'::jsonb)) s
  where length(trim(coalesce(s->>'exercise', ''))) > 0;

  update public.strength_session set plan = coalesce(p_plan, plan), status = 'hecha', finished_at = now() where id = p_session;
end $$;

revoke all on function public.finish_strength_session(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.finish_strength_session(uuid, jsonb, jsonb) to authenticated;
