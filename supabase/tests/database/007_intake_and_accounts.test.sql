-- Intake and accounts: program course lists, Degree Works, password status, correcting a case, deleting a test student.
-- Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

create temp table who (key text primary key, id uuid, email text);
insert into who values
  ('advisor', '77777777-7777-4777-8777-000000000001', 'intake-advisor@example.test'),
  ('other', '77777777-7777-4777-8777-000000000002', 'intake-other@example.test'),
  ('admin', '77777777-7777-4777-8777-000000000003', 'intake-admin@example.test'),
  ('real', '77777777-7777-4777-8777-000000000004', 'intake-real@example.test'),
  ('manager', '77777777-7777-4777-8777-000000000005', 'intake-manager@example.test');
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, jsonb_build_object('full_name', 'Intake ' || key) from who;
insert into public.role_assignments (user_id, role)
select id, (case key when 'admin' then 'admin' when 'real' then 'student' when 'manager' then 'manager' else 'advisor' end)::public.app_role from who;
insert into public.programs (id, code, name) values ('77777777-7777-4777-8777-0000000000a1', 'ITK', 'Intake program'), ('77777777-7777-4777-8777-0000000000a2', 'ITK2', 'Second program');
insert into public.courses (id, code, title, credits, level) values
  ('77777777-7777-4777-8777-0000000000b1', 'ITKA 1001', 'Lower course', 3, 'lower'),
  ('77777777-7777-4777-8777-0000000000b2', 'ITKA 3001', 'Upper course', 3, 'upper'),
  ('77777777-7777-4777-8777-0000000000b3', 'ITKB 1001', 'Elsewhere', 3, 'lower');
insert into public.program_courses values ('77777777-7777-4777-8777-0000000000a1', '77777777-7777-4777-8777-0000000000b1'), ('77777777-7777-4777-8777-0000000000a1', '77777777-7777-4777-8777-0000000000b2'),
  ('77777777-7777-4777-8777-0000000000a2', '77777777-7777-4777-8777-0000000000b3');
grant select on who to authenticated;
create temp table ids (key text primary key, id uuid);
grant all on ids to authenticated;

create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', coalesce((select id from who where key = k), (select id from ids where key = k)), 'role', 'authenticated')::text, true); $$;
create function pg_temp.id(k text) returns uuid language sql as $$ select coalesce((select id from who where key = k), (select id from ids where key = k)) $$;

set local role authenticated;

-- 1. Program course lists
select pg_temp.be('real');
select is((select count(*)::int from public.program_courses where program_id = '77777777-7777-4777-8777-0000000000a1'), 2, 'a student reads which courses a program offers');
select pg_temp.be('advisor');
select is((select count(*)::int from public.program_courses where program_id = '77777777-7777-4777-8777-0000000000a1'), 2, 'so does an advisor');
select throws_ok($$ insert into public.program_courses values ('77777777-7777-4777-8777-0000000000a1', '77777777-7777-4777-8777-0000000000b3') $$, '42501', null, 'nobody changes the lists from the app');
select throws_ok($$ select public.advisor_add_student('new-x@students.demo.test', 'New X', 'Temp-pass-1234', 'ITK', 'course', array['ITKB 1001'], 0, 0) $$, '22023', null, 'a course from another program is refused');
insert into ids values ('case', public.advisor_add_student('new-s@students.demo.test', 'New Student', 'Temp-pass-1234', 'ITK', 'course', array['ITKA 1001', 'ITKA 3001'], 0, 0));
insert into ids select 'student', student_id from public.cases where id = pg_temp.id('case');
select is((select requested_lower || '/' || requested_upper from public.cases where id = pg_temp.id('case')), '3/3', 'the requested credits come from the courses');

-- 2. Password status
select pg_temp.be('advisor');
select is((select must_change_password::text || ' ' || (password_set_at is null)::text from public.account_status(array[pg_temp.id('student')])), 'true true', 'the advisor sees their student is still on the temporary password');
select pg_temp.be('other');
select is((select count(*)::int from public.account_status(array[pg_temp.id('student'), pg_temp.id('advisor')])), 0, 'another advisor sees nothing');
select pg_temp.be('manager');
select is((select count(*)::int from public.account_status(array[pg_temp.id('student'), pg_temp.id('advisor')])), 1, 'the office sees students only');
select pg_temp.be('admin');
select is((select count(*)::int from public.account_status(array[pg_temp.id('student'), pg_temp.id('advisor')])), 2, 'an admin sees everyone');
select pg_temp.be('student');
select lives_ok($$ select public.complete_password_change() $$, 'the student chooses their own password');
select pg_temp.be('advisor');
select is((select must_change_password::text || ' ' || (password_set_at is not null)::text from public.account_status(array[pg_temp.id('student')])), 'false true', 'and the advisor sees when');

