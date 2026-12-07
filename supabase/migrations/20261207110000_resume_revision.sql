-- After the advisor's recommendation, the student either continues with what they sent, or sends a new resume.
-- A new resume puts the case back with the advisor for a fresh recommendation (the questionnaire stays as sent).

alter table public.cases add column recommended_at timestamptz;
comment on column public.cases.recommended_at is 'When the advisor last sent a recommendation. A resume changed after this can be sent back for another look.';

update public.cases c set recommended_at = d.at
from (select case_id, max(created_at) as at from public.case_decisions where kind = 'recommendation' group by case_id) d
where d.case_id = c.id and c.recommendation is not null;

create or replace function public.advisor_recommend(p_case uuid, p_recommendation text, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must_advise(p_case);
  c := private.at_stage(p_case, 'readiness');
  perform private.must(p_recommendation in ('proceed', 'strengthen', 'not_now'), 'Choose a recommendation', '22023');
  perform private.must(length(trim(coalesce(p_note, ''))) > 0, 'Write a note for the student', '22023');
  perform private.must(exists (select 1 from public.questionnaire_responses where case_id = p_case and submitted_at is not null), 'The student hasn''t sent the questionnaire yet', '55000');
  update public.cases set recommendation = p_recommendation, recommendation_note = p_note, recommended_at = now() where id = p_case;
  perform private.decision(p_case, 'recommendation', p_recommendation, p_note);
  perform private.finish_tasks(p_case, 'recommend');
  perform private.event(p_case, 'readiness', 'Your advisor sent a recommendation');
  perform private.give_task(p_case, c.student_id, 'choose', 'Read your advisor''s recommendation', 'Continue with what you sent, or send a new resume', 'ready', 14);
end;
$$;

-- The student has replaced their resume since the recommendation, and asks the advisor to look again.
create function public.student_send_new_resume(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  perform private.must(private.is_case_student(p_case), 'Only the student can send this');
  c := private.at_stage(p_case, 'readiness');
  perform private.must(c.recommendation is not null, 'Your advisor hasn''t sent a recommendation yet', '55000');
  perform private.must(exists (
    select 1 from public.documents where case_id = p_case and kind = 'resume' and file_path is not null
      and updated_at > coalesce(c.recommended_at, '-infinity')
  ), 'Upload your new resume first', '22023');
  update public.cases set recommendation = null, recommendation_note = null, recommended_at = null where id = p_case;
  perform private.decision(p_case, 'student_choice', 'new_resume', null);
  perform private.finish_tasks(p_case, 'choose');
  perform private.event(p_case, 'readiness', 'Sent a new resume', 'The advisor looks again and sends a new recommendation.');
  perform private.give_task(p_case, c.advisor_id, 'recommend', private.student_name(p_case) || ' · New resume: recommend again', 'The student sent a new resume after your recommendation', 'ready', 5);
end;
$$;

revoke all on function public.student_send_new_resume(uuid) from public, anon;
grant execute on function public.student_send_new_resume(uuid) to authenticated;
