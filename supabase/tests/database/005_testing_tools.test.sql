-- Admin → Testing: snapshots, erase and restore. Only admins, only demo cases, and a restore puts back every row.
-- Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

create temp table who (key text primary key, id uuid, email text);
insert into who values
  ('demo', '66666666-6666-4666-8666-000000000001', 'tools-student@students.demo.test'),
  ('real', '66666666-6666-4666-8666-000000000002', 'tools-real@example.test'),
  ('admin', '66666666-6666-4666-8666-000000000003', 'tools-admin@example.test'),
  ('advisor', '66666666-6666-4666-8666-000000000004', 'tools-advisor@example.test'),
  ('anon_student', '66666666-6666-4666-8666-000000000005', 'tools-other@students.demo.test');
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, jsonb_build_object('full_name', 'Tools ' || key) from who;
insert into public.role_assignments (user_id, role)
select id, (case key when 'admin' then 'admin' when 'advisor' then 'advisor' else 'student' end)::public.app_role from who;
insert into public.programs (id, code, name) values ('66666666-6666-4666-8666-0000000000a1', 'TOOLS', 'Tools program');
grant select on who to authenticated;

create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from who where key = k), 'role', 'authenticated')::text, true); $$;
create function pg_temp.uid(k text) returns uuid language sql as $$ select id from who where key = k $$;

-- Two cases, one for a demo student and one for a real one, each with a document, a file and a message.
select pg_temp.be('demo');
create temp table c (key text primary key, id uuid);
grant select on c to authenticated;
insert into c select 'demo', public.student_start_case('TOOLS', 'competency', null, 3, 3);
select pg_temp.be('real');
insert into c select 'real', public.student_start_case('TOOLS', 'competency', null, 3, 3);
insert into public.documents (case_id, kind, title, file_path, created_by) select id, 'evidence', 'A file', id || '/doc/file.pdf', pg_temp.uid(key) from c;
insert into public.messages (case_id, sender_id, body) select id, pg_temp.uid(key), 'Hello' from c;
update public.cases set stage = 'interview' where id = (select id from c where key = 'demo');
create function pg_temp.c(k text) returns uuid language sql as $$ select id from c where key = k $$;
create function pg_temp.rows(p uuid) returns int language sql as $$ select (select sum(jsonb_array_length(v))::int from jsonb_each(private.case_data(p)) e (k, v)) $$;
create temp table before (n int, updated timestamptz);
insert into before select pg_temp.rows(pg_temp.c('demo')), (select updated_at from public.cases where id = pg_temp.c('demo'));

select is((select count(*)::int from information_schema.columns col join information_schema.tables t using (table_schema, table_name)
  where col.table_schema = 'public' and col.column_name = 'case_id' and t.table_type = 'BASE TABLE' and col.table_name not in ('case_snapshots', 'plar_requests') -- a request comes before its case
    and col.table_name <> all (private.case_tables())), 0, 'every table with a case belongs to a snapshot');

set local role authenticated;
select pg_temp.be('advisor');
select throws_ok($$ select public.admin_snapshot_case(pg_temp.c('demo'), 'Mine') $$, '42501', null, 'only an admin takes snapshots');
select throws_ok($$ select public.admin_erase_case(pg_temp.c('demo')) $$, '42501', null, 'only an admin erases');
select throws_ok($$ select * from public.case_snapshots $$, '42501', null, 'nobody reads snapshots directly');

select pg_temp.be('admin');
select is((select count(*)::int from public.admin_test_cases() where id in (pg_temp.c('demo'), pg_temp.c('real'))), 1, 'the list holds demo cases only');
select throws_ok($$ select public.admin_snapshot_case(pg_temp.c('real'), 'Real') $$, '42501', null, 'a real student''s case is never copied');
select throws_ok($$ select public.admin_erase_case(pg_temp.c('real')) $$, '42501', null, 'or erased');
select throws_ok($$ select public.admin_snapshot_case(pg_temp.c('demo'), ' ') $$, '22023', null, 'a snapshot needs a name');
create temp table snap (id uuid);
grant all on snap to authenticated;
insert into snap select public.admin_snapshot_case(pg_temp.c('demo'), 'At the interview');
select is((select stage::text || ' ' || files from public.admin_snapshots() where id = (select id from snap)), 'interview 1', 'the snapshot keeps the stage and the file list');
select is(public.admin_case_files(pg_temp.c('demo')), array[pg_temp.c('demo') || '/doc/file.pdf'], 'the app learns which files to remove');

select lives_ok($$ select public.admin_erase_case(pg_temp.c('demo')) $$, 'an admin erases a demo case at any stage');
reset role;
select is((select count(*)::int from public.documents where case_id = pg_temp.c('demo')) + (select count(*)::int from public.messages where case_id = pg_temp.c('demo')) + (select count(*)::int from public.tasks where case_id = pg_temp.c('demo')), 0, 'nothing of it is left');
select is((select count(*)::int from public.cases where id = pg_temp.c('real')), 1, 'the real case is untouched');

set local role authenticated;
select pg_temp.be('admin');
select is((select count(*)::int from public.admin_restore_replaces((select id from snap))), 0, 'nothing to replace once erased');
select is(public.admin_restore_snapshot((select id from snap)), pg_temp.c('demo'), 'the snapshot loads back');
reset role;
select is(pg_temp.rows(pg_temp.c('demo')), (select n from before), 'every row is back');
select is((select updated_at from public.cases where id = pg_temp.c('demo')), (select updated from before), 'and the case reads as it did');
select is((select stage::text from public.cases where id = pg_temp.c('demo')), 'interview', 'at the same stage');

-- Loading it again replaces the case, and also a new case the student opened meanwhile.
set local role authenticated;
select pg_temp.be('admin');
select lives_ok($$ select public.admin_restore_snapshot((select id from snap)) $$, 'loading again replaces the case');
select pg_temp.be('advisor');
select throws_ok($$ select public.admin_restore_snapshot((select id from snap)) $$, '42501', null, 'only an admin loads a snapshot');

select pg_temp.be('admin');
select is(public.admin_delete_snapshot((select id from snap)), array[pg_temp.c('demo') || '/doc/file.pdf'], 'deleting a snapshot names its file copies');
select is((select count(*)::int from public.admin_snapshots() where id = (select id from snap)), 0, 'and it''s gone');

select * from finish();
rollback;
