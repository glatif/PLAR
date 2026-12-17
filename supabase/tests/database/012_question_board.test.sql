-- The question board: placing questions, both-key locking, meetings, comments, settling and reopening.
-- Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

create temp table who (key text primary key, id uuid);
insert into who select k, ('77777777-7777-4777-8777-0000000000' || lpad(n::text, 2, '0'))::uuid
from unnest(array['student','advisor','chair','writer','outsider','manager','director','admin']) with ordinality as t (k, n);
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'board-' || key || '@example.test', jsonb_build_object('full_name', 'Board ' || key) from who;
insert into public.role_assignments (user_id, role)
select id, (case when key in ('chair', 'writer', 'outsider') then 'assessor' else key end)::public.app_role from who;
update public.workflow_settings set holders = '{"approve":["manager"],"assign":["manager"],"review":["manager"],"decide":["director"],"release":["director","manager"],"settle":["manager","director"]}',
  deadlines = '{"rate":14,"prep":10,"book":5,"window":7,"report":7}';
insert into public.programs (id, code, name) values ('77777777-7777-4777-8777-0000000000a1', 'QBT', 'Board program');
insert into public.cases (id, reference, student_id, advisor_id, program_id, credit_level, pathway, stage, approved_at)
select '77777777-7777-4777-8777-0000000000c1', 'PLAR-TEST-903', (select id from who where key = 'student'), (select id from who where key = 'advisor'),
  '77777777-7777-4777-8777-0000000000a1', 'lower', 'competency', 'assessment', now();
insert into public.case_assessors (case_id, assessor_id, role)
select '77777777-7777-4777-8777-0000000000c1', id, key::public.assessor_role from who where key in ('chair', 'writer');
-- Both have rated and submitted: the board is open.
insert into public.rating_sheets (case_id, assessor_id, submitted_at)
select '77777777-7777-4777-8777-0000000000c1', id, now() from who where key in ('chair', 'writer');
grant select on who to authenticated;

create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from who where key = k), 'role', 'authenticated')::text, true); $$;
create function pg_temp.id(k text) returns uuid language sql as $$ select id from who where key = k $$;
create function pg_temp.k(n integer) returns uuid language sql as $$ select id from public.criteria where kind = 'competency' order by position offset n limit 1 $$;
create function pg_temp.q(b text) returns uuid language sql security definer as $$ select id from public.interview_questions where body = b $$;
create function pg_temp.locked(k text) returns boolean language sql security definer as $$
  select ready_at is not null from public.rating_sheets where case_id = '77777777-7777-4777-8777-0000000000c1' and assessor_id = pg_temp.id(k) $$;
create function pg_temp.stage() returns text language sql security definer as $$ select stage::text from public.cases where id = '77777777-7777-4777-8777-0000000000c1' $$;
create function pg_temp.tasks(k text, kind text) returns bigint language sql security definer as $$
  select count(*) from public.tasks where case_id = '77777777-7777-4777-8777-0000000000c1' and assignee_id = pg_temp.id(k) and tasks.kind = $2 and status <> 'done' $$;
set local role authenticated;

-- Writing questions.
select pg_temp.be('chair');
insert into public.interview_questions (case_id, criterion_id, body) values ('77777777-7777-4777-8777-0000000000c1', pg_temp.k(0), 'Q chair one'), ('77777777-7777-4777-8777-0000000000c1', pg_temp.k(0), 'Q chair two'), ('77777777-7777-4777-8777-0000000000c1', null, 'Q general');
select pg_temp.be('writer');
insert into public.interview_questions (case_id, criterion_id, body) values ('77777777-7777-4777-8777-0000000000c1', pg_temp.k(0), 'Q writer one');
select pg_temp.be('outsider');
select throws_ok($$ insert into public.interview_questions (case_id, body) values ('77777777-7777-4777-8777-0000000000c1', 'Q outsider') $$, '42501', null, 'another assessor can''t add questions');

-- Placing them.
select pg_temp.be('outsider');
select throws_ok($$ select public.board_place_question(pg_temp.q('Q chair one'), 'chair') $$, '42501', null, 'another assessor can''t place questions');
select pg_temp.be('chair');
select lives_ok($$ select public.board_place_question(pg_temp.q('Q chair one'), 'chair') $$, 'the chair places a question');
select lives_ok($$ select public.board_place_question(pg_temp.q('Q writer one'), 'writer') $$, 'either assessor places any question');
select is((select slot from public.interview_questions where id = pg_temp.q('Q chair one')), 'chair', 'it is the chair''s question');
select is((select chosen from public.interview_questions where id = pg_temp.q('Q chair one')), true, 'and chosen');
select lives_ok($$ select public.board_place_question(pg_temp.q('Q chair two'), 'chair') $$, 'a new chair question');
select is((select slot from public.interview_questions where id = pg_temp.q('Q chair one')), 'reserve', 'moves the old one to reserve');
select is((select chosen from public.interview_questions where id = pg_temp.q('Q chair one')), false, 'reserve questions aren''t chosen');
select throws_ok($$ select public.board_place_question(pg_temp.q('Q general'), 'chair') $$, '22023', null, 'a general question can''t be a competency''s');
select lives_ok($$ select public.board_place_question(pg_temp.q('Q general'), 'icebreaker') $$, 'it can be the ice-breaker');

