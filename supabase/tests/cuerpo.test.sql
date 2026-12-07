-- Cuerpo: medidas con cinta (todo se deshace al final).
begin;
select plan(7);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000c', 'c@test.local'), ('00000000-0000-0000-0000-00000000000d', 'd@test.local');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';

insert into public.scheduled_notification (fire_at, kind, title, body) values
  ('2027-01-09 08:00+00', 'medidas', 'Medidas y fotos', 'x'),
  ('2027-01-09 09:00+00', 'agua', 'Agua', 'x');

select lives_ok($$ insert into public.body_measure (day, waist_cm) values ('2027-01-05', 84.0) $$, 'guarda una medición con solo la cintura');
select is((select count(*) from public.scheduled_notification where kind = 'medidas' and status = 'pending')::int, 0, 'guardar una medida borra el aviso de medidas pendiente');
select is((select count(*) from public.scheduled_notification where kind = 'agua')::int, 1, 'los demás avisos siguen');
select throws_ok($$ insert into public.body_measure (day) values ('2027-01-06') $$, '23514', null, 'sin ninguna zona no se guarda');
select throws_ok($$ insert into public.body_measure (day, waist_cm) values ('2027-01-07', 45) $$, '23514', null, 'cintura fuera de rango');
insert into public.body_measure (day, waist_cm, arm_cm, arm_mode) values ('2027-01-05', 83.5, 35.0, 'contraido')
  on conflict (user_id, day) do update set waist_cm = excluded.waist_cm, arm_cm = excluded.arm_cm, arm_mode = excluded.arm_mode;
select is((select waist_cm from public.body_measure where day = '2027-01-05'), 83.5::numeric, 'el mismo día reemplaza');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}';
select is((select count(*) from public.body_measure)::int, 0, 'otro usuario no ve las medidas');
select * from finish();
rollback;
