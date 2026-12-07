-- Cuerpo · entrega 1: medidas con cinta. El peso viene de health_daily; las fotos viven solo en el iPhone.

create table public.body_measure (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  neck_cm numeric(4,1) check (neck_cm between 25 and 60),
  shoulders_cm numeric(4,1) check (shoulders_cm between 80 and 160),
  chest_cm numeric(4,1) check (chest_cm between 60 and 160),
  arm_cm numeric(4,1) check (arm_cm between 18 and 60),
  waist_cm numeric(4,1) check (waist_cm between 50 and 160),
  hip_cm numeric(4,1) check (hip_cm between 60 and 170),
  thigh_cm numeric(4,1) check (thigh_cm between 30 and 90),
  calf_cm numeric(4,1) check (calf_cm between 20 and 60),
  arm_mode text check (arm_mode in ('contraido', 'relajado')),
  created_at timestamptz not null default now(),
  unique (user_id, day),
  check (num_nonnulls(neck_cm, shoulders_cm, chest_cm, arm_cm, waist_cm, hip_cm, thigh_cm, calf_cm) >= 1)
);
alter table public.body_measure enable row level security;
create policy owner_all on public.body_measure for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.body_measure to authenticated;
grant all on public.body_measure to service_role;

-- Al medir, el aviso «Medidas y fotos» que quedara pendiente ya no toca.
create or replace function public.body_measure_clear_reminder()
returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  delete from public.scheduled_notification
   where user_id = new.user_id and kind = 'medidas' and status = 'pending';
  return new;
end $$;

create trigger body_measure_clear_reminder
after insert or update on public.body_measure
for each row execute function public.body_measure_clear_reminder();
