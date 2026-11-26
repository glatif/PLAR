-- Interview lab records (project lead, 2026-11-26): every finished practice interview is kept, so an admin can
-- look back at it under Admin → Interview lab → Past interviews, and delete it completely (the row and its
-- recording). Admins only: nobody else can read, add or change them. Synthetic data only.

create table public.interview_lab_sessions (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  resume_label text not null default '' check (length(resume_label) <= 200),
  -- The plan, as made from the resume: the resume text as sent (masked), the summary and the questions.
  resume_sent text not null default '',
  masked integer not null default 0,
  hidden_name text not null default '',
  summary text not null default '',
  questions jsonb not null default '[]',
  voice text not null default '',
  live_model text not null default '',
  plan_model text not null default '',
  -- The call: [{who, text, at, end}], and how long the student talked.
  transcript jsonb not null default '[]',
  talked_seconds numeric(6, 1) not null default 0,
  -- The recording, in the private interview-lab bucket at <id>/recording.<ext>.
  video_path text,
  video_type text,
  video_bytes integer,
  -- The grader's feedback.
  grade jsonb,
  graded_at timestamptz
);
comment on table public.interview_lab_sessions is 'Practice interviews from the admin interview lab: plan, transcript, recording and feedback. Admins only.';
create index interview_lab_sessions_created_at_idx on public.interview_lab_sessions (created_at desc);
create index interview_lab_sessions_created_by_idx on public.interview_lab_sessions (created_by);

alter table public.interview_lab_sessions enable row level security;
revoke all on public.interview_lab_sessions from anon, authenticated;
grant select, insert, update, delete on public.interview_lab_sessions to authenticated;
create policy "Interview lab: admins read" on public.interview_lab_sessions for select to authenticated using ((select private.has_role('admin')));
create policy "Interview lab: admins add their own" on public.interview_lab_sessions for insert to authenticated
  with check ((select private.has_role('admin')) and created_by = (select auth.uid()));
create policy "Interview lab: admins update" on public.interview_lab_sessions for update to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy "Interview lab: admins delete" on public.interview_lab_sessions for delete to authenticated using ((select private.has_role('admin')));

-- Recordings: a private bucket, admins only.
insert into storage.buckets (id, name, public, file_size_limit)
values ('interview-lab', 'interview-lab', false, 104857600)
on conflict (id) do update set public = false, file_size_limit = 104857600;
create policy "Interview lab recordings: admins only" on storage.objects for all to authenticated
  using (bucket_id = 'interview-lab' and (select private.has_role('admin')))
  with check (bucket_id = 'interview-lab' and (select private.has_role('admin')));
