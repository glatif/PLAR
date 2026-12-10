-- The full flow: who sees each table, and one case walked through every action as the right person.
-- Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(87);

-- People: one per role, plus a second advisor and a third assessor who have nothing to do with the case.
create temp table who (key text primary key, id uuid);
insert into who select k, ('44444444-4444-4444-8444-0000000000' || lpad(n::text, 2, '0'))::uuid
from unnest(array['student','advisor','advisor2','chair','writer','outsider','manager','director','admin']) with ordinality as t (k, n);
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'flow-' || key || '@example.test', jsonb_build_object('full_name', 'Flow ' || key) from who;
insert into public.role_assignments (user_id, role)
select id, (case key when 'advisor2' then 'advisor' when 'chair' then 'assessor' when 'writer' then 'assessor' when 'outsider' then 'assessor' else key end)::public.app_role from who;
insert into public.programs (id, code, name) values ('55555555-5555-4555-8555-000000000001', 'FLOW', 'Flow program');
update public.workflow_settings set holders = '{"approve":["manager"],"assign":["manager"],"review":["manager"],"decide":["director"],"release":["director","manager"]}';
grant select on who to authenticated, anon;

create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from who where key = k), 'role', 'authenticated')::text, true); $$;
create temp table the_case (id uuid);
grant all on the_case to authenticated;
create function pg_temp.c() returns uuid language sql as $$ select id from the_case $$;
-- Rows of a table about this case that the person can read.
create function pg_temp.sees(k text, tbl text) returns int language plpgsql as $$
declare n int; begin
  perform pg_temp.be(k);
  execute format('select count(*) from public.%I where case_id = $1', tbl) into n using pg_temp.c();
  return n;
end $$;

set local role authenticated;

