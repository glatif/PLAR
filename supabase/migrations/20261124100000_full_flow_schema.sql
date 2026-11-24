-- The full PLAR flow, part 1: stages, tables and access rules (Resources/docs/19-full-flow-plan.md).
-- Who sees what is the plan's section 3. Admins no longer read cases: they run accounts and settings.
-- Moving a case forward happens only through the workflow functions in part 2.

-- ---------------------------------------------------------------------------
-- 1. Stages
-- ---------------------------------------------------------------------------
alter type public.case_stage rename to case_stage_old;
create type public.case_stage as enum (
  'intake', 'readiness', 'onboarding', 'portfolio', 'feedback', 'approval', 'assessment',
  'interview', 'report', 'review', 'decision', 'credit', 'closed'
);
alter table public.cases alter column stage drop default;
alter table public.cases alter column stage type public.case_stage using stage::text::public.case_stage;
alter table public.cases alter column stage set default 'intake';
drop type public.case_stage_old;

alter table public.cases
  add column pathway text not null default 'competency' check (pathway in ('competency', 'course')),
  add column t_id text,
  add column room_lower smallint check (room_lower >= 0),
  add column room_upper smallint check (room_upper >= 0),
  add column requested_lower smallint not null default 0 check (requested_lower >= 0),
  add column requested_upper smallint not null default 0 check (requested_upper >= 0),
  add column recommendation text check (recommendation in ('proceed', 'strengthen', 'not_now')),
  add column recommendation_note text,
  add column student_choice text check (student_choice in ('proceed', 'decline')),
  add column fee_paid_at timestamptz,
  add column registered_at timestamptz,
  add column statement_signed_at timestamptz,
  add column statement_name text,
  add column submitted_at timestamptz,
  add column approved_at timestamptz,
  add column released_at timestamptz,
  add column credit_requested_at timestamptz,
  add column credit_recorded_at timestamptz,
  add column closed_at timestamptz,
  add column closed_reason text;

-- ---------------------------------------------------------------------------
-- 2. Access helpers (security definer, so policies don't recurse through each other)
-- ---------------------------------------------------------------------------
create or replace function private.sees_all_cases()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.role_assignments ra
    where ra.user_id = (select auth.uid()) and ra.role in ('manager', 'director')
  );
$$;

create function private.is_case_student(target_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.cases c where c.id = target_case and c.student_id = (select auth.uid())); $$;

create function private.is_case_assessor(target_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.case_assessors ca where ca.case_id = target_case and ca.assessor_id = (select auth.uid())); $$;

-- The case's advisor, or any advisor while nobody has taken the case yet.
create or replace function private.advises_case(target_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.cases c
    where c.id = target_case
      and (c.advisor_id = (select auth.uid()) or (c.advisor_id is null and private.has_role('advisor')))
  );
$$;

