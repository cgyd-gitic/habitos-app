-- «Comí fuera»: estimación de una comida hecha fuera (sin foto: la foto nunca se guarda).

create table public.meal_out (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  slot text,
  label text not null,
  kcal int not null check (kcal between 0 and 3000),
  protein_g int not null check (protein_g between 0 and 250),
  source text not null check (source in ('rapida', 'foto', 'texto')),
  created_at timestamptz not null default now()
);
create index meal_out_user_day on public.meal_out (user_id, day);
alter table public.meal_out enable row level security;
create policy owner_all on public.meal_out for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.meal_out to authenticated;
grant all on public.meal_out to service_role;
