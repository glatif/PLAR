-- Testing tools for admins (project lead, 2026-11-26): from Admin → Testing, save a snapshot of a demo case,
-- erase a demo case completely (whatever stage it's at), and load a snapshot back, so manual testing and
-- demonstrations can start again from a known point.
--
-- Only demo cases: the student's account is a synthetic one from the seed (an email ending in demo.test).
-- A real student's case can never be read, erased or replaced here.
-- A snapshot holds every row of the case, from every table that belongs to a case. Its files are copied by the
-- web app (Storage API) to portfolio/snapshots/<snapshot id>/<original path>, so admins get Storage access to
-- demo cases and to that folder only. Admins still don't see what's in a case: these functions return
-- references, names, stages and counts.

-- ---------------------------------------------------------------------------
-- Snapshots
-- ---------------------------------------------------------------------------
create table public.case_snapshots (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(label) between 1 and 120),
  -- No foreign keys to the case or the people: the case may be erased, and reseeding recreates the demo
  -- people with the same ids, so a snapshot keeps working across a reseed.
  case_id uuid not null,
  reference text not null,
  student_id uuid not null,
  student_name text not null,
  stage public.case_stage not null,
  data jsonb not null,
  files text[] not null default '{}',
  built_in boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);
comment on table public.case_snapshots is 'Saved copies of demo cases, for testing. Read and written only by the admin testing functions.';
create index case_snapshots_created_at_idx on public.case_snapshots (created_at desc);
alter table public.case_snapshots enable row level security;
revoke all on public.case_snapshots from anon, authenticated;

-- Every table that belongs to a case, parents first (the order rows are put back in).
create function private.case_tables()
returns text[] language sql immutable set search_path = ''
as $$
  select array['cases', 'case_assessors', 'case_courses', 'plan_courses', 'questionnaire_responses', 'documents', 'document_versions',
    'feedback_rounds', 'feedback_comments', 'checklist_items', 'messages', 'extensions', 'case_decisions', 'rating_sheets', 'ratings',
    'interview_questions', 'interviews', 'interview_notes', 'final_ratings', 'case_awards', 'reports', 'concerns', 'ai_runs', 'tasks', 'case_events'];
$$;
revoke all on function private.case_tables() from public;

create function private.is_demo_case(p_case uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.cases c join public.profiles p on p.id = c.student_id where c.id = p_case and p.email like '%demo.test');
$$;
revoke all on function private.is_demo_case(uuid) from public;
grant execute on function private.is_demo_case(uuid) to authenticated, service_role;

create function private.require_demo_case(p_case uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  perform private.must(exists (select 1 from public.cases where id = p_case), 'That case isn''t there any more', 'P0002');
  perform private.must(private.is_demo_case(p_case), 'Only demo cases can be changed here', '42501');
end;
$$;
revoke all on function private.require_demo_case(uuid) from public;

-- The files a case points to, in the portfolio bucket.
create function private.case_file_paths(p_case uuid)
returns text[] language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct f order by f), '{}') from (
    select file_path f from public.documents where case_id = p_case and file_path is not null
    union select file_path from public.document_versions where case_id = p_case and file_path is not null) x;
$$;
revoke all on function private.case_file_paths(uuid) from public;

