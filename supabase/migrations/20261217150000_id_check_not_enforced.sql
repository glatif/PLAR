-- The photo ID check always runs (the student always shows their face and physical ID). The admin switch decides
-- whether the result counts: when it's off, the result is kept for staff but the student isn't shown it and goes on
-- to the interview whatever the score (project lead, 2026-12-17). p_result.enforced = false marks that case.
create or replace function public.server_record_id_check(p_attempt uuid, p_result jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare a public.interview_attempts; v_passed boolean := coalesce((p_result ->> 'passed')::boolean, false); v_score integer; v_clean jsonb;
  v_skipped boolean := coalesce((p_result ->> 'skipped')::boolean, false);
  v_enforced boolean := coalesce((p_result ->> 'enforced')::boolean, true);
begin
  perform private.must(coalesce((select auth.jwt()) ->> 'plar_server', '') = 'interview', 'Only the PLAR web server records ID checks');
  select * into a from public.interview_attempts where id = p_attempt for update;
  perform private.must(a.id is not null, 'That interview attempt isn''t there', 'P0002');
  perform private.must(a.status = 'checking', 'This attempt isn''t at the ID check', '55000');
  perform private.must(a.id_tries < 3, 'No ID checks left', '55000');
  -- A check that isn't enforced never stops the student.
  if not v_enforced then v_passed := true; end if;
  v_score := greatest(0, least(100, coalesce((p_result ->> 'score')::integer, 0)));
  v_clean := jsonb_build_object('passed', v_passed, 'enforced', v_enforced, 'ai_passed', coalesce((p_result ->> 'ai_passed')::boolean, v_passed),
    'skipped', v_skipped, 'score', v_score, 'physical', coalesce((p_result ->> 'physical')::boolean, false),
    'name_match', coalesce((p_result ->> 'name_match')::boolean, false), 'document_type', left(coalesce(p_result ->> 'document_type', ''), 80),
    'full_name', left(coalesce(p_result ->> 'full_name', ''), 120), 'date_of_birth', left(coalesce(p_result ->> 'date_of_birth', ''), 20),
    'id_last4', right(regexp_replace(coalesce(p_result ->> 'id_last4', ''), '[^A-Za-z0-9]', '', 'g'), 4),
    'account_name', left(coalesce(p_result ->> 'account_name', ''), 120), 'request_name', left(coalesce(p_result ->> 'request_name', ''), 120),
    'checks', jsonb_build_object('id_card', coalesce((p_result -> 'checks' ->> 'id_card')::boolean, false), 'name', coalesce((p_result -> 'checks' ->> 'name')::boolean, false),
      'same_person', coalesce((p_result -> 'checks' ->> 'same_person')::boolean, false)),
    'reasons', coalesce((select jsonb_agg(left(x, 200)) from (select jsonb_array_elements_text(coalesce(p_result -> 'reasons', '[]'::jsonb)) x limit 5) r), '[]'::jsonb),
    'model', left(coalesce(p_result ->> 'model', ''), 60), 'at', now());
  update public.interview_attempts set id_tries = id_tries + 1, id_check = v_clean,
    id_history = id_history || jsonb_build_array(v_clean - 'full_name' - 'date_of_birth' - 'id_last4' - 'account_name' - 'request_name'),
    status = case when v_passed then 'ready' else 'checking' end
  where id = a.id;
  if v_passed then
    update public.interviews set identity_status = 'confirmed', identity_by = null, identity_at = now(),
      identity_method = case
        when v_skipped then 'No photo ID check (turned off by an admin)'
        when not v_enforced then 'Photo ID taken; AI check not enforced (turned off by an admin): ' || v_score || '% match'
        else 'AI ID check (' || v_score || '% match, ' || (v_clean ->> 'document_type') || ')' end
    where id = a.interview_id;
    perform private.event(a.case_id, 'interview', case when v_skipped then 'Photo ID check skipped (turned off)' when not v_enforced then 'Photo ID taken (check not enforced)' else 'Identity checked by AI' end,
      case when v_skipped then null else v_score || '% match' end, 'staff');
  else
    perform private.event(a.case_id, 'interview', 'The AI ID check didn''t pass', 'Try ' || (a.id_tries + 1) || ' of 3', 'staff');
  end if;
  return v_clean;
end;
$$;
