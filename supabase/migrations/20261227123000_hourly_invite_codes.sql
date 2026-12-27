-- Permanent profile invite codes become one-hour generated codes.

drop trigger if exists profiles_assign_invite_code on public.profiles;
drop trigger if exists profiles_preserve_invite_code on public.profiles;
drop function if exists public.assign_profile_invite_code();
drop function if exists public.preserve_profile_invite_code();

alter table public.profiles drop constraint if exists profiles_invite_code_format;
drop index if exists public.profiles_invite_code_key;
alter table public.profiles drop column if exists invite_code;

create table if not exists public.invite_codes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  code text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint invite_codes_code_key unique (code),
  constraint invite_codes_code_format check (code ~ '^[A-Z0-9]{6}$'),
  constraint invite_codes_expires_after_created check (expires_at > created_at)
);

comment on table public.invite_codes is '설정에서 생성한 1시간짜리 커플 초대 코드.';
comment on column public.invite_codes.user_id is '초대 코드를 만든 사람.';
comment on column public.invite_codes.expires_at is '이 시각이 지나면 코드로 연결할 수 없다.';

create index if not exists invite_codes_user_id_idx on public.invite_codes (user_id);
create index if not exists invite_codes_expires_at_idx on public.invite_codes (expires_at);

alter table public.invite_codes enable row level security;

drop policy if exists invite_codes_select_own on public.invite_codes;
create policy invite_codes_select_own
  on public.invite_codes
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.invite_codes from public, anon, authenticated;
grant select on table public.invite_codes to authenticated;
grant all on table public.invite_codes to postgres, service_role;

revoke all on sequence public.invite_codes_id_seq from public, anon, authenticated;
grant usage, select on sequence public.invite_codes_id_seq to postgres, service_role;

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
  where user_id = me
     or expires_at <= now();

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
    raise exception '만료된 초대 코드예요' using errcode = '22023';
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
    raise exception '만료된 초대 코드예요' using errcode = '22023';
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
