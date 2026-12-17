-- The question board: after rating privately, the two assessors agree the final interview questions on one shared
-- board (Compare and prepare), on their own or together, and each locks them. When both have locked, the case moves
-- to the interview step. Either can plan a meeting (a time, and a link to their own Zoom or Teams call), comment on
-- the board, flag questions to discuss, or ask the office (Manager or Director) to settle a disagreement.
-- Deadlines (rating, prep, booking, the interview window, the report) are set by an admin on Admin → Workflow.
-- Design: Resources/docs/21-question-board-and-ai-interview.md.

-- ---------------------------------------------------------------------------
-- 1. Settings: deadlines, and who settles disagreements
-- ---------------------------------------------------------------------------
alter table public.workflow_settings
  add column deadlines jsonb not null default '{"rate":14,"prep":14,"book":5,"window":7,"report":7}'::jsonb;
comment on column public.workflow_settings.deadlines is 'Days allowed for each step: rate, prep (agree the questions), book (set up the interview), window (to take an AI interview), report.';
alter table public.workflow_settings alter column holders
  set default '{"approve":["manager"],"assign":["manager"],"review":["manager"],"decide":["director"],"release":["director","manager"],"settle":["manager","director"]}'::jsonb;
update public.workflow_settings set holders = holders || '{"settle":["manager","director"]}'::jsonb where not holders ? 'settle';
grant update (deadlines) on public.workflow_settings to authenticated;

-- Days allowed for a step, from the settings (with a sensible fallback).
create function private.days(p_key text)
returns integer language sql stable security definer set search_path = ''
as $$
  select greatest(1, least(120, coalesce((select (deadlines ->> p_key)::integer from public.workflow_settings where id = 1),
    case p_key when 'book' then 5 when 'window' then 7 when 'report' then 7 else 14 end)));
$$;
revoke all on function private.days(text) from public;
grant execute on function private.days(text) to authenticated, service_role;

-- Decisions about the questions (asked to settle, settled, reopened) and the interview set-up are kept too.
alter table public.case_decisions drop constraint case_decisions_kind_check;
alter table public.case_decisions add constraint case_decisions_kind_check
  check (kind in ('credit_room', 'recommendation', 'student_choice', 'approval', 'assignment', 'report_review', 'final', 'release', 'questions', 'interview'));

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
-- Where each question goes: the chair's or writer's question for its competency, reserve, a general question,
-- or the ice-breaker. Null: not used. "chosen" stays in step (true for the questions that will be asked).
alter table public.interview_questions
  add column slot text check (slot in ('chair', 'writer', 'reserve', 'general', 'icebreaker')),
  add column discuss boolean not null default false;

-- Questions already chosen keep being asked: per competency, the chair's own first, then the writer's, then reserve.
with ranked as (
  select q.id, q.criterion_id,
    row_number() over (partition by q.case_id, q.criterion_id order by (a.role = 'chair') desc nulls last, q.created_at) as n
  from public.interview_questions q left join public.case_assessors a on a.case_id = q.case_id and a.assessor_id = q.author_id
  where q.chosen
)
update public.interview_questions q
set slot = case when r.criterion_id is null then 'general' when r.n = 1 then 'chair' when r.n = 2 then 'writer' else 'reserve' end
from ranked r where r.id = q.id;

-- Each assessor's lock is rating_sheets.ready_at; board_seen_at says who has the board open now.
alter table public.rating_sheets add column board_seen_at timestamptz;
comment on column public.rating_sheets.ready_at is 'When this assessor locked the final questions (cleared if the questions change before both have locked).';

create table public.prep_boards (
  case_id uuid primary key references public.cases (id) on delete cascade,
  due_on date,
  meeting_at timestamptz,
  meeting_link text check (meeting_link is null or (meeting_link ~* '^https://\S{3,}$' and char_length(meeting_link) <= 500)),
  meeting_note text check (meeting_note is null or char_length(meeting_note) <= 500),
  meeting_by uuid references public.profiles (id) on delete set null,
  settle_requested_at timestamptz,
  settle_requested_by uuid references public.profiles (id) on delete set null,
  settle_reason text,
  settled_at timestamptz,
  settled_by uuid references public.profiles (id) on delete set null,
  settle_note text,
  updated_at timestamptz not null default now()
);
comment on table public.prep_boards is 'The assessors'' question board for a case: deadline, planned meeting and any request to settle. Changed only through functions.';
create index prep_boards_meeting_by_idx on public.prep_boards (meeting_by);
create index prep_boards_settle_requested_by_idx on public.prep_boards (settle_requested_by);
create index prep_boards_settled_by_idx on public.prep_boards (settled_by);