-- 3. Correcting a case
select throws_ok($$ select public.advisor_update_case(pg_temp.id('case'), 'New Student', 'new-s@students.demo.test', 'ITK', 'course', array['ITKA 1001'], 0, 0, '') $$, '22023', null, 'a change needs a reason');
select throws_ok($$ select public.advisor_update_case(pg_temp.id('case'), 'New Student', 'new-s@students.demo.test', 'ITK', 'course', array['ITKA 1001', 'ITKA 3001'], 0, 0, 'Checking') $$, '22023', null, 'and has to change something');
select throws_ok($$ select public.advisor_update_case(pg_temp.id('case'), 'New Student', 'changed@students.demo.test', 'ITK', 'course', array['ITKA 1001'], 0, 0, 'Typo') $$, '55000', null, 'the email stays once the student has their own password');
select lives_ok($$ select public.advisor_update_case(pg_temp.id('case'), 'New Student-Lee', 'new-s@students.demo.test', 'ITK', 'course', array['ITKA 1001'], 0, 0, 'Asked for one course only') $$, 'the advisor corrects the name and the courses');
select is((select requested_lower || '/' || requested_upper || ' ' || credit_level from public.cases where id = pg_temp.id('case')), '3/0 lower', 'the credits follow');
select is((select full_name from public.profiles where id = pg_temp.id('student')), 'New Student-Lee', 'the name changed');
select ok((select detail from public.case_events where case_id = pg_temp.id('case') and title = 'Case details changed') like 'Name: New Student → New Student-Lee. Courses: ITKA 1001, ITKA 3001 → ITKA 1001. Why: Asked for one course only', 'the change is on the case, with the reason');
select pg_temp.be('other');
select throws_ok($$ select public.advisor_update_case(pg_temp.id('case'), 'X', 'new-s@students.demo.test', 'ITK', 'course', array['ITKA 1001'], 0, 0, 'Mine now') $$, '42501', null, 'another advisor can''t');
select pg_temp.be('admin');
select is((select count(*)::int from public.admin_events where target_id = pg_temp.id('student') and action = 'case_details_changed'), 1, 'and it''s in the admin activity list');

-- 4. Degree Works
select pg_temp.be('other');
select throws_ok($$ select public.advisor_set_degree_works(pg_temp.id('case'), pg_temp.id('case') || '/degree-works/a.pdf', 'a.pdf', 'Audit') $$, '42501', null, 'only the case''s advisor adds Degree Works');
select pg_temp.be('advisor');
select throws_ok($$ select public.advisor_set_degree_works(pg_temp.id('case'), 'elsewhere/a.pdf', 'a.pdf', 'Audit') $$, '22023', null, 'the file has to be in the case''s folder');
select is(public.advisor_set_degree_works(pg_temp.id('case'), pg_temp.id('case') || '/degree-works/a.pdf', 'a.pdf', 'COMP 2231 in progress'), null, 'the advisor adds it');
select is(public.advisor_set_degree_works(pg_temp.id('case'), pg_temp.id('case') || '/degree-works/b.pdf', 'b.pdf', 'Updated'), pg_temp.id('case') || '/degree-works/a.pdf', 'replacing it names the old file');
select pg_temp.be('student');
select is((select degree_works_text from public.cases where id = pg_temp.id('case')), 'Updated', 'the student can read their own audit');
reset role;
select ok(pg_temp.id('case') || '/degree-works/b.pdf' = any (private.case_file_paths(pg_temp.id('case'))), 'snapshots and erasing include the file');
set local role authenticated;

-- 5. Deleting a test student
select pg_temp.be('advisor');
select throws_ok($$ select public.admin_delete_student(pg_temp.id('student')) $$, '42501', null, 'only an admin deletes a student');
select pg_temp.be('admin');
select throws_ok($$ select public.admin_delete_student(pg_temp.id('real')) $$, '42501', null, 'a real student is never deleted here');
select is((select count(*)::int from public.admin_test_students() where id = pg_temp.id('student')), 1, 'the test student is listed');
select public.admin_delete_student(pg_temp.id('student'));
reset role;
select is((select count(*)::int from auth.users where email = 'new-s@students.demo.test') + (select count(*)::int from public.cases where id = pg_temp.id('case')), 0,
  'the account and the case are gone, so the email can be used again');

select * from finish();
rollback;
