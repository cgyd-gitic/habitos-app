-- Despensa: compras (suman) y ajustes (fijan la cantidad real). El consumo se calcula con el menú guardado.

create table public.pantry_move (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  ingredient_id text not null,
  day date not null,
  kind text not null check (kind in ('compra', 'ajuste')),
  qty numeric not null check (qty >= 0),
  week_start date,
  at timestamptz not null default now()
);
create index pantry_move_user_day on public.pantry_move (user_id, day);
alter table public.pantry_move enable row level security;
create policy owner_all on public.pantry_move for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.pantry_move to authenticated;
grant all on public.pantry_move to service_role;
