-- Couple members can read each other's profile photos for story comments.

drop policy if exists avatars_select_own on storage.objects;
drop policy if exists avatars_select_visible on storage.objects;
create policy avatars_select_visible
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (
      owner_id = ((select auth.uid())::text)
      or (storage.foldername(name))[1] = ((select auth.uid())::text)
      or (storage.foldername(name))[1] in (
        select member.user_id::text
        from public.couple_members member
        where member.couple_id = (select private.my_couple_id())
      )
    )
  );
