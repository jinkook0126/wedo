-- The person entering an invite code also chooses what they share with the partner.

drop function if exists public.connect_with_invite_code(text);

create function public.connect_with_invite_code(
  code text,
  share_todos boolean default true,
  share_buckets boolean default true,
  share_memos boolean default true,
  share_calendar boolean default true,
  share_stories boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  normalized text := upper(btrim(code));
  inviter uuid;
  invite_expires timestamptz;
  invite_share_todos boolean;
  invite_share_buckets boolean;
  invite_share_memos boolean;
  invite_share_calendar boolean;
  invite_share_stories boolean;
  new_id bigint;
  partner_nickname text;
  partner_cover text;
begin
  if me is null then
    raise exception '로그인이 필요해요' using errcode = '28000';
  end if;

  if normalized !~ '^[A-Z0-9]{6}$' then
    raise exception '초대 코드를 확인해 주세요' using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles where user_id = me) then
    raise exception '프로필이 없어요' using errcode = 'P0002';
  end if;

  select
    invite.user_id,
    invite.expires_at,
    invite.share_todos,
    invite.share_buckets,
    invite.share_memos,
    invite.share_calendar,
    invite.share_stories
  into
    inviter,
    invite_expires,
    invite_share_todos,
    invite_share_buckets,
    invite_share_memos,
    invite_share_calendar,
    invite_share_stories
  from public.invite_codes as invite
  where invite.code = normalized;

  if inviter is null then
    raise exception '없는 초대 코드예요' using errcode = 'P0002';
  end if;

  if invite_expires <= now() then
    raise exception '유효기간이 지났어요' using errcode = '22023';
  end if;

  if inviter = me then
    raise exception '내 코드는 입력할 수 없어요' using errcode = '22023';
  end if;

  perform 1
  from public.profiles
  where user_id in (me, inviter)
  order by user_id
  for update;

  select
    invite.user_id,
    invite.expires_at,
    invite.share_todos,
    invite.share_buckets,
    invite.share_memos,
    invite.share_calendar,
    invite.share_stories
  into
    inviter,
    invite_expires,
    invite_share_todos,
    invite_share_buckets,
    invite_share_memos,
    invite_share_calendar,
    invite_share_stories
  from public.invite_codes as invite
  where invite.code = normalized;

  if inviter is null then
    raise exception '없는 초대 코드예요' using errcode = 'P0002';
  end if;

  if invite_expires <= now() then
    raise exception '유효기간이 지났어요' using errcode = '22023';
  end if;

  if exists (select 1 from public.couple_members where user_id = me) then
    raise exception '이미 연결되어 있어요' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.couple_members where user_id = inviter) then
    raise exception '이미 연결된 코드예요' using errcode = 'P0001';
  end if;

  begin
    insert into public.couples (inviter_id)
    values (inviter)
    returning id into new_id;

    insert into public.couple_members (couple_id, user_id)
    values (new_id, inviter), (new_id, me);

    insert into public.couple_share_settings (
      couple_id,
      user_id,
      share_todos,
      share_buckets,
      share_memos,
      share_calendar,
      share_stories
    )
    values
      (
        new_id,
        inviter,
        invite_share_todos,
        invite_share_buckets,
        invite_share_memos,
        invite_share_calendar,
        invite_share_stories
      ),
      (
        new_id,
        me,
        coalesce(share_todos, true),
        coalesce(share_buckets, true),
        coalesce(share_memos, true),
        coalesce(share_calendar, true),
        coalesce(share_stories, true)
      );
  exception
    when unique_violation then
      raise exception '이미 연결되어 있어요' using errcode = '23505';
  end;

  delete from public.invite_codes
  where user_id in (me, inviter);

  select nickname, cover_path
  into partner_nickname, partner_cover
  from public.profiles
  where user_id = inviter;

  return jsonb_build_object(
    'couple_id', new_id,
    'partner_user_id', inviter,
    'partner_nickname', partner_nickname,
    'cover_path', partner_cover
  );
end;
$$;

revoke all on function public.connect_with_invite_code(text, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.connect_with_invite_code(text, boolean, boolean, boolean, boolean, boolean) to authenticated, postgres, service_role;