-- Every row of the case, as {table: [rows]}.
create function private.case_data(p_case uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare t text; r jsonb; v jsonb := '{}';
begin
  foreach t in array private.case_tables() loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where %I = $1', t, case t when 'cases' then 'id' else 'case_id' end)
      into r using p_case;
    v := v || jsonb_build_object(t, r);
  end loop;
  return v;
end;
$$;
revoke all on function private.case_data(uuid) from public;

-- Used by the admin function and by the seed (the built-in starting point).
create function private.save_snapshot(p_case uuid, p_label text, p_built_in boolean default false)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  insert into public.case_snapshots (label, case_id, reference, student_id, student_name, stage, data, files, built_in, created_by)
  select left(btrim(p_label), 120), c.id, c.reference, c.student_id, p.full_name, c.stage, private.case_data(c.id), private.case_file_paths(c.id), p_built_in, (select auth.uid())
  from public.cases c join public.profiles p on p.id = c.student_id where c.id = p_case
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function private.save_snapshot(uuid, text, boolean) from public;

-- ---------------------------------------------------------------------------
-- What the admin calls
-- ---------------------------------------------------------------------------

-- Demo cases, newest change first.
create function public.admin_test_cases()
returns table (id uuid, reference text, student text, email text, stage public.case_stage, pathway text, updated_at timestamptz, files integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select c.id, c.reference, p.full_name, p.email, c.stage, c.pathway, c.updated_at, coalesce(array_length(private.case_file_paths(c.id), 1), 0)
  from public.cases c join public.profiles p on p.id = c.student_id
  where p.email like '%demo.test'
  order by (p.email = 'student@demo.test') desc, c.updated_at desc;
end;
$$;

create function public.admin_snapshots()
returns table (id uuid, label text, reference text, student text, stage public.case_stage, files integer, built_in boolean, taken_by text, created_at timestamptz, rows integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select s.id, s.label, s.reference, s.student_name, s.stage, coalesce(array_length(s.files, 1), 0), s.built_in, p.full_name, s.created_at,
    (select sum(jsonb_array_length(v))::int from jsonb_each(s.data) e (k, v))
  from public.case_snapshots s left join public.profiles p on p.id = s.created_by
  order by s.built_in desc, s.created_at desc;
end;
$$;

-- The files to copy into the snapshot folder are returned by admin_snapshot_files.
create function public.admin_snapshot_case(p_case uuid, p_label text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; c record;
begin
  perform private.require_demo_case(p_case);
  perform private.must(length(btrim(coalesce(p_label, ''))) > 0, 'Give the snapshot a name', '22023');
  v_id := private.save_snapshot(p_case, p_label);
  select reference, student_id, stage into c from public.cases where id = p_case;
  perform private.log_admin_event(c.student_id, 'case_snapshot', jsonb_build_object('reference', c.reference, 'stage', c.stage, 'label', btrim(p_label)));
  return v_id;
end;
$$;

create function public.admin_snapshot_files(p_snapshot uuid)
returns text[] language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return coalesce((select files from public.case_snapshots where id = p_snapshot), '{}');
end;
$$;

-- The files of a case, so the app can remove them before the rows go.
create function public.admin_case_files(p_case uuid)
returns text[] language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_demo_case(p_case);
  return private.case_file_paths(p_case);
end;
$$;

-- Removes the case and everything that belongs to it (every case table cascades from cases).
create function public.admin_erase_case(p_case uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c record;
begin
  perform private.require_demo_case(p_case);
  select reference, student_id, stage into c from public.cases where id = p_case;
  delete from public.cases where id = p_case;
  perform private.log_admin_event(c.student_id, 'case_erase', jsonb_build_object('reference', c.reference, 'stage', c.stage));
end;
$$;

-- The cases a restore would replace: the same case, a case with the same reference, and the student's open case.
create function public.admin_restore_replaces(p_snapshot uuid)
returns table (id uuid, reference text, stage public.case_stage)
language plpgsql stable security definer set search_path = ''
as $$
declare s record;
begin
  perform private.require_admin();
  select * into s from public.case_snapshots where case_snapshots.id = p_snapshot;
  perform private.must(found, 'That snapshot isn''t there any more', 'P0002');
  return query
  select c.id, c.reference, c.stage from public.cases c
  where c.id = s.case_id or c.reference = s.reference or (c.student_id = s.student_id and c.stage <> 'closed');
end;
$$;

-- Puts the case back exactly as it was saved. The app removes the replaced cases' files first and copies the
-- snapshot's files back afterwards.
create function public.admin_restore_snapshot(p_snapshot uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare s record; t text; c jsonb;
begin
  perform private.require_admin();
  select * into s from public.case_snapshots where id = p_snapshot;
  perform private.must(found, 'That snapshot isn''t there any more', 'P0002');
  perform private.must(exists (select 1 from public.profiles where id = s.student_id and email like '%demo.test'), 'That student''s demo account isn''t there any more. Reseed the demo data first.', '55000');
  perform private.must(not exists (select 1 from public.cases x where (x.id = s.case_id or x.reference = s.reference or (x.student_id = s.student_id and x.stage <> 'closed'))
    and not private.is_demo_case(x.id)), 'Only demo cases can be replaced', '42501');
  delete from public.cases x where x.id = s.case_id or x.reference = s.reference or (x.student_id = s.student_id and x.stage <> 'closed');
  foreach t in array private.case_tables() loop
    execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1)', t, t) using coalesce(s.data -> t, '[]');
  end loop;
  -- Adding the documents updated the case's progress and its updated_at: put the saved values back.
  c := s.data -> 'cases' -> 0;
  alter table public.cases disable trigger cases_set_updated_at;
  update public.cases set sections_done = (c ->> 'sections_done')::smallint, evidence_count = (c ->> 'evidence_count')::smallint, updated_at = (c ->> 'updated_at')::timestamptz
  where id = s.case_id;
  alter table public.cases enable trigger cases_set_updated_at;
  perform private.log_admin_event(s.student_id, 'case_restore', jsonb_build_object('reference', s.reference, 'stage', s.stage, 'label', s.label));
  return s.case_id;
end;
$$;

-- Returns the snapshot's files, so the app can remove its copies.
create function public.admin_delete_snapshot(p_snapshot uuid)
returns text[] language plpgsql security definer set search_path = ''
as $$
declare s record;
begin
  perform private.require_admin();
  select * into s from public.case_snapshots where id = p_snapshot;
  perform private.must(found, 'That snapshot isn''t there any more', 'P0002');
  perform private.must(not s.built_in, 'The starting point comes with the demo data and stays', '42501');
  delete from public.case_snapshots where id = p_snapshot;
  perform private.log_admin_event(s.student_id, 'snapshot_delete', jsonb_build_object('reference', s.reference, 'label', s.label));
  return s.files;
end;
$$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('admin_test_cases', 'admin_snapshots', 'admin_snapshot_case', 'admin_snapshot_files', 'admin_case_files',
      'admin_erase_case', 'admin_restore_replaces', 'admin_restore_snapshot', 'admin_delete_snapshot')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Files: admins handle the files of demo cases and of snapshots, nothing else
-- ---------------------------------------------------------------------------
create policy "Portfolio files: admins handle demo cases and snapshots" on storage.objects for all to authenticated
  using (bucket_id = 'portfolio' and (select private.has_role('admin')) and (name like 'snapshots/%' or private.is_demo_case(private.path_case(name))))
  with check (bucket_id = 'portfolio' and (select private.has_role('admin')) and (name like 'snapshots/%' or private.is_demo_case(private.path_case(name))));
