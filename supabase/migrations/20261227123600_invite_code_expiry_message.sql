-- Keep expired invite codes so a partner can be told the validity period has passed.

create or replace function public.generate_invite_code()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  candidate text;
  bytes bytea;
  i integer;
  attempt integer;
  expires timestamptz := now() + interval '1 hour';
begin
  if me is null then
    raise exception '로그인이 필요해요' using errcode = '28000';
  end if;

  if not exists (select 1 from public.profiles where user_id = me) then
    raise exception '프로필이 없어요' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.couple_members where user_id = me) then
    raise exception '이미 연결되어 있어요' using errcode = 'P0001';
  end if;

  delete from public.invite_codes
  where user_id = me;

  for attempt in 1..8 loop
    candidate := '';
    bytes := extensions.gen_random_bytes(6);
    for i in 0..5 loop
      candidate := candidate || substr(alphabet, (get_byte(bytes, i) % 36) + 1, 1);
    end loop;

    begin
      insert into public.invite_codes (user_id, code, expires_at)
      values (me, candidate, expires);

      return jsonb_build_object(
        'code', candidate,
        'expires_at', expires
      );
    exception
      when unique_violation then
        null;
    end;
  end loop;

  raise exception '초대 코드를 만들지 못했어요' using errcode = 'P0001';
end;
$$;

create or replace function public.connect_with_invite_code(code text)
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

  select invite.user_id, invite.expires_at
  into inviter, invite_expires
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

  select invite.user_id, invite.expires_at
  into inviter, invite_expires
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

revoke all on function public.generate_invite_code() from public, anon;
grant execute on function public.generate_invite_code() to authenticated, postgres, service_role;

revoke all on function public.connect_with_invite_code(text) from public, anon;
grant execute on function public.connect_with_invite_code(text) to authenticated, postgres, service_role;
