-- Requests from the website, and which advisor looks after each program: who can send, see, accept and move them.
-- Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

create temp table who (key text primary key, id uuid);
insert into who select k, ('77777777-7777-4777-8777-0000000000' || lpad(n::text, 2, '0'))::uuid
from unnest(array['advisor','advisor2','student','assessor','manager','director','admin']) with ordinality as t (k, n);
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'req-' || key || '@example.test', jsonb_build_object('full_name', 'Req ' || key) from who;
insert into public.role_assignments (user_id, role)
select id, (case key when 'advisor2' then 'advisor' else key end)::public.app_role from who;
insert into public.programs (id, code, name) values
  ('77777777-7777-4777-8777-0000000000a1', 'REQA', 'Request program A'),
  ('77777777-7777-4777-8777-0000000000a2', 'REQB', 'Request program B');
insert into public.program_advisors (program_id, advisor_id) values ('77777777-7777-4777-8777-0000000000a1', '77777777-7777-4777-8777-000000000001');
grant select on who to authenticated, anon;

create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from who where key = k), 'role', 'authenticated')::text, true); $$;
create function pg_temp.send(email text, program text default 'REQA', number text default 'T00123456') returns void language sql as $$
  select public.submit_plar_request('Riley Request', email, number, program, 'competency', '{}', 6, 0, 'Evenings are best') $$;
-- Requests about the test programs that the person can read.
create function pg_temp.sees(k text) returns int language plpgsql as $$
declare n int; begin
  perform pg_temp.be(k);
  select count(*) into n from public.plar_requests where program_id in ('77777777-7777-4777-8777-0000000000a1', '77777777-7777-4777-8777-0000000000a2');
  return n;
end $$;

-- Anyone, signed in or not, can send a request; nobody can write to the table directly.
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select ok((select count(*) from public.programs where code = 'REQA') = 1, 'the form lists programs before sign-in');
select lives_ok($$ select pg_temp.send('riley@example.test') $$, 'someone not signed in sends a request');
select throws_ok($$ select pg_temp.send('riley@example.test') $$, '23505', null, 'one open request per email');
select throws_ok($$ select pg_temp.send('RILEY@example.test ') $$, '23505', null, 'whatever the capitals or spaces');
select throws_ok($$ select pg_temp.send('not-an-email') $$, '22023', null, 'the email must look real');
select throws_ok($$ select pg_temp.send('other@example.test', 'REQA', '123') $$, '22023', null, 'the student number is T and 8 digits');
select throws_ok($$ select pg_temp.send('other@example.test', 'NOPE') $$, '22023', null, 'the program must exist');
select lives_ok($$ select pg_temp.send('second@example.test', 'REQB', 't00-765432') $$, 'a request for a program with no advisor');
select throws_ok($$ select count(*) from public.plar_requests $$, '42501', null, 'someone not signed in reads nothing');
select throws_ok($$ insert into public.plar_requests (full_name, email, student_number, program_id, pathway) values ('X', 'x@example.test', 'T00000001', '77777777-7777-4777-8777-0000000000a1', 'competency') $$, '42501', null, 'nor writes directly');
reset role;

select is((select advisor_id from public.plar_requests where email = 'riley@example.test'), '77777777-7777-4777-8777-000000000001'::uuid, 'the request goes to the program''s advisor');
select is((select student_number from public.plar_requests where email = 'second@example.test'), 'T00765432', 'the student number is tidied');
select is((select advisor_id from public.plar_requests where email = 'second@example.test'), null, 'no advisor for that program yet');

set local role authenticated;
select is(pg_temp.sees('advisor'), 2, 'the program''s advisor sees theirs and the unassigned one');
select is(pg_temp.sees('advisor2'), 1, 'another advisor sees only the unassigned one');
select is(pg_temp.sees('student') + pg_temp.sees('assessor'), 0, 'students and assessors see none');
select is(pg_temp.sees('manager') + pg_temp.sees('director') + pg_temp.sees('admin'), 6, 'the office and admins see all');
select is((select count(*)::int from public.program_advisors where program_id = '77777777-7777-4777-8777-0000000000a1'), 1, 'everyone signed in sees who advises a program');

-- Accepting and declining.
create temp table req as select id, email from public.plar_requests where email in ('riley@example.test', 'second@example.test');
grant select on req to authenticated;
create function pg_temp.accept(email text) returns uuid language sql as $$
  select public.advisor_accept_request((select id from req where req.email = accept.email), accept.email, 'Riley Request', null, 'Temp-pass-1234', 'REQA', 'competency', '{}', 6, 0) $$;
select pg_temp.be('advisor2');
select throws_ok($$ select pg_temp.accept('riley@example.test') $$, '42501', null, 'another advisor can''t accept it');
select pg_temp.be('student');
select throws_ok($$ select public.advisor_decline_request((select id from req where email = 'riley@example.test'), 'No') $$, '42501', null, 'nor can a student decline it');
select pg_temp.be('advisor');
select lives_ok($$ select pg_temp.accept('riley@example.test') $$, 'the advisor accepts: account and case');
reset role;
select is((select c.advisor_id from public.plar_requests r join public.cases c on c.id = r.case_id where r.email = 'riley@example.test'), '77777777-7777-4777-8777-000000000001'::uuid, 'the case is the advisor''s');
select is((select c.t_id from public.plar_requests r join public.cases c on c.id = r.case_id where r.email = 'riley@example.test'), 'T00123456', 'with the student number');
select is((select status from public.plar_requests where email = 'riley@example.test'), 'accepted', 'the request is marked accepted');
set local role authenticated;
select pg_temp.be('advisor');
select throws_ok($$ select pg_temp.accept('riley@example.test') $$, '55000', null, 'it can''t be accepted twice');
select throws_ok($$ select public.advisor_decline_request((select id from req where email = 'second@example.test'), ' ') $$, '22023', null, 'declining needs a reason');

-- Admins move programs between advisors; waiting requests move too.
select throws_ok($$ select public.admin_set_program_advisor('77777777-7777-4777-8777-0000000000a2', (select id from who where key = 'advisor2')) $$, '42501', null, 'only an admin moves programs');
select pg_temp.be('admin');
select throws_ok($$ select public.admin_set_program_advisor('77777777-7777-4777-8777-0000000000a2', (select id from who where key = 'student')) $$, '22023', null, 'only to an advisor');
select lives_ok($$ select public.admin_set_program_advisor('77777777-7777-4777-8777-0000000000a2', (select id from who where key = 'advisor2')) $$, 'the admin gives the program to an advisor');
reset role;
select is((select advisor_id from public.plar_requests where email = 'second@example.test'), '77777777-7777-4777-8777-000000000002'::uuid, 'and its waiting request goes with it');

select * from finish();
rollback;
