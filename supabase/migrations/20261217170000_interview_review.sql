-- AI review of the student's interview, for the assessors (project lead, 2026-12-17): once the interview is taken, the
-- web server sends the recording, the transcript and the page activity to the AI (through OpenRouter) and keeps what it
-- notes: the moments worth watching for each competency, and five integrity meters (0-5) with their moments. No ratings
-- and no credit: the assessors decide. Switched on Admin → AI settings, on by default.

alter table public.ai_settings add column interview_review boolean not null default true;
grant update (interview_review) on public.ai_settings to authenticated;

alter table public.interview_attempts
  add column review jsonb,
  add column review_status text check (review_status in ('running', 'done', 'error')),
  add column review_error text,
  add column review_model text,
  add column reviewed_at timestamptz;
comment on column public.interview_attempts.review is 'AI notes for the assessors: summary, moments per competency, delivery notes, integrity flag and five signals. For a person to check.';

-- What the review needs, for the web server only.
create function public.server_review_input(p_attempt uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare a public.interview_attempts; c public.cases;
begin
  perform private.must(coalesce((select auth.jwt()) ->> 'plar_server', '') = 'interview', 'Only the PLAR web server reads this');
  select * into a from public.interview_attempts where id = p_attempt;
  perform private.must(a.id is not null, 'That interview attempt isn''t there', 'P0002');
  select * into c from public.cases where id = a.case_id;
  return jsonb_build_object('case_id', a.case_id, 'status', a.status, 'minutes', a.minutes, 'talked', a.talked_seconds,
    'transcript', a.transcript, 'activity', a.activity, 'progress', a.progress, 'face_checks', a.face_checks,
    'video_parts', a.video_parts, 'video_type', a.video_type, 'pathway', c.pathway,
    'areas', coalesce((select jsonb_agg(jsonb_build_object('title', k.title,
        'questions', coalesce((select jsonb_agg(q.body order by q.created_at) from public.interview_questions q where q.case_id = c.id and q.criterion_id = k.id and q.slot in ('chair', 'writer')), '[]'::jsonb))
        order by k.position)
      from public.criteria k
      where case c.pathway when 'competency' then k.kind = 'competency' else k.course_id in (select course_id from public.case_courses where case_id = c.id) end), '[]'::jsonb));
end;
$$;

-- The review's state and result, by the web server only.
create function public.server_record_review(p_attempt uuid, p_status text, p_review jsonb, p_error text, p_model text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(coalesce((select auth.jwt()) ->> 'plar_server', '') = 'interview', 'Only the PLAR web server records reviews');
  perform private.must(p_status in ('running', 'done', 'error'), 'Unknown review state', '22023');
  update public.interview_attempts set review_status = p_status,
    review = case when p_status = 'done' then p_review else review end,
    review_error = case when p_status = 'error' then left(coalesce(p_error, ''), 300) else null end,
    review_model = coalesce(nullif(left(coalesce(p_model, ''), 80), ''), review_model),
    reviewed_at = case when p_status = 'done' then now() else reviewed_at end
  where id = p_attempt;
  if not found then raise exception 'That interview attempt isn''t there' using errcode = 'P0002'; end if;
  if p_status = 'done' then
    perform private.event((select case_id from public.interview_attempts where id = p_attempt), 'interview', 'AI notes on the interview are ready', 'For the assessors to check', 'panel');
  end if;
end;
$$;

-- The web server reads the recording parts to send them for review.
create policy "Interview recordings: the web server reads them" on storage.objects for select to authenticated
  using (bucket_id = 'interviews' and private.is_interview_server());

do $$
declare f text;
begin
  foreach f in array array['server_review_input(uuid)', 'server_record_review(uuid, text, jsonb, text, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
