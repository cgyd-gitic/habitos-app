-- Semanas futuras: se pueden guardar solo los días especiales (vacaciones, festivos, cirugías, congresos)
-- de una semana lejana. Sus actividades salen de la plantilla hasta que la semana se genera.

alter table public.week_plan add column specials_only boolean not null default false;

-- Guardar la semana completa (al generar) la convierte en normal.
create or replace function public.save_week(p_week_start date, p_activities jsonb, p_contexts jsonb)
returns public.week_plan
language plpgsql security invoker set search_path = public as $$
declare v_plan public.week_plan;
begin
  insert into public.week_plan (week_start, version, specials_only) values (p_week_start, 1, false)
  on conflict (user_id, week_start) do update set version = public.week_plan.version + 1, specials_only = false
  returning * into v_plan;

  delete from public.activity where week_plan_id = v_plan.id;
  insert into public.activity (week_plan_id, day, kind, start_time, end_time, optional, block_id, details, sort)
  select v_plan.id, (a->>'day')::date, a->>'kind',
         nullif(a->>'start_time', '')::time, nullif(a->>'end_time', '')::time,
         coalesce((a->>'optional')::boolean, false), nullif(a->>'block_id', ''),
         coalesce(a->'details', '{}'::jsonb), (t.ord - 1)::int
  from jsonb_array_elements(coalesce(p_activities, '[]'::jsonb)) with ordinality as t(a, ord);

  delete from public.day_context where day between p_week_start and p_week_start + 6;
  insert into public.day_context (day, kind)
  select (c->>'day')::date, c->>'kind'
  from jsonb_array_elements(coalesce(p_contexts, '[]'::jsonb)) c
  where (c->>'day')::date between p_week_start and p_week_start + 6;

  return v_plan;
end $$;

-- Guardar solo los días especiales. Una semana nueva queda marcada; una ya generada conserva sus actividades y su marca.
create or replace function public.save_special_days(p_week_start date, p_blocks jsonb, p_contexts jsonb)
returns public.week_plan
language plpgsql security invoker set search_path = public as $$
declare v_plan public.week_plan;
begin
  if exists (select 1 from jsonb_array_elements(coalesce(p_blocks, '[]'::jsonb)) b where b->>'kind' not in ('cirugia', 'congreso')) then
    raise exception 'save_special_days solo admite cirugías y congresos';
  end if;

  insert into public.week_plan (week_start, version, specials_only) values (p_week_start, 1, true)
  on conflict (user_id, week_start) do update set version = public.week_plan.version + 1
  returning * into v_plan;

  delete from public.activity where week_plan_id = v_plan.id and kind in ('cirugia', 'congreso');
  insert into public.activity (week_plan_id, day, kind, start_time, end_time, optional, block_id, details, sort)
  select v_plan.id, (a->>'day')::date, a->>'kind',
         nullif(a->>'start_time', '')::time, nullif(a->>'end_time', '')::time,
         coalesce((a->>'optional')::boolean, false), nullif(a->>'block_id', ''),
         coalesce(a->'details', '{}'::jsonb), (t.ord - 1)::int
  from jsonb_array_elements(coalesce(p_blocks, '[]'::jsonb)) with ordinality as t(a, ord);

  delete from public.day_context where day between p_week_start and p_week_start + 6;
  insert into public.day_context (day, kind)
  select (c->>'day')::date, c->>'kind'
  from jsonb_array_elements(coalesce(p_contexts, '[]'::jsonb)) c
  where (c->>'day')::date between p_week_start and p_week_start + 6;

  return v_plan;
end $$;

revoke all on function public.save_special_days(date, jsonb, jsonb) from public, anon;
grant execute on function public.save_special_days(date, jsonb, jsonb) to authenticated;
