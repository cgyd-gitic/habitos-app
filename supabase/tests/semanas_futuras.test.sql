-- Semanas futuras: guardar solo días especiales (todo se deshace al final).
begin;
select plan(9);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';

-- Semana lejana nueva: queda marcada y guarda bloques y festivos.
select public.save_special_days('2027-01-04',
  '[{"day":"2027-01-05","kind":"cirugia","start_time":"08:00","end_time":"20:30","optional":false,"block_id":"b1","details":{"followUpDays":6}}]',
  '[{"day":"2027-01-06","kind":"festivo"}]');
select is((select specials_only from public.week_plan where week_start = '2027-01-04'), true, 'una semana nueva queda como solo días especiales');
select is((select count(*) from public.activity a join public.week_plan p on p.id = a.week_plan_id where p.week_start = '2027-01-04')::int, 1, 'guarda la cirugía');
select is((select count(*) from public.day_context where day = '2027-01-06')::int, 1, 'guarda el festivo');

-- Volver a guardar reemplaza bloques y contextos.
select public.save_special_days('2027-01-04', '[]', '[{"day":"2027-01-08","kind":"vacaciones"}]');
select is((select count(*) from public.activity a join public.week_plan p on p.id = a.week_plan_id where p.week_start = '2027-01-04')::int, 0, 'reemplaza los bloques');
select is((select string_agg(day::text || kind, ',') from public.day_context where day between '2027-01-04' and '2027-01-10'), '2027-01-08vacaciones', 'reemplaza los contextos');

-- Solo admite cirugías y congresos.
select throws_ok($$ select public.save_special_days('2027-01-04', '[{"day":"2027-01-05","kind":"crossfit"}]', '[]') $$, 'P0001');

-- Generar (save_week) convierte la semana en normal.
select public.save_week('2027-01-04', '[{"day":"2027-01-05","kind":"crossfit"}]', '[]');
select is((select specials_only from public.week_plan where week_start = '2027-01-04'), false, 'save_week quita la marca');

-- Días especiales sobre una semana ya generada: conserva sus actividades y su marca.
select public.save_special_days('2027-01-04', '[{"day":"2027-01-07","kind":"congreso","block_id":"c1","details":{}}]', '[]');
select is((select string_agg(a.kind, ',' order by a.kind) from public.activity a join public.week_plan p on p.id = a.week_plan_id where p.week_start = '2027-01-04'), 'congreso,crossfit', 'conserva las actividades de la semana generada');
select is((select specials_only from public.week_plan where week_start = '2027-01-04'), false, 'no vuelve a marcar una semana generada');
select * from finish();
rollback;