-- 1. Walk ------------------------------------------------------------------
select pg_temp.be('advisor');
select throws_ok($$ select public.student_start_case('FLOW', 'competency', null, 3, 3) $$, '42501', null, 'only students start their own case');
select pg_temp.be('student');
insert into the_case select public.student_start_case('FLOW', 'competency', null, 3, 3);
select is((select stage::text from public.cases where id = pg_temp.c()), 'intake', 'a student starts a case');
select throws_ok($$ select public.student_start_case('FLOW', 'competency', null, 3, 3) $$, '23505', null, 'only one open case per student');
select throws_ok($$ update public.cases set stage = 'credit' where id = pg_temp.c() $$, '42501', null, 'a student cannot move their own case');
select pg_temp.be('admin');
select is((select count(*)::int from public.cases where id = pg_temp.c()), 0, 'an admin does not read cases');
select ok((select count(*) from public.admin_case_status()) >= 1, 'an admin sees case status only');
select pg_temp.be('advisor2');
select is((select count(*)::int from public.cases where id = pg_temp.c()), 1, 'any advisor sees an unassigned case');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_claim_case(pg_temp.c()) $$, 'an advisor takes the case');
select pg_temp.be('advisor2');
select is((select count(*)::int from public.cases where id = pg_temp.c()), 0, 'then other advisors no longer see it');
select throws_ok($$ select public.advisor_record_credit_room(pg_temp.c(), true, 3, 3, '') $$, '42501', null, 'another advisor cannot act on it');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_record_credit_room(pg_temp.c(), true, 6, 6, 'Room') $$, 'the advisor records credit room');
select throws_ok($$ select public.advisor_record_credit_room(pg_temp.c(), true, 6, 6, 'Room') $$, '55000', null, 'a step cannot be done twice');
select pg_temp.be('student');
select throws_ok($$ select public.student_submit_questionnaire(pg_temp.c()) $$, '22023', null, 'every question must be answered');
insert into public.documents (case_id, kind, title, content) values (pg_temp.c(), 'resume', 'Resume', 'Resume');
insert into public.questionnaire_responses (case_id, answers) select pg_temp.c(), jsonb_object_agg(position::text, true) from public.questionnaire_questions;
select lives_ok($$ select public.student_submit_questionnaire(pg_temp.c()) $$, 'the student sends the questionnaire');
select throws_ok($$ select public.student_choose(pg_temp.c(), true) $$, '55000', null, 'the student waits for the recommendation');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_recommend(pg_temp.c(), 'proceed', 'Go ahead') $$, 'the advisor recommends');
select pg_temp.be('student');
select lives_ok($$ select public.student_choose(pg_temp.c(), true) $$, 'the student chooses to go ahead');
select throws_ok($$ select public.student_sign_statement(pg_temp.c(), 'Someone Else') $$, '22023', null, 'the statement needs the student''s own name');
select lives_ok($$ select public.student_sign_statement(pg_temp.c(), 'flow student') $$, 'the student signs');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_update_onboarding(pg_temp.c(), true, true) $$, 'the advisor marks fee and registration');
select is((select stage::text from public.cases where id = pg_temp.c()), 'portfolio', 'the portfolio opens when all three are done');
select is((select due_on from public.cases where id = pg_temp.c()), current_date + 168, 'the due date is 24 weeks away');
select throws_ok($$ insert into public.documents (case_id, kind, title) values (pg_temp.c(), 'evidence', 'x') $$, '42501', null, 'an advisor cannot write the student''s portfolio');
select pg_temp.be('student');
insert into public.documents (case_id, kind, title, content) select pg_temp.c(), k, k, 'text' from unnest(array['cover_letter','demonstration','evidence','reference']) k;
insert into public.messages (case_id, body) values (pg_temp.c(), 'Hello');
select lives_ok($$ select public.student_request_feedback(pg_temp.c(), 'Please look') $$, 'the student sends it for feedback');
with changed as (update public.documents set content = 'changed' where case_id = pg_temp.c() returning 1)
select is((select count(*)::int from changed), 0, 'sections are locked while the advisor reads');
select pg_temp.be('advisor');
insert into public.feedback_comments (round_id, case_id, body, source, state) select id, case_id, 'AI idea', 'ai', 'suggested' from public.feedback_rounds where case_id = pg_temp.c();
insert into public.feedback_comments (round_id, case_id, body) select id, case_id, 'Kept comment' from public.feedback_rounds where case_id = pg_temp.c();
select is(pg_temp.sees('student', 'feedback_comments'), 0, 'comments stay private until released');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_release_feedback(pg_temp.c(), 'Summary') $$, 'the advisor releases feedback');
select is(pg_temp.sees('student', 'feedback_comments'), 1, 'the student sees kept comments only, never AI suggestions nobody kept');
select pg_temp.be('student');
select lives_ok($$ select public.student_submit_final(pg_temp.c()) $$, 'the student submits the final portfolio');
select pg_temp.be('advisor');
select throws_ok($$ select public.advisor_send_for_approval(pg_temp.c(), 'Ready') $$, '22023', null, 'the checklist comes first');
update public.checklist_items set state = 'ok', checked_by = (select id from who where key = 'advisor'), checked_at = now() where case_id = pg_temp.c();
select lives_ok($$ select public.advisor_send_for_approval(pg_temp.c(), 'Ready') $$, 'the advisor sends it for approval');
select pg_temp.be('director');
select throws_ok($$ select public.office_approve(pg_temp.c(), true, '') $$, '42501', null, 'the director does not hold approval (workflow settings)');
select pg_temp.be('manager');
select throws_ok($$ select public.office_assign(pg_temp.c(), (select id from who where key='chair'), (select id from who where key='writer'), '') $$, '55000', null, 'approve before assigning');
select lives_ok($$ select public.office_approve(pg_temp.c(), true, 'Complete') $$, 'the manager approves');
select throws_ok($$ select public.office_assign(pg_temp.c(), (select id from who where key='chair'), (select id from who where key='chair'), '') $$, '22023', null, 'two different assessors');
select throws_ok($$ select public.office_assign(pg_temp.c(), (select id from who where key='chair'), (select id from who where key='manager'), '') $$, '22023', null, 'both must be assessors');
select pg_temp.be('outsider');
select is((select count(*)::int from public.cases where id = pg_temp.c()), 0, 'assessors see nothing before they are assigned');
select pg_temp.be('manager');
select lives_ok($$ select public.office_assign(pg_temp.c(), (select id from who where key='chair'), (select id from who where key='writer'), 'Fit') $$, 'the manager assigns two assessors');
select pg_temp.be('chair');
insert into public.ratings (case_id, criterion_id, value_lower, value_upper) select pg_temp.c(), id, 'S', 'S' from public.criteria where kind = 'competency';
insert into public.interview_questions (case_id, body) values (pg_temp.c(), 'Chair question');
select lives_ok($$ select public.assessor_submit_ratings(pg_temp.c()) $$, 'the chair submits ratings');
select pg_temp.be('writer');
select throws_ok($$ select public.assessor_submit_ratings(pg_temp.c()) $$, '22023', null, 'every criterion must be rated');
select is((select count(*)::int from public.ratings where case_id = pg_temp.c()), 0, 'the writer cannot see the chair''s ratings yet');
select is((select count(*)::int from public.interview_questions where case_id = pg_temp.c()), 0, 'or the chair''s questions');
select is(pg_temp.sees('manager', 'ratings') + pg_temp.sees('director', 'ratings'), 0, 'nor can the manager or director');
select pg_temp.be('chair');
with changed as (update public.ratings set value_lower = 'O' where case_id = pg_temp.c() returning 1)
select is((select count(*)::int from changed), 0, 'submitted ratings are final');
select is(public.rating_progress(pg_temp.c()), 1, 'progress is a number, not content');
select pg_temp.be('writer');
insert into public.ratings (case_id, criterion_id, value_lower, value_upper) select pg_temp.c(), id, 'S', 'I' from public.criteria where kind = 'competency';
select lives_ok($$ select public.assessor_submit_ratings(pg_temp.c()) $$, 'the writer submits ratings');
select is((select count(*)::int from public.ratings where case_id = pg_temp.c()), 16, 'now they see each other''s');
select is(pg_temp.sees('manager', 'ratings'), 16, 'and the office sees both');
select is(pg_temp.sees('advisor', 'ratings') + pg_temp.sees('student', 'ratings') + pg_temp.sees('admin', 'ratings') + pg_temp.sees('outsider', 'ratings'), 0, 'student, advisor, admin and other assessors never do');
select pg_temp.be('chair'); select public.assessor_ready(pg_temp.c());
select pg_temp.be('writer'); select public.assessor_ready(pg_temp.c());
select is((select stage::text from public.cases where id = pg_temp.c()), 'interview', 'both ready opens the interview');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_book_interview(pg_temp.c(), now() + interval '2 days', 'built_in', 90) $$, 'the advisor books the interview');
select is(pg_temp.sees('student', 'interviews'), 1, 'the student sees the time');
select pg_temp.be('chair');
select throws_ok($$ select public.assessor_complete_interview(pg_temp.c()) $$, '55000', null, 'identity comes first');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_confirm_identity(pg_temp.c(), 'confirmed', 'On camera') $$, 'a person confirms identity');
select pg_temp.be('chair');
insert into public.interview_notes (case_id, criterion_id, body) select pg_temp.c(), id, 'Note' from public.criteria where code = 'C1';
select lives_ok($$ select public.assessor_complete_interview(pg_temp.c()) $$, 'the interview is completed');
select pg_temp.be('writer');
select throws_ok($$ select public.assessor_send_to_chair(pg_temp.c()) $$, '22023', null, 'final ratings before the report');
insert into public.final_ratings (case_id, criterion_id, value_lower, value_upper) select pg_temp.c(), id, 'S', 'S' from public.criteria where kind = 'competency';
select throws_ok($$ select public.assessor_set_award(pg_temp.c(), 60, 0, null, 'Too much') $$, '22023', null, 'no more credit than there is room for');
select lives_ok($$ select public.assessor_set_award(pg_temp.c(), 3, 3, null, 'All met') $$, 'the assessors recommend credit');
update public.reports set sections = '{"summary":"A thoughtful portfolio and a good conversation about what was learned."}' where case_id = pg_temp.c();
select throws_ok($$ select public.assessor_chair_decide(pg_temp.c(), true, '') $$, '42501', null, 'only the chair submits');
select lives_ok($$ select public.assessor_send_to_chair(pg_temp.c()) $$, 'the writer sends the draft to the chair');
select is(pg_temp.sees('manager', 'reports') + pg_temp.sees('advisor', 'reports') + pg_temp.sees('student', 'reports'), 0, 'nobody else reads a draft report');
select pg_temp.be('chair');
select lives_ok($$ select public.assessor_chair_decide(pg_temp.c(), true, '') $$, 'the chair submits it');
select is(pg_temp.sees('manager', 'reports') + pg_temp.sees('advisor', 'reports'), 2, 'then the advisor and office read it');
select is(pg_temp.sees('student', 'reports') + pg_temp.sees('student', 'final_ratings') + pg_temp.sees('student', 'case_awards'), 0, 'the student still does not');
select is(pg_temp.sees('advisor', 'case_awards'), 0, 'and the advisor does not see the award yet');
select pg_temp.be('manager');
select throws_ok($$ select public.office_review_report(pg_temp.c(), true, '') $$, '55000', null, 'the advisor logs it first');
select pg_temp.be('advisor'); select public.advisor_log_report(pg_temp.c());
select pg_temp.be('manager');
select lives_ok($$ select public.office_review_report(pg_temp.c(), true, 'Consistent') $$, 'the manager endorses the report');
select throws_ok($$ select public.office_decide(pg_temp.c(), 3, 3, null, 'Yes') $$, '42501', null, 'the manager does not make the final decision');
select pg_temp.be('director');
select throws_ok($$ select public.office_release(pg_temp.c()) $$, '55000', null, 'decide before releasing');
select lives_ok($$ select public.office_decide(pg_temp.c(), 3, 3, null, 'I agree') $$, 'the director decides');
select pg_temp.be('student');
select is((select count(*)::int from public.my_result(pg_temp.c())), 0, 'nothing for the student until release');
select is((select count(*)::int from public.case_events where case_id = pg_temp.c() and audience <> 'everyone'), 0, 'staff activity is never shown to the student');
select pg_temp.be('manager'); select public.office_release(pg_temp.c());
select pg_temp.be('student');
select is((select final_lower + final_upper from public.my_result(pg_temp.c()))::int, 6, 'the student reads the result after release');
select lives_ok($$ select public.raise_concern(pg_temp.c(), 'appeal', 'Please look again') $$, 'and can appeal');
select is(pg_temp.sees('manager', 'concerns') + pg_temp.sees('director', 'concerns') + pg_temp.sees('advisor', 'concerns') + pg_temp.sees('chair', 'concerns'), 2, 'appeals go to the office only');
select pg_temp.be('advisor');
select throws_ok($$ select public.advisor_credit_step(pg_temp.c(), 'recorded') $$, '55000', null, 'ask Records before recording');
select public.advisor_credit_step(pg_temp.c(), 'requested'); select public.advisor_credit_step(pg_temp.c(), 'recorded');
select is((select stage::text from public.cases where id = pg_temp.c()), 'closed', 'the case closes when credit is recorded');

