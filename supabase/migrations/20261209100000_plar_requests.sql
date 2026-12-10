-- Students ask for PLAR themselves (project lead, 2026-12-09). A public page (no sign-in) takes the student's
-- name, email, student number, program and the credit they want. The request goes straight to the advisor for
-- that program; the advisor reviews it, then creates the account and opens the case (and sends the sign-in
-- email). Admins decide which advisor looks after each program.

-- ---------------------------------------------------------------------------
-- Which advisor looks after each program (one each; none means any advisor can take its requests)
-- ---------------------------------------------------------------------------
create table public.program_advisors (
  program_id uuid primary key references public.programs (id) on delete cascade,
  advisor_id uuid not null references public.profiles (id) on delete cascade,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index program_advisors_advisor_id_idx on public.program_advisors (advisor_id);
create index program_advisors_updated_by_idx on public.program_advisors (updated_by);
alter table public.program_advisors enable row level security;
create policy "Program advisors: everyone signed in" on public.program_advisors for select to authenticated using (true);
revoke all on public.program_advisors from anon;
grant select on public.program_advisors to authenticated;

-- The request form lists programs and courses before anyone signs in. They come from TRU's public pages.
create policy "Programs: anyone, for the request form" on public.programs for select to anon using (true);
create policy "Courses: anyone, for the request form" on public.courses for select to anon using (true);
create policy "Program courses: anyone, for the request form" on public.program_courses for select to anon using (true);
grant select on public.programs, public.courses, public.program_courses to anon;

-- ---------------------------------------------------------------------------
-- Requests from the website
-- ---------------------------------------------------------------------------
create table public.plar_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  student_number text not null,
  program_id uuid not null references public.programs (id),
  pathway text not null check (pathway in ('competency', 'course')),
  courses text[] not null default '{}',
  requested_lower integer not null default 0,
  requested_upper integer not null default 0,
  note text not null default '',
  advisor_id uuid references public.profiles (id) on delete set null,
  status text not null default 'new' check (status in ('new', 'accepted', 'declined')),
  case_id uuid references public.cases (id) on delete set null,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decline_reason text,
  created_at timestamptz not null default now()
);
create index plar_requests_program_id_idx on public.plar_requests (program_id);
create index plar_requests_advisor_id_idx on public.plar_requests (advisor_id);
create index plar_requests_case_id_idx on public.plar_requests (case_id);
create index plar_requests_decided_by_idx on public.plar_requests (decided_by);
create index plar_requests_new_idx on public.plar_requests (lower(email)) where status = 'new';
alter table public.plar_requests enable row level security;
-- Advisors see the requests sent to them and those no advisor has yet; the office and admins see all of them.
-- Nobody writes to the table directly: everything goes through the functions below.
revoke all on public.plar_requests from anon, authenticated;
grant select on public.plar_requests to authenticated;
create policy "Requests: the advisor, the office and admins" on public.plar_requests for select to authenticated using (
  (private.has_role('advisor') and (advisor_id is null or advisor_id = (select auth.uid())))
  or private.has_role('manager') or private.has_role('director') or private.has_role('admin'));

-- The student number is kept on the case.
alter table public.cases add column student_number text;