create function private.staff_on_case(target_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select private.sees_all_cases() or private.advises_case(target_case) or private.is_case_assessor(target_case); $$;

create or replace function private.can_access_case(target_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select private.staff_on_case(target_case) or private.is_case_student(target_case); $$;

create or replace function private.can_see_profile(target_profile uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select target_profile = (select auth.uid())
    or private.has_role('admin')
    or private.sees_all_cases()
    or exists (
      select 1 from public.cases c
      where (c.student_id = target_profile or c.advisor_id = target_profile) and private.can_access_case(c.id)
    )
    or exists (
      select 1 from public.case_assessors ca
      where ca.assessor_id = target_profile and private.staff_on_case(ca.case_id)
    )
    -- Staff see who the office is, so decisions on a case have a name.
    or (
      (private.has_role('advisor') or private.has_role('assessor'))
      and exists (select 1 from public.role_assignments ra where ra.user_id = target_profile and ra.role in ('manager', 'director'))
    );
$$;

-- ---------------------------------------------------------------------------
-- 3. Courses and what portfolios are judged against
-- ---------------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  credits smallint not null default 3 check (credits > 0),
  level public.credit_level not null,
  description text not null default '',
  topics text[] not null default '{}',
  assessments text[] not null default '{}',
  recommended text,
  source_url text,
  created_at timestamptz not null default now()
);
comment on table public.courses is 'University courses a course-based portfolio can ask for, from the published course pages.';

create table public.criteria (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind text not null check (kind in ('competency', 'outcome')),
  course_id uuid references public.courses (id) on delete cascade,
  position smallint not null,
  title text not null,
  lower_text text not null default '',
  upper_text text not null default '',
  check ((kind = 'outcome') = (course_id is not null))
);
comment on table public.criteria is 'The 8 competencies, and each course''s learning outcomes.';
create index criteria_course_id_idx on public.criteria (course_id);

create table public.case_courses (
  case_id uuid not null references public.cases (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete restrict,
  primary key (case_id, course_id)
);
comment on table public.case_courses is 'The courses a course-based case asks credit for.';
create index case_courses_course_id_idx on public.case_courses (course_id);

create table public.plan_courses (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  position smallint not null default 0,
  code text not null,
  title text not null,
  credits smallint not null default 3,
  level public.credit_level not null,
  area text not null default 'Required',
  status text not null check (status in ('completed', 'transfer', 'in_progress', 'remaining')),
  note text
);
comment on table public.plan_courses is 'The student''s Program Plan: what is done and what is left.';
create index plan_courses_case_id_idx on public.plan_courses (case_id);

-- ---------------------------------------------------------------------------
-- 4. Readiness
-- ---------------------------------------------------------------------------
create table public.questionnaire_questions (
  position smallint primary key,
  criterion_code text not null references public.criteria (code) on delete cascade,
  level public.credit_level not null,
  body text not null
);
comment on table public.questionnaire_questions is 'The 48 yes/no readiness questions. Sample wording: the department''s own questions were not provided.';
create index questionnaire_questions_criterion_idx on public.questionnaire_questions (criterion_code);

create table public.questionnaire_responses (
  case_id uuid primary key references public.cases (id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. Portfolio documents
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  kind text not null check (kind in ('resume', 'cover_letter', 'contents', 'learning', 'demonstration', 'evidence_list', 'evidence', 'reference')),
  title text not null,
  content text not null default '',
  criterion_id uuid references public.criteria (id) on delete set null,
  evidence_no text,
  description text not null default '',
  file_path text,
  file_name text,
  mime text,
  bytes integer,
  version smallint not null default 1,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'final')),
  locked boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.documents is 'A student''s portfolio: each section, written here or uploaded, and each piece of evidence.';
create index documents_case_id_idx on public.documents (case_id, kind);
create index documents_criterion_id_idx on public.documents (criterion_id);
create index documents_created_by_idx on public.documents (created_by);
create trigger documents_set_updated_at before update on public.documents for each row execute function private.set_updated_at();

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  case_id uuid not null references public.cases (id) on delete cascade,
  version smallint not null,
  content text not null,
  file_path text,
  saved_at timestamptz not null default now(),
  unique (document_id, version)
);
create index document_versions_case_id_idx on public.document_versions (case_id);

-- Keeps the progress numbers on the case in step with its documents.
create function private.refresh_progress()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_case uuid := coalesce(new.case_id, old.case_id);
begin
  update public.cases c set
    sections_done = least(c.sections_total, (
      select count(distinct d.kind) from public.documents d
      where d.case_id = v_case and (length(d.content) > 0 or d.file_path is not null)
        and d.kind = any (case c.pathway
          when 'course' then array['resume', 'cover_letter', 'demonstration', 'evidence_list', 'evidence']
          else array['resume', 'cover_letter', 'contents', 'learning', 'demonstration', 'evidence_list', 'evidence'] end))),
    evidence_count = (select count(*) from public.documents d where d.case_id = v_case and d.kind = 'evidence')
  where c.id = v_case;
  return null;
end;
$$;
revoke all on function private.refresh_progress() from public;
create trigger documents_refresh_progress after insert or update or delete on public.documents
  for each row execute function private.refresh_progress();

-- ---------------------------------------------------------------------------
-- 6. Advising
-- ---------------------------------------------------------------------------
create table public.feedback_rounds (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  kind text not null check (kind in ('detailed', 'second', 'final')),
  status text not null default 'requested' check (status in ('requested', 'released')),
  student_note text,
  summary text not null default '',
  requested_at timestamptz not null default now(),
  released_at timestamptz,
  released_by uuid references public.profiles (id) on delete set null
);
create index feedback_rounds_case_id_idx on public.feedback_rounds (case_id);
create index feedback_rounds_released_by_idx on public.feedback_rounds (released_by);

create table public.feedback_comments (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.feedback_rounds (id) on delete cascade,
  case_id uuid not null references public.cases (id) on delete cascade,
  document_id uuid references public.documents (id) on delete cascade,
  criterion_id uuid references public.criteria (id) on delete set null,
  quote text,
  body text not null,
  kind text not null default 'develop' check (kind in ('encourage', 'develop', 'missing')),
  source text not null default 'advisor' check (source in ('advisor', 'ai', 'library')),
  state text not null default 'kept' check (state in ('suggested', 'kept', 'dismissed')),
  resolved boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
comment on table public.feedback_comments is 'Advisor comments. AI suggestions stay "suggested" until the advisor keeps, edits or dismisses them.';
create index feedback_comments_round_id_idx on public.feedback_comments (round_id);
create index feedback_comments_case_id_idx on public.feedback_comments (case_id);
create index feedback_comments_document_id_idx on public.feedback_comments (document_id);
create index feedback_comments_criterion_id_idx on public.feedback_comments (criterion_id);
create index feedback_comments_created_by_idx on public.feedback_comments (created_by);

create table public.standard_comments (
  id uuid primary key default gen_random_uuid(),
  section text not null,
  body text not null,
  uses integer not null default 0,
  created_at timestamptz not null default now()
);
comment on table public.standard_comments is 'Sample standard responses (synthetic wording). The department''s own library is confidential and is not stored here.';

create table public.checklist_items (
  case_id uuid not null references public.cases (id) on delete cascade,
  key text not null,
  label text not null,
  position smallint not null default 0,
  state text not null default 'open' check (state in ('open', 'ok', 'issue')),
  note text,
  checked_by uuid references public.profiles (id) on delete set null,
  checked_at timestamptz,
  primary key (case_id, key)
);
create index checklist_items_checked_by_idx on public.checklist_items (checked_by);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index messages_case_id_idx on public.messages (case_id, created_at);
create index messages_sender_id_idx on public.messages (sender_id);

create table public.extensions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  weeks smallint not null check (weeks between 1 and 26),
  reason text not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'declined')),
  requested_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz
);
create index extensions_case_id_idx on public.extensions (case_id);
create index extensions_decided_by_idx on public.extensions (decided_by);