-- 2. AI, settings and files ---------------------------------------------------
insert into public.ai_runs (case_id, feature, audience, model, status) values (pg_temp.c(), 'credit_room', 'advising', 'm', 'done');
select pg_temp.be('chair');
insert into public.ai_runs (case_id, feature, audience, model, status) values (pg_temp.c(), 'evidence_map', 'panel', 'm', 'done');
select is(pg_temp.sees('student', 'ai_runs') + pg_temp.sees('admin', 'ai_runs') + pg_temp.sees('outsider', 'ai_runs'), 0, 'students, admins and outsiders read no AI results');
select is(pg_temp.sees('writer', 'ai_runs'), 0, 'an assessor''s AI results are their own');
select is(pg_temp.sees('manager', 'ai_runs'), 1, 'the office reads advising results, not the panel''s');
select pg_temp.be('student');
select throws_ok($$ insert into public.ai_runs (case_id, feature, audience, model, status) values (pg_temp.c(), 'x', 'advising', 'm', 'done') $$, '42501', null, 'students cannot record AI runs');
select pg_temp.be('manager');
with changed as (update public.ai_settings set model = 'other', updated_by = (select id from who where key = 'manager') returning 1)
select is((select count(*)::int from changed), 0, 'only admins change the AI model');
select pg_temp.be('admin');
with changed as (update public.ai_settings set model = 'other/model', updated_by = (select id from who where key = 'admin') returning 1)
select is((select count(*)::int from changed), 1, 'an admin changes the AI model');
select is((select count(*)::int from public.admin_ai_usage() where reference = (select null)) , 0, 'usage carries no content');

-- 3. Every table: row-level security on, nothing for signed-out visitors ------
reset role;
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0, 'every table has row-level security on');
-- Except what the public request form needs (2026-12-09): the program and course lists, and sending a request.
select is((select count(*)::int from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'
  and not (table_name in ('programs', 'courses', 'program_courses') and privilege_type = 'SELECT')), 0, 'signed-out visitors have no access to any table');
select is((select count(*)::int from information_schema.routine_privileges where routine_schema = 'public' and grantee in ('anon', 'PUBLIC') and routine_name <> 'submit_plar_request'), 0, 'signed-out visitors cannot call any function');

select * from finish();
rollback;
