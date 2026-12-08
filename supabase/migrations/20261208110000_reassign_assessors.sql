-- The manager (or whoever holds the assignment step) can change a case's assessors while the portfolio is being
-- rated: swap chair and writer, or replace one or both. A replaced assessor's private ratings and notes on the
-- case are removed, since they no longer assess it; anyone staying keeps theirs. A reason is required.
create function public.office_reassign(p_case uuid, p_chair uuid, p_writer uuid, p_note text)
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

  -- Whoever leaves: their private work on this case and their open tasks go.
  delete from public.ratings where case_id = p_case and assessor_id = any (v_gone);
  delete from public.interview_notes where case_id = p_case and assessor_id = any (v_gone);
  delete from public.rating_sheets where case_id = p_case and assessor_id = any (v_gone);
  delete from public.tasks where case_id = p_case and assignee_id = any (v_gone) and status <> 'done';

  -- With someone new, the pair hasn't both rated any more: comparing waits until the newcomer submits.
  if cardinality(v_new) > 0 then
    update public.rating_sheets set ready_at = null where case_id = p_case;
    delete from public.tasks where case_id = p_case and kind = 'prepare' and status <> 'done';
  end if;

  delete from public.case_assessors where case_id = p_case;
  insert into public.case_assessors (case_id, assessor_id, role) values (p_case, p_chair, 'chair'), (p_case, p_writer, 'writer');
  insert into public.rating_sheets (case_id, assessor_id) values (p_case, p_chair), (p_case, p_writer) on conflict do nothing;

  perform private.give_task(p_case, x, 'rate', private.student_name(p_case) || ' · Rate the portfolio',
    case when x = p_chair then 'Chair' else 'Writer' end || ' · private until you both submit', 'ready', 14)
  from unnest(v_new) x;

  perform private.decision(p_case, 'assignment', 'reassigned', p_note);
  perform private.event(p_case, 'assessment', 'Assessors changed', trim(p_note), 'staff');
end;
$$;
revoke all on function public.office_reassign(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.office_reassign(uuid, uuid, uuid, text) to authenticated;
