-- The student's AI interview: set-up, the AI ID check (recorded by the web server only), explaining and reopening,
-- the call, saving, completing, and who sees what. Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

create temp table who (key text primary key, id uuid);
insert into who select k, ('88888888-8888-4888-8888-0000000000' || lpad(n::text, 2, '0'))::uuid
from unnest(array['student','advisor','chair','writer','other','manager']) with ordinality as t (k, n);
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'aiint-' || key || '@example.test', jsonb_build_object('full_name', 'Aiint ' || key) from who;
insert into public.role_assignments (user_id, role)
select id, (case when key in ('chair', 'writer') then 'assessor' when key = 'other' then 'student' else key end)::public.app_role from who;
insert into public.programs (id, code, name) values ('88888888-8888-4888-8888-0000000000a1', 'AIT', 'AI interview program');
insert into public.cases (id, reference, student_id, advisor_id, program_id, credit_level, pathway, stage, approved_at)
select '88888888-8888-4888-8888-0000000000c1', 'PLAR-TEST-904', (select id from who where key = 'student'), (select id from who where key = 'advisor'),
  '88888888-8888-4888-8888-0000000000a1', 'lower', 'competency', 'interview', now();
insert into public.case_assessors (case_id, assessor_id, role)
select '88888888-8888-4888-8888-0000000000c1', id, key::public.assessor_role from who where key in ('chair', 'writer');
insert into public.rating_sheets (case_id, assessor_id, submitted_at, ready_at)
select '88888888-8888-4888-8888-0000000000c1', id, now(), now() from who where key in ('chair', 'writer');
grant select on who to authenticated;
create temp table seen (n int primary key, id uuid);
grant all on seen to authenticated;

create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from who where key = k), 'role', 'authenticated')::text, true); $$;
create function pg_temp.server() returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'plar_server', 'interview')::text, true); $$;
-- The latest attempt the test began (attempts made in one transaction share a timestamp, so it's tracked in seen).
create function pg_temp.attempt() returns uuid language sql security definer as $$
  select id from seen order by n desc limit 1 $$;
create function pg_temp.status() returns text language sql security definer as $$
  select status from public.interview_attempts where id = pg_temp.attempt() $$;
create function pg_temp.iv() returns public.interviews language sql security definer as $$
  select * from public.interviews where case_id = '88888888-8888-4888-8888-0000000000c1' and status = 'scheduled' limit 1 $$;
create function pg_temp.tasks(k text, kind text) returns bigint language sql security definer as $$
  select count(*) from public.tasks where case_id = '88888888-8888-4888-8888-0000000000c1' and assignee_id = (select id from who where key = k) and tasks.kind = $2 and status <> 'done' $$;
set local role authenticated;

-- Set-up.
select pg_temp.be('student');
select throws_ok($$ select public.advisor_setup_ai_interview('88888888-8888-4888-8888-0000000000c1', 60, 7) $$, '42501', null, 'the student can''t set it up');
select pg_temp.be('advisor');
select throws_ok($$ select public.advisor_setup_ai_interview('88888888-8888-4888-8888-0000000000c1', 20, 7) $$, '22023', null, 'lengths are 30, 45, 60 or 90');
select lives_ok($$ select public.advisor_setup_ai_interview('88888888-8888-4888-8888-0000000000c1', 60, 7) $$, 'the advisor sets up an AI interview');
select is((pg_temp.iv()).mode::text, 'ai', 'it is an AI interview');
select ok((pg_temp.iv()).window_closes_at > now() + interval '6 days', 'open for the days given');
select is(pg_temp.tasks('student', 'attend'), 1::bigint, 'the student has a task to take it');

-- The student begins; the ID check comes first.
select pg_temp.be('other');
select throws_ok($$ select public.student_begin_interview('88888888-8888-4888-8888-0000000000c1') $$, '42501', null, 'another student can''t begin it');
select pg_temp.be('student');
insert into seen select 1, public.student_begin_interview('88888888-8888-4888-8888-0000000000c1');
select is(pg_temp.status(), 'checking', 'it starts at the ID check');
select is(public.student_begin_interview('88888888-8888-4888-8888-0000000000c1'), (select id from seen where n = 1), 'beginning again returns the same attempt');
select throws_ok($$ select public.server_record_id_check(pg_temp.attempt(), '{"passed": true, "score": 99}') $$, '42501', null, 'a student can''t record their own ID check');
select throws_ok($$ select public.student_start_call(pg_temp.attempt()) $$, '55000', null, 'no call before the ID check passes');

-- A failed check, then an explanation.
select pg_temp.server();
select lives_ok($$ select public.server_record_id_check(pg_temp.attempt(), '{"passed": false, "score": 12, "physical": false, "reasons": ["The ID is shown on a phone screen"]}') $$, 'the server records a failed check');
select is(pg_temp.status(), 'checking', 'the student can try again');
select pg_temp.be('student');
select throws_ok($$ select public.student_explain_id(pg_temp.attempt(), ' ') $$, '22023', null, 'an explanation needs words');
select lives_ok($$ select public.student_explain_id(pg_temp.attempt(), 'My card is at home: I can show it tomorrow') $$, 'the student explains');
select is(pg_temp.status(), 'id_failed', 'the attempt closes');
select is(pg_temp.tasks('advisor', 'reschedule'), 1::bigint, 'the advisor is asked to reopen it');
select throws_ok($$ select public.student_begin_interview('88888888-8888-4888-8888-0000000000c1') $$, '55000', null, 'the window is closed until then');

-- Reopened; a passing check keeps only the allowed fields.
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_reopen_ai_interview('88888888-8888-4888-8888-0000000000c1', 3, 'Bring the physical card') $$, 'the advisor reopens it');
select pg_temp.be('student');
insert into seen select 2, public.student_begin_interview('88888888-8888-4888-8888-0000000000c1');
select isnt((select id from seen where n = 2), (select id from seen where n = 1), 'a new attempt');
select pg_temp.server();
select is((public.server_record_id_check(pg_temp.attempt(), '{"passed": true, "score": 87, "physical": true, "name_match": true, "document_type": "BC Services Card", "full_name": "Aiint Student", "date_of_birth": "1990-04-02", "id_last4": "ABC-123-4567", "eye_colour": "brown", "address": "1 Sample Lane", "reasons": ["Same face shape"]}') ? 'address'), false, 'other details on the card are not kept');
select pg_temp.be('student');
select is((select id_check ->> 'id_last4' from public.interview_attempts where id = pg_temp.attempt()), '4567', 'only the last four of the ID number');
select is((pg_temp.iv()).identity_status, 'confirmed', 'identity confirmed by the AI check');

