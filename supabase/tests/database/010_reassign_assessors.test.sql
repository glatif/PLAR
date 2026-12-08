-- Changing a case's assessors while the portfolio is being rated. Run with `server/plar-api.sh test`. Everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create temp table who (key text primary key, id uuid);
insert into who select k, ('66666666-6666-4666-8666-0000000000' || lpad(n::text, 2, '0'))::uuid
from unnest(array['student','advisor','chair','writer','third','manager']) with ordinality as t (k, n);
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'reassign-' || key || '@example.test', jsonb_build_object('full_name', 'Reassign ' || key) from who;
insert into public.role_assignments (user_id, role)
select id, (case when key in ('chair', 'writer', 'third') then 'assessor' else key end)::public.app_role from who;
update public.workflow_settings set holders = '{"approve":["manager"],"assign":["manager"],"review":["manager"],"decide":["director"],"release":["director","manager"]}';
insert into public.programs (id, code, name) values ('66666666-6666-4666-8666-0000000000a1', 'RAS', 'Reassign program');
insert into public.cases (id, reference, student_id, advisor_id, program_id, credit_level, pathway, stage, approved_at)
select '66666666-6666-4666-8666-0000000000c1', 'PLAR-TEST-902', (select id from who where key = 'student'), (select id from who where key = 'advisor'),
  '66666666-6666-4666-8666-0000000000a1', 'lower', 'competency', 'assessment', now();
insert into public.case_assessors (case_id, assessor_id, role)
select '66666666-6666-4666-8666-0000000000c1', id, key::public.assessor_role from who where key in ('chair', 'writer');
-- The chair has rated and submitted; the writer has started.
insert into public.rating_sheets (case_id, assessor_id, submitted_at)
select '66666666-6666-4666-8666-0000000000c1', id, case when key = 'chair' then now() end from who where key in ('chair', 'writer');
insert into public.ratings (case_id, assessor_id, criterion_id, value_lower)
select '66666666-6666-4666-8666-0000000000c1', w.id, (select id from public.criteria where kind = 'competency' order by position limit 1), 'S'
from who w where key in ('chair', 'writer');
insert into public.tasks (case_id, assignee_id, kind, title, status)
select '66666666-6666-4666-8666-0000000000c1', id, 'rate', 'Rate', 'ready' from who where key = 'writer';
grant select on who to authenticated;

create function pg_temp.be(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from who where key = k), 'role', 'authenticated')::text, true); $$;
create function pg_temp.id(k text) returns uuid language sql as $$ select id from who where key = k $$;
create function pg_temp.reassign(chair text, writer text, note text default 'Writer is away') returns void language sql as $$
  select public.office_reassign('66666666-6666-4666-8666-0000000000c1', pg_temp.id(chair), pg_temp.id(writer), note) $$;
set local role authenticated;

select pg_temp.be('advisor');
select throws_ok($$ select pg_temp.reassign('chair', 'third') $$, '42501', null, 'only someone who holds the assignment step');
select pg_temp.be('manager');
select throws_ok($$ select pg_temp.reassign('chair', 'third', ' ') $$, '22023', null, 'a reason is required');
select throws_ok($$ select pg_temp.reassign('chair', 'chair') $$, '22023', null, 'two different assessors');
select throws_ok($$ select pg_temp.reassign('chair', 'advisor') $$, '22023', null, 'both must be assessors');
select throws_ok($$ select pg_temp.reassign('chair', 'writer') $$, '22023', null, 'nothing to change');
select lives_ok($$ select pg_temp.reassign('chair', 'third') $$, 'the manager replaces the writer');
reset role;

select is((select array_agg(assessor_id order by role) from public.case_assessors where case_id = '66666666-6666-4666-8666-0000000000c1'), array[pg_temp.id('chair'), pg_temp.id('third')], 'the new pair is on the case');
select is((select count(*)::int from public.ratings where assessor_id = pg_temp.id('writer')), 0, 'the old writer''s ratings are gone');
select is((select count(*)::int from public.rating_sheets where assessor_id = pg_temp.id('writer')), 0, 'and their sheet');
select is((select count(*)::int from public.tasks where assignee_id = pg_temp.id('writer') and status <> 'done'), 0, 'and their open task');
select is((select count(*)::int from public.ratings where assessor_id = pg_temp.id('chair')), 1, 'the chair keeps their ratings');
select ok((select submitted_at is not null from public.rating_sheets where assessor_id = pg_temp.id('chair')), 'and their submission');
select is((select count(*)::int from public.tasks where assignee_id = pg_temp.id('third') and kind = 'rate'), 1, 'the new writer has a task to rate');
select is((select decision from public.case_decisions where case_id = '66666666-6666-4666-8666-0000000000c1' and kind = 'assignment'), 'reassigned', 'the change is on record');

select * from finish();
rollback;
