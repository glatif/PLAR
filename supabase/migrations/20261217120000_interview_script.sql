-- The locked interview script for the AI interviewer, read by the web server only (its token carries
-- plar_server = 'interview'), so a student can't read the questions ahead through the API.
create function public.server_interview_script(p_attempt uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare a public.interview_attempts; c public.cases;
begin
  perform private.must(coalesce((select auth.jwt()) ->> 'plar_server', '') = 'interview', 'Only the PLAR web server reads the script');
  select * into a from public.interview_attempts where id = p_attempt;
  perform private.must(a.id is not null and a.status = 'in_progress', 'That interview isn''t running', '55000');
  select * into c from public.cases where id = a.case_id;
  return jsonb_build_object(
    'minutes', a.minutes,
    'pathway', c.pathway,
    'icebreaker', (select body from public.interview_questions where case_id = c.id and slot = 'icebreaker' limit 1),
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object('title', k.title, 'about', left(coalesce(nullif(k.lower_text, ''), k.upper_text, ''), 300),
        'questions', coalesce((select jsonb_agg(q.body order by case q.slot when 'writer' then 0 else 1 end, q.created_at)
          from public.interview_questions q where q.case_id = c.id and q.criterion_id = k.id and q.slot in ('writer', 'chair')), '[]'::jsonb))
        order by cc.n, k.position)
      from public.criteria k
      left join lateral (select row_number() over () as n from public.case_courses x where x.case_id = c.id and x.course_id = k.course_id limit 1) cc on true
      where case c.pathway when 'competency' then k.kind = 'competency' else k.course_id in (select course_id from public.case_courses where case_id = c.id) end
    ), '[]'::jsonb),
    'general', coalesce((select jsonb_agg(body order by created_at) from public.interview_questions where case_id = c.id and slot = 'general'), '[]'::jsonb),
    'reserve', coalesce((select jsonb_agg(body order by created_at) from public.interview_questions where case_id = c.id and slot = 'reserve'), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.server_interview_script(uuid) from public, anon;
grant execute on function public.server_interview_script(uuid) to authenticated;
