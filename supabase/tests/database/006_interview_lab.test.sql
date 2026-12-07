-- Interview lab records: admins only, for the table and the recordings bucket.
-- Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create temp table who (key text primary key, id uuid);
insert into who select k, ('77777777-7777-4777-8777-0000000000' || lpad(n::text, 2, '0'))::uuid
from unnest(array['student','advisor','assessor','manager','director','admin']) with ordinality as t (k, n);
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'lab-' || key || '@example.test', jsonb_build_object('full_name', 'Lab ' || key) from who;
insert into public.role_assignments (user_id, role) select id, key::public.app_role from who;
grant select on who to authenticated;
create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from who where key = k), 'role', 'authenticated')::text, true); $$;

insert into public.interview_lab_sessions (id, created_by, resume_label, summary) values ('77777777-7777-4777-8777-0000000000aa', (select id from who where key = 'admin'), 'Sample', 'A record');
insert into storage.objects (bucket_id, name, owner) values ('interview-lab', '77777777-7777-4777-8777-0000000000aa/recording.webm', (select id from who where key = 'admin'));

set local role authenticated;
select pg_temp.be('admin');
select is((select count(*)::int from public.interview_lab_sessions where id = '77777777-7777-4777-8777-0000000000aa'), 1, 'an admin reads interview records');
select is((select count(*)::int from storage.objects where bucket_id = 'interview-lab' and name = '77777777-7777-4777-8777-0000000000aa/recording.webm'), 1, 'and the recordings');
select lives_ok($$ insert into public.interview_lab_sessions (resume_label) values ('Mine') $$, 'an admin saves an interview');
select throws_ok($$ insert into public.interview_lab_sessions (resume_label, created_by) values ('Theirs', (select id from who where key = 'manager')) $$, '42501', null, 'only as themselves');

-- Everyone else: nothing to read, nothing to add, nothing to change or delete.
select pg_temp.be('student');
select is((select count(*)::int from public.interview_lab_sessions) + (select count(*)::int from storage.objects where bucket_id = 'interview-lab'), 0, 'a student sees no interview records or recordings');
select throws_ok($$ insert into public.interview_lab_sessions (resume_label) values ('x') $$, '42501', null, 'and cannot add one');
select pg_temp.be('advisor');
select is((select count(*)::int from public.interview_lab_sessions) + (select count(*)::int from storage.objects where bucket_id = 'interview-lab'), 0, 'an advisor sees none');
select pg_temp.be('assessor');
select is((select count(*)::int from public.interview_lab_sessions) + (select count(*)::int from storage.objects where bucket_id = 'interview-lab'), 0, 'an assessor sees none');
select pg_temp.be('manager');
with gone as (delete from public.interview_lab_sessions returning 1) select is((select count(*)::int from gone), 0, 'a manager cannot delete one');
select pg_temp.be('director');
with changed as (update public.interview_lab_sessions set summary = 'x' returning 1) select is((select count(*)::int from changed), 0, 'a director cannot change one');

select pg_temp.be('admin');
with gone as (delete from public.interview_lab_sessions where id = '77777777-7777-4777-8777-0000000000aa' returning 1) select is((select count(*)::int from gone), 1, 'an admin deletes a record');
reset role;
select is((select public from storage.buckets where id = 'interview-lab'), false, 'the recordings bucket is private');

select * from finish();
rollback;
