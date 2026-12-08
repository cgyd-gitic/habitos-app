-- Nutrición · entrega 1: menú semanal (generado por generate-week) y casillas de la compra.

create table public.meal_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week_start date not null,
  plan jsonb not null,
  generated_at timestamptz not null default now(),
  unique (user_id, week_start)
);
alter table public.meal_plan enable row level security;
create policy owner_all on public.meal_plan for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.meal_plan to authenticated;
grant all on public.meal_plan to service_role;

create table public.shopping_check (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week_start date not null,
  ingredient_id text not null,
  checked_at timestamptz not null default now(),
  primary key (user_id, week_start, ingredient_id)
);
alter table public.shopping_check enable row level security;
create policy owner_all on public.shopping_check for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.shopping_check to authenticated;
grant all on public.shopping_check to service_role;
