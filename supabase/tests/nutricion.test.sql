-- Nutrición: menú semanal y casillas de la compra (todo se deshace al final).
begin;
select plan(7);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000e', 'e@test.local'), ('00000000-0000-0000-0000-00000000000f', 'f@test.local');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}';

select lives_ok($$ insert into public.meal_plan (week_start, plan) values ('2027-01-04', '{"version":1}') $$, 'guarda un menú');
select throws_ok($$ insert into public.meal_plan (week_start, plan) values ('2027-01-04', '{"version":1}') $$, '23505', null, 'un solo menú por semana');
insert into public.meal_plan (week_start, plan) values ('2027-01-04', '{"version":1,"x":2}')
  on conflict (user_id, week_start) do update set plan = excluded.plan;
select is((select plan->>'x' from public.meal_plan where week_start = '2027-01-04'), '2', 'el mismo lunes reemplaza el menú');
select lives_ok($$ insert into public.shopping_check (week_start, ingredient_id) values ('2027-01-04', 'pollo') $$, 'marca un ingrediente');
select throws_ok($$ insert into public.shopping_check (week_start, ingredient_id) values ('2027-01-04', 'pollo') $$, '23505', null, 'no se marca dos veces');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated"}';
select is((select count(*) from public.meal_plan)::int, 0, 'otro usuario no ve el menú');
select is((select count(*) from public.shopping_check)::int, 0, 'otro usuario no ve la compra');
select * from finish();
rollback;
