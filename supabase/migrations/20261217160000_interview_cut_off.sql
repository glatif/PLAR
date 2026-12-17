-- A call that's cut off (the connection drops and can't be resumed, or the page is closed) no longer counts as the
-- student's interview (project lead, 2026-12-17, after a call ended 45 seconds in):
--   - it's kept as "interrupted", with whatever was recorded;
--   - cut off within the first 3 minutes: the student can simply start again (up to twice; the ID check carries over
--     if it passed in the last 2 hours);
--   - later than that: the advisor gets a task to reopen it (as before).

-- How a cut-off is handled, for both ways it happens. Returns whether the student can start again now.
create function private.interrupt_attempt(p_attempt uuid, p_talked integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare a public.interview_attempts; i public.interviews; v_retry boolean; v_short integer; v_secs integer;
begin
  select * into a from public.interview_attempts where id = p_attempt for update;
  select * into i from public.interviews where id = a.interview_id;
  v_secs := greatest(0, coalesce(p_talked, extract(epoch from (now() - a.started_at))::integer));
  update public.interview_attempts set status = 'interrupted', ended_at = coalesce(ended_at, now()), talked_seconds = coalesce(talked_seconds, v_secs) where id = a.id;
  select count(*) into v_short from public.interview_attempts where interview_id = i.id and status = 'interrupted' and coalesce(talked_seconds, 0) < 180;
  v_retry := v_secs < 180 and v_short <= 2 and i.attempts_allowed < 5 and now() < i.window_closes_at;
  if v_retry then
    update public.interviews set attempts_allowed = attempts_allowed + 1 where id = i.id;
    perform private.event(a.case_id, 'interview', 'Interview cut off early', 'After ' || v_secs || ' s: the student can start again', 'staff');
  else
    perform private.event(a.case_id, 'interview', 'Interview cut off', 'After ' || (v_secs / 60) || ' min ' || (v_secs % 60) || ' s', 'staff');
    perform private.give_task(a.case_id, private.advisor_of(a.case_id), 'reschedule',
      private.student_name(a.case_id) || ' · Interview cut off after ' || (v_secs / 60) || ' min: watch what was recorded, then reopen it', null, 'ready', 2);
  end if;
  return v_retry;
end;
$$;
revoke all on function private.interrupt_attempt(uuid, integer) from public;

-- The student's browser reports a cut-off, with what the call left (like saving, but not "taken").
create function public.student_interrupt_interview(p_attempt uuid, p_transcript jsonb, p_talked integer, p_usage jsonb, p_progress jsonb, p_activity jsonb,
  p_video_type text, p_video_parts integer, p_video_bytes bigint, p_voice text, p_model text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare a public.interview_attempts; v_retry boolean;
begin
  select * into a from public.interview_attempts where id = p_attempt for update;
  perform private.must(a.id is not null and private.is_case_student(a.case_id), 'This isn''t your interview');
  perform private.must(a.status = 'in_progress', 'This interview isn''t running', '55000');
  update public.interview_attempts set ended_at = now(),
    transcript = case when jsonb_typeof(p_transcript) = 'array' then p_transcript else '[]'::jsonb end,
    talked_seconds = greatest(0, least(coalesce(p_talked, 0), a.minutes * 60 + 300)),
    usage = case when jsonb_typeof(p_usage) = 'object' then p_usage end,
    progress = case when jsonb_typeof(p_progress) = 'array' then p_progress else '[]'::jsonb end,
    activity = case when jsonb_typeof(p_activity) = 'array' then p_activity else '[]'::jsonb end,
    video_type = case when p_video_type in ('video/webm', 'video/mp4') then p_video_type end,
    video_parts = greatest(0, least(coalesce(p_video_parts, 0), 999)), video_bytes = greatest(0, coalesce(p_video_bytes, 0)),
    voice = left(coalesce(p_voice, ''), 40), live_model = left(coalesce(p_model, ''), 60)
  where id = a.id;
  v_retry := private.interrupt_attempt(a.id, greatest(0, least(coalesce(p_talked, 0), a.minutes * 60 + 300)));
  return jsonb_build_object('retry', v_retry);
end;
$$;

-- Beginning: as before, plus a call left running (the page was closed) counts as cut off, and after a short cut-off
-- the new attempt keeps an ID check that passed in the last 2 hours. Returns null when a long call was just cut off
-- (the advisor reopens it).
create or replace function public.student_begin_interview(p_case uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare i public.interviews; a public.interview_attempts; prev public.interview_attempts; v_started integer; v_cut boolean := false;
begin
  perform private.must(private.is_case_student(p_case), 'This isn''t your case');
  perform private.at_stage(p_case, 'interview');
  select * into i from public.interviews where case_id = p_case and status = 'scheduled' and mode = 'ai' limit 1;
  perform private.must(i.id is not null, 'Your interview isn''t set up yet', '55000');
  perform private.must(now() >= i.scheduled_at and now() < i.window_closes_at, 'Your interview isn''t open right now. Your advisor can open it again.', '55000');
  select * into a from public.interview_attempts where interview_id = i.id and status in ('checking', 'ready') order by created_at desc limit 1;
  if a.id is not null then return a.id; end if;
  perform private.must(not exists (select 1 from public.interview_attempts where interview_id = i.id and status = 'completed'), 'You''ve already taken your interview', '55000');
  -- A call still marked as running was left (the page was closed or crashed): it's cut off now.
  for prev in select * from public.interview_attempts where interview_id = i.id and status = 'in_progress' loop
    perform private.interrupt_attempt(prev.id, null);
    v_cut := true;
  end loop;
  select * into i from public.interviews where id = i.id;
  select count(*) into v_started from public.interview_attempts where interview_id = i.id and started_at is not null;
  -- Just cut off and no restart allowed: keep that on record (no error, which would undo it); the page explains.
  if v_started >= i.attempts_allowed and v_cut then return null; end if;
  perform private.must(v_started < i.attempts_allowed, 'Your interview was cut off. Your advisor has been told and will open it again.', '55000');
  select * into prev from public.interview_attempts where interview_id = i.id and status = 'interrupted' and coalesce((id_check ->> 'passed')::boolean, false)
    and ended_at > now() - interval '2 hours' order by created_at desc limit 1;
  if prev.id is not null then
    insert into public.interview_attempts (case_id, interview_id, minutes, status, id_tries, id_check, id_history)
      values (p_case, i.id, i.duration_minutes, 'ready', prev.id_tries, prev.id_check, prev.id_history) returning * into a;
  else
    insert into public.interview_attempts (case_id, interview_id, minutes) values (p_case, i.id, i.duration_minutes) returning * into a;
  end if;
  return a.id;
end;
$$;

revoke all on function public.student_interrupt_interview(uuid, jsonb, integer, jsonb, jsonb, jsonb, text, integer, bigint, text, text) from public, anon;
grant execute on function public.student_interrupt_interview(uuid, jsonb, integer, jsonb, jsonb, jsonb, text, integer, bigint, text, text) to authenticated;