-- Locks: both keys, undone by any change.
select pg_temp.be('chair');
select lives_ok($$ select public.assessor_lock_questions('77777777-7777-4777-8777-0000000000c1') $$, 'the chair locks');
select is(pg_temp.stage(), 'assessment', 'one lock doesn''t move the case');
select is(pg_temp.tasks('writer', 'lock'), 1::bigint, 'the writer is asked to check and lock');
select throws_ok($$ select public.assessor_lock_questions('77777777-7777-4777-8777-0000000000c1') $$, '55000', null, 'locking twice');
select pg_temp.be('writer');
select lives_ok($$ select public.board_flag_question(pg_temp.q('Q chair one'), true) $$, 'the writer flags a question to discuss');
select is(pg_temp.locked('chair'), false, 'which undoes the chair''s lock');
select is(pg_temp.tasks('chair', 'lock'), 1::bigint, 'and asks the chair to look again');

-- Meeting.
select throws_ok($$ select public.assessor_plan_meeting('77777777-7777-4777-8777-0000000000c1', now() + interval '2 days', 'zoom.us/j/1', null) $$, '22023', null, 'a link must be https');
select lives_ok($$ select public.assessor_plan_meeting('77777777-7777-4777-8777-0000000000c1', now() + interval '2 days', 'https://zoom.us/j/123', 'Flagged ones first') $$, 'the writer plans a meeting');
select is(pg_temp.tasks('chair', 'meeting'), 1::bigint, 'the chair gets a task about it');
select lives_ok($$ select public.board_seen('77777777-7777-4777-8777-0000000000c1') $$, 'presence');

-- Who sees the board and its comments.
select pg_temp.be('chair');
insert into public.prep_comments (case_id, body) values ('77777777-7777-4777-8777-0000000000c1', 'Fine by me');
select pg_temp.be('writer');
select is((select count(*) from public.prep_comments), 1::bigint, 'the panel sees comments');
select is((select meeting_link from public.prep_boards), 'https://zoom.us/j/123', 'and the board');
select is((select due_on from public.prep_boards), current_date + 10, 'the prep deadline comes from the settings');
select pg_temp.be('manager');
select is((select count(*) from public.prep_comments), 1::bigint, 'the office sees comments');
select pg_temp.be('student');
select is((select count(*) from public.prep_boards), 0::bigint, 'the student doesn''t see the board');
select is((select count(*) from public.prep_comments), 0::bigint, 'or its comments');
select pg_temp.be('outsider');
select is((select count(*) from public.prep_boards), 0::bigint, 'nor does another assessor');
select pg_temp.be('advisor');
select is((select count(*) from public.prep_comments), 0::bigint, 'nor the advisor');

-- Settling.
select pg_temp.be('writer');
select throws_ok($$ select public.assessor_ask_settle('77777777-7777-4777-8777-0000000000c1', ' ') $$, '22023', null, 'asking needs a reason');
select lives_ok($$ select public.assessor_ask_settle('77777777-7777-4777-8777-0000000000c1', 'We can''t agree on question two') $$, 'asks the office');
select pg_temp.be('advisor');
select throws_ok($$ select public.office_settle_questions('77777777-7777-4777-8777-0000000000c1', 'Done') $$, '42501', null, 'the advisor can''t settle');
select pg_temp.be('director');
select lives_ok($$ select public.office_settle_questions('77777777-7777-4777-8777-0000000000c1', 'Keep question two in reserve') $$, 'the director settles');
select is(pg_temp.stage(), 'interview', 'which moves the case to the interview');
select ok(pg_temp.locked('chair') and pg_temp.locked('writer'), 'locked for both');
select pg_temp.be('chair');
update public.interview_questions set body = 'Changed' where id = pg_temp.q('Q chair two');
select is((select body from public.interview_questions where id = pg_temp.q('Q chair two')), 'Q chair two', 'locked questions can''t change');

-- Reopening.
select pg_temp.be('manager');
select lives_ok($$ select public.office_reopen_questions('77777777-7777-4777-8777-0000000000c1', 'Wrong question locked') $$, 'the manager reopens');
select ok(pg_temp.stage() = 'assessment' and not pg_temp.locked('chair') and not pg_temp.locked('writer'), 'back to preparing, unlocked');

-- Loading a snapshot puts questions back without undoing locks.
select pg_temp.be('chair');
select lives_ok($$ select public.assessor_lock_questions('77777777-7777-4777-8777-0000000000c1') $$, 'the chair locks again');
select set_config('plar.restoring', 'on', true);
insert into public.interview_questions (case_id, criterion_id, body) values ('77777777-7777-4777-8777-0000000000c1', pg_temp.k(1), 'Q restored');
select set_config('plar.restoring', 'off', true);
select is(pg_temp.locked('chair'), true, 'a question put back by a restore leaves the lock alone');

select * from finish();
rollback;