-- ---------------------------------------------------------------------------
-- The student sends a request (no sign-in needed)
-- ---------------------------------------------------------------------------
create function public.submit_plar_request(p_full_name text, p_email text, p_student_number text, p_program text, p_pathway text,
                                           p_courses text[], p_lower integer, p_upper integer, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_number text := upper(regexp_replace(coalesce(p_student_number, ''), '[\s-]', '', 'g'));
  v_program uuid;
  v_courses text[] := coalesce(p_courses, '{}');
begin
  perform private.must(length(v_name) between 2 and 120, 'Enter your full name', '22023');
  perform private.must(length(v_email) <= 254 and v_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$', 'Enter a valid email address', '22023');
  perform private.must(v_number ~ '^T\d{8}$', 'Enter your TRU student number: a T followed by 8 digits, like T00123456', '22023');
  select id into v_program from public.programs where code = p_program;
  perform private.must(v_program is not null, 'Choose your program', '22023');
  perform private.must(p_pathway in ('competency', 'course'), 'Choose what the credit is for', '22023');
  if p_pathway = 'course' then
    perform private.must(cardinality(v_courses) between 1 and 12, 'Choose at least one course', '22023');
    perform private.check_courses(v_program, v_courses);
  else
    v_courses := '{}';
    perform private.must(coalesce(p_lower, 0) between 0 and 60 and coalesce(p_upper, 0) between 0 and 60 and coalesce(p_lower, 0) + coalesce(p_upper, 0) > 0,
      'Enter how many credits you''re asking for (up to 60 at each level)', '22023');
  end if;
  perform private.must(length(coalesce(p_note, '')) <= 2000, 'Keep the note under 2,000 characters', '22023');
  -- One open request per email, and a ceiling on how many arrive in an hour.
  perform private.must(not exists (select 1 from public.plar_requests where lower(email) = v_email and status = 'new'),
    'We already have a request from this email address. An advisor will be in touch.', '23505');
  perform private.must((select count(*) from public.plar_requests where created_at > now() - interval '1 hour') < 60,
    'We''re receiving a lot of requests right now. Please try again in an hour.', '54000');

  insert into public.plar_requests (full_name, email, student_number, program_id, pathway, courses, requested_lower, requested_upper, note, advisor_id)
  values (v_name, v_email, v_number, v_program, p_pathway, v_courses,
          case when p_pathway = 'course' then coalesce((select sum(credits) from public.courses where code = any (v_courses) and level = 'lower'), 0) else coalesce(p_lower, 0) end,
          case when p_pathway = 'course' then coalesce((select sum(credits) from public.courses where code = any (v_courses) and level = 'upper'), 0) else coalesce(p_upper, 0) end,
          trim(coalesce(p_note, '')), (select advisor_id from public.program_advisors where program_id = v_program));
end;
$$;
revoke all on function public.submit_plar_request(text, text, text, text, text, text[], integer, integer, text) from public;
grant execute on function public.submit_plar_request(text, text, text, text, text, text[], integer, integer, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- The advisor accepts (creates the account and opens the case) or declines
-- ---------------------------------------------------------------------------
create function private.my_request(p_request uuid)
returns public.plar_requests language plpgsql security definer set search_path = ''
as $$
declare r public.plar_requests;
begin
  perform private.must(private.has_role('advisor'), 'Only an advisor can do this');
  select * into r from public.plar_requests where id = p_request for update;
  perform private.must(r.id is not null, 'That request wasn''t found', '22023');
  perform private.must(r.status = 'new', 'That request has already been dealt with', '55000');
  perform private.must(r.advisor_id is null or r.advisor_id = (select auth.uid()), 'That request is with another advisor');
  return r;
end;
$$;
revoke all on function private.my_request(uuid) from public;

-- The advisor may correct the details before accepting; the student's request stays as it was sent.
create function public.advisor_accept_request(p_request uuid, p_email text, p_full_name text, p_student_number text, p_password text,
                                              p_program text, p_pathway text, p_courses text[], p_lower integer, p_upper integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  r public.plar_requests := private.my_request(p_request);
  v_id uuid;
  v_case uuid;
  v_number text := upper(regexp_replace(coalesce(p_student_number, r.student_number), '[\s-]', '', 'g'));
begin
  perform private.must(v_number ~ '^T\d{8}$', 'The student number is a T followed by 8 digits', '22023');
  v_id := private.create_student_account(p_email, p_full_name, p_password);
  perform private.log_admin_event(v_id, 'person_added', jsonb_build_object('roles', jsonb_build_array('student'), 'by', 'advisor', 'from', 'request'));
  v_case := private.open_case(v_id, (select auth.uid()), p_program, p_pathway, p_courses, p_lower, p_upper);
  update public.cases set student_number = v_number where id = v_case;
  update public.plar_requests set status = 'accepted', case_id = v_case, advisor_id = (select auth.uid()), decided_by = (select auth.uid()), decided_at = now()
  where id = r.id;
  perform private.event(v_case, 'intake', 'Request sent from the website',
    to_char(r.created_at at time zone 'America/Vancouver', 'FMMonth FMDD, FMHH12:MI am') || case when r.note <> '' then ' · ' || left(r.note, 300) else '' end, 'staff');
  return v_case;
end;
$$;
revoke all on function public.advisor_accept_request(uuid, text, text, text, text, text, text, text[], integer, integer) from public, anon;
grant execute on function public.advisor_accept_request(uuid, text, text, text, text, text, text, text[], integer, integer) to authenticated;

create function public.advisor_decline_request(p_request uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare r public.plar_requests := private.my_request(p_request);
begin
  perform private.must(length(trim(coalesce(p_reason, ''))) > 0, 'Say why, so the office has it on record', '22023');
  update public.plar_requests set status = 'declined', decline_reason = trim(p_reason), advisor_id = coalesce(advisor_id, (select auth.uid())),
    decided_by = (select auth.uid()), decided_at = now() where id = r.id;
end;
$$;
revoke all on function public.advisor_decline_request(uuid, text) from public, anon;
grant execute on function public.advisor_decline_request(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admins: who looks after each program, and tidying up requests
-- ---------------------------------------------------------------------------
-- Requests still waiting move with the program; cases already open stay with their advisor.
create function public.admin_set_program_advisor(p_program uuid, p_advisor uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.has_role('admin'), 'Only an admin can do this');
  perform private.must(exists (select 1 from public.programs where id = p_program), 'That program wasn''t found', '22023');
  if p_advisor is null then
    delete from public.program_advisors where program_id = p_program;
  else
    perform private.must(exists (select 1 from public.role_assignments where user_id = p_advisor and role = 'advisor'), 'Choose someone with the advisor role', '22023');
    insert into public.program_advisors (program_id, advisor_id, updated_by) values (p_program, p_advisor, (select auth.uid()))
    on conflict (program_id) do update set advisor_id = excluded.advisor_id, updated_by = excluded.updated_by, updated_at = now();
  end if;
  update public.plar_requests set advisor_id = p_advisor where program_id = p_program and status = 'new';
end;
$$;
revoke all on function public.admin_set_program_advisor(uuid, uuid) from public, anon;
grant execute on function public.admin_set_program_advisor(uuid, uuid) to authenticated;

create function public.admin_delete_request(p_request uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.has_role('admin'), 'Only an admin can do this');
  delete from public.plar_requests where id = p_request;
end;
$$;
revoke all on function public.admin_delete_request(uuid) from public, anon;
grant execute on function public.admin_delete_request(uuid) to authenticated;
