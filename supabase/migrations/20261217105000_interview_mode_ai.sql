-- An interview the student takes with the AI interviewer, inside a window the advisor sets (its own migration:
-- a new enum value can't be used in the transaction that adds it).
alter type public.interview_mode add value if not exists 'ai';
