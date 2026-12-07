-- Entreno · entrega 1: WODs leídos por Claude, sus ejercicios y las series con kg.

create table public.wod (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  status text not null default 'pendiente' check (status in ('pendiente', 'confirmado')),
  raw jsonb not null default '{}',
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);
create index wod_user_day on public.wod (user_id, day);

create table public.wod_exercise (
  id uuid primary key default gen_random_uuid(),
  wod_id uuid not null references public.wod on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  block_idx int not null,
  block_type text not null check (block_type in ('fuerza', 'metcon', 'gimnasticos', 'accesorio', 'otro')),
  block_format text not null default '',
  ord int not null,
  name text not null check (length(trim(name)) > 0),
  pattern text not null check (pattern in ('sentadilla', 'bisagra', 'empuje', 'tiron', 'olimpico', 'core', 'cardio', 'otro')),
  groups text[] not null default '{}'
    check (groups <@ array['cuadriceps','gluteo','isquios','gemelo','pecho','espalda','hombro','biceps','triceps','core']::text[]),
  sets int check (sets between 1 and 30),
  reps text,
  load_text text
);
create index wod_exercise_wod on public.wod_exercise (wod_id);

create table public.set_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  source text not null check (source in ('wod', 'fuerza')),
  wod_exercise_id uuid references public.wod_exercise on delete cascade,
  exercise text not null,
  set_idx int not null,
  kg numeric(5,1) check (kg >= 0),
  reps int check (reps >= 0),
  created_at timestamptz not null default now()
);
create index set_log_user_day on public.set_log (user_id, day);
create index set_log_wod_exercise on public.set_log (wod_exercise_id);

create table public.wod_ingest_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  raw text not null,
  error text,
  created_at timestamptz not null default now()
);

alter table public.wod enable row level security;
alter table public.wod_exercise enable row level security;
alter table public.set_log enable row level security;
alter table public.wod_ingest_log enable row level security;
create policy owner_all on public.wod for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on public.wod_exercise for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on public.set_log for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_read on public.wod_ingest_log for select using (user_id = auth.uid());
revoke insert, update, delete on public.wod_ingest_log from authenticated;

-- Confirmar (o reconfirmar) un WOD en una sola transacción. RLS aplica (security invoker).
create or replace function public.confirm_wod(p_wod uuid, p_day date, p_exercises jsonb, p_sets jsonb)
returns void
language plpgsql security invoker set search_path = public as $$
declare
  v_ids uuid[] := '{}';
  v_id uuid;
  e jsonb;
begin
  if not exists (select 1 from public.wod where id = p_wod) then
    raise exception 'wod no encontrado';
  end if;

  delete from public.wod_exercise where wod_id = p_wod;

  for e in select value from jsonb_array_elements(coalesce(p_exercises, '[]'::jsonb)) loop
    insert into public.wod_exercise (wod_id, block_idx, block_type, block_format, ord, name, pattern, groups, sets, reps, load_text)
    values (p_wod, (e->>'block_idx')::int, e->>'block_type', coalesce(e->>'block_format', ''), (e->>'ord')::int,
            e->>'name', e->>'pattern',
            coalesce(array(select jsonb_array_elements_text(e->'groups')), '{}'),
            nullif(e->>'sets', '')::int, nullif(e->>'reps', ''), nullif(e->>'load_text', ''))
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;

  insert into public.set_log (day, source, wod_exercise_id, exercise, set_idx, kg, reps)
  select p_day, 'wod', v_ids[(s->>'ex')::int + 1], ex.name, (s->>'set_idx')::int,
         nullif(s->>'kg', '')::numeric, nullif(s->>'reps', '')::int
  from jsonb_array_elements(coalesce(p_sets, '[]'::jsonb)) s
  join public.wod_exercise ex on ex.id = v_ids[(s->>'ex')::int + 1]
  where nullif(s->>'kg', '') is not null or nullif(s->>'reps', '') is not null;

  update public.wod set day = p_day, status = 'confirmado', confirmed_at = now() where id = p_wod;
end $$;

revoke all on function public.confirm_wod(uuid, date, jsonb, jsonb) from public, anon;
grant execute on function public.confirm_wod(uuid, date, jsonb, jsonb) to authenticated;
