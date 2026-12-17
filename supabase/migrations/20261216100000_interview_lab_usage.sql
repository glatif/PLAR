-- Interview lab: what each call actually used (Gemini's own token counts, per turn) and the question
-- progress the interviewer kept, so long interviews can be costed and checked. Admins only, as before.
alter table public.interview_lab_sessions
  add column usage jsonb,
  add column progress jsonb not null default '[]';

comment on column public.interview_lab_sessions.usage is 'Token use reported by Gemini Live during the call: totals, by modality, and a per-turn series.';
comment on column public.interview_lab_sessions.progress is 'The interviewer''s notes on each planned question: [{q, status, note, at}].';
