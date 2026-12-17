-- The student AI interview's identity checks, each switched on or off by an admin (AI settings). All off by default
-- while the platform is tested with synthetic accounts that have no real photo ID (project lead, 2026-12-17):
--   id_card      the physical photo ID: a real card, and the face matches its photo (30% or more)
--   name         the name on the ID matches the student's legal name on the account (or the name in their request)
--   same_person  the person in the interview is the one at the start: camera frames during the call are compared
--                with the face photo from the start (kept only until the interview ends, then deleted)

alter table public.ai_settings
  add column interview_checks jsonb not null default '{"id_card": false, "name": false, "same_person": false}'::jsonb;
grant update (interview_checks) on public.ai_settings to authenticated;

alter table public.interview_attempts add column face_checks jsonb not null default '[]'::jsonb;
comment on column public.interview_attempts.face_checks is 'Same-person checks during the call: [{at (seconds into the call), score (0-100), note}], for a person to look at. Never stops the call.';

-- The names the ID is compared with: the legal name on the account, and the name the student gave in their request.
create function public.server_student_names(p_attempt uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare a public.interview_attempts;
begin
  perform private.must(coalesce((select auth.jwt()) ->> 'plar_server', '') = 'interview', 'Only the PLAR web server reads this');
  select * into a from public.interview_attempts where id = p_attempt;
  perform private.must(a.id is not null, 'That interview attempt isn''t there', 'P0002');
  return jsonb_build_object(
    'full_name', (select p.full_name from public.cases c join public.profiles p on p.id = c.student_id where c.id = a.case_id),
    'request_name', (select r.full_name from public.plar_requests r where r.case_id = a.case_id order by r.created_at desc limit 1));
end;
$$;

-- As before, plus: a check an admin turned off (skipped), the checks that were on, and the request name.
create or replace function public.server_record_id_check(p_attempt uuid, p_result jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare a public.interview_attempts; v_passed boolean := coalesce((p_result ->> 'passed')::boolean, false); v_score integer; v_clean jsonb;
  v_skipped boolean := coalesce((p_result ->> 'skipped')::boolean, false);
begin
  perform private.must(coalesce((select auth.jwt()) ->> 'plar_server', '') = 'interview', 'Only the PLAR web server records ID checks');
  select * into a from public.interview_attempts where id = p_attempt for update;
  perform private.must(a.id is not null, 'That interview attempt isn''t there', 'P0002');
  perform private.must(a.status = 'checking', 'This attempt isn''t at the ID check', '55000');
  perform private.must(a.id_tries < 3, 'No ID checks left', '55000');
  v_score := greatest(0, least(100, coalesce((p_result ->> 'score')::integer, 0)));
  -- Only these fields are kept, whatever else arrives.
  v_clean := jsonb_build_object('passed', v_passed, 'skipped', v_skipped, 'score', v_score, 'physical', coalesce((p_result ->> 'physical')::boolean, false),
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
      identity_method = case when v_skipped then 'No photo ID check (turned off by an admin)' else 'AI ID check (' || v_score || '% match, ' || (v_clean ->> 'document_type') || ')' end
    where id = a.interview_id;
    perform private.event(a.case_id, 'interview', case when v_skipped then 'Photo ID check skipped (turned off)' else 'Identity checked by AI' end, case when v_skipped then null else v_score || '% match' end, 'staff');
  else
    perform private.event(a.case_id, 'interview', 'The AI ID check didn''t pass', 'Try ' || (a.id_tries + 1) || ' of 3', 'staff');
  end if;
  return v_clean;
end;
$$;

-- One same-person check during (or just after) the call, by the web server.
create function public.server_record_face_check(p_attempt uuid, p_at numeric, p_score integer, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare a public.interview_attempts;
begin
  perform private.must(coalesce((select auth.jwt()) ->> 'plar_server', '') = 'interview', 'Only the PLAR web server records these');
  select * into a from public.interview_attempts where id = p_attempt for update;
  perform private.must(a.id is not null, 'That interview attempt isn''t there', 'P0002');
  perform private.must(a.status = 'in_progress' or (a.status = 'completed' and a.ended_at > now() - interval '15 minutes'), 'That interview isn''t running', '55000');
  perform private.must(jsonb_array_length(a.face_checks) < 40, 'Enough checks for one interview', '55000');
  update public.interview_attempts set face_checks = face_checks || jsonb_build_array(jsonb_build_object(
    'at', round(greatest(0, coalesce(p_at, 0))::numeric, 1), 'score', greatest(0, least(100, coalesce(p_score, 0))), 'note', left(coalesce(p_note, ''), 160), 'checked_at', now()))
  where id = a.id;
end;
$$;

-- The face photo from the start, kept only while the same-person checks need it: the web server writes, reads and
-- deletes it (<case>/<attempt>/reference-face.jpg). Staff on the case can see it until then (may_watch_interview).
create function private.is_interview_server()
returns boolean language sql stable set search_path = ''
as $$ select coalesce((select auth.jwt()) ->> 'plar_server', '') = 'interview'; $$;
revoke all on function private.is_interview_server() from public;
grant execute on function private.is_interview_server() to authenticated;
create policy "Interview reference face: the web server writes" on storage.objects for insert to authenticated
  with check (bucket_id = 'interviews' and private.is_interview_server() and storage.filename(name) = 'reference-face.jpg');
create policy "Interview reference face: the web server reads" on storage.objects for select to authenticated
  using (bucket_id = 'interviews' and private.is_interview_server() and storage.filename(name) = 'reference-face.jpg');
create policy "Interview reference face: the web server deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'interviews' and private.is_interview_server() and storage.filename(name) = 'reference-face.jpg');

do $$
declare f text;
begin
  foreach f in array array['server_student_names(uuid)', 'server_record_face_check(uuid, numeric, integer, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
