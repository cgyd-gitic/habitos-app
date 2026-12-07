-- confirm_wod: reemplaza ejercicios y series, no duplica y respeta RLS (todo se deshace al final).
begin;
select plan(7);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local'), ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
insert into public.wod (id, day, status, raw) values ('10000000-0000-0000-0000-000000000001', '2026-12-08', 'pendiente', '{}');
insert into public.wod_exercise (wod_id, block_idx, block_type, block_format, ord, name, pattern, groups)
  values ('10000000-0000-0000-0000-000000000001', 0, 'fuerza', 'x', 0, 'Viejo', 'otro', '{}');

select public.confirm_wod('10000000-0000-0000-0000-000000000001', '2026-12-09',
  '[{"block_idx":0,"block_type":"fuerza","block_format":"5x5","ord":0,"name":"Back Squat","pattern":"sentadilla","groups":["cuadriceps","gluteo"],"sets":3,"reps":"5","load_text":"75%"},
    {"block_idx":1,"block_type":"metcon","block_format":"AMRAP","ord":0,"name":"Wall Ball","pattern":"sentadilla","groups":["cuadriceps"],"sets":4,"reps":"15","load_text":null}]',
  '[{"ex":0,"set_idx":0,"kg":80,"reps":5},{"ex":0,"set_idx":1,"kg":null,"reps":null},{"ex":1,"set_idx":0,"kg":9,"reps":null}]');
select is((select status || ' ' || day from public.wod), 'confirmado 2026-12-09', 'confirma y cambia la fecha');
select is((select count(*) from public.wod_exercise)::int, 2, 'reemplaza los ejercicios');
select is((select count(*) from public.set_log)::int, 2, 'solo guarda filas con kg o reps');

select public.confirm_wod('10000000-0000-0000-0000-000000000001', '2026-12-09',
  '[{"block_idx":0,"block_type":"fuerza","block_format":"5x5","ord":0,"name":"Back Squat","pattern":"sentadilla","groups":["cuadriceps"],"sets":1,"reps":"5","load_text":null}]',
  '[{"ex":0,"set_idx":0,"kg":85,"reps":5}]');
select is((select count(*) from public.wod_exercise)::int, 1, 'reconfirmar no duplica ejercicios');
select is((select count(*)::int || ' ' || max(kg) from public.set_log), '1 85.0', 'reconfirmar no duplica series');

select throws_ok($$ select public.confirm_wod('10000000-0000-0000-0000-0000000000ff', '2026-12-09', '[]', '[]') $$, 'P0001', 'wod no encontrado');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select is((select count(*) from public.wod)::int, 0, 'otro usuario no lo ve');
select * from finish();
rollback;