create table public.prep_comments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
comment on table public.prep_comments is 'Comments on the question board, by the assessors and whoever settles.';
create index prep_comments_case_id_idx on public.prep_comments (case_id, created_at);
create index prep_comments_author_id_idx on public.prep_comments (author_id);

alter table public.prep_boards enable row level security;
alter table public.prep_comments enable row level security;
revoke all on public.prep_boards, public.prep_comments from anon, authenticated;
grant select on public.prep_boards to authenticated;
grant select, delete on public.prep_comments to authenticated;
grant insert (case_id, body) on public.prep_comments to authenticated;

create policy "Boards: the panel and the office" on public.prep_boards for select to authenticated
  using (private.is_case_assessor(case_id) or (select private.sees_all_cases()));
create policy "Board comments: the panel once both have rated, and the office" on public.prep_comments for select to authenticated
  using ((private.is_case_assessor(case_id) and private.both_rated(case_id)) or (select private.sees_all_cases()));
create policy "Board comments: the panel or whoever settles, while preparing" on public.prep_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.case_stage_of(case_id) = 'assessment' and private.both_rated(case_id)
    and (private.is_case_assessor(case_id) or (select private.holds('settle'))));
create policy "Board comments: own, while preparing" on public.prep_comments for delete to authenticated
  using (author_id = (select auth.uid()) and private.case_stage_of(case_id) = 'assessment');

-- Questions: written and edited while preparing only (not during the interview any more). Where each goes, and
-- the "to discuss" flag, change only through the functions below.
drop policy "Questions: assessors add" on public.interview_questions;
drop policy "Questions: panel edits" on public.interview_questions;
drop policy "Questions: author removes" on public.interview_questions;
revoke update on public.interview_questions from authenticated;
grant update (body) on public.interview_questions to authenticated;
create policy "Questions: assessors add, while preparing" on public.interview_questions for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_case_assessor(case_id) and private.case_stage_of(case_id) = 'assessment');
create policy "Questions: author edits, while preparing" on public.interview_questions for update to authenticated
  using (author_id = (select auth.uid()) and private.case_stage_of(case_id) = 'assessment')
  with check (author_id = (select auth.uid()));
create policy "Questions: author removes, while preparing" on public.interview_questions for delete to authenticated
  using (author_id = (select auth.uid()) and private.case_stage_of(case_id) = 'assessment');

-- The new tables belong to the case: snapshots for testing take them too.
create or replace function private.case_tables()
returns text[] language sql immutable set search_path = ''
as $$
  select array['cases', 'case_assessors', 'case_courses', 'plan_courses', 'questionnaire_responses', 'documents', 'document_versions',
    'feedback_rounds', 'feedback_comments', 'checklist_items', 'messages', 'extensions', 'case_decisions', 'rating_sheets', 'ratings',
    'interview_questions', 'interviews', 'interview_notes', 'final_ratings', 'case_awards', 'reports', 'concerns', 'ai_runs', 'tasks', 'case_events',
    'prep_boards', 'prep_comments'];
$$;

-- Boards for cases already being prepared.
insert into public.prep_boards (case_id, due_on)
select id, current_date + 14 from public.cases where stage = 'assessment' and private.both_rated(id)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 3. Locks undo themselves when the questions change
-- ---------------------------------------------------------------------------
-- If anything about the questions changes after one assessor has locked, that lock is undone and they get a task
-- to look again: the final set is always one that both have locked.
create function private.questions_changed()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_case uuid := coalesce(new.case_id, old.case_id); r record;
begin
  if tg_op = 'UPDATE' and (new.body, new.slot, new.criterion_id, new.discuss) is not distinct from (old.body, old.slot, old.criterion_id, old.discuss) then
    return null;
  end if;
  if private.case_stage_of(v_case) is distinct from 'assessment' then return null; end if;
  for r in update public.rating_sheets set ready_at = null where case_id = v_case and ready_at is not null returning assessor_id loop
    perform private.finish_tasks(v_case, 'lock');
    perform private.give_task(v_case, r.assessor_id, 'lock', private.student_name(v_case) || ' · The questions changed: look again and lock',
      'Your lock was undone so you both lock the same questions', 'ready', 2);
    perform private.event(v_case, 'assessment', 'A lock on the questions was undone', 'The questions changed after it', 'panel');
  end loop;
  return null;
