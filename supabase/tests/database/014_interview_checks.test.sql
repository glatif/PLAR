-- The interview's identity checks: the admin switches (off by default), a skipped photo ID check, the names the ID is
-- compared with, and same-person checks during the call. Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

create temp table who (key text primary key, id uuid);
insert into who select k, ('99999999-9999-4999-8999-0000000000' || lpad(n::text, 2, '0'))::uuid
from unnest(array['student','advisor','chair','writer','admin']) with ordinality as t (k, n);
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'checks-' || key || '@example.test', jsonb_build_object('full_name', 'Checks ' || key) from who;
insert into public.role_assignments (user_id, role)
select id, (case when key in ('chair', 'writer') then 'assessor' else key end)::public.app_role from who;
insert into public.programs (id, code, name) values ('99999999-9999-4999-8999-0000000000a1', 'ICK', 'Checks program');
insert into public.cases (id, reference, student_id, advisor_id, program_id, credit_level, pathway, stage, approved_at)
select '99999999-9999-4999-8999-0000000000c1', 'PLAR-TEST-905', (select id from who where key = 'student'), (select id from who where key = 'advisor'),
  '99999999-9999-4999-8999-0000000000a1', 'lower', 'competency', 'interview', now();
insert into public.plar_requests (full_name, email, student_number, program_id, pathway, advisor_id, status, case_id)
values ('Checks Studentname-Before', 'checks-student@example.test', 'T00999905', '99999999-9999-4999-8999-0000000000a1', 'competency', (select id from who where key = 'advisor'), 'accepted', '99999999-9999-4999-8999-0000000000c1');
grant select on who to authenticated;

create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from who where key = k), 'role', 'authenticated')::text, true); $$;
create function pg_temp.server() returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'plar_server', 'interview')::text, true); $$;
create function pg_temp.attempt() returns uuid language sql security definer as $$
  select id from public.interview_attempts where case_id = '99999999-9999-4999-8999-0000000000c1' order by created_at desc limit 1 $$;
create function pg_temp.checking() returns uuid language sql security definer as $$
  select id from public.interview_attempts where case_id = '99999999-9999-4999-8999-0000000000c1' and status = 'checking' limit 1 $$;
set local role authenticated;

select pg_temp.be('student');
select is((select interview_checks from public.ai_settings), '{"id_card": false, "name": false, "same_person": false}'::jsonb, 'every check is off by default');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_setup_ai_interview('99999999-9999-4999-8999-0000000000c1', 30, 7) $$, 'an AI interview is set up');
select pg_temp.be('student');
select lives_ok($$ select public.student_begin_interview('99999999-9999-4999-8999-0000000000c1') $$, 'the student begins');
select throws_ok($$ select public.server_student_names(pg_temp.attempt()) $$, '42501', null, 'a student can''t read the names the server compares');

select pg_temp.server();
select is(public.server_student_names(pg_temp.attempt()), '{"full_name": "Checks student", "request_name": "Checks Studentname-Before"}'::jsonb, 'the server gets the legal name and the request name');
select lives_ok($$ select public.server_record_id_check(pg_temp.attempt(), '{"passed": true, "skipped": true, "checks": {"id_card": false, "name": false, "same_person": true}}') $$, 'a skipped check is recorded');
select pg_temp.be('student');
select is((select identity_method from public.interviews where case_id = '99999999-9999-4999-8999-0000000000c1' and status = 'scheduled'), 'No photo ID check (turned off by an admin)', 'and says so');
select is((select (id_check -> 'checks' ->> 'same_person')::boolean from public.interview_attempts where id = pg_temp.attempt()), true, 'with the checks that were on');

-- Same-person checks during the call.
select lives_ok($$ select public.student_start_call(pg_temp.attempt()) $$, 'the call starts');
select throws_ok($$ select public.server_record_face_check(pg_temp.attempt(), 30, 95, 'Same person') $$, '42501', null, 'a student can''t record a same-person check');
select pg_temp.server();
select lives_ok($$ select public.server_record_face_check(pg_temp.attempt(), 30, 95, 'Same person') $$, 'the server records one');
select pg_temp.be('chair');
select is((select count(*) from public.interview_attempts), 0::bigint, 'an assessor not on the case sees nothing');
select pg_temp.be('advisor');
select is((select (face_checks -> 0 ->> 'score')::int from public.interview_attempts where id = pg_temp.attempt()), 95, 'the advisor sees it');

-- A check that isn't enforced never stops the student, but the result is kept for staff.
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_reopen_ai_interview('99999999-9999-4999-8999-0000000000c1', 3, null) $$, 'reopened for a second go');
select pg_temp.be('student');
select public.student_begin_interview('99999999-9999-4999-8999-0000000000c1');
select pg_temp.server();
select is((public.server_record_id_check(pg_temp.checking(),
  '{"passed": false, "enforced": false, "score": 8, "reasons": ["No card visible"]}') ->> 'passed')::boolean, true, 'a low score passes when the check is not enforced');

select * from finish();
rollback;
