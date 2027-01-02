-- Require the relationship shown in the confirmation dialog, even after a reconnect.
create or replace function public.disconnect_couple(expected_couple_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not exists (
    select 1 from public.couple_members
    where user_id = me and couple_id = expected_couple_id
  ) then
    raise exception '현재 연결을 확인해 주세요' using errcode = '42501';
  end if;

  -- Match the profile lock order used by connect_with_invite_code.
  perform 1 from public.profiles
  where user_id in (
    select user_id from public.couple_members where couple_id = expected_couple_id
  )
  order by user_id for update;

  perform 1 from public.couple_members
  where user_id = me and couple_id = expected_couple_id for update;
  if not found then
    return;
  end if;

  delete from public.couple_share_settings where couple_id = expected_couple_id;
  delete from public.couple_members where couple_id = expected_couple_id;
  delete from public.couples where id = expected_couple_id;
end;
$$;

revoke all on function public.disconnect_couple(bigint) from public, anon;
grant execute on function public.disconnect_couple(bigint) to authenticated;