-- ---------------------------------------------------------------------------
-- 7. Approval and assessment
-- ---------------------------------------------------------------------------
create table public.case_decisions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  kind text not null check (kind in ('credit_room', 'recommendation', 'student_choice', 'approval', 'assignment', 'report_review', 'final', 'release')),
  decision text not null,
  reason text,
  decided_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.case_decisions is 'Every decision a person made on a case, with their reason. Staff only, except the student''s own steps.';
create index case_decisions_case_id_idx on public.case_decisions (case_id);
create index case_decisions_decided_by_idx on public.case_decisions (decided_by);

create table public.assessor_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  expertise text[] not null default '{}',
  capacity smallint not null default 4,
  availability text not null default '',
  bio text not null default ''
);

create table public.rating_sheets (
  case_id uuid not null references public.cases (id) on delete cascade,
  assessor_id uuid not null references public.profiles (id) on delete cascade,
  overall_note text not null default '',
  estimate_lower smallint,
  estimate_upper smallint,
  submitted_at timestamptz,
  ready_at timestamptz,
  primary key (case_id, assessor_id)
);
comment on table public.rating_sheets is 'One assessor''s private worksheet. Nobody else sees it until both are submitted.';
create index rating_sheets_assessor_id_idx on public.rating_sheets (assessor_id);

create table public.ratings (
  case_id uuid not null references public.cases (id) on delete cascade,
  assessor_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  criterion_id uuid not null references public.criteria (id) on delete cascade,
  value_lower text check (value_lower in ('I', 'S', 'O')),
  value_upper text check (value_upper in ('I', 'S', 'O')),
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (case_id, assessor_id, criterion_id)
);
create index ratings_assessor_id_idx on public.ratings (assessor_id);
create index ratings_criterion_id_idx on public.ratings (criterion_id);

create table public.interview_questions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  criterion_id uuid references public.criteria (id) on delete set null,
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null,
  source text not null default 'assessor' check (source in ('assessor', 'ai', 'bank')),
  chosen boolean not null default false,
  created_at timestamptz not null default now()
);
create index interview_questions_case_id_idx on public.interview_questions (case_id);
create index interview_questions_criterion_id_idx on public.interview_questions (criterion_id);
create index interview_questions_author_id_idx on public.interview_questions (author_id);

