-- The portfolio's five parts: PDF only (the resume may be Word), and how many files each part takes.
-- Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', '99999999-9999-4999-8999-000000000001', 'authenticated', 'authenticated', 'sections-student@example.test', '{"full_name": "Sections Student"}');
insert into public.role_assignments (user_id, role) values ('99999999-9999-4999-8999-000000000001', 'student');
insert into public.programs (id, code, name) values ('99999999-9999-4999-8999-0000000000a1', 'SEC', 'Sections program');
insert into public.cases (id, reference, student_id, program_id, credit_level, pathway, stage, sections_total)
values ('99999999-9999-4999-8999-0000000000c1', 'PLAR-TEST-901', '99999999-9999-4999-8999-000000000001', '99999999-9999-4999-8999-0000000000a1', 'lower', 'competency', 'portfolio', 7);
-- Older parts written before the change stay, and are kept as they were.
insert into public.documents (case_id, kind, title, content) values ('99999999-9999-4999-8999-0000000000c1', 'contents', 'Table of contents', 'Old');

select is((select sections_total::int from public.cases where id = '99999999-9999-4999-8999-0000000000c1'), 5, 'every case has five parts, whatever the pathway');

create function pg_temp.add(k text, m text default 'application/pdf') returns void language sql as $$
  insert into public.documents (case_id, kind, title, file_name, mime, file_path) values ('99999999-9999-4999-8999-0000000000c1', k, k, k || '.pdf', m, 'x/' || k || '.pdf'); $$;
select set_config('request.jwt.claims', '{"sub": "99999999-9999-4999-8999-000000000001", "role": "authenticated"}', true);
set local role authenticated;

select throws_ok($$ select pg_temp.add('contents') $$, '22023', null, 'a table of contents can no longer be added');
select throws_ok($$ select pg_temp.add('evidence_list') $$, '22023', null, 'nor an evidence list');
select lives_ok($$ select pg_temp.add('cover_letter') $$, 'a PDF cover letter');
select throws_ok($$ select pg_temp.add('cover_letter') $$, '22023', null, 'only one cover letter');
select throws_ok($$ select pg_temp.add('demonstration', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') $$, '22023', null, 'Word is refused for everything but the resume');
select throws_ok($$ select pg_temp.add('evidence', 'image/png') $$, '22023', null, 'so are pictures');
select lives_ok($$ select pg_temp.add('resume', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') $$, 'a Word resume is fine');
select lives_ok($$ select pg_temp.add('demonstration') from generate_series(1, 10) $$, 'up to ten Demonstration of Learning files');
select throws_ok($$ select pg_temp.add('demonstration') $$, '22023', null, 'but not eleven');
select throws_ok($$ update public.documents set mime = 'text/plain' where kind = 'cover_letter' $$, '22023', null, 'a file can''t be switched to another type later');
select lives_ok($$ select pg_temp.add('evidence'); select pg_temp.add('reference') $$, 'evidence and a reference letter');
select is((select sections_done::int from public.cases where id = '99999999-9999-4999-8999-0000000000c1'), 5, 'all five parts are in');
select is((select count(*)::int from public.documents where kind = 'contents' and case_id = '99999999-9999-4999-8999-0000000000c1'), 1, 'the older part is still there to read');

select * from finish();
rollback;
