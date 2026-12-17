-- Admin → Testing: erasing or reloading a demo case also clears its AI interview recordings (they aren't copied into
-- snapshots: too large, and a reloaded case starts before the interview anyway). Demo cases only.
create policy "Interview recordings: admins list demo cases'" on storage.objects for select to authenticated
  using (bucket_id = 'interviews' and (select private.has_role('admin')) and private.is_demo_case(private.path_case(name)));
create policy "Interview recordings: admins clear demo cases'" on storage.objects for delete to authenticated
  using (bucket_id = 'interviews' and (select private.has_role('admin')) and private.is_demo_case(private.path_case(name)));
