-- The student's AI interview (design: Resources/docs/21-question-board-and-ai-interview.md §5). Synthetic data only
-- until the department answers about AI-led interviews and recording.
--
-- The advisor sets it up: a window of days and a length. The student starts it from their portal. AI checks their
-- photo ID against their face (no person approves it): the web server records the result with its own token
-- (claim plar_server = 'interview'), so a student can never record a pass themselves. Only the fields the check needs
-- are kept: ID type, name, date of birth, the ID number's last four characters, the match confidence and the
-- reasons. The photos are never stored. Then the AI interviewer asks the locked questions; the recording is
-- uploaded in parts while the call runs, so a dropped connection keeps what was recorded.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
alter table public.interviews
  add column window_closes_at timestamptz,
  add column attempts_allowed smallint not null default 1 check (attempts_allowed between 1 and 5);
comment on column public.interviews.window_closes_at is 'AI interviews: the student can take it from scheduled_at until this.';

create table public.interview_attempts (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  interview_id uuid not null references public.interviews (id) on delete cascade,
  status text not null default 'checking' check (status in ('checking', 'id_failed', 'ready', 'in_progress', 'completed', 'interrupted')),
  minutes smallint not null,
  id_tries smallint not null default 0,
  id_check jsonb,
  id_history jsonb not null default '[]'::jsonb,
  explanation text check (explanation is null or char_length(explanation) <= 2000),
  explained_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  voice text,
  live_model text,
  transcript jsonb not null default '[]'::jsonb,
  talked_seconds integer,
  usage jsonb,
  progress jsonb not null default '[]'::jsonb,
  activity jsonb not null default '[]'::jsonb,
  video_type text,
  video_parts smallint not null default 0,
  video_bytes bigint,
  created_at timestamptz not null default now()
);
comment on table public.interview_attempts is 'A student''s go at their AI interview: the ID check result (minimal fields), then the call. Written only through functions.';
comment on column public.interview_attempts.id_check is 'The latest ID check: passed, score (0-100 same person), physical, name_match, document_type, full_name, date_of_birth, id_last4, reasons, model, at. Nothing else from the card.';
create index interview_attempts_case_id_idx on public.interview_attempts (case_id, created_at);
create index interview_attempts_interview_id_idx on public.interview_attempts (interview_id);

alter table public.interview_attempts enable row level security;
revoke all on public.interview_attempts from anon, authenticated;
grant select on public.interview_attempts to authenticated;
create policy "Interview attempts: the student, and staff on the case" on public.interview_attempts for select to authenticated
  using (private.is_case_student(case_id) or private.staff_on_case(case_id));

create or replace function private.case_tables()
returns text[] language sql immutable set search_path = ''
as $$
  select array['cases', 'case_assessors', 'case_courses', 'plan_courses', 'questionnaire_responses', 'documents', 'document_versions',
    'feedback_rounds', 'feedback_comments', 'checklist_items', 'messages', 'extensions', 'case_decisions', 'rating_sheets', 'ratings',
    'interview_questions', 'interviews', 'interview_notes', 'final_ratings', 'case_awards', 'reports', 'concerns', 'ai_runs', 'tasks', 'case_events',
    'prep_boards', 'prep_comments', 'interview_attempts'];
$$;

-- ---------------------------------------------------------------------------
-- 2. Recordings: <case>/<attempt>/part-0001.webm, in a private bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('interviews', 'interviews', false, 104857600)
on conflict (id) do update set public = false, file_size_limit = 104857600;

-- The student uploads the parts of their own call while it runs (and up to 15 minutes after it ends).
create function private.may_upload_interview(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.interview_attempts a join public.cases c on c.id = a.case_id
    where c.student_id = (select auth.uid())
      and a.case_id::text = (storage.foldername(p_name))[1] and a.id::text = (storage.foldername(p_name))[2]
      and storage.filename(p_name) ~ '^part-[0-9]{4}\.(webm|mp4)$'
      and (a.status = 'in_progress' or (a.status = 'completed' and a.ended_at > now() - interval '15 minutes'))
  );