end;
$$;
revoke all on function private.questions_changed() from public;
create trigger interview_questions_changed after insert or update or delete on public.interview_questions
  for each row execute function private.questions_changed();

-- ---------------------------------------------------------------------------
-- 4. What the assessors and the office call
-- ---------------------------------------------------------------------------
-- The assessors on the board, or whoever holds the settle step.
create function private.must_prepare(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.is_case_assessor(p_case) or private.holds('settle'), 'Only this case''s assessors can do this');
  perform private.at_stage(p_case, 'assessment');
  perform private.must(private.both_rated(p_case), 'The board opens once you''ve both submitted your ratings', '55000');
  insert into public.prep_boards (case_id, due_on) values (p_case, current_date + private.days('prep')) on conflict do nothing;
end;
$$;
revoke all on function private.must_prepare(uuid) from public;

-- Where a question goes. p_slot: chair, writer or reserve (a competency's question), general or icebreaker
-- (a question not tied to one), or '' to leave it out. Each competency has one chair and one writer question,
-- and a case one ice-breaker: choosing a new one moves the old one to reserve.
create function public.board_place_question(p_question uuid, p_slot text)
returns void language plpgsql security definer set search_path = ''
as $$
declare q public.interview_questions; v_slot text := nullif(btrim(coalesce(p_slot, '')), '');
begin
  select * into q from public.interview_questions where id = p_question;
  perform private.must(q.id is not null, 'That question isn''t there any more', 'P0002');
  perform private.must_prepare(q.case_id);
  perform private.must(v_slot is null or (q.criterion_id is not null and v_slot in ('chair', 'writer', 'reserve'))
    or (q.criterion_id is null and v_slot in ('general', 'icebreaker', 'reserve')), 'That place doesn''t fit this question', '22023');
  if v_slot in ('chair', 'writer') then
    update public.interview_questions set slot = 'reserve', chosen = false
    where case_id = q.case_id and criterion_id = q.criterion_id and slot = v_slot and id <> q.id;
  elsif v_slot = 'icebreaker' then
    update public.interview_questions set slot = 'reserve', chosen = false where case_id = q.case_id and slot = 'icebreaker' and id <> q.id;
  end if;
  update public.interview_questions set slot = v_slot, chosen = coalesce(v_slot <> 'reserve', false) where id = q.id;
end;
$$;

-- Marks a question to talk through (or clears the mark).
create function public.board_flag_question(p_question uuid, p_discuss boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare q public.interview_questions;
begin
  select * into q from public.interview_questions where id = p_question;
  perform private.must(q.id is not null, 'That question isn''t there any more', 'P0002');
  perform private.must_prepare(q.case_id);
  update public.interview_questions set discuss = coalesce(p_discuss, false) where id = q.id;
end;
$$;

-- The case moves on once both have locked (or the office settles): the advisor sets up the interview.
create function private.questions_final(p_case uuid, p_title text)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases;
begin
  select * into c from public.cases where id = p_case;
  update public.cases set stage = 'interview' where id = p_case;
  update public.interview_questions set discuss = false where case_id = p_case and discuss;
  perform private.finish_tasks(p_case, 'prepare', 'lock', 'meeting', 'settle');
  perform private.event(p_case, 'assessment', p_title, null, 'staff');
  perform private.event(p_case, 'interview', 'Ready for your interview');
  perform private.give_task(p_case, c.advisor_id, 'book', private.student_name(p_case) || ' · Set up the interview', 'The assessors have locked the questions', 'ready', private.days('book'));
end;
$$;
revoke all on function private.questions_final(uuid, text) from public;

-- One assessor locks the final questions. With both locked, the case moves to the interview.
create function public.assessor_lock_questions(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_other uuid;
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  perform private.must_prepare(p_case);
  update public.rating_sheets set ready_at = now() where case_id = p_case and assessor_id = (select auth.uid()) and ready_at is null;
  if not found then raise exception 'You''ve already locked the questions' using errcode = '55000'; end if;
  update public.tasks set status = 'done' where case_id = p_case and kind in ('prepare', 'lock') and assignee_id = (select auth.uid()) and status <> 'done';
  if not exists (select 1 from public.rating_sheets where case_id = p_case and ready_at is null) then
    perform private.questions_final(p_case, 'Both assessors locked the questions');
  else
    select assessor_id into v_other from public.case_assessors where case_id = p_case and assessor_id <> (select auth.uid()) limit 1;
    perform private.event(p_case, 'assessment', 'An assessor locked the questions', null, 'panel');
    perform private.give_task(p_case, v_other, 'lock', private.student_name(p_case) || ' · Your co-assessor locked the questions: check and lock',
      'Or change them: their lock is undone if you do', 'ready', 3);
  end if;
end;
$$;

-- The old "I'm ready" button is now the lock.
create or replace function public.assessor_ready(p_case uuid)
returns void language sql security definer set search_path = ''
as $$ select public.assessor_lock_questions(p_case); $$;

-- Takes back one's own lock, before the other has locked.
create function public.assessor_unlock_questions(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  perform private.must_prepare(p_case);
  update public.rating_sheets set ready_at = null where case_id = p_case and assessor_id = (select auth.uid()) and ready_at is not null;
  if not found then raise exception 'You haven''t locked them' using errcode = '55000'; end if;
  perform private.finish_tasks(p_case, 'lock');
  perform private.event(p_case, 'assessment', 'An assessor took back their lock', null, 'panel');
end;
$$;

-- Plans (or changes, or clears with a null time) the assessors' meeting. The link is to their own call.
create function public.assessor_plan_meeting(p_case uuid, p_at timestamptz, p_link text, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_link text := nullif(btrim(coalesce(p_link, '')), ''); v_other uuid;
  v_when text := to_char(p_at at time zone 'America/Vancouver', 'FMMonth FMDD, FMHH12:MI am');
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  perform private.must_prepare(p_case);
  perform private.must(p_at is null or p_at > now() - interval '1 hour', 'Choose a time that hasn''t passed', '22023');
  perform private.must(v_link is null or (v_link ~* '^https://\S{3,}$' and char_length(v_link) <= 500), 'The link should start with https://', '22023');
  perform private.must(p_at is not null or v_link is null, 'Choose a time for the meeting', '22023');
  update public.prep_boards set meeting_at = p_at, meeting_link = case when p_at is null then null else v_link end,
    meeting_note = case when p_at is null then null else nullif(left(btrim(coalesce(p_note, '')), 500), '') end,
    meeting_by = (select auth.uid()), updated_at = now()
  where case_id = p_case;
  perform private.finish_tasks(p_case, 'meeting');
  select assessor_id into v_other from public.case_assessors where case_id = p_case and assessor_id <> (select auth.uid()) limit 1;
  if p_at is null then
    perform private.event(p_case, 'assessment', 'Meeting cancelled', null, 'panel');
  else
    perform private.event(p_case, 'assessment', 'Meeting planned', v_when, 'panel');
    perform private.give_task(p_case, v_other, 'meeting', private.student_name(p_case) || ' · Questions meeting, ' || v_when,
      case when v_link is null then 'No link yet. ' else 'Link on the board. ' end || 'Change the time there if it doesn''t suit you', 'todo', greatest(0, p_at::date - current_date));
  end if;
end;
$$;

-- "I have the board open" (called every few seconds while it is), so the other can see you're there.
create function public.board_seen(p_case uuid)
returns void language sql security definer set search_path = ''
as $$ update public.rating_sheets set board_seen_at = now() where case_id = p_case and assessor_id = (select auth.uid()); $$;

-- Asks the office to settle a disagreement about the questions.
create function public.assessor_ask_settle(p_case uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  perform private.must_prepare(p_case);
  perform private.must(length(btrim(coalesce(p_reason, ''))) > 0, 'Say what you can''t agree on', '22023');
  perform private.must(not exists (select 1 from public.prep_boards where case_id = p_case and settle_requested_at is not null and settled_at is null), 'The office has already been asked', '55000');
  update public.prep_boards set settle_requested_at = now(), settle_requested_by = (select auth.uid()), settle_reason = left(btrim(p_reason), 1000),
    settled_at = null, settled_by = null, settle_note = null, updated_at = now() where case_id = p_case;
  perform private.decision(p_case, 'questions', 'settle_requested', p_reason);
  perform private.event(p_case, 'assessment', 'The office was asked to settle the questions', btrim(p_reason), 'staff');
  perform private.task_for_holders(p_case, 'settle', 'settle', private.student_name(p_case) || ' · Settle the interview questions', left(btrim(p_reason), 200), 3);
end;
$$;

-- The office settles: locks the board for both assessors, with a note. Also works without being asked (for example
-- when the deadline has passed).
create function public.office_settle_questions(p_case uuid, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.holds('settle'), 'You don''t hold the step for settling disagreements');
  perform private.must_prepare(p_case);
  perform private.must(length(btrim(coalesce(p_note, ''))) > 0, 'Write a note for the assessors', '22023');
  perform private.must(exists (select 1 from public.interview_questions where case_id = p_case and chosen), 'Choose at least one question first', '22023');
  update public.prep_boards set settled_at = now(), settled_by = (select auth.uid()), settle_note = left(btrim(p_note), 1000), updated_at = now() where case_id = p_case;
  update public.rating_sheets set ready_at = coalesce(ready_at, now()) where case_id = p_case;
  perform private.decision(p_case, 'questions', 'settled', p_note);
  perform private.questions_final(p_case, 'The office settled and locked the questions');
end;
$$;

-- Reopens the questions after both locked (a mistake, or a new assessor), as long as the interview hasn't happened.
-- Any interview set up is cancelled.
create function public.office_reopen_questions(p_case uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.must(private.holds('settle'), 'You don''t hold the step for settling disagreements');
  perform private.at_stage(p_case, 'interview');
  perform private.must(length(btrim(coalesce(p_reason, ''))) > 0, 'Say why the questions are reopening', '22023');
  update public.interviews set status = 'cancelled' where case_id = p_case and status = 'scheduled';
  update public.rating_sheets set ready_at = null where case_id = p_case;
  update public.prep_boards set settled_at = null, settled_by = null, settle_note = null, settle_requested_at = null, settle_requested_by = null, settle_reason = null,
    due_on = current_date + private.days('book'), updated_at = now() where case_id = p_case;
  insert into public.prep_boards (case_id, due_on) values (p_case, current_date + private.days('book')) on conflict do nothing;
  update public.cases set stage = 'assessment' where id = p_case;
  perform private.finish_tasks(p_case, 'book', 'attend', 'identity', 'interview');
  perform private.decision(p_case, 'questions', 'reopened', p_reason);
  perform private.event(p_case, 'assessment', 'The questions were reopened', btrim(p_reason), 'staff');
  insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
    select p_case, assessor_id, 'prepare', private.student_name(p_case) || ' · The questions were reopened: agree and lock again', left(btrim(p_reason), 200), 'ready', current_date + private.days('book')
    from public.case_assessors where case_id = p_case;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Existing steps, now using the deadlines and opening the board
-- ---------------------------------------------------------------------------
create or replace function public.assessor_submit_ratings(p_case uuid)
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
    insert into public.prep_boards (case_id, due_on) values (p_case, current_date + private.days('prep'))
      on conflict (case_id) do update set due_on = excluded.due_on, updated_at = now();
    perform private.event(p_case, 'assessment', 'Both assessors have submitted', null, 'staff');
    insert into public.tasks (case_id, assignee_id, kind, title, detail, status, due_on)
      select p_case, assessor_id, 'prepare', private.student_name(p_case) || ' · Agree and lock the interview questions', 'The question board is open: you can both see each other''s ratings now', 'ready', current_date + private.days('prep')
      from public.case_assessors where case_id = p_case;
  end if;
end;
$$;

create or replace function public.office_assign(p_case uuid, p_chair uuid, p_writer uuid, p_note text)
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
  perform private.give_task(p_case, p_chair, 'rate', private.student_name(p_case) || ' · Rate the portfolio', 'Chair · private until you both submit', 'ready', private.days('rate'));
  perform private.give_task(p_case, p_writer, 'rate', private.student_name(p_case) || ' · Rate the portfolio', 'Writer · private until you both submit', 'ready', private.days('rate'));
end;
$$;

-- Reassigning: as before, plus a newcomer clears the board's locks and any planned meeting.
create or replace function public.office_reassign(p_case uuid, p_chair uuid, p_writer uuid, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  c public.cases;
  v_old uuid[];
  v_gone uuid[];
  v_new uuid[];
begin
  perform private.must(private.holds('assign'), 'You don''t hold the assignment step');
  c := private.at_stage(p_case, 'assessment');
  perform private.must(length(trim(coalesce(p_note, ''))) > 0, 'Say why the assessors are changing', '22023');
  perform private.must(p_chair is not null and p_writer is not null and p_chair <> p_writer, 'Choose two different assessors', '22023');
  perform private.must((select count(*) from public.role_assignments where user_id in (p_chair, p_writer) and role = 'assessor') = 2, 'Both must be assessors', '22023');
  perform private.must(c.advisor_id is null or c.advisor_id not in (p_chair, p_writer), 'The case''s advisor can''t assess it', '22023');
  perform private.must(not exists (select 1 from public.case_assessors where case_id = p_case and assessor_id = p_chair and role = 'chair')
    or not exists (select 1 from public.case_assessors where case_id = p_case and assessor_id = p_writer and role = 'writer'), 'Those are already the assessors', '22023');

  select coalesce(array_agg(assessor_id), '{}') into v_old from public.case_assessors where case_id = p_case;
  v_gone := array(select x from unnest(v_old) x where x not in (p_chair, p_writer));
  v_new := array(select x from unnest(array[p_chair, p_writer]) x where not (x = any (v_old)));

  delete from public.ratings where case_id = p_case and assessor_id = any (v_gone);
  delete from public.interview_notes where case_id = p_case and assessor_id = any (v_gone);
  delete from public.rating_sheets where case_id = p_case and assessor_id = any (v_gone);
  delete from public.tasks where case_id = p_case and assignee_id = any (v_gone) and status <> 'done';

  if cardinality(v_new) > 0 then
    update public.rating_sheets set ready_at = null where case_id = p_case;
    update public.prep_boards set meeting_at = null, meeting_link = null, meeting_note = null, meeting_by = null, updated_at = now() where case_id = p_case;
    delete from public.tasks where case_id = p_case and kind in ('prepare', 'lock', 'meeting') and status <> 'done';
  end if;

  delete from public.case_assessors where case_id = p_case;
  insert into public.case_assessors (case_id, assessor_id, role) values (p_case, p_chair, 'chair'), (p_case, p_writer, 'writer');
  insert into public.rating_sheets (case_id, assessor_id) values (p_case, p_chair), (p_case, p_writer) on conflict do nothing;

  perform private.give_task(p_case, x, 'rate', private.student_name(p_case) || ' · Rate the portfolio',
    case when x = p_chair then 'Chair' else 'Writer' end || ' · private until you both submit', 'ready', private.days('rate'))
  from unnest(v_new) x;

  perform private.decision(p_case, 'assignment', 'reassigned', p_note);
  perform private.event(p_case, 'assessment', 'Assessors changed', trim(p_note), 'staff');
end;
$$;

-- The report is due within the report deadline of the interview.
create or replace function public.assessor_complete_interview(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.cases; i public.interviews;
begin
  perform private.must(private.is_case_assessor(p_case), 'Only this case''s assessors can do this');
  c := private.at_stage(p_case, 'interview');
  select * into i from public.interviews where case_id = p_case and status = 'scheduled' limit 1;
  perform private.must(i.id is not null, 'The interview isn''t booked yet', '55000');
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

-- ---------------------------------------------------------------------------
-- 6. Who may call what
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['board_place_question(uuid, text)', 'board_flag_question(uuid, boolean)', 'assessor_lock_questions(uuid)',
    'assessor_unlock_questions(uuid)', 'assessor_plan_meeting(uuid, timestamptz, text, text)', 'board_seen(uuid)',
    'assessor_ask_settle(uuid, text)', 'office_settle_questions(uuid, text)', 'office_reopen_questions(uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['must_prepare(uuid)', 'questions_final(uuid, text)'] loop
    execute format('grant execute on function private.%s to authenticated, service_role', f);
  end loop;
end;
$$;
