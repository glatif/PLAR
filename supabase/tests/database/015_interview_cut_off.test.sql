-- A cut-off call: early ones let the student start again (ID carried over), later ones go to the advisor, and a call
-- left running counts as cut off. Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create temp table who (key text primary key, id uuid);
insert into who select k, ('aaaaaaaa-aaaa-4aaa-8aaa-0000000000' || lpad(n::text, 2, '0'))::uuid
from unnest(array['student','advisor','other']) with ordinality as t (k, n);
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'cutoff-' || key || '@example.test', jsonb_build_object('full_name', 'Cutoff ' || key) from who;
insert into public.role_assignments (user_id, role) select id, (case when key = 'other' then 'student' else key end)::public.app_role from who;
insert into public.programs (id, code, name) values ('aaaaaaaa-aaaa-4aaa-8aaa-0000000000a1', 'CUT', 'Cut-off program');
insert into public.cases (id, reference, student_id, advisor_id, program_id, credit_level, pathway, stage, approved_at)
select 'aaaaaaaa-aaaa-4aaa-8aaa-0000000000c1', 'PLAR-TEST-906', (select id from who where key = 'student'), (select id from who where key = 'advisor'),
  'aaaaaaaa-aaaa-4aaa-8aaa-0000000000a1', 'lower', 'competency', 'interview', now();
grant select on who to authenticated;
create temp table seen (n int primary key, id uuid);
grant all on seen to authenticated;

create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from who where key = k), 'role', 'authenticated')::text, true); $$;
create function pg_temp.server() returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'plar_server', 'interview')::text, true); $$;
create function pg_temp.last() returns uuid language sql as $$ select id from seen order by n desc limit 1 $$;
create function pg_temp.st(n int) returns text language sql security definer as $$ select status from public.interview_attempts where id = (select id from seen where seen.n = $1) $$;
create function pg_temp.reschedule() returns bigint language sql security definer as $$
  select count(*) from public.tasks where case_id = 'aaaaaaaa-aaaa-4aaa-8aaa-0000000000c1' and kind = 'reschedule' and status <> 'done' $$;
create function pg_temp.backdate(n int, secs int) returns void language sql security definer as $$
  update public.interview_attempts set started_at = now() - make_interval(secs => secs) where id = (select id from seen where seen.n = $1) $$;
set local role authenticated;

select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_setup_ai_interview('aaaaaaaa-aaaa-4aaa-8aaa-0000000000c1', 30, 7) $$, 'an AI interview is set up');

-- 1. Cut off 45 seconds in: the student can start again, and the ID check carries over.
select pg_temp.be('student');
insert into seen select 1, public.student_begin_interview('aaaaaaaa-aaaa-4aaa-8aaa-0000000000c1');
select pg_temp.server();
select public.server_record_id_check(pg_temp.last(), '{"passed": true, "score": 90, "physical": true}');
select pg_temp.be('student');
select public.student_start_call(pg_temp.last());
select pg_temp.be('other');
select throws_ok($$ select public.student_interrupt_interview(pg_temp.last(), '[]', 45, null, '[]', '[]', 'video/webm', 1, 100, '', '') $$, '42501', null, 'another student can''t cut it off');
select pg_temp.be('student');
select is(public.student_interrupt_interview(pg_temp.last(), '[{"who":"ai","text":"Welcome","at":1}]', 45, null, '[]', '[]', 'video/webm', 1, 100, '', '') ->> 'retry', 'true', 'cut off after 45 s: the student can start again');
select is(pg_temp.st(1), 'interrupted', 'it''s kept as interrupted, not taken');
insert into seen select 2, public.student_begin_interview('aaaaaaaa-aaaa-4aaa-8aaa-0000000000c1');
select is(pg_temp.st(2), 'ready', 'a new attempt, with the ID check carried over');
select is(pg_temp.reschedule(), 0::bigint, 'no task for the advisor');

-- 2. The page is closed mid-call 10 minutes in: beginning again cuts it off, and it goes to the advisor.
select lives_ok($$ select public.student_start_call(pg_temp.last()) $$, 'the second call starts');
select pg_temp.backdate(2, 600);
select is(public.student_begin_interview('aaaaaaaa-aaaa-4aaa-8aaa-0000000000c1'), null, 'a long call left running isn''t restarted by the student');
select is(pg_temp.st(2), 'interrupted', 'it''s kept as cut off');
select is(pg_temp.reschedule(), 1::bigint, 'the advisor is asked to reopen it');
select throws_ok($$ select public.student_interrupt_interview(pg_temp.last(), '[]', 600, null, '[]', '[]', 'video/webm', 10, 1000, '', '') $$, '55000', null, 'it can''t be cut off twice');
select throws_ok($$ select public.student_begin_interview('aaaaaaaa-aaaa-4aaa-8aaa-0000000000c1') $$, '55000', null, 'the student waits for the advisor');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_reopen_ai_interview('aaaaaaaa-aaaa-4aaa-8aaa-0000000000c1', 3, null) $$, 'the advisor reopens it');

-- The AI review: on by default, written and read by the web server only.
select is((select interview_review from public.ai_settings), true, 'the AI review is on by default');
select pg_temp.be('student');
select throws_ok($$ select public.server_record_review(pg_temp.last(), 'done', '{"summary": "x"}', null, 'm') $$, '42501', null, 'a student can''t write a review');
select pg_temp.server();
select lives_ok($$ select public.server_record_review(pg_temp.last(), 'done', '{"summary": "Covered two competencies."}', null, 'google/gemini-4-hydrogen') $$, 'the server records one');
select pg_temp.be('advisor');
select is((select review ->> 'summary' from public.interview_attempts where id = pg_temp.last()), 'Covered two competencies.', 'staff on the case see it');

select * from finish();
rollback;
