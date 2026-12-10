-- The case already keeps the TRU student number (t_id), so the column added this morning goes, and accepting a
-- request writes the number there.
alter table public.cases drop column student_number;

create or replace function public.advisor_accept_request(p_request uuid, p_email text, p_full_name text, p_student_number text, p_password text,
                                              p_program text, p_pathway text, p_courses text[], p_lower integer, p_upper integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  r public.plar_requests := private.my_request(p_request);
  v_id uuid;
  v_case uuid;
  v_number text := upper(regexp_replace(coalesce(p_student_number, r.student_number), '[\s-]', '', 'g'));
begin
  perform private.must(v_number ~ '^T\d{8}$', 'The student number is a T followed by 8 digits', '22023');
  v_id := private.create_student_account(p_email, p_full_name, p_password);
  perform private.log_admin_event(v_id, 'person_added', jsonb_build_object('roles', jsonb_build_array('student'), 'by', 'advisor', 'from', 'request'));
  v_case := private.open_case(v_id, (select auth.uid()), p_program, p_pathway, p_courses, p_lower, p_upper);
  update public.cases set t_id = v_number where id = v_case;
  update public.plar_requests set status = 'accepted', case_id = v_case, advisor_id = (select auth.uid()), decided_by = (select auth.uid()), decided_at = now()
  where id = r.id;
  perform private.event(v_case, 'intake', 'Request sent from the website',
    to_char(r.created_at at time zone 'America/Vancouver', 'FMMonth FMDD, FMHH12:MI am') || case when r.note <> '' then ' · ' || left(r.note, 300) else '' end, 'staff');
  return v_case;
end;
$$;
