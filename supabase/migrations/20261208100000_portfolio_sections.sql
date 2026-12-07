-- The portfolio's parts, from 2026-12-08 (the project lead's decision), the same for both pathways:
--   cover letter (1), resume (1), Demonstration of Learning (1 to 10), evidence (1 to 10), reference letters (1 to 10).
-- Files are PDF only, except the resume (Word or PDF). Demonstration documents are no longer one per learning
-- outcome, and there is no table of contents, identification of learning or evidence list. Older cases keep those
-- parts (still readable), but nobody can add them now.

-- How many files each part takes; 0 means the part can't be added any more.
create function private.section_limit(p_kind text)
returns integer language sql immutable set search_path = ''
as $$ select case p_kind when 'cover_letter' then 1 when 'resume' then 1 when 'demonstration' then 10 when 'evidence' then 10 when 'reference' then 10 else 0 end; $$;

-- Runs as the caller (not security definer), so current_user tells the app's users apart from the owner.
create function private.check_document()
returns trigger language plpgsql set search_path = ''
as $$
declare
  v_new_kind boolean := tg_op = 'INSERT' or new.kind is distinct from old.kind;
  v_new_file boolean := tg_op = 'INSERT' or new.file_path is distinct from old.file_path or new.mime is distinct from old.mime;
  v_limit integer := private.section_limit(new.kind);
  v_n integer;
begin
  -- Only what people do in the app. Seeds, snapshot restores and other owner functions keep rows as they were.
  if current_user <> 'authenticated' then return new; end if;
  if v_new_kind then
    if v_limit = 0 then raise exception 'That part is no longer in the portfolio' using errcode = '22023'; end if;
    select count(*) into v_n from public.documents where case_id = new.case_id and kind = new.kind and id <> new.id;
    if v_n >= v_limit then
      raise exception '%', case when v_limit = 1 then 'There''s already a file here: replace or remove it first' else 'That part is full (' || v_limit || ' files): remove one first' end using errcode = '22023';
    end if;
  end if;
  if v_new_file and new.mime is not null
     and not (new.mime = 'application/pdf' or (new.kind = 'resume' and new.mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')) then
    raise exception '%', case when new.kind = 'resume' then 'Resumes must be a Word (.docx) or PDF file' else 'Use a PDF file' end using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.check_document() from public;
create trigger documents_check before insert or update on public.documents for each row execute function private.check_document();

-- Every case now has the same five parts.
create function private.five_sections()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.sections_total := 5;
  new.sections_done := least(new.sections_done, 5);
  return new;
end;
$$;
revoke all on function private.five_sections() from public;
create trigger cases_five_sections before insert or update on public.cases for each row execute function private.five_sections();

create or replace function private.refresh_progress()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_case uuid := coalesce(new.case_id, old.case_id);
begin
  update public.cases c set
    sections_done = (
      select count(distinct d.kind) from public.documents d
      where d.case_id = v_case and (length(d.content) > 0 or d.file_path is not null)
        and d.kind in ('cover_letter', 'resume', 'demonstration', 'evidence', 'reference')),
    evidence_count = (select count(*) from public.documents d where d.case_id = v_case and d.kind = 'evidence')
  where c.id = v_case;
  return null;
end;
$$;

create or replace function private.add_checklist(p_case uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.checklist_items (case_id, key, label, position)
  select p_case, v.key, v.label, v.pos from (values
    ('cover', 'Cover letter: addressed, dated, states the credit request and the student number', 1),
    ('resume', 'Resume: dated and in order, gaps explained, formal education split into applied and not applied', 2),
    ('complete', 'Demonstration of Learning covers every learning outcome (or competency)', 3),
    ('learning', 'Writing shows learning, not only experience', 4),
    ('evidence_count', 'Evidence supports each outcome (usually 16 to 24 pieces, 30 at most, in up to 10 PDFs)', 5),
    ('evidence_why', 'Every piece of evidence says what it is, the student''s part, and why it is included', 6),
    ('reference', 'At least one reference letter, verified by the advisor', 7),
    ('double', 'Nothing already counted for credit is used again', 8),
    ('format', 'Files are PDFs, clearly named, with pages in order', 9)
  ) as v (key, label, pos)
  on conflict do nothing;
$$;

-- Existing cases: five parts, counted the new way (without touching when each case last changed).
alter table public.cases disable trigger cases_set_updated_at;
update public.cases c set sections_done = (
  select count(distinct d.kind) from public.documents d
  where d.case_id = c.id and (length(d.content) > 0 or d.file_path is not null)
    and d.kind in ('cover_letter', 'resume', 'demonstration', 'evidence', 'reference'));
alter table public.cases enable trigger cases_set_updated_at;
