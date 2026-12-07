-- Intake and accounts (project lead, 2026-12-07, from manual testing):
-- 1. Each program lists its courses, so the course list follows the program chosen (catalog from TRU's public
--    pages: supabase/seed/catalog.json, to be reviewed by the PLAR office).
-- 2. The advisor uploads the student's Degree Works audit at the credit-room check; its text is kept on the case
--    so the AI credit-room check can read it (masked, like everything else it reads).
-- 3. Who has chosen their own password: the advisor (for their students) and admins can see it.
-- 4. The advisor can correct a case's details (name, email, program, courses) before approval. Every change is
--    logged on the case and in the admin activity list, with the reason.
-- 5. Admins can delete a test student completely (every case, every file, and the account, so the email can be
--    used again). Only test accounts (an email ending in demo.test) and never the case-study student.

-- ---------------------------------------------------------------------------
-- 1. Programs list their courses
-- ---------------------------------------------------------------------------
alter table public.programs add column source_url text;

create table public.program_courses (
  program_id uuid not null references public.programs (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  primary key (program_id, course_id)
);
comment on table public.program_courses is 'The courses a program offers for course-based PLAR, from the public program pages.';
create index program_courses_course_id_idx on public.program_courses (course_id);
alter table public.program_courses enable row level security;
revoke all on public.program_courses from anon, authenticated;
grant select on public.program_courses to authenticated;
create policy "Program courses: everyone signed in" on public.program_courses for select to authenticated using (true);

-- Opening a case: a named course has to be one the program offers (when the program lists any).
create or replace function private.open_case(p_student uuid, p_advisor uuid, p_program text, p_pathway text, p_courses text[], p_lower integer, p_upper integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_case uuid; v_program uuid;
begin
  select id into v_program from public.programs where code = p_program;
  perform private.must(v_program is not null, 'Choose a program', '22023');
  perform private.must(p_pathway in ('competency', 'course'), 'Choose a pathway', '22023');
  perform private.must(not exists (select 1 from public.cases where student_id = p_student and stage <> 'closed'), 'This student already has an open case', '23505');
  if p_pathway = 'course' then
    perform private.check_courses(v_program, p_courses);
  end if;
  insert into public.cases (reference, student_id, advisor_id, program_id, credit_level, pathway, stage, sections_total, requested_lower, requested_upper)
  values (private.next_reference(), p_student, p_advisor, v_program,
          (case when coalesce(p_upper, 0) > 0 then 'upper' else 'lower' end)::public.credit_level, p_pathway, 'intake',
          case p_pathway when 'course' then 5 else 7 end, coalesce(p_lower, 0), coalesce(p_upper, 0))
  returning id into v_case;
  if p_pathway = 'course' then
    insert into public.case_courses (case_id, course_id) select v_case, id from public.courses where code = any (p_courses);
    perform private.count_requested(v_case);
  end if;
  perform private.event(v_case, 'intake', 'PLAR request opened');
  perform private.give_task(v_case, p_advisor, 'credit_room', private.student_name(v_case) || ' · Check credit room', 'Compare the Program Plan or Degree Works with the request', 'ready', 5);
  return v_case;
end;
$$;

create function private.check_courses(p_program uuid, p_courses text[])
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.must(coalesce(array_length(p_courses, 1), 0) > 0, 'Choose at least one course', '22023');
  perform private.must((select count(*) from public.courses where code = any (p_courses)) = (select count(distinct x) from unnest(p_courses) x),
    'One of those courses isn''t in the list', '22023');
  perform private.must(not exists (select 1 from public.program_courses where program_id = p_program)
    or not exists (select 1 from public.courses k where k.code = any (p_courses)
                   and not exists (select 1 from public.program_courses pc where pc.program_id = p_program and pc.course_id = k.id)),
    'Choose courses from this program''s list', '22023');
end;
$$;
revoke all on function private.check_courses(uuid, text[]) from public;

-- Requested credits, from the courses on the case.
create function private.count_requested(p_case uuid)
returns void language sql security definer set search_path = ''
as $$
  update public.cases c set
    requested_lower = coalesce((select sum(k.credits) from public.case_courses x join public.courses k on k.id = x.course_id where x.case_id = p_case and k.level = 'lower'), 0),
    requested_upper = coalesce((select sum(k.credits) from public.case_courses x join public.courses k on k.id = x.course_id where x.case_id = p_case and k.level = 'upper'), 0)
  where c.id = p_case;
  update public.cases set credit_level = (case when requested_upper > 0 then 'upper' else 'lower' end)::public.credit_level where id = p_case;
$$;
revoke all on function private.count_requested(uuid) from public;

-- ---------------------------------------------------------------------------
-- 2. Degree Works
-- ---------------------------------------------------------------------------
alter table public.cases
  add column degree_works_path text,
  add column degree_works_name text,
  add column degree_works_text text,
  add column degree_works_at timestamptz,
  add column degree_works_by uuid references public.profiles (id) on delete set null;
comment on column public.cases.degree_works_text is 'The text of the Degree Works audit the advisor uploaded, read from the file. The AI credit-room check reads it, masked.';
create index cases_degree_works_by_idx on public.cases (degree_works_by);

-- The advisor's file goes to portfolio/<case>/degree-works/<file>.
create policy "Portfolio files: the advisor adds Degree Works" on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio' and split_part(name, '/', 2) = 'degree-works' and private.advises_case(private.path_case(name)));
create policy "Portfolio files: the advisor removes Degree Works" on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio' and split_part(name, '/', 2) = 'degree-works' and private.advises_case(private.path_case(name)));

-- Returns the file it replaces, so the app can remove it.
create function public.advisor_set_degree_works(p_case uuid, p_path text, p_name text, p_text text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_old text;
begin
  perform private.must_advise(p_case);
  perform private.must(coalesce(p_path, '') like p_case::text || '/degree-works/%', 'That file isn''t in this case''s folder', '22023');
  perform private.must(private.case_stage_of(p_case) <> 'closed', 'This case is closed', '55000');
  select degree_works_path into v_old from public.cases where id = p_case;
  update public.cases set degree_works_path = p_path, degree_works_name = left(coalesce(nullif(btrim(p_name), ''), 'Degree Works'), 160),
    degree_works_text = left(coalesce(p_text, ''), 200000), degree_works_at = now(), degree_works_by = (select auth.uid())
  where id = p_case;
  perform private.event(p_case, 'intake', case when v_old is null then 'Degree Works audit added' else 'Degree Works audit replaced' end, left(p_name, 160), 'staff');
  return v_old;
end;
$$;

-- Snapshots, erasing and deleting include the Degree Works file.
create or replace function private.case_file_paths(p_case uuid)
returns text[] language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct f order by f), '{}') from (
    select file_path f from public.documents where case_id = p_case and file_path is not null
    union select file_path from public.document_versions where case_id = p_case and file_path is not null
    union select degree_works_path from public.cases where id = p_case and degree_works_path is not null) x;
$$;

-- ---------------------------------------------------------------------------
-- 3. Who has chosen their own password
-- ---------------------------------------------------------------------------
create or replace function public.complete_password_change()
returns void
language sql
security definer
set search_path = ''
as $$
  update auth.users
  set raw_app_meta_data = (raw_app_meta_data - 'must_change_password') || jsonb_build_object('password_set_at', now()), updated_at = now()
  where id = (select auth.uid());
$$;

-- Admins see everyone; staff see the students on cases they can see. Nothing but these four facts.
create function public.account_status(p_ids uuid[])
returns table (id uuid, must_change_password boolean, password_set_at timestamptz, last_sign_in_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select u.id, coalesce((u.raw_app_meta_data ->> 'must_change_password')::boolean, false),
    (u.raw_app_meta_data ->> 'password_set_at')::timestamptz, u.last_sign_in_at
  from auth.users u
  where u.id = any (p_ids)
    and (private.has_role('admin')
      or exists (select 1 from public.cases c where c.student_id = u.id and (c.advisor_id = (select auth.uid()) or private.sees_all_cases())));
$$;

-- ---------------------------------------------------------------------------
-- 4. The advisor corrects a case's details
-- ---------------------------------------------------------------------------
create function public.advisor_update_case(p_case uuid, p_full_name text, p_email text, p_program text, p_pathway text, p_courses text[], p_lower integer, p_upper integer, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  c public.cases;
  v_name text := btrim(coalesce(p_full_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_program uuid;
  v_old record;
  v_old_courses text; v_new_courses text;
  v_changes text[] := '{}';
  v_total smallint;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'intake', 'readiness', 'onboarding', 'portfolio', 'feedback');
  perform private.must(v_reason <> '', 'Say why the details are changing', '22023');
  perform private.must(v_name <> '', 'Enter the student''s name', '22023');
  perform private.must(v_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$', 'Enter a valid email address', '22023');
  select id into v_program from public.programs where code = p_program;
  perform private.must(v_program is not null, 'Choose a program', '22023');
  perform private.must(p_pathway in ('competency', 'course'), 'Choose a pathway', '22023');
  if p_pathway = 'course' then perform private.check_courses(v_program, p_courses); end if;

  select p.full_name, p.email, g.name program, coalesce((u.raw_app_meta_data ->> 'must_change_password')::boolean, false) as is_temp
  into v_old
  from public.profiles p join auth.users u on u.id = p.id, public.programs g
  where p.id = c.student_id and g.id = c.program_id;
  v_old_courses := (select string_agg(k.code, ', ' order by k.code) from public.case_courses x join public.courses k on k.id = x.course_id where x.case_id = p_case);
  v_new_courses := case when p_pathway = 'course' then (select string_agg(code, ', ' order by code) from public.courses where code = any (p_courses)) end;

  if v_name <> v_old.full_name then
    update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_name), updated_at = now() where id = c.student_id;
    update public.profiles set full_name = v_name where id = c.student_id;
    v_changes := v_changes || format('Name: %s → %s', v_old.full_name, v_name);
  end if;
  if v_email <> v_old.email then
    perform private.must(v_old.is_temp, 'The student has chosen their own password, so only an admin can change their email (Admin → People)', '55000');
    perform private.must(not exists (select 1 from auth.users where lower(email) = v_email and id <> c.student_id), 'Someone else already has that email address', '23505');
    update auth.users set email = v_email, updated_at = now() where id = c.student_id;
    update auth.identities set identity_data = identity_data || jsonb_build_object('email', v_email), updated_at = now() where user_id = c.student_id and provider = 'email';
    update public.profiles set email = v_email where id = c.student_id;
    v_changes := v_changes || format('Email: %s → %s', v_old.email, v_email);
  end if;
  if v_program <> c.program_id then
    v_changes := v_changes || format('Program: %s → %s', v_old.program, (select name from public.programs where id = v_program));
  end if;
  if p_pathway <> c.pathway then
    v_changes := v_changes || format('Credit for: %s → %s', case c.pathway when 'course' then 'named courses' else 'elective credit' end, case p_pathway when 'course' then 'named courses' else 'elective credit' end);
  end if;
  if p_pathway = 'course' and coalesce(v_old_courses, '') <> v_new_courses then
    v_changes := v_changes || format('Courses: %s → %s', coalesce(v_old_courses, 'none'), v_new_courses);
  end if;
  if p_pathway = 'competency' and (c.pathway <> 'competency' or coalesce(p_lower, 0) <> c.requested_lower or coalesce(p_upper, 0) <> c.requested_upper) then
    v_changes := v_changes || format('Credits asked for: %s lower and %s upper', coalesce(p_lower, 0), coalesce(p_upper, 0));
  end if;
  perform private.must(cardinality(v_changes) > 0, 'Nothing has changed', '22023');

  v_total := case p_pathway when 'course' then 5 else 7 end;
  update public.cases set program_id = v_program, pathway = p_pathway, sections_total = v_total, sections_done = least(sections_done, v_total),
    requested_lower = case when p_pathway = 'competency' then greatest(coalesce(p_lower, 0), 0) else requested_lower end,
    requested_upper = case when p_pathway = 'competency' then greatest(coalesce(p_upper, 0), 0) else requested_upper end
  where id = p_case;
  delete from public.case_courses where case_id = p_case;
  if p_pathway = 'course' then
    insert into public.case_courses (case_id, course_id) select p_case, id from public.courses where code = any (p_courses);
    perform private.count_requested(p_case);
  else
    update public.cases set credit_level = (case when requested_upper > 0 then 'upper' else 'lower' end)::public.credit_level where id = p_case;
  end if;
  if c.stage <> 'intake' and (v_program <> c.program_id or p_pathway <> c.pathway or coalesce(v_old_courses, '') <> coalesce(v_new_courses, '')
      or (p_pathway = 'competency' and (coalesce(p_lower, 0) <> c.requested_lower or coalesce(p_upper, 0) <> c.requested_upper))) then
    v_changes := v_changes || 'The credit room was checked for the earlier request: check it still fits'::text;
  end if;

  perform private.event(p_case, 'intake', 'Case details changed', array_to_string(v_changes, '. ') || '. Why: ' || v_reason, 'everyone');
  perform private.log_admin_event(c.student_id, 'case_details_changed', jsonb_build_object('reference', c.reference, 'changes', to_jsonb(v_changes), 'reason', v_reason));
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Deleting a test student completely
-- ---------------------------------------------------------------------------
create function private.require_test_student(p_user uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
declare v_email text;
begin
  perform private.require_admin();
  select email into v_email from public.profiles where id = p_user;
  perform private.must(v_email is not null, 'That person isn''t there any more', 'P0002');
  perform private.must(v_email like '%demo.test', 'Only test accounts (an email ending in demo.test) can be deleted completely. Deactivate a real student instead.', '42501');
  perform private.must(v_email <> 'student@demo.test', 'Alex Morgan is the case study and stays. Use Start again from the beginning instead.', '42501');
  perform private.must(not exists (select 1 from public.role_assignments where user_id = p_user and role <> 'student'), 'Only student accounts can be deleted here', '42501');
end;
$$;
revoke all on function private.require_test_student(uuid) from public;

-- Test students added in the app (by an advisor or an admin), newest first.
create function public.admin_test_students()
returns table (id uuid, name text, email text, created_at timestamptz, must_change_password boolean, password_set_at timestamptz, last_sign_in_at timestamptz,
  case_id uuid, reference text, stage public.case_stage)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select p.id, p.full_name, p.email, p.created_at, coalesce((u.raw_app_meta_data ->> 'must_change_password')::boolean, false),
    (u.raw_app_meta_data ->> 'password_set_at')::timestamptz, u.last_sign_in_at, c.id, c.reference, c.stage
  from public.profiles p join auth.users u on u.id = p.id
  left join lateral (select x.id, x.reference, x.stage from public.cases x where x.student_id = p.id order by x.created_at desc limit 1) c on true
  where p.email like '%demo.test' and p.email <> 'student@demo.test'
    and exists (select 1 from public.admin_events e where e.target_id = p.id and e.action = 'person_added')
    and not exists (select 1 from public.role_assignments r where r.user_id = p.id and r.role <> 'student')
  order by p.created_at desc;
end;
$$;

-- The student's cases, so the app can remove their files first.
create function public.admin_student_cases(p_user uuid)
returns uuid[] language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_test_student(p_user);
  return coalesce((select array_agg(id) from public.cases where student_id = p_user), '{}');
end;
$$;

create function public.admin_delete_student(p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_test_student(p_user);
  perform private.log_admin_event(p_user, 'student_deleted', jsonb_build_object('cases',
    coalesce((select jsonb_agg(jsonb_build_object('reference', reference, 'stage', stage)) from public.cases where student_id = p_user), '[]'::jsonb)));
  delete from public.cases where student_id = p_user;
  delete from auth.users where id = p_user;
end;
$$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('advisor_set_degree_works', 'account_status', 'advisor_update_case', 'admin_test_students', 'admin_student_cases', 'admin_delete_student')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end;
$$;
