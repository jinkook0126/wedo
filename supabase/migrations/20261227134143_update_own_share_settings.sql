-- Each couple member can change only their own share flags after pairing.

grant update on table public.couple_share_settings to authenticated;

drop policy if exists couple_share_settings_update_own on public.couple_share_settings;
create policy couple_share_settings_update_own
  on public.couple_share_settings
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
