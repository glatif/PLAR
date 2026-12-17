-- Loading a snapshot (Admin → Testing) put the interview questions back, which the question board's trigger took as a
-- change and undid any lock on the questions. Found loading Alex M.'s snapshot, 2026-12-17. The restore now marks
-- itself, and the trigger stands aside while it runs.

create or replace function private.questions_changed()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_case uuid := coalesce(new.case_id, old.case_id); r record;
begin
  if tg_op = 'UPDATE' and (new.body, new.slot, new.criterion_id, new.discuss) is not distinct from (old.body, old.slot, old.criterion_id, old.discuss) then
    return null;
  end if;
  if private.case_stage_of(v_case) is distinct from 'assessment' then return null; end if;
  -- Loading a snapshot (Admin → Testing) puts the questions back as they were: that isn't a change.
  if current_setting('plar.restoring', true) = 'on' then return null; end if;
  for r in update public.rating_sheets set ready_at = null where case_id = v_case and ready_at is not null returning assessor_id loop
    perform private.finish_tasks(v_case, 'lock');
    perform private.give_task(v_case, r.assessor_id, 'lock', private.student_name(v_case) || ' · The questions changed: look again and lock',
      'Your lock was undone so you both lock the same questions', 'ready', 2);
    perform private.event(v_case, 'assessment', 'A lock on the questions was undone', 'The questions changed after it', 'panel');
  end loop;
  return null;
end;
$$;

create or replace function public.admin_restore_snapshot(p_snapshot uuid)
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
  -- Rows go back exactly as saved: triggers that react to changes (a question changing undoes a lock) stand aside.
  perform set_config('plar.restoring', 'on', true);
  foreach t in array private.case_tables() loop
    execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1)', t, t) using coalesce(s.data -> t, '[]');
  end loop;
  perform set_config('plar.restoring', 'off', true);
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