create table public.interview_notes (
  case_id uuid not null references public.cases (id) on delete cascade,
  assessor_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  criterion_id uuid not null references public.criteria (id) on delete cascade,
  body text not null default '',
  updated_at timestamptz not null default now(),
  primary key (case_id, assessor_id, criterion_id)
);
create index interview_notes_assessor_id_idx on public.interview_notes (assessor_id);
create index interview_notes_criterion_id_idx on public.interview_notes (criterion_id);

alter table public.interviews
  add column status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  add column identity_status text not null default 'pending' check (identity_status in ('pending', 'confirmed', 'unable')),
  add column identity_method text,
  add column identity_by uuid references public.profiles (id) on delete set null,
  add column identity_at timestamptz,
  add column booked_by uuid references public.profiles (id) on delete set null;
create index interviews_identity_by_idx on public.interviews (identity_by);
create index interviews_booked_by_idx on public.interviews (booked_by);

create table public.final_ratings (
  case_id uuid not null references public.cases (id) on delete cascade,
  criterion_id uuid not null references public.criteria (id) on delete cascade,
  value_lower text check (value_lower in ('I', 'S', 'O')),
  value_upper text check (value_upper in ('I', 'S', 'O')),
  reason text not null default '',
  updated_at timestamptz not null default now(),
  primary key (case_id, criterion_id)
);
create index final_ratings_criterion_id_idx on public.final_ratings (criterion_id);

create table public.case_awards (
  case_id uuid primary key references public.cases (id) on delete cascade,
  recommended_lower smallint,
  recommended_upper smallint,
  recommended_courses text[] not null default '{}',
  recommended_reason text not null default '',
  recommended_at timestamptz,
  final_lower smallint,
  final_upper smallint,
  final_courses text[] not null default '{}',
  final_reason text not null default '',
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz
);
comment on table public.case_awards is 'Recommended and final credit. Students read the final result through my_result() after release.';
create index case_awards_decided_by_idx on public.case_awards (decided_by);

