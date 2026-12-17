-- Interview lab: the page activity log kept during the call (keys pressed, clicks, copy and paste, leaving the
-- page or full screen), with times. The student is told and agrees before starting. Admins only, as before.
alter table public.interview_lab_sessions add column activity jsonb not null default '[]';
comment on column public.interview_lab_sessions.activity is 'Activity on the interview page during the call: [{at, kind, detail}]. Only that page; nothing outside the browser tab.';
