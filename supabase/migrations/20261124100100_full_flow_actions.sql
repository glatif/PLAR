-- The full PLAR flow, part 2: the actions that move a case forward. Each checks who is calling and
-- that the case is at the right step, records the decision, writes the activity entry for the right
-- audience, and gives the next person their task. AI never calls these: a person does.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function private.at_stage(p_case uuid, variadic p_stages public.case_stage[])
returns public.cases language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  select * into c from public.cases where id = p_case for update;
  if not found then raise exception 'That case doesn''t exist' using errcode = 'P0002'; end if;
  if not (c.stage = any (p_stages)) then
    raise exception 'This case isn''t at that step any more. Reload the page.' using errcode = '55000';
  end if;
  return c;
end;
$$;

create function private.must(p_ok boolean, p_message text, p_code text default '42501')
returns void language plpgsql immutable set search_path = ''
as $$ begin if not coalesce(p_ok, false) then raise exception '%', p_message using errcode = p_code; end if; end; $$;

create function private.must_advise(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$ begin perform private.must(exists (select 1 from public.cases where id = p_case and advisor_id = (select auth.uid())), 'Only this case''s advisor can do this'); end; $$;

create function private.event(p_case uuid, p_kind text, p_title text, p_detail text default null, p_audience text default 'everyone')
returns void language sql security definer set search_path = ''
as $$ insert into public.case_events (case_id, kind, title, detail, actor_id, audience) values (p_case, p_kind, p_title, p_detail, (select auth.uid()), p_audience); $$;

create function private.give_task(p_case uuid, p_to uuid, p_kind text, p_title text, p_detail text, p_status public.task_status, p_days integer default null)
returns void language sql security definer set search_path = ''
as $$
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
  select p_case, p_to, p_kind, p_title, p_detail, p_status, case when p_days is null then null else current_date + p_days end
  where p_to is not null;
$$;

create function private.finish_tasks(p_case uuid, variadic p_kinds text[])
returns void language sql security definer set search_path = ''
as $$ update public.tasks set status = 'done' where case_id = p_case and kind = any (p_kinds) and status <> 'done'; $$;

create function private.decision(p_case uuid, p_kind text, p_decision text, p_reason text)
returns void language sql security definer set search_path = ''
as $$ insert into public.case_decisions (case_id, kind, decision, reason, decided_by) values (p_case, p_kind, p_decision, nullif(trim(coalesce(p_reason, '')), ''), (select auth.uid())); $$;

-- One task for everyone who holds an office step.
create function private.task_for_holders(p_case uuid, p_step text, p_kind text, p_title text, p_detail text, p_days integer default 5)
returns void language sql security definer set search_path = ''
as $$
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
  select distinct p_case, ra.user_id, p_kind, p_title, p_detail, 'ready'::public.task_status, current_date + p_days
  from public.role_assignments ra, public.workflow_settings w
  where ra.role in ('manager', 'director') and w.holders -> p_step ? ra.role::text;
$$;

create function private.student_name(p_case uuid)
returns text language sql stable security definer set search_path = ''
as $$ select p.full_name from public.cases c join public.profiles p on p.id = c.student_id where c.id = p_case; $$;

create function private.advisor_of(p_case uuid)
returns uuid language sql stable security definer set search_path = ''
as $$ select advisor_id from public.cases where id = p_case; $$;

create function private.next_reference()
returns text language sql stable security definer set search_path = ''
as $$
  select 'PLAR-' || to_char(current_date, 'YYYY') || '-' || lpad((coalesce(max(split_part(reference, '-', 3)::int), 0) + 1)::text, 3, '0')
  from public.cases where reference like 'PLAR-' || to_char(current_date, 'YYYY') || '-%';
$$;

create function private.add_checklist(p_case uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.checklist_items (case_id, key, label, position)
  select p_case, v.key, v.label, v.pos from (values
    ('cover', 'Cover letter: addressed, dated, states the credit request and the student number', 1),
    ('resume', 'Resume: dated and in order, gaps explained, formal education split into applied and not applied', 2),
    ('complete', 'Every competency or learning outcome is answered', 3),
    ('learning', 'Writing shows learning, not only experience', 4),
    ('evidence_count', 'Evidence: 16 to 24 pieces (30 at most), or enough to support each outcome', 5),
    ('evidence_why', 'Every piece of evidence says what it is and why it is included', 6),
    ('reference', 'At least one reference letter, verified by the advisor', 7),
    ('double', 'Nothing already counted for credit is used again', 8),
    ('format', 'Pages, names and links are in order', 9)
  ) as v (key, label, pos)
  on conflict do nothing;
$$;

create function private.create_student_account(p_email text, p_full_name text, p_password text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := trim(coalesce(p_full_name, ''));
begin
  perform private.must(v_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$', 'Enter a valid email address', '22023');
  perform private.must(v_name <> '', 'Enter the student''s name', '22023');
  perform private.check_password(p_password);
  perform private.must(not exists (select 1 from auth.users where lower(email) = v_email), 'Someone already has that email address', '23505');
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email, extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
          jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'must_change_password', true),
          jsonb_build_object('full_name', v_name), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now());
  insert into public.role_assignments (user_id, role, granted_by) values (v_id, 'student', (select auth.uid()));
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Starting a case
-- ---------------------------------------------------------------------------
create function private.open_case(p_student uuid, p_advisor uuid, p_program text, p_pathway text, p_courses text[], p_lower integer, p_upper integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_case uuid; v_program uuid;
begin
  select id into v_program from public.programs where code = p_program;
  perform private.must(v_program is not null, 'Choose a program', '22023');
  perform private.must(p_pathway in ('competency', 'course'), 'Choose a pathway', '22023');
  perform private.must(not exists (select 1 from public.cases where student_id = p_student and stage <> 'closed'), 'This student already has an open case', '23505');
  insert into public.cases (reference, student_id, advisor_id, program_id, credit_level, pathway, stage, sections_total, requested_lower, requested_upper)
  values (private.next_reference(), p_student, p_advisor, v_program,
          (case when coalesce(p_upper, 0) > 0 then 'upper' else 'lower' end)::public.credit_level, p_pathway, 'intake',
          case p_pathway when 'course' then 5 else 7 end, coalesce(p_lower, 0), coalesce(p_upper, 0))
  returning id into v_case;
  if p_pathway = 'course' then
    insert into public.case_courses (case_id, course_id) select v_case, id from public.courses where code = any (coalesce(p_courses, '{}'));
    perform private.must(exists (select 1 from public.case_courses where case_id = v_case), 'Choose at least one course', '22023');
    update public.cases c set
      requested_lower = coalesce((select sum(k.credits) from public.case_courses x join public.courses k on k.id = x.course_id where x.case_id = v_case and k.level = 'lower'), 0),
      requested_upper = coalesce((select sum(k.credits) from public.case_courses x join public.courses k on k.id = x.course_id where x.case_id = v_case and k.level = 'upper'), 0)
    where c.id = v_case;
  end if;
  perform private.event(v_case, 'intake', 'PLAR request opened');
  perform private.give_task(v_case, p_advisor, 'credit_room', private.student_name(v_case) || ' · Check credit room', 'Compare the Program Plan with the request', 'ready', 5);
  return v_case;
end;
$$;

create function public.student_start_case(p_program text, p_pathway text, p_courses text[], p_lower integer, p_upper integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.has_role('student'), 'Only a student can start their own case');
  return private.open_case((select auth.uid()), null, p_program, p_pathway, p_courses, p_lower, p_upper);
end;
$$;

-- Advisors add students (only students) once someone is ready to start.
create function public.advisor_add_student(p_email text, p_full_name text, p_password text, p_program text, p_pathway text, p_courses text[], p_lower integer, p_upper integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  perform private.must(private.has_role('advisor'), 'Only an advisor can add students');
  v_id := private.create_student_account(p_email, p_full_name, p_password);
  perform private.log_admin_event(v_id, 'person_added', jsonb_build_object('roles', jsonb_build_array('student'), 'by', 'advisor'));
  return private.open_case(v_id, (select auth.uid()), p_program, p_pathway, p_courses, p_lower, p_upper);
end;
$$;

create function public.advisor_claim_case(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.has_role('advisor'), 'Only an advisor can take a case');
  update public.cases set advisor_id = (select auth.uid()) where id = p_case and advisor_id is null;
  if not found then raise exception 'Another advisor already has this case' using errcode = '55000'; end if;
  perform private.event(p_case, 'intake', 'Advisor assigned');
  perform private.give_task(p_case, (select auth.uid()), 'credit_room', private.student_name(p_case) || ' · Check credit room', 'Compare the Program Plan with the request', 'ready', 5);
end;
$$;

-- ---------------------------------------------------------------------------
-- Intake, readiness, onboarding
-- ---------------------------------------------------------------------------
create function public.advisor_record_credit_room(p_case uuid, p_has_room boolean, p_lower integer, p_upper integer, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'intake');
  perform private.must(p_has_room or length(trim(coalesce(p_note, ''))) > 0, 'Say why there is no room', '22023');
  perform private.decision(p_case, 'credit_room', case when p_has_room then 'room' else 'no_room' end, p_note);
  perform private.finish_tasks(p_case, 'credit_room');
  if p_has_room then
    update public.cases set stage = 'readiness', room_lower = greatest(coalesce(p_lower, 0), 0), room_upper = greatest(coalesce(p_upper, 0), 0) where id = p_case;
    perform private.event(p_case, 'intake', 'Your program has room for PLAR credit');
    perform private.give_task(p_case, c.student_id, 'questionnaire', 'Take the readiness questionnaire and add your resume', '48 yes or no questions', 'ready', 14);
  else
    update public.cases set stage = 'closed', closed_at = now(), closed_reason = 'no_room', room_lower = 0, room_upper = 0 where id = p_case;
    perform private.event(p_case, 'intake', 'There is no room for PLAR credit in your program right now');
  end if;
end;
$$;

create function public.student_submit_questionnaire(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; n integer;
begin
  perform private.must(private.is_case_student(p_case), 'Only the student can submit this');
  c := private.at_stage(p_case, 'readiness');
  select count(*) into n from public.questionnaire_responses r, jsonb_object_keys(r.answers) where r.case_id = p_case;
  perform private.must(n >= (select count(*) from public.questionnaire_questions), 'Answer every question first', '22023');
  perform private.must(exists (select 1 from public.documents where case_id = p_case and kind = 'resume'), 'Add your resume first', '22023');
  update public.questionnaire_responses set submitted_at = now() where case_id = p_case and submitted_at is null;
  if not found then raise exception 'You''ve already submitted this' using errcode = '55000'; end if;
  perform private.finish_tasks(p_case, 'questionnaire');
  perform private.event(p_case, 'readiness', 'Readiness questionnaire and resume sent');
  perform private.give_task(p_case, c.advisor_id, 'recommend', private.student_name(p_case) || ' · Recommend whether to go ahead', 'Questionnaire and resume are in', 'ready', 5);
end;
$$;

create function public.advisor_recommend(p_case uuid, p_recommendation text, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'readiness');
  perform private.must(p_recommendation in ('proceed', 'strengthen', 'not_now'), 'Choose a recommendation', '22023');
  perform private.must(length(trim(coalesce(p_note, ''))) > 0, 'Write a note for the student', '22023');
  perform private.must(exists (select 1 from public.questionnaire_responses where case_id = p_case and submitted_at is not null), 'The student hasn''t sent the questionnaire yet', '55000');
  update public.cases set recommendation = p_recommendation, recommendation_note = p_note where id = p_case;
  perform private.decision(p_case, 'recommendation', p_recommendation, p_note);
  perform private.finish_tasks(p_case, 'recommend');
  perform private.event(p_case, 'readiness', 'Your advisor sent a recommendation');
  perform private.give_task(p_case, c.student_id, 'choose', 'Read your advisor''s recommendation and choose', 'The choice is yours', 'ready', 14);
end;
$$;

create function public.student_choose(p_case uuid, p_proceed boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.is_case_student(p_case), 'Only the student can choose');
  c := private.at_stage(p_case, 'readiness');
  perform private.must(c.recommendation is not null, 'Wait for your advisor''s recommendation', '55000');
  perform private.decision(p_case, 'student_choice', case when p_proceed then 'proceed' else 'decline' end, null);
  perform private.finish_tasks(p_case, 'choose');
  if p_proceed then
    update public.cases set stage = 'onboarding', student_choice = 'proceed' where id = p_case;
    perform private.event(p_case, 'onboarding', 'Chose to go ahead');
    perform private.give_task(p_case, c.student_id, 'statement', 'Sign the Statement of Authenticity', 'Also pay the PLAR fee with TRU', 'ready', 14);
    perform private.give_task(p_case, c.advisor_id, 'onboarding', private.student_name(p_case) || ' · Send payment details and register', 'Mark the fee and registration when done', 'ready', 5);
  else
    update public.cases set stage = 'closed', student_choice = 'decline', closed_at = now(), closed_reason = 'withdrawn' where id = p_case;
    perform private.event(p_case, 'readiness', 'Chose not to go ahead for now');
  end if;
end;
$$;

-- Opens the portfolio once the fee, registration and statement are all in.
create function private.finish_onboarding(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; w smallint;
begin
  select * into c from public.cases where id = p_case;
  if c.stage = 'onboarding' and c.fee_paid_at is not null and c.registered_at is not null and c.statement_signed_at is not null then
    select portfolio_weeks into w from public.workflow_settings;
    update public.cases set stage = 'portfolio', due_on = current_date + (w * 7) where id = p_case;
    perform private.add_checklist(p_case);
    perform private.finish_tasks(p_case, 'statement', 'onboarding');
    perform private.event(p_case, 'portfolio', 'Portfolio opened', w || ' weeks to build it');
    perform private.give_task(p_case, c.student_id, 'build', 'Start building your portfolio', 'Send one or two parts early for feedback', 'todo', 42);
  end if;
end;
$$;

create function public.advisor_update_onboarding(p_case uuid, p_fee boolean, p_registered boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'onboarding');
  update public.cases set
    fee_paid_at = case when p_fee then coalesce(fee_paid_at, now()) end,
    registered_at = case when p_registered then coalesce(registered_at, now()) end
  where id = p_case;
  if p_fee and c.fee_paid_at is null then perform private.event(p_case, 'onboarding', 'Fee received'); end if;
  if p_registered and c.registered_at is null then perform private.event(p_case, 'onboarding', 'Registered with Records'); end if;
  perform private.finish_onboarding(p_case);
end;
$$;

create function public.student_sign_statement(p_case uuid, p_name text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.is_case_student(p_case), 'Only the student can sign');
  c := private.at_stage(p_case, 'onboarding');
  perform private.must(lower(trim(coalesce(p_name, ''))) = lower(private.student_name(p_case)), 'Type your full name exactly as it appears on your account', '22023');
  update public.cases set statement_signed_at = now(), statement_name = trim(p_name) where id = p_case and statement_signed_at is null;
  perform private.finish_tasks(p_case, 'statement');
  perform private.event(p_case, 'onboarding', 'Statement of Authenticity signed');
  perform private.finish_onboarding(p_case);
end;
$$;

-- ---------------------------------------------------------------------------
-- Portfolio and feedback
-- ---------------------------------------------------------------------------
create function private.snapshot_documents(p_case uuid, p_status text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.document_versions (document_id, case_id, version, content, file_path)
  select id, case_id, version, content, file_path from public.documents where case_id = p_case
  on conflict (document_id, version) do update set content = excluded.content, file_path = excluded.file_path, saved_at = now();
  update public.documents set status = p_status, version = version + 1, locked = true where case_id = p_case;
$$;

create function public.student_request_feedback(p_case uuid, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; v_kind text;
begin
  perform private.must(private.is_case_student(p_case), 'Only the student can send the portfolio');
  c := private.at_stage(p_case, 'portfolio');
  perform private.must(exists (select 1 from public.documents where case_id = p_case and kind = 'demonstration' and length(content) > 0 or (case_id = p_case and kind = 'demonstration' and file_path is not null)),
                       'Add at least one part of your Demonstration of Learning first', '22023');
  v_kind := case when exists (select 1 from public.feedback_rounds where case_id = p_case and kind = 'detailed') then 'second' else 'detailed' end;
  perform private.must(not exists (select 1 from public.feedback_rounds where case_id = p_case and kind = v_kind and status = 'released'),
                       'You''ve had both feedback rounds. Submit your final portfolio when it''s ready.', '55000');
  insert into public.feedback_rounds (case_id, kind, student_note) values (p_case, v_kind, nullif(trim(coalesce(p_note, '')), ''));
  perform private.snapshot_documents(p_case, 'submitted');
  update public.cases set stage = 'feedback' where id = p_case;
  perform private.finish_tasks(p_case, 'build', 'revise');
  perform private.event(p_case, 'feedback', case v_kind when 'detailed' then 'Sent for the first, detailed feedback' else 'Sent for the second feedback round' end);
  perform private.give_task(p_case, c.advisor_id, 'feedback', private.student_name(p_case) || case v_kind when 'detailed' then ' · Detailed feedback' else ' · Second feedback round' end, 'Read the portfolio and release your comments', 'review', 10);
end;
$$;

create function public.student_submit_final(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.is_case_student(p_case), 'Only the student can submit the portfolio');
  c := private.at_stage(p_case, 'portfolio');
  perform private.must(c.sections_done >= c.sections_total, 'Finish every section first', '22023');
  insert into public.feedback_rounds (case_id, kind) values (p_case, 'final');
  perform private.snapshot_documents(p_case, 'final');
  update public.cases set stage = 'feedback', submitted_at = now() where id = p_case;
  perform private.finish_tasks(p_case, 'build', 'revise');
  perform private.event(p_case, 'feedback', 'Final portfolio submitted');
  perform private.give_task(p_case, c.advisor_id, 'feedback', private.student_name(p_case) || ' · Final check', 'Work through the checklist, then send for approval', 'review', 7);
end;
$$;

create function public.advisor_release_feedback(p_case uuid, p_summary text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; r public.feedback_rounds;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'feedback');
  select * into r from public.feedback_rounds where case_id = p_case and status = 'requested' order by requested_at desc limit 1;
  perform private.must(r.id is not null, 'There is no open feedback round', '55000');
  perform private.must(length(trim(coalesce(p_summary, ''))) > 0, 'Write a short summary for the student', '22023');
  update public.feedback_comments set state = 'dismissed' where round_id = r.id and state = 'suggested';
  update public.feedback_rounds set status = 'released', summary = p_summary, released_at = now(), released_by = (select auth.uid()) where id = r.id;
  update public.documents set locked = false, status = 'draft' where case_id = p_case;
  update public.cases set stage = 'portfolio', submitted_at = case when r.kind = 'final' then null else submitted_at end,
         due_on = case when r.kind = 'final' then greatest(due_on, current_date + 14) else due_on end where id = p_case;
  perform private.finish_tasks(p_case, 'feedback');
  perform private.event(p_case, 'feedback', case r.kind when 'detailed' then 'Detailed feedback is ready' when 'second' then 'Second feedback is ready' else 'Changes asked for before approval' end);
  perform private.give_task(p_case, c.student_id, 'revise', 'Read your feedback and revise', 'Your sections are open for changes again', 'ready', 21);
end;
$$;

create function public.student_mark_comment(p_comment uuid, p_done boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.feedback_comments f set resolved = p_done
  where f.id = p_comment and f.state = 'kept' and private.is_case_student(f.case_id) and private.round_released(f.round_id);
  if not found then raise exception 'That comment isn''t yours to mark' using errcode = '42501'; end if;
end;
$$;

create function public.advisor_send_for_approval(p_case uuid, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; r public.feedback_rounds;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'feedback');
  select * into r from public.feedback_rounds where case_id = p_case and kind = 'final' and status = 'requested' order by requested_at desc limit 1;
  perform private.must(r.id is not null, 'The student hasn''t submitted the final portfolio yet', '55000');
  perform private.must(not exists (select 1 from public.checklist_items where case_id = p_case and state = 'open'), 'Finish the checklist first', '22023');
  update public.feedback_rounds set status = 'released', summary = coalesce(nullif(trim(p_note), ''), 'Ready for assessment.'), released_at = now(), released_by = (select auth.uid()) where id = r.id;
  update public.cases set stage = 'approval' where id = p_case;
  perform private.finish_tasks(p_case, 'feedback');
  perform private.event(p_case, 'approval', 'Sent for approval');
  perform private.event(p_case, 'approval', 'Advisor''s note for approval', p_note, 'staff');
  perform private.task_for_holders(p_case, 'approve', 'approve', private.student_name(p_case) || ' · Approve for assessment', 'Advisor checklist complete', 5);
end;
$$;

create function public.student_request_extension(p_case uuid, p_weeks integer, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.is_case_student(p_case), 'Only the student can ask');
  c := private.at_stage(p_case, 'portfolio', 'feedback');
  perform private.must(length(trim(coalesce(p_reason, ''))) > 0, 'Say why you need more time', '22023');
  perform private.must(not exists (select 1 from public.extensions where case_id = p_case and status in ('requested', 'approved')), 'You''ve already asked for an extension', '55000');
  insert into public.extensions (case_id, weeks, reason) values (p_case, p_weeks, trim(p_reason));
  perform private.event(p_case, 'portfolio', 'Asked for an extension', p_weeks || ' weeks');
  perform private.give_task(p_case, c.advisor_id, 'extension', private.student_name(p_case) || ' · Extension request', p_weeks || ' weeks', 'ready', 5);
end;
$$;

create function public.advisor_decide_extension(p_extension uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare e public.extensions;
begin
  select * into e from public.extensions where id = p_extension and status = 'requested' for update;
  perform private.must(e.id is not null, 'That request is already decided', '55000');
  perform private.must_advise(e.case_id);
  update public.extensions set status = case when p_approve then 'approved' else 'declined' end, decided_by = (select auth.uid()), decided_at = now() where id = p_extension;
  if p_approve then update public.cases set due_on = due_on + (e.weeks * 7) where id = e.case_id; end if;
  perform private.finish_tasks(e.case_id, 'extension');
  perform private.event(e.case_id, 'portfolio', case when p_approve then 'Extension approved' else 'Extension declined' end, e.weeks || ' weeks');
end;
$$;

-- ---------------------------------------------------------------------------
-- Approval and assignment (whoever holds the step in workflow settings)
-- ---------------------------------------------------------------------------
create function public.office_approve(p_case uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.holds('approve'), 'You don''t hold the approval step');
  c := private.at_stage(p_case, 'approval');
  perform private.must(c.approved_at is null, 'Already approved', '55000');
  perform private.must(p_approve or length(trim(coalesce(p_note, ''))) > 0, 'Say what needs to change', '22023');
  perform private.decision(p_case, 'approval', case when p_approve then 'approved' else 'returned' end, p_note);
  perform private.finish_tasks(p_case, 'approve');
  if p_approve then
    update public.cases set approved_at = now() where id = p_case;
    perform private.event(p_case, 'approval', 'Approved for assessment');
    perform private.task_for_holders(p_case, 'assign', 'assign', private.student_name(p_case) || ' · Choose two assessors', 'Approved and ready', 4);
  else
    insert into public.feedback_rounds (case_id, kind) values (p_case, 'final');
    update public.cases set stage = 'feedback' where id = p_case;
    update public.checklist_items set state = 'open' where case_id = p_case and state = 'issue';
    perform private.event(p_case, 'approval', 'Returned to the advisor', p_note, 'staff');
    perform private.give_task(p_case, c.advisor_id, 'feedback', private.student_name(p_case) || ' · Returned from approval', p_note, 'review', 5);
  end if;
end;
$$;

create function public.office_assign(p_case uuid, p_chair uuid, p_writer uuid, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.holds('assign'), 'You don''t hold the assignment step');
  c := private.at_stage(p_case, 'approval');
  perform private.must(c.approved_at is not null, 'Approve the portfolio first', '55000');
  perform private.must(p_chair is distinct from p_writer, 'Choose two different assessors', '22023');
  perform private.must((select count(*) from public.role_assignments where user_id in (p_chair, p_writer) and role = 'assessor') = 2, 'Both must be assessors', '22023');
  perform private.must(c.advisor_id is null or c.advisor_id not in (p_chair, p_writer), 'The case''s advisor can''t assess it', '22023');
  delete from public.case_assessors where case_id = p_case;
  insert into public.case_assessors (case_id, assessor_id, role) values (p_case, p_chair, 'chair'), (p_case, p_writer, 'writer');
  insert into public.rating_sheets (case_id, assessor_id) values (p_case, p_chair), (p_case, p_writer) on conflict do nothing;
  update public.cases set stage = 'assessment' where id = p_case;
  perform private.decision(p_case, 'assignment', 'assigned', p_note);
  perform private.finish_tasks(p_case, 'assign');
  perform private.event(p_case, 'assessment', 'Two assessors chosen');
  perform private.give_task(p_case, p_chair, 'rate', private.student_name(p_case) || ' · Rate the portfolio', 'Chair · private until you both submit', 'ready', 14);
  perform private.give_task(p_case, p_writer, 'rate', private.student_name(p_case) || ' · Rate the portfolio', 'Writer · private until you both submit', 'ready', 14);
end;
$$;

-- ---------------------------------------------------------------------------
-- Assessment, interview, report
-- ---------------------------------------------------------------------------
create function public.assessor_submit_ratings(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; n integer;
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  c := private.at_stage(p_case, 'assessment');
  select count(*) into n from public.criteria k
  where (case c.pathway when 'competency' then k.kind = 'competency' else k.course_id in (select course_id from public.case_courses where case_id = p_case) end)
    and not exists (select 1 from public.ratings r where r.case_id = p_case and r.assessor_id = (select auth.uid()) and r.criterion_id = k.id and (r.value_lower is not null or r.value_upper is not null));
  perform private.must(n = 0, n || ' still to rate', '22023');
  update public.rating_sheets set submitted_at = now() where case_id = p_case and assessor_id = (select auth.uid()) and submitted_at is null;
  if not found then raise exception 'You''ve already submitted' using errcode = '55000'; end if;
  update public.tasks set status = 'done' where case_id = p_case and kind = 'rate' and assignee_id = (select auth.uid());
  perform private.event(p_case, 'assessment', 'An assessor submitted their ratings', null, 'panel');
  if private.both_rated(p_case) then
    perform private.event(p_case, 'assessment', 'Both assessors have submitted', null, 'staff');
    insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
      select p_case, assessor_id, 'prepare', private.student_name(p_case) || ' · Compare and prepare questions', 'You can both see each other''s ratings now', 'ready', current_date + 7 from public.case_assessors where case_id = p_case;
  end if;
end;
$$;

create function public.assessor_ready(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  c := private.at_stage(p_case, 'assessment');
  perform private.must(private.both_rated(p_case), 'Both assessors need to submit first', '55000');
  update public.rating_sheets set ready_at = coalesce(ready_at, now()) where case_id = p_case and assessor_id = (select auth.uid());
  update public.tasks set status = 'done' where case_id = p_case and kind = 'prepare' and assignee_id = (select auth.uid());
  if not exists (select 1 from public.rating_sheets where case_id = p_case and ready_at is null) then
    update public.cases set stage = 'interview' where id = p_case;
    perform private.event(p_case, 'interview', 'Ready for your interview');
    perform private.give_task(p_case, c.advisor_id, 'book', private.student_name(p_case) || ' · Book the interview', 'Student, two assessors and you', 'ready', 5);
  end if;
end;
$$;

create function public.advisor_book_interview(p_case uuid, p_at timestamptz, p_mode public.interview_mode, p_minutes integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; v_when text := to_char(p_at at time zone 'America/Vancouver', 'FMMonth FMDD, FMHH12:MI am');
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'interview');
  perform private.must(p_at > now(), 'Choose a time in the future', '22023');
  update public.interviews set status = 'cancelled' where case_id = p_case and status = 'scheduled';
  insert into public.interviews (case_id, scheduled_at, duration_minutes, mode, booked_by) values (p_case, p_at, p_minutes, p_mode, (select auth.uid()));
  perform private.finish_tasks(p_case, 'book', 'attend', 'interview');
  perform private.event(p_case, 'interview', 'Interview booked', v_when);
  perform private.give_task(p_case, c.student_id, 'attend', 'Your interview', v_when, 'todo', (p_at::date - current_date));
  perform private.give_task(p_case, c.advisor_id, 'identity', private.student_name(p_case) || ' · Confirm identity and connect the call', v_when, 'todo', (p_at::date - current_date));
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
    select p_case, assessor_id, 'interview', private.student_name(p_case) || ' · Interview', v_when, 'todo', p_at::date from public.case_assessors where case_id = p_case;
end;
$$;

create function public.advisor_confirm_identity(p_case uuid, p_status text, p_method text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must_advise(p_case);
  perform private.at_stage(p_case, 'interview');
  perform private.must(p_status in ('confirmed', 'unable'), 'Choose an outcome', '22023');
  update public.interviews set identity_status = p_status, identity_method = p_method, identity_by = (select auth.uid()), identity_at = now() where case_id = p_case and status = 'scheduled';
  if not found then raise exception 'Book the interview first' using errcode = '55000'; end if;
  perform private.finish_tasks(p_case, 'identity');
  perform private.event(p_case, 'interview', case p_status when 'confirmed' then 'Identity confirmed' else 'Identity could not be confirmed' end, p_method, 'staff');
end;
$$;

create function public.assessor_complete_interview(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; i public.interviews;
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  c := private.at_stage(p_case, 'interview');
  select * into i from public.interviews where case_id = p_case and status = 'scheduled' limit 1;
  perform private.must(i.id is not null, 'The interview isn''t booked yet', '55000');
  perform private.must(i.identity_status = 'confirmed', 'The advisor needs to confirm the student''s identity first', '55000');
  update public.interviews set status = 'completed' where id = i.id;
  update public.cases set stage = 'report' where id = p_case;
  insert into public.reports (case_id) values (p_case) on conflict do nothing;
  insert into public.case_awards (case_id) values (p_case) on conflict do nothing;
  perform private.finish_tasks(p_case, 'attend', 'interview');
  perform private.event(p_case, 'interview', 'Interview completed');
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
    select p_case, assessor_id, 'report', private.student_name(p_case) || case role when 'writer' then ' · Agree ratings and write the report' else ' · Agree the final ratings' end, 'Due within a week of the interview', 'ready', current_date + 7 from public.case_assessors where case_id = p_case;
end;
$$;

create function public.assessor_set_award(p_case uuid, p_lower integer, p_upper integer, p_courses text[], p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  c := private.at_stage(p_case, 'report');
  perform private.must(not private.report_submitted(p_case), 'The report is already submitted', '55000');
  perform private.must(length(trim(coalesce(p_reason, ''))) > 0, 'Record your reasons', '22023');
  perform private.must(coalesce(p_lower, 0) between 0 and coalesce(c.room_lower, 0) and coalesce(p_upper, 0) between 0 and coalesce(c.room_upper, 0), 'That is more credit than the program has room for', '22023');
  update public.case_awards set recommended_lower = coalesce(p_lower, 0), recommended_upper = coalesce(p_upper, 0), recommended_courses = coalesce(p_courses, '{}'),
         recommended_reason = trim(p_reason), recommended_at = now() where case_id = p_case;
end;
$$;

create function public.assessor_send_to_chair(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; n integer;
begin
  perform private.must(exists (select 1 from public.case_assessors where case_id = p_case and assessor_id = (select auth.uid()) and role = 'writer'), 'The writer sends the draft');
  c := private.at_stage(p_case, 'report');
  select count(*) into n from public.criteria k
  where (case c.pathway when 'competency' then k.kind = 'competency' else k.course_id in (select course_id from public.case_courses where case_id = p_case) end)
    and not exists (select 1 from public.final_ratings r where r.case_id = p_case and r.criterion_id = k.id and (r.value_lower is not null or r.value_upper is not null));
  perform private.must(n = 0, n || ' final ratings still to agree', '22023');
  perform private.must(exists (select 1 from public.case_awards where case_id = p_case and recommended_at is not null), 'Record the recommended credit first', '22023');
  perform private.must(exists (select 1 from public.reports where case_id = p_case and length(coalesce(sections ->> 'summary', '')) > 40), 'Write the report first', '22023');
  update public.reports set status = 'chair_review' where case_id = p_case and status in ('drafting', 'returned');
  if not found then raise exception 'The report isn''t in draft' using errcode = '55000'; end if;
  update public.tasks set status = 'done' where case_id = p_case and kind = 'report';
  perform private.event(p_case, 'report', 'Draft report sent to the chair', null, 'panel');
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
    select p_case, assessor_id, 'chair', private.student_name(p_case) || ' · Review the report', 'The writer''s draft is ready', 'review', current_date + 3 from public.case_assessors where case_id = p_case and role = 'chair';
end;
$$;

create function public.assessor_chair_decide(p_case uuid, p_submit boolean, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(exists (select 1 from public.case_assessors where case_id = p_case and assessor_id = (select auth.uid()) and role = 'chair'), 'The chair reviews the draft');
  c := private.at_stage(p_case, 'report');
  perform private.must(exists (select 1 from public.reports where case_id = p_case and status = 'chair_review'), 'The draft isn''t with you', '55000');
  perform private.finish_tasks(p_case, 'chair');
  if p_submit then
    update public.reports set status = 'submitted', submitted_at = now(), chair_note = nullif(trim(coalesce(p_note, '')), '') where case_id = p_case;
    update public.cases set stage = 'review' where id = p_case;
    perform private.event(p_case, 'review', 'Assessment report submitted', null, 'staff');
    perform private.event(p_case, 'review', 'Assessment finished. Your result is being reviewed');
    perform private.give_task(p_case, c.advisor_id, 'log', private.student_name(p_case) || ' · Log the report', 'Check it opened and is complete', 'ready', 3);
  else
    perform private.must(length(trim(coalesce(p_note, ''))) > 0, 'Say what to change', '22023');
    update public.reports set status = 'returned', chair_note = p_note where case_id = p_case;
    perform private.event(p_case, 'report', 'Chair asked for changes to the draft', null, 'panel');
    insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
      select p_case, assessor_id, 'report', private.student_name(p_case) || ' · Revise the report', p_note, 'review', current_date + 3 from public.case_assessors where case_id = p_case and role = 'writer';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Review, decision, release, credit
-- ---------------------------------------------------------------------------
create function public.advisor_log_report(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must_advise(p_case);
  perform private.at_stage(p_case, 'review');
  update public.reports set logged_at = now(), logged_by = (select auth.uid()) where case_id = p_case and logged_at is null;
  if not found then raise exception 'Already logged' using errcode = '55000'; end if;
  perform private.finish_tasks(p_case, 'log');
  perform private.event(p_case, 'review', 'Report logged', null, 'staff');
  perform private.task_for_holders(p_case, 'review', 'review_report', private.student_name(p_case) || ' · Review the report', 'Complete, and does the award match the story?', 5);
end;
$$;

create function public.office_review_report(p_case uuid, p_endorse boolean, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.holds('review'), 'You don''t hold the report review step');
  perform private.at_stage(p_case, 'review');
  perform private.must(exists (select 1 from public.reports where case_id = p_case and logged_at is not null), 'The advisor hasn''t logged the report yet', '55000');
  perform private.must(p_endorse or length(trim(coalesce(p_note, ''))) > 0, 'Say what needs to change', '22023');
  perform private.decision(p_case, 'report_review', case when p_endorse then 'endorsed' else 'returned' end, p_note);
  perform private.finish_tasks(p_case, 'review_report');
  if p_endorse then
    update public.reports set status = 'endorsed', endorsed_at = now(), endorsed_by = (select auth.uid()), office_note = p_note where case_id = p_case;
    update public.cases set stage = 'decision' where id = p_case;
    perform private.event(p_case, 'decision', 'Report endorsed', null, 'staff');
    perform private.task_for_holders(p_case, 'decide', 'decide', private.student_name(p_case) || ' · Final credit decision', 'Report endorsed', 5);
  else
    update public.reports set status = 'returned', office_note = p_note, logged_at = null, logged_by = null where case_id = p_case;
    update public.cases set stage = 'report' where id = p_case;
    perform private.event(p_case, 'report', 'Report returned to the assessors', p_note, 'panel');
    insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
      select p_case, assessor_id, 'report', private.student_name(p_case) || ' · Revise the report', p_note, 'review', current_date + 5 from public.case_assessors where case_id = p_case and role = 'writer';
  end if;
end;
$$;

create function public.office_decide(p_case uuid, p_lower integer, p_upper integer, p_courses text[], p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.holds('decide'), 'You don''t hold the final decision');
  c := private.at_stage(p_case, 'decision');
  perform private.must((select decided_at from public.case_awards where case_id = p_case) is null, 'Already decided', '55000');
  perform private.must(length(trim(coalesce(p_reason, ''))) > 0, 'Record your reasons', '22023');
  perform private.must(coalesce(p_lower, 0) between 0 and coalesce(c.room_lower, 0) and coalesce(p_upper, 0) between 0 and coalesce(c.room_upper, 0), 'That is more credit than the program has room for', '22023');
  update public.case_awards set final_lower = coalesce(p_lower, 0), final_upper = coalesce(p_upper, 0), final_courses = coalesce(p_courses, '{}'),
         final_reason = trim(p_reason), decided_by = (select auth.uid()), decided_at = now() where case_id = p_case;
  perform private.decision(p_case, 'final', coalesce(p_lower, 0) || ' lower, ' || coalesce(p_upper, 0) || ' upper', p_reason);
  perform private.finish_tasks(p_case, 'decide');
  perform private.event(p_case, 'decision', 'Final decision recorded', null, 'office');
  perform private.task_for_holders(p_case, 'release', 'release', private.student_name(p_case) || ' · Release the result', 'Decided', 2);
end;
$$;

create function public.office_release(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.holds('release'), 'You don''t hold the release step');
  c := private.at_stage(p_case, 'decision');
  perform private.must((select decided_at from public.case_awards where case_id = p_case) is not null, 'The decision isn''t recorded yet', '55000');
  update public.cases set stage = 'credit', released_at = now() where id = p_case;
  perform private.decision(p_case, 'release', 'released', null);
  perform private.finish_tasks(p_case, 'release');
  perform private.event(p_case, 'credit', 'Your result is ready');
  perform private.give_task(p_case, c.student_id, 'result', 'Read your result', 'Your report and credit award', 'ready', null);
  perform private.give_task(p_case, c.advisor_id, 'credit', private.student_name(p_case) || ' · Ask Records to enter the credit', 'The request is prepared for you', 'ready', 3);
end;
$$;

create function public.advisor_credit_step(p_case uuid, p_step text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'credit');
  if p_step = 'requested' then
    update public.cases set credit_requested_at = coalesce(credit_requested_at, now()) where id = p_case;
    perform private.event(p_case, 'credit', 'Credit request sent to Records');
  elsif p_step = 'recorded' then
    perform private.must(c.credit_requested_at is not null, 'Send the request to Records first', '55000');
    update public.cases set credit_recorded_at = now(), stage = 'closed', closed_at = now(), closed_reason = 'completed' where id = p_case;
    perform private.finish_tasks(p_case, 'credit');
    perform private.event(p_case, 'credit', 'Credit recorded on your transcript');
  else
    raise exception 'Unknown step' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The student's result, concerns, and what admins may see
-- ---------------------------------------------------------------------------
create function public.my_result(p_case uuid)
returns table (released_at timestamptz, final_lower smallint, final_upper smallint, final_courses text[], report jsonb, ratings jsonb)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.must(private.is_case_student(p_case), 'This isn''t your case');
  return query
  select c.released_at, a.final_lower, a.final_upper, a.final_courses, r.sections,
         (select jsonb_agg(jsonb_build_object('code', k.code, 'title', k.title, 'lower', f.value_lower, 'upper', f.value_upper) order by k.course_id nulls first, k.position)
          from public.final_ratings f join public.criteria k on k.id = f.criterion_id where f.case_id = p_case)
  from public.cases c join public.case_awards a on a.case_id = c.id join public.reports r on r.case_id = c.id
  where c.id = p_case and c.released_at is not null;
end;
$$;

-- How many assessors have submitted (0 to 2), without showing anything they wrote.
create function public.rating_progress(p_case uuid)
returns integer language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.must(private.staff_on_case(p_case), 'You aren''t on this case');
  return (select count(*)::int from public.rating_sheets where case_id = p_case and submitted_at is not null);
end;
$$;

create function public.raise_concern(p_case uuid, p_kind text, p_detail text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  select * into c from public.cases where id = p_case;
  if p_kind = 'appeal' then
    perform private.must(private.is_case_student(p_case) and c.released_at is not null, 'You can appeal once your result is released');
    perform private.must(not exists (select 1 from public.concerns where case_id = p_case and kind = 'appeal'), 'You''ve already appealed', '55000');
  else
    perform private.must(private.staff_on_case(p_case), 'You aren''t on this case');
  end if;
  perform private.must(length(trim(coalesce(p_detail, ''))) > 0, 'Describe it in a sentence or two', '22023');
  insert into public.concerns (case_id, kind, detail, raised_by) values (p_case, p_kind, trim(p_detail), (select auth.uid()));
  perform private.event(p_case, 'concern', case p_kind when 'appeal' then 'Appeal received' else 'Concern raised' end, null, case p_kind when 'appeal' then 'everyone' else 'office' end);
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
    select p_case, user_id, 'concern', private.student_name(p_case) || case p_kind when 'appeal' then ' · Appeal' else ' · Concern' end, left(trim(p_detail), 120), 'review', current_date + 3 from public.role_assignments where role = 'director';
end;
$$;

create function public.director_update_concern(p_concern uuid, p_status text, p_resolution text)
returns void language plpgsql security definer set search_path = ''
as $$
declare k public.concerns;
begin
  perform private.must(private.has_role('director'), 'Only the director can do this');
  perform private.must(p_status in ('in_review', 'resolved'), 'Choose a status', '22023');
  perform private.must(p_status <> 'resolved' or length(trim(coalesce(p_resolution, ''))) > 0, 'Record how it was resolved', '22023');
  update public.concerns set status = p_status, resolution = coalesce(nullif(trim(coalesce(p_resolution, '')), ''), resolution), resolved_at = case when p_status = 'resolved' then now() end
  where id = p_concern returning * into k;
  perform private.must(k.id is not null, 'That concern doesn''t exist', 'P0002');
  if p_status = 'resolved' then
    perform private.finish_tasks(k.case_id, 'concern');
    perform private.event(k.case_id, 'concern', case k.kind when 'appeal' then 'Appeal resolved' else 'Concern resolved' end, null, case k.kind when 'appeal' then 'everyone' else 'office' end);
  end if;
end;
$$;

-- Admins see where cases are, not what's in them.
create function public.admin_case_status()
returns table (reference text, student text, advisor text, program text, pathway text, stage public.case_stage, started_on date, due_on date, updated_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select c.reference, s.full_name, a.full_name, p.code, c.pathway, c.stage, c.started_on, c.due_on, c.updated_at
  from public.cases c join public.profiles s on s.id = c.student_id left join public.profiles a on a.id = c.advisor_id join public.programs p on p.id = c.program_id
  order by c.updated_at desc;
end;
$$;

create function public.admin_ai_usage()
returns table (id uuid, created_at timestamptz, feature text, model text, status text, person text, reference text, tokens_in integer, tokens_out integer, cost numeric, duration_ms integer, masked_count integer, human_action text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select r.id, r.created_at, r.feature, r.model, r.status, p.full_name, c.reference, r.tokens_in, r.tokens_out, r.cost, r.duration_ms, r.masked_count, r.human_action
  from public.ai_runs r join public.cases c on c.id = r.case_id left join public.profiles p on p.id = r.created_by
  order by r.created_at desc limit 500;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call these: signed-in people (each function checks the rest itself)
-- ---------------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('student_start_case', 'advisor_add_student', 'advisor_claim_case', 'advisor_record_credit_room', 'student_submit_questionnaire',
        'advisor_recommend', 'student_choose', 'advisor_update_onboarding', 'student_sign_statement', 'student_request_feedback', 'student_submit_final', 'advisor_release_feedback',
        'student_mark_comment', 'advisor_send_for_approval', 'student_request_extension', 'advisor_decide_extension', 'office_approve', 'office_assign', 'assessor_submit_ratings',
        'assessor_ready', 'advisor_book_interview', 'advisor_confirm_identity', 'assessor_complete_interview', 'assessor_set_award', 'assessor_send_to_chair', 'assessor_chair_decide',
        'advisor_log_report', 'office_review_report', 'office_decide', 'office_release', 'advisor_credit_step', 'my_result', 'rating_progress', 'raise_concern',
        'director_update_concern', 'admin_case_status', 'admin_ai_usage'))
      or (n.nspname = 'private' and p.proname in ('at_stage', 'must', 'must_advise', 'event', 'give_task', 'finish_tasks', 'decision', 'task_for_holders', 'student_name', 'advisor_of',
        'next_reference', 'add_checklist', 'create_student_account', 'open_case', 'finish_onboarding', 'snapshot_documents'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end;
$$;
