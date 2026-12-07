-- finish_strength_session: guarda el plan, reemplaza las series, una sesión por día, cascada y RLS (todo se deshace al final).
begin;
select plan(9);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local'), ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
insert into public.strength_session (id, day, plan) values ('20000000-0000-0000-0000-000000000001', '2026-12-10', '{}');
select is((select status from public.strength_session), 'en_curso', 'empieza en curso');

select public.finish_strength_session('20000000-0000-0000-0000-000000000001', '{"day":"2026-12-10","ejercicios":[]}',
  '[{"exercise":"hip_thrust","set_idx":0,"kg":80,"reps":8},{"exercise":"hip_thrust","set_idx":1,"kg":80,"reps":8},{"exercise":"press_estricto","set_idx":0,"kg":40,"reps":10}]');
select is((select status || ' ' || (finished_at is not null) || ' ' || (plan->>'day') from public.strength_session), 'hecha true 2026-12-10', 'marca hecha y guarda el plan');
select is((select count(*) from public.set_log where source = 'fuerza' and day = '2026-12-10' and strength_session_id is not null)::int, 3, 'guarda las series de fuerza');

select public.finish_strength_session('20000000-0000-0000-0000-000000000001', '{"day":"2026-12-10"}',
  '[{"exercise":"hip_thrust","set_idx":0,"kg":82.5,"reps":8},{"exercise":"hip_thrust","set_idx":1,"kg":82.5,"reps":7}]');
select is((select count(*)::int || ' ' || max(kg) from public.set_log), '2 82.5', 'reguardar no duplica series');

select throws_ok($$ select public.finish_strength_session('20000000-0000-0000-0000-0000000000ff', '{}', '[]') $$, 'P0001', 'sesión no encontrada');
select throws_ok($$ insert into public.strength_session (day, plan) values ('2026-12-10', '{}') $$, '23505');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select is((select count(*) from public.strength_session)::int, 0, 'otro usuario no ve la sesión');
select throws_ok($$ select public.finish_strength_session('20000000-0000-0000-0000-000000000001', '{}', '[]') $$, 'P0001', 'sesión no encontrada');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
delete from public.strength_session;
select is((select count(*) from public.set_log)::int, 0, 'borrar la sesión borra sus series');
select * from finish();
rollback;