$$;
-- Staff on the case watch it.
create function private.may_watch_interview(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case when (storage.foldername(p_name))[1] ~ '^[0-9a-f-]{36}$' then private.staff_on_case(((storage.foldername(p_name))[1])::uuid) else false end;
$$;
revoke all on function private.may_upload_interview(text), private.may_watch_interview(text) from public;
grant execute on function private.may_upload_interview(text), private.may_watch_interview(text) to authenticated;

create policy "Interview recordings: the student uploads their own call" on storage.objects for insert to authenticated
  with check (bucket_id = 'interviews' and private.may_upload_interview(name));
create policy "Interview recordings: staff on the case watch" on storage.objects for select to authenticated
  using (bucket_id = 'interviews' and private.may_watch_interview(name));

-- ---------------------------------------------------------------------------
-- 3. The advisor sets it up, reopens it, or books a person instead
-- ---------------------------------------------------------------------------
create function private.window_text(p_at timestamptz)
returns text language sql stable set search_path = ''
as $$ select to_char(p_at at time zone 'America/Vancouver', 'FMMonth FMDD'); $$;

-- An AI interview the student takes within p_days (null: the admin's "window" deadline), p_minutes long.
create function public.advisor_setup_ai_interview(p_case uuid, p_minutes integer, p_days integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; v_days integer := coalesce(p_days, private.days('window')); v_close timestamptz;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'interview');
  perform private.must(p_minutes in (30, 45, 60, 90), 'Choose 30, 45, 60 or 90 minutes', '22023');
  perform private.must(v_days between 1 and 30, 'Give the student between 1 and 30 days', '22023');
  perform private.must(not exists (select 1 from public.interview_attempts where case_id = p_case and status = 'completed'
    and interview_id in (select id from public.interviews where case_id = p_case and status = 'scheduled')), 'The student has already taken the interview', '55000');
  -- The window closes at the end of its last day, Pacific time.
  v_close := ((now() at time zone 'America/Vancouver')::date + v_days + 1)::timestamp at time zone 'America/Vancouver';
  update public.interviews set status = 'cancelled' where case_id = p_case and status = 'scheduled';
  update public.interview_attempts set status = 'interrupted' where case_id = p_case and status in ('checking', 'ready', 'in_progress');
  insert into public.interviews (case_id, scheduled_at, duration_minutes, mode, booked_by, window_closes_at)
    values (p_case, now(), p_minutes, 'ai', (select auth.uid()), v_close);
  perform private.finish_tasks(p_case, 'book', 'attend', 'identity', 'interview', 'reschedule');
  perform private.decision(p_case, 'interview', 'ai_interview', p_minutes || ' minutes, until ' || private.window_text(v_close - interval '1 minute'));
  perform private.event(p_case, 'interview', 'Your interview is ready to take', 'Take it by ' || private.window_text(v_close - interval '1 minute'));
  perform private.give_task(p_case, c.student_id, 'attend', 'Take your interview by ' || private.window_text(v_close - interval '1 minute'),
    p_minutes || ' minutes, with the AI interviewer. Have your physical photo ID with you.', 'ready', v_days);
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
    select p_case, assessor_id, 'interview', private.student_name(p_case) || ' · AI interview: watch it once it''s taken', 'Open until ' || private.window_text(v_close - interval '1 minute'), 'waiting', (v_close + interval '2 days')::date
    from public.case_assessors where case_id = p_case;
end;
$$;

-- Gives the student another window (after a failed ID check, a dropped call, or a missed window).
create function public.advisor_reopen_ai_interview(p_case uuid, p_days integer, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; i public.interviews; v_days integer := coalesce(p_days, private.days('window')); v_close timestamptz; v_started integer;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'interview');
  select * into i from public.interviews where case_id = p_case and status = 'scheduled' and mode = 'ai' limit 1;
  perform private.must(i.id is not null, 'Set up an AI interview first', '55000');
  perform private.must(v_days between 1 and 30, 'Give the student between 1 and 30 days', '22023');
  perform private.must(not exists (select 1 from public.interview_attempts where interview_id = i.id and status = 'completed'), 'The student has already taken the interview', '55000');
  v_close := ((now() at time zone 'America/Vancouver')::date + v_days + 1)::timestamp at time zone 'America/Vancouver';
  update public.interview_attempts set status = 'interrupted' where interview_id = i.id and status in ('checking', 'ready', 'in_progress');
  select count(*) into v_started from public.interview_attempts where interview_id = i.id and started_at is not null;
  update public.interviews set window_closes_at = v_close, attempts_allowed = least(5, greatest(attempts_allowed, v_started + 1)),
    identity_status = 'pending', identity_method = null, identity_at = null where id = i.id;
  perform private.finish_tasks(p_case, 'reschedule', 'attend');
  perform private.decision(p_case, 'interview', 'reopened', nullif(btrim(coalesce(p_note, '')), ''));
  perform private.event(p_case, 'interview', 'Your interview is open again', 'Take it by ' || private.window_text(v_close - interval '1 minute'));
  perform private.give_task(p_case, c.student_id, 'attend', 'Take your interview by ' || private.window_text(v_close - interval '1 minute'),
    coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'Your advisor has opened it again.'), 'ready', v_days);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. The student takes it
-- ---------------------------------------------------------------------------
-- Starts (or returns) the student's attempt: the ID check comes first.
create function public.student_begin_interview(p_case uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare i public.interviews; a public.interview_attempts; v_started integer;
begin
  perform private.must(private.is_case_student(p_case), 'This isn''t your case');
  perform private.at_stage(p_case, 'interview');
  select * into i from public.interviews where case_id = p_case and status = 'scheduled' and mode = 'ai' limit 1;
  perform private.must(i.id is not null, 'Your interview isn''t set up yet', '55000');
  perform private.must(now() >= i.scheduled_at and now() < i.window_closes_at, 'Your interview isn''t open right now. Your advisor can open it again.', '55000');
  select * into a from public.interview_attempts where interview_id = i.id and status in ('checking', 'ready') order by created_at desc limit 1;
  if a.id is not null then return a.id; end if;
  perform private.must(not exists (select 1 from public.interview_attempts where interview_id = i.id and status = 'completed'), 'You''ve already taken your interview', '55000');
  perform private.must(not exists (select 1 from public.interview_attempts where interview_id = i.id and status = 'in_progress'),
    'Your interview was already started. If it was cut off, your advisor can open it again.', '55000');
  select count(*) into v_started from public.interview_attempts where interview_id = i.id and started_at is not null;
  perform private.must(v_started < i.attempts_allowed, 'You''ve already had your interview. If something went wrong, your advisor can open it again.', '55000');
  insert into public.interview_attempts (case_id, interview_id, minutes) values (p_case, i.id, i.duration_minutes) returning * into a;
  return a.id;
end;
$$;

-- The ID check's result, recorded by the web server only (its token carries plar_server = 'interview').
-- p_result: {passed, score, physical, name_match, document_type, full_name, date_of_birth, id_last4, reasons[], model}.
create function public.server_record_id_check(p_attempt uuid, p_result jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare a public.interview_attempts; v_passed boolean := coalesce((p_result ->> 'passed')::boolean, false); v_score integer; v_clean jsonb;
begin
  perform private.must(coalesce((select auth.jwt()) ->> 'plar_server', '') = 'interview', 'Only the PLAR web server records ID checks');
  select * into a from public.interview_attempts where id = p_attempt for update;
  perform private.must(a.id is not null, 'That interview attempt isn''t there', 'P0002');
  perform private.must(a.status = 'checking', 'This attempt isn''t at the ID check', '55000');
  perform private.must(a.id_tries < 3, 'No ID checks left', '55000');
  v_score := greatest(0, least(100, coalesce((p_result ->> 'score')::integer, 0)));
  -- Only these fields are kept, whatever else arrives.
  v_clean := jsonb_build_object('passed', v_passed, 'score', v_score, 'physical', coalesce((p_result ->> 'physical')::boolean, false),
    'name_match', coalesce((p_result ->> 'name_match')::boolean, false), 'document_type', left(coalesce(p_result ->> 'document_type', ''), 80),
    'full_name', left(coalesce(p_result ->> 'full_name', ''), 120), 'date_of_birth', left(coalesce(p_result ->> 'date_of_birth', ''), 20),
    'id_last4', right(regexp_replace(coalesce(p_result ->> 'id_last4', ''), '[^A-Za-z0-9]', '', 'g'), 4),
    'reasons', coalesce((select jsonb_agg(left(x, 200)) from (select jsonb_array_elements_text(coalesce(p_result -> 'reasons', '[]'::jsonb)) x limit 5) r), '[]'::jsonb),
    'model', left(coalesce(p_result ->> 'model', ''), 60), 'at', now());
  update public.interview_attempts set id_tries = id_tries + 1, id_check = v_clean,
    id_history = id_history || jsonb_build_array(v_clean - 'full_name' - 'date_of_birth' - 'id_last4'),
    status = case when v_passed then 'ready' else 'checking' end
  where id = a.id;
  if v_passed then
    update public.interviews set identity_status = 'confirmed', identity_method = 'AI ID check (' || v_score || '% match, ' || (v_clean ->> 'document_type') || ')', identity_by = null, identity_at = now()
    where id = a.interview_id;
    perform private.event(a.case_id, 'interview', 'Identity checked by AI', v_score || '% match', 'staff');
  else
    perform private.event(a.case_id, 'interview', 'The AI ID check didn''t pass', 'Try ' || (a.id_tries + 1) || ' of 3', 'staff');
  end if;
  return v_clean;
end;
$$;

-- After a failed check: the student explains, and asks to reschedule. The window closes until the advisor reopens it.
create function public.student_explain_id(p_attempt uuid, p_explanation text)
returns void language plpgsql security definer set search_path = ''
as $$
declare a public.interview_attempts; c public.cases;
begin
  select * into a from public.interview_attempts where id = p_attempt for update;
  perform private.must(a.id is not null and private.is_case_student(a.case_id), 'This isn''t your interview');
  perform private.must(a.status = 'checking' and a.id_tries > 0 and not coalesce((a.id_check ->> 'passed')::boolean, false), 'There''s nothing to explain', '55000');
  perform private.must(length(btrim(coalesce(p_explanation, ''))) > 0, 'Write a few words first', '22023');
  select * into c from public.cases where id = a.case_id;
  update public.interview_attempts set status = 'id_failed', explanation = left(btrim(p_explanation), 2000), explained_at = now() where id = a.id;
  update public.interviews set window_closes_at = now(), identity_status = 'unable', identity_method = 'AI ID check didn''t pass', identity_at = now() where id = a.interview_id;
  perform private.finish_tasks(a.case_id, 'attend');
  perform private.event(a.case_id, 'interview', 'Waiting to reschedule your interview', 'Your advisor has your note', 'everyone');
  perform private.give_task(a.case_id, c.advisor_id, 'reschedule', private.student_name(a.case_id) || ' · ID check didn''t pass: read their note, then reopen',
    left(btrim(p_explanation), 200), 'ready', 2);
end;
$$;

-- The call starts (or, within its time, a new connection carries on). Returns when it started and how long it is.
create function public.student_start_call(p_attempt uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare a public.interview_attempts;
begin
  select * into a from public.interview_attempts where id = p_attempt for update;
  perform private.must(a.id is not null and private.is_case_student(a.case_id), 'This isn''t your interview');
  if a.status = 'ready' then
    update public.interview_attempts set status = 'in_progress', started_at = now() where id = a.id returning * into a;
    perform private.event(a.case_id, 'interview', 'Interview started', null, 'staff');
  end if;
  perform private.must(a.status = 'in_progress', 'This interview can''t start: check your ID first', '55000');
  perform private.must(now() < a.started_at + make_interval(mins => a.minutes) + interval '2 minutes', 'The interview''s time is up', '55000');
  return jsonb_build_object('started_at', a.started_at, 'minutes', a.minutes);
end;
$$;

-- The call has ended: what it left. The interview stays "booked" until the assessors watch it and mark it completed.
create function public.student_save_interview(p_attempt uuid, p_transcript jsonb, p_talked integer, p_usage jsonb, p_progress jsonb, p_activity jsonb,
  p_video_type text, p_video_parts integer, p_video_bytes bigint, p_voice text, p_model text)
returns void language plpgsql security definer set search_path = ''
as $$
declare a public.interview_attempts;
begin
  select * into a from public.interview_attempts where id = p_attempt for update;
  perform private.must(a.id is not null and private.is_case_student(a.case_id), 'This isn''t your interview');
  perform private.must(a.status = 'in_progress', 'This interview isn''t running', '55000');
  update public.interview_attempts set status = 'completed', ended_at = now(),
    transcript = case when jsonb_typeof(p_transcript) = 'array' then p_transcript else '[]'::jsonb end,
    talked_seconds = greatest(0, least(coalesce(p_talked, 0), a.minutes * 60 + 300)),
    usage = case when jsonb_typeof(p_usage) = 'object' then p_usage end,
    progress = case when jsonb_typeof(p_progress) = 'array' then p_progress else '[]'::jsonb end,
    activity = case when jsonb_typeof(p_activity) = 'array' then p_activity else '[]'::jsonb end,
    video_type = case when p_video_type in ('video/webm', 'video/mp4') then p_video_type end,
    video_parts = greatest(0, least(coalesce(p_video_parts, 0), 999)), video_bytes = greatest(0, coalesce(p_video_bytes, 0)),
    voice = left(coalesce(p_voice, ''), 40), live_model = left(coalesce(p_model, ''), 60)
  where id = a.id;
  perform private.finish_tasks(a.case_id, 'attend');
  update public.tasks set status = 'ready', title = private.student_name(a.case_id) || ' · Watch the AI interview, then mark it completed', detail = 'Taken ' || private.window_text(now()), due_on = current_date + 5
  where case_id = a.case_id and kind = 'interview' and status <> 'done';
  perform private.event(a.case_id, 'interview', 'Interview taken', 'Your assessors will review it', 'everyone');
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Existing steps that need to know about AI interviews
-- ---------------------------------------------------------------------------
-- An AI interview is completed by the assessors once it has been taken (identity was checked by AI).
create or replace function public.assessor_complete_interview(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; i public.interviews;
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  c := private.at_stage(p_case, 'interview');
  select * into i from public.interviews where case_id = p_case and status = 'scheduled' limit 1;
  perform private.must(i.id is not null, 'The interview isn''t booked yet', '55000');
  if i.mode = 'ai' then
    perform private.must(exists (select 1 from public.interview_attempts where interview_id = i.id and status = 'completed'), 'The student hasn''t taken the interview yet', '55000');
  end if;
  perform private.must(i.identity_status = 'confirmed', 'The student''s identity needs confirming first', '55000');
  update public.interviews set status = 'completed' where id = i.id;
  update public.cases set stage = 'report' where id = p_case;
  insert into public.reports (case_id) values (p_case) on conflict do nothing;
  insert into public.case_awards (case_id) values (p_case) on conflict do nothing;
  perform private.finish_tasks(p_case, 'attend', 'interview');
  perform private.event(p_case, 'interview', 'Interview completed');
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
    select p_case, assessor_id, 'report', private.student_name(p_case) || case role when 'writer' then ' · Agree ratings and write the report' else ' · Agree the final ratings' end,
      'Due within ' || private.days('report') || ' days of the interview', 'ready', current_date + private.days('report')
    from public.case_assessors where case_id = p_case;
end;
$$;

-- Booking a person (Zoom or phone) replaces an AI interview that hasn't been taken.
create or replace function public.advisor_book_interview(p_case uuid, p_at timestamptz, p_mode public.interview_mode, p_minutes integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; v_when text := to_char(p_at at time zone 'America/Vancouver', 'FMMonth FMDD, FMHH12:MI am');
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'interview');
  perform private.must(p_mode::text <> 'ai', 'Set up an AI interview with its own button', '22023');
  perform private.must(p_at > now(), 'Choose a time in the future', '22023');
  perform private.must(not exists (select 1 from public.interview_attempts a join public.interviews i on i.id = a.interview_id
    where a.case_id = p_case and a.status = 'completed' and i.status = 'scheduled'), 'The student has already taken the AI interview', '55000');
  update public.interviews set status = 'cancelled' where case_id = p_case and status = 'scheduled';
  update public.interview_attempts set status = 'interrupted' where case_id = p_case and status in ('checking', 'ready', 'in_progress');
  insert into public.interviews (case_id, scheduled_at, duration_minutes, mode, booked_by) values (p_case, p_at, p_minutes, p_mode, (select auth.uid()));
  perform private.finish_tasks(p_case, 'book', 'attend', 'interview', 'reschedule');
  perform private.event(p_case, 'interview', 'Interview booked', v_when);
  perform private.give_task(p_case, c.student_id, 'attend', 'Your interview', v_when, 'todo', (p_at::date - current_date));
  perform private.give_task(p_case, c.advisor_id, 'identity', private.student_name(p_case) || ' · Confirm identity and connect the call', v_when, 'todo', (p_at::date - current_date));
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
    select p_case, assessor_id, 'interview', private.student_name(p_case) || ' · Interview', v_when, 'todo', p_at::date from public.case_assessors where case_id = p_case;
end;
$$;

-- The questions can be reopened only while the interview hasn't started.
create or replace function public.office_reopen_questions(p_case uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.holds('settle'), 'You don''t hold the step for settling disagreements');
  perform private.at_stage(p_case, 'interview');
  perform private.must(length(btrim(coalesce(p_reason, ''))) > 0, 'Say why the questions are reopening', '22023');
  perform private.must(not exists (select 1 from public.interview_attempts where case_id = p_case and started_at is not null and status in ('in_progress', 'completed')),
    'The student has already started the interview', '55000');
  update public.interviews set status = 'cancelled' where case_id = p_case and status = 'scheduled';
  update public.interview_attempts set status = 'interrupted' where case_id = p_case and status in ('checking', 'ready');
  update public.rating_sheets set ready_at = null where case_id = p_case;
  update public.prep_boards set settled_at = null, settled_by = null, settle_note = null, settle_requested_at = null, settle_requested_by = null, settle_reason = null,
    due_on = current_date + private.days('book'), updated_at = now() where case_id = p_case;
  insert into public.prep_boards (case_id, due_on) values (p_case, current_date + private.days('book')) on conflict do nothing;
  update public.cases set stage = 'assessment' where id = p_case;
  perform private.finish_tasks(p_case, 'book', 'attend', 'identity', 'interview', 'reschedule');
  perform private.decision(p_case, 'questions', 'reopened', p_reason);
  perform private.event(p_case, 'assessment', 'The questions were reopened', btrim(p_reason), 'staff');
  perform private.event(p_case, 'interview', 'Your interview is being rearranged', 'Your advisor will let you know the new arrangements');
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
    select p_case, assessor_id, 'prepare', private.student_name(p_case) || ' · The questions were reopened: agree and lock again', left(btrim(p_reason), 200), 'ready', current_date + private.days('book')
    from public.case_assessors where case_id = p_case;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Who may call what
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['advisor_setup_ai_interview(uuid, integer, integer)', 'advisor_reopen_ai_interview(uuid, integer, text)',
    'student_begin_interview(uuid)', 'server_record_id_check(uuid, jsonb)', 'student_explain_id(uuid, text)', 'student_start_call(uuid)',
    'student_save_interview(uuid, jsonb, integer, jsonb, jsonb, jsonb, text, integer, bigint, text, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
revoke all on function private.window_text(timestamptz) from public;