create table public.reports (
  case_id uuid primary key references public.cases (id) on delete cascade,
  status text not null default 'drafting' check (status in ('drafting', 'chair_review', 'submitted', 'endorsed', 'returned')),
  sections jsonb not null default '{}'::jsonb,
  chair_note text,
  office_note text,
  submitted_at timestamptz,
  logged_at timestamptz,
  logged_by uuid references public.profiles (id) on delete set null,
  endorsed_at timestamptz,
  endorsed_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index reports_logged_by_idx on public.reports (logged_by);
create index reports_endorsed_by_idx on public.reports (endorsed_by);

create table public.concerns (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  kind text not null check (kind in ('integrity', 'wellbeing', 'access', 'disagreement', 'appeal')),
  detail text not null,
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved')),
  resolution text,
  raised_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index concerns_case_id_idx on public.concerns (case_id);
create index concerns_raised_by_idx on public.concerns (raised_by);

-- ---------------------------------------------------------------------------
-- 8. AI and settings
-- ---------------------------------------------------------------------------
create table public.ai_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default true,
  model text not null default 'google/gemini-4-hydrogen',
  effort text not null default 'low' check (effort in ('minimal', 'low', 'medium', 'high')),
  features jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index ai_settings_updated_by_idx on public.ai_settings (updated_by);
insert into public.ai_settings (id, features) values (1, '{"credit_room":true,"recommendation":true,"feedback":true,"checklist":true,"approval":true,"evidence_map":true,"questions":true,"rating_check":false,"report_draft":true,"report_check":true,"decision":true}');

create table public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  feature text not null,
  audience text not null check (audience in ('advising', 'panel', 'office')),
  model text not null,
  status text not null check (status in ('done', 'error')),
  input_masked text not null default '',
  masked_count integer not null default 0,
  output jsonb,
  error text,
  tokens_in integer,
  tokens_out integer,
  cost numeric(10, 6),
  duration_ms integer,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  human_action text check (human_action in ('used', 'edited', 'dismissed')),
  acted_at timestamptz
);
comment on table public.ai_runs is 'Every AI call: the exact masked text sent, the answer, and what the person did with it.';
create index ai_runs_case_id_idx on public.ai_runs (case_id, feature, created_at desc);
create index ai_runs_created_by_idx on public.ai_runs (created_by);

create table public.workflow_settings (
  id smallint primary key default 1 check (id = 1),
  holders jsonb not null default '{"approve":["manager"],"assign":["manager"],"review":["manager"],"decide":["director"],"release":["director","manager"]}'::jsonb,
  portfolio_weeks smallint not null default 24,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
comment on table public.workflow_settings is 'Who holds each office step. The department''s documents name different roles, so it is adjustable.';
create index workflow_settings_updated_by_idx on public.workflow_settings (updated_by);
insert into public.workflow_settings (id) values (1);

-- Activity entries and tasks: who they are for.
alter table public.case_events add column audience text not null default 'staff'
  check (audience in ('everyone', 'staff', 'panel', 'office'));
alter table public.tasks add column kind text not null default 'general', add column link text;

-- ---------------------------------------------------------------------------
-- 9. More helpers, used by policies and workflow functions
-- ---------------------------------------------------------------------------
create function private.case_stage_of(target_case uuid)
returns public.case_stage language sql stable security definer set search_path = ''
as $$ select stage from public.cases where id = target_case; $$;

create function private.both_rated(target_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select count(*) = 2 from public.rating_sheets where case_id = target_case and submitted_at is not null; $$;

create function private.has_rated(target_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.rating_sheets where case_id = target_case and assessor_id = (select auth.uid()) and submitted_at is not null); $$;

create function private.report_submitted(target_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.reports where case_id = target_case and status in ('submitted', 'endorsed')); $$;

create function private.documents_open(target_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.cases where id = target_case and student_id = (select auth.uid()) and stage in ('readiness', 'onboarding', 'portfolio')); $$;

create function private.round_released(target_round uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.feedback_rounds where id = target_round and status = 'released'); $$;

create function private.round_open(target_round uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.feedback_rounds where id = target_round and status = 'requested'); $$;

-- True when the signed-in person holds an office step (approve, assign, review, decide, release).
create function private.holds(p_step text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.role_assignments ra, public.workflow_settings w
    where ra.user_id = (select auth.uid()) and ra.role in ('manager', 'director') and w.holders -> p_step ? ra.role::text
  );
$$;

do $$
declare f text;
begin
  foreach f in array array['is_case_student(uuid)', 'is_case_assessor(uuid)', 'staff_on_case(uuid)', 'case_stage_of(uuid)',
    'both_rated(uuid)', 'has_rated(uuid)', 'report_submitted(uuid)', 'documents_open(uuid)', 'round_released(uuid)', 'round_open(uuid)', 'holds(text)'] loop
    execute format('revoke all on function private.%s from public', f);
    execute format('grant execute on function private.%s to authenticated, service_role', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Privileges and row-level security
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['courses', 'criteria', 'case_courses', 'plan_courses', 'questionnaire_questions', 'questionnaire_responses',
    'documents', 'document_versions', 'feedback_rounds', 'feedback_comments', 'standard_comments', 'checklist_items', 'messages', 'extensions',
    'case_decisions', 'assessor_profiles', 'rating_sheets', 'ratings', 'interview_questions', 'interview_notes', 'final_ratings',
    'case_awards', 'reports', 'concerns', 'ai_settings', 'ai_runs', 'workflow_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;

-- Reference data: everyone signed in.
create policy "Courses: everyone signed in" on public.courses for select to authenticated using (true);
create policy "Criteria: everyone signed in" on public.criteria for select to authenticated using (true);
create policy "Questions: everyone signed in" on public.questionnaire_questions for select to authenticated using (true);

create policy "Case courses: follow the case" on public.case_courses for select to authenticated using (private.can_access_case(case_id));
create policy "Plan: follow the case" on public.plan_courses for select to authenticated using (private.can_access_case(case_id));

-- Questionnaire: the student writes it until it's submitted; advisors and the office read it once it is.
create policy "Questionnaire: read" on public.questionnaire_responses for select to authenticated
  using (private.is_case_student(case_id) or (submitted_at is not null and (private.advises_case(case_id) or private.sees_all_cases())));
grant insert (case_id, answers), update (answers, updated_at) on public.questionnaire_responses to authenticated;
create policy "Questionnaire: student starts" on public.questionnaire_responses for insert to authenticated
  with check (private.is_case_student(case_id) and private.case_stage_of(case_id) = 'readiness' and submitted_at is null);
create policy "Questionnaire: student edits" on public.questionnaire_responses for update to authenticated
  using (private.is_case_student(case_id) and private.case_stage_of(case_id) = 'readiness' and submitted_at is null)
  with check (private.is_case_student(case_id) and submitted_at is null);

-- Documents: the student writes while their part is open; everyone on the case reads.
create policy "Documents: read" on public.documents for select to authenticated using (private.can_access_case(case_id));
grant insert (case_id, kind, title, content, criterion_id, evidence_no, description, file_path, file_name, mime, bytes),
      update (title, content, criterion_id, evidence_no, description, file_path, file_name, mime, bytes), delete on public.documents to authenticated;
create policy "Documents: student adds" on public.documents for insert to authenticated with check (private.documents_open(case_id));
create policy "Documents: student edits" on public.documents for update to authenticated
  using (private.documents_open(case_id) and not locked) with check (private.documents_open(case_id) and not locked);
create policy "Documents: student removes" on public.documents for delete to authenticated using (private.documents_open(case_id) and not locked);
create policy "Versions: read" on public.document_versions for select to authenticated using (private.can_access_case(case_id));

-- Feedback: the advisor's own until released; then the student sees what was kept.
create policy "Rounds: read" on public.feedback_rounds for select to authenticated
  using (private.is_case_student(case_id) or private.advises_case(case_id) or private.sees_all_cases());
grant update (summary) on public.feedback_rounds to authenticated;
create policy "Rounds: advisor drafts the summary" on public.feedback_rounds for update to authenticated
  using (private.advises_case(case_id) and status = 'requested') with check (private.advises_case(case_id) and status = 'requested');
create policy "Comments: advisor and office" on public.feedback_comments for select to authenticated
  using (private.advises_case(case_id) or private.sees_all_cases());
create policy "Comments: student, kept and released" on public.feedback_comments for select to authenticated
  using (private.is_case_student(case_id) and state = 'kept' and private.round_released(round_id));
grant insert (round_id, case_id, document_id, criterion_id, quote, body, kind, source, state), update (body, kind, state, resolved), delete on public.feedback_comments to authenticated;
create policy "Comments: advisor adds" on public.feedback_comments for insert to authenticated
  with check (private.advises_case(case_id) and private.round_open(round_id));
create policy "Comments: advisor edits" on public.feedback_comments for update to authenticated
  using (private.advises_case(case_id) and private.round_open(round_id)) with check (private.advises_case(case_id));
create policy "Comments: advisor removes" on public.feedback_comments for delete to authenticated
  using (private.advises_case(case_id) and private.round_open(round_id));
create policy "Library: advisors and admins" on public.standard_comments for select to authenticated
  using ((select private.has_role('advisor')) or (select private.has_role('admin')) or (select private.sees_all_cases()));

create policy "Checklist: advisor and office" on public.checklist_items for select to authenticated
  using (private.advises_case(case_id) or private.sees_all_cases());
grant update (state, note, checked_by, checked_at) on public.checklist_items to authenticated;
create policy "Checklist: advisor ticks" on public.checklist_items for update to authenticated
  using (private.advises_case(case_id) and private.case_stage_of(case_id) in ('portfolio', 'feedback'))
  with check (private.advises_case(case_id) and checked_by = (select auth.uid()));

create policy "Messages: student and advisor" on public.messages for select to authenticated
  using (private.is_case_student(case_id) or private.advises_case(case_id));
grant insert (case_id, body) on public.messages to authenticated;
create policy "Messages: student and advisor write" on public.messages for insert to authenticated
  with check ((private.is_case_student(case_id) or private.advises_case(case_id)) and sender_id = (select auth.uid()));

create policy "Extensions: read" on public.extensions for select to authenticated
  using (private.is_case_student(case_id) or private.advises_case(case_id) or private.sees_all_cases());

-- Decisions: staff; the student sees the recommendation and their own choice.
create policy "Decisions: advisor and office" on public.case_decisions for select to authenticated
  using (private.sees_all_cases() or (private.advises_case(case_id) and kind <> 'final')
         or (private.is_case_student(case_id) and kind in ('recommendation', 'student_choice'))
         or (private.advises_case(case_id) and kind = 'final' and private.case_stage_of(case_id) in ('credit', 'closed')));
create policy "Assessor profiles: office, advisors, self" on public.assessor_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.sees_all_cases()) or (select private.has_role('advisor')));

-- Ratings: private until both assessors submit.
create policy "Sheets: own, then everyone on the panel and the office" on public.rating_sheets for select to authenticated
  using (assessor_id = (select auth.uid()) or (private.both_rated(case_id) and (private.is_case_assessor(case_id) or private.sees_all_cases())));
grant insert (case_id, assessor_id, overall_note, estimate_lower, estimate_upper), update (overall_note, estimate_lower, estimate_upper) on public.rating_sheets to authenticated;
create policy "Sheets: own, while rating" on public.rating_sheets for insert to authenticated
  with check (assessor_id = (select auth.uid()) and private.is_case_assessor(case_id) and private.case_stage_of(case_id) = 'assessment' and submitted_at is null);
create policy "Sheets: own edits, while rating" on public.rating_sheets for update to authenticated
  using (assessor_id = (select auth.uid()) and submitted_at is null and private.case_stage_of(case_id) = 'assessment')
  with check (assessor_id = (select auth.uid()) and submitted_at is null);
create policy "Ratings: own, then everyone on the panel and the office" on public.ratings for select to authenticated
  using (assessor_id = (select auth.uid()) or (private.both_rated(case_id) and (private.is_case_assessor(case_id) or private.sees_all_cases())));
grant insert (case_id, assessor_id, criterion_id, value_lower, value_upper, note), update (value_lower, value_upper, note, updated_at) on public.ratings to authenticated;
create policy "Ratings: own, while rating" on public.ratings for insert to authenticated
  with check (assessor_id = (select auth.uid()) and private.is_case_assessor(case_id) and private.case_stage_of(case_id) = 'assessment' and not private.has_rated(case_id));
create policy "Ratings: own edits, while rating" on public.ratings for update to authenticated
  using (assessor_id = (select auth.uid()) and private.case_stage_of(case_id) = 'assessment' and not private.has_rated(case_id))
  with check (assessor_id = (select auth.uid()));

create policy "Questions: author, then the panel and office" on public.interview_questions for select to authenticated
  using (author_id = (select auth.uid()) or (private.both_rated(case_id) and (private.is_case_assessor(case_id) or private.sees_all_cases())));
grant insert (case_id, criterion_id, body, source), update (body, chosen), delete on public.interview_questions to authenticated;
create policy "Questions: assessors add" on public.interview_questions for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_case_assessor(case_id) and private.case_stage_of(case_id) in ('assessment', 'interview'));
create policy "Questions: panel edits" on public.interview_questions for update to authenticated
  using (private.is_case_assessor(case_id) and (author_id = (select auth.uid()) or private.both_rated(case_id)) and private.case_stage_of(case_id) in ('assessment', 'interview'))
  with check (private.is_case_assessor(case_id));
create policy "Questions: author removes" on public.interview_questions for delete to authenticated
  using (author_id = (select auth.uid()) and private.case_stage_of(case_id) in ('assessment', 'interview'));

create policy "Notes: own, then the panel, then the director" on public.interview_notes for select to authenticated
  using (assessor_id = (select auth.uid())
    or (private.is_case_assessor(case_id) and private.case_stage_of(case_id) not in ('assessment', 'interview'))
    or ((select private.has_role('director')) and private.report_submitted(case_id)));
grant insert (case_id, assessor_id, criterion_id, body), update (body, updated_at) on public.interview_notes to authenticated;
create policy "Notes: own, during the interview and report" on public.interview_notes for insert to authenticated
  with check (assessor_id = (select auth.uid()) and private.is_case_assessor(case_id) and private.case_stage_of(case_id) in ('interview', 'report'));
create policy "Notes: own edits" on public.interview_notes for update to authenticated
  using (assessor_id = (select auth.uid()) and private.case_stage_of(case_id) in ('interview', 'report')) with check (assessor_id = (select auth.uid()));

create policy "Final ratings: panel, then advisor and office" on public.final_ratings for select to authenticated
  using (private.is_case_assessor(case_id) or (private.report_submitted(case_id) and (private.advises_case(case_id) or private.sees_all_cases())));
grant insert (case_id, criterion_id, value_lower, value_upper, reason), update (value_lower, value_upper, reason, updated_at) on public.final_ratings to authenticated;
create policy "Final ratings: panel writes" on public.final_ratings for insert to authenticated
  with check (private.is_case_assessor(case_id) and private.case_stage_of(case_id) = 'report' and not private.report_submitted(case_id));
create policy "Final ratings: panel edits" on public.final_ratings for update to authenticated
  using (private.is_case_assessor(case_id) and private.case_stage_of(case_id) = 'report' and not private.report_submitted(case_id))
  with check (private.is_case_assessor(case_id));

create policy "Awards: panel, office, then advisor" on public.case_awards for select to authenticated
  using (private.is_case_assessor(case_id) or (private.report_submitted(case_id) and private.sees_all_cases())
         or (private.advises_case(case_id) and private.report_submitted(case_id) and private.case_stage_of(case_id) in ('credit', 'closed')));
create policy "Reports: panel, then advisor and office" on public.reports for select to authenticated
  using (private.is_case_assessor(case_id) or (status in ('submitted', 'endorsed') and (private.advises_case(case_id) or private.sees_all_cases())));
grant update (sections, updated_at) on public.reports to authenticated;
create policy "Reports: panel drafts" on public.reports for update to authenticated
  using (private.is_case_assessor(case_id) and private.case_stage_of(case_id) = 'report' and status in ('drafting', 'chair_review', 'returned'))
  with check (private.is_case_assessor(case_id));

create policy "Concerns: office and the person who raised it" on public.concerns for select to authenticated
  using (raised_by = (select auth.uid()) or (select private.sees_all_cases()));

-- AI: advisors see advising results on their cases, the office sees advising and office results, assessors their own.
create policy "AI settings: everyone signed in reads" on public.ai_settings for select to authenticated using (true);
grant update (enabled, model, effort, features, updated_by, updated_at) on public.ai_settings to authenticated;
create policy "AI settings: admins change" on public.ai_settings for update to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')) and updated_by = (select auth.uid()));
create policy "AI runs: read" on public.ai_runs for select to authenticated
  using (created_by = (select auth.uid())
    or (audience = 'advising' and private.advises_case(case_id))
    or (audience in ('advising', 'office') and (select private.sees_all_cases())));
grant insert (case_id, feature, audience, model, status, input_masked, masked_count, output, error, tokens_in, tokens_out, cost, duration_ms), update (human_action, acted_at) on public.ai_runs to authenticated;
create policy "AI runs: staff on the case" on public.ai_runs for insert to authenticated
  with check (created_by = (select auth.uid()) and private.staff_on_case(case_id));
create policy "AI runs: record what I did with it" on public.ai_runs for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));