-- The call.
select lives_ok($$ select public.student_start_call(pg_temp.attempt()) $$, 'the call starts');
select throws_ok($$ select public.server_interview_script(pg_temp.attempt()) $$, '42501', null, 'the student can''t read the script ahead');
select pg_temp.server();
select ok(public.server_interview_script(pg_temp.attempt()) ? 'areas', 'the web server reads the locked script');
select pg_temp.be('chair');
select throws_ok($$ select public.assessor_complete_interview('88888888-8888-4888-8888-0000000000c1') $$, '55000', null, 'it can''t be completed before it''s taken');
select pg_temp.be('student');
select lives_ok($$ select public.student_save_interview(pg_temp.attempt(), '[{"who":"ai","text":"Hello","at":0}]', 1800, '{"turns": 3}', '[]', '[]', 'video/webm', 3, 9000000, 'Sulafat', 'gemini-live-1') $$, 'the student''s call is saved');
select ok(private.may_upload_interview('88888888-8888-4888-8888-0000000000c1/' || pg_temp.attempt() || '/part-0003.webm'), 'the last part can still upload just after');
select throws_ok($$ select public.student_begin_interview('88888888-8888-4888-8888-0000000000c1') $$, '55000', null, 'one interview: it can''t be taken again');

-- Who sees the attempts.
select is((select count(*) from public.interview_attempts), 2::bigint, 'the student sees their own attempts');
select pg_temp.be('other');
select is((select count(*) from public.interview_attempts), 0::bigint, 'another student sees none');
select pg_temp.be('writer');
select is((select count(*) from public.interview_attempts where status = 'completed'), 1::bigint, 'the assessors see the interview');
select lives_ok($$ select public.assessor_complete_interview('88888888-8888-4888-8888-0000000000c1') $$, 'and complete it after watching');

select * from finish();
rollback;
