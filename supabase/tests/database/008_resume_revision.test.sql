-- After the recommendation: the student continues, or sends a new resume and the advisor recommends again.
-- Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create temp table who (key text primary key, id uuid, email text);
insert into who values
  ('advisor', '88888888-8888-4888-8888-000000000001', 'resume-advisor@example.test'),
  ('other', '88888888-8888-4888-8888-000000000002', 'resume-other@example.test');
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, jsonb_build_object('full_name', 'Resume ' || key) from who;
insert into public.role_assignments (user_id, role) select id, 'advisor' from who;
insert into public.programs (id, code, name) values ('88888888-8888-4888-8888-0000000000a1', 'RSM', 'Resume program');
insert into public.courses (id, code, title, credits, level) values ('88888888-8888-4888-8888-0000000000b1', 'RSMA 1001', 'Lower course', 3, 'lower');
insert into public.program_courses values ('88888888-8888-4888-8888-0000000000a1', '88888888-8888-4888-8888-0000000000b1');
grant select on who to authenticated;
create temp table ids (key text primary key, id uuid);
grant all on ids to authenticated;

create function pg_temp.id(k text) returns uuid language sql as $$ select coalesce((select id from who where key = k), (select id from ids where key = k)) $$;
create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(k), 'role', 'authenticated')::text, true); $$;

set local role authenticated;
select pg_temp.be('advisor');
insert into ids values ('case', public.advisor_add_student('resume-s@students.demo.test', 'Resume Student', 'Temp-pass-1234', 'RSM', 'course', array['RSMA 1001'], 0, 0));
insert into ids select 'student', student_id from public.cases where id = pg_temp.id('case');
select public.advisor_record_credit_room(pg_temp.id('case'), true, 3, 0, 'Room');

reset role;
insert into public.documents (case_id, kind, title, content, file_path) values (pg_temp.id('case'), 'resume', 'Resume', 'First resume', 'x/first.pdf');
insert into public.questionnaire_responses (case_id, answers) select pg_temp.id('case'), jsonb_object_agg(position::text, true) from public.questionnaire_questions;
set local role authenticated;
select pg_temp.be('student');
select public.student_submit_questionnaire(pg_temp.id('case'));

select throws_ok($$ select public.student_send_new_resume(pg_temp.id('case')) $$, '55000', null, 'nothing to send again before a recommendation');
select pg_temp.be('advisor');
select lives_ok($$ select public.advisor_recommend(pg_temp.id('case'), 'strengthen', 'Say more about the team you led.') $$, 'the advisor recommends');
select ok((select recommended_at is not null from public.cases where id = pg_temp.id('case')), 'and when is kept');

-- The resume hasn't changed since the recommendation (in a real session the upload comes later than this).
reset role;
update public.cases set recommended_at = now() + interval '1 minute' where id = pg_temp.id('case');
set local role authenticated;
select pg_temp.be('student');
select throws_ok($$ select public.student_send_new_resume(pg_temp.id('case')) $$, '22023', null, 'the new resume must be uploaded first');

reset role;
update public.cases set recommended_at = now() - interval '1 minute' where id = pg_temp.id('case');
set local role authenticated;
select pg_temp.be('other');
select throws_ok($$ select public.student_send_new_resume(pg_temp.id('case')) $$, '42501', null, 'only the student sends it');
select pg_temp.be('student');
select lives_ok($$ select public.student_send_new_resume(pg_temp.id('case')) $$, 'the student sends a new resume');
select is((select stage::text || ' ' || (recommendation is null)::text from public.cases where id = pg_temp.id('case')), 'readiness true', 'the case goes back to the advisor, still at readiness');
select throws_ok($$ select public.student_choose(pg_temp.id('case'), true) $$, '55000', null, 'the student waits for the new recommendation');
select pg_temp.be('advisor');
select is((select count(*)::int from public.tasks where case_id = pg_temp.id('case') and kind = 'recommend' and status = 'ready'), 1, 'the advisor has a task to recommend again');
select lives_ok($$ select public.advisor_recommend(pg_temp.id('case'), 'proceed', 'Thanks, that is clearer.') $$, 'and recommends again');
select pg_temp.be('student');
select lives_ok($$ select public.student_choose(pg_temp.id('case'), true) $$, 'the student continues');

select * from finish();
rollback;