create policy "Workflow: everyone signed in reads" on public.workflow_settings for select to authenticated using (true);
grant update (holders, portfolio_weeks, updated_by, updated_at) on public.workflow_settings to authenticated;
create policy "Workflow: admins change" on public.workflow_settings for update to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')) and updated_by = (select auth.uid()));

-- Existing tables: tighter reading.
drop policy "Assessor pairs: follow the case" on public.case_assessors;
create policy "Assessor pairs: staff on the case" on public.case_assessors for select to authenticated using (private.staff_on_case(case_id));
drop policy "Events: follow the case" on public.case_events;
create policy "Events: by audience" on public.case_events for select to authenticated
  using ((audience = 'everyone' and private.can_access_case(case_id))
    or (audience = 'staff' and private.staff_on_case(case_id))
    or (audience = 'panel' and (private.is_case_assessor(case_id) or private.sees_all_cases()))
    or (audience = 'office' and private.sees_all_cases()));
drop policy "Tasks: own tasks, the case advisor and overseers" on public.tasks;
create policy "Tasks: own, the advisor sees the student's, overseers all" on public.tasks for select to authenticated
  using (assignee_id = (select auth.uid()) or (select private.sees_all_cases())
    or (private.advises_case(case_id) and exists (select 1 from public.cases c where c.id = case_id and c.student_id = assignee_id)));

-- ---------------------------------------------------------------------------
-- 11. Files: a private bucket, opened by the same rules as the case
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('portfolio', 'portfolio', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;

-- Paths are <case id>/<document id>/<file>. A path that isn't a case id opens for nobody.
create function private.path_case(object_name text)
returns uuid language plpgsql immutable set search_path = ''
as $$
begin
  return split_part(object_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;
revoke all on function private.path_case(text) from public;
grant execute on function private.path_case(text) to authenticated, service_role;

create policy "Portfolio files: people on the case read" on storage.objects for select to authenticated
  using (bucket_id = 'portfolio' and private.can_access_case(private.path_case(name)));
create policy "Portfolio files: the student adds" on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio' and private.documents_open(private.path_case(name)));
create policy "Portfolio files: the student removes" on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio' and private.documents_open(private.path_case(name)));
