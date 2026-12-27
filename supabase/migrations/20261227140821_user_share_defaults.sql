-- Each user keeps a default share range before pairing. New profiles start with
-- every category visible, and connecting still asks once more.

create table if not exists public.user_share_settings (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  share_todos boolean not null default true,
  share_buckets boolean not null default true,
  share_memos boolean not null default true,
  share_calendar boolean not null default true,
  share_stories boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_share_settings is '연결 전에도 저장하는 기본 데이터 공유 범위. 기본값은 모두 공개.';
comment on column public.user_share_settings.share_todos is '할 일을 상대에게 공유할지. 기본값은 true.';
comment on column public.user_share_settings.share_buckets is '버킷리스트를 상대에게 공유할지. 기본값은 true.';
comment on column public.user_share_settings.share_memos is '메모를 상대에게 공유할지. 기본값은 true.';
comment on column public.user_share_settings.share_calendar is '일정을 상대에게 공유할지. 기본값은 true.';
comment on column public.user_share_settings.share_stories is '스토리를 상대에게 공유할지. 기본값은 true.';

alter table public.user_share_settings enable row level security;

drop policy if exists user_share_settings_select_own on public.user_share_settings;
create policy user_share_settings_select_own
  on public.user_share_settings
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists user_share_settings_insert_own on public.user_share_settings;
create policy user_share_settings_insert_own
  on public.user_share_settings
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists user_share_settings_update_own on public.user_share_settings;
create policy user_share_settings_update_own
  on public.user_share_settings
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.user_share_settings from public, anon, authenticated;
grant select, insert, update on table public.user_share_settings to authenticated;
grant all on table public.user_share_settings to postgres, service_role;

insert into public.user_share_settings (user_id)
select profile.user_id
from public.profiles as profile
on conflict (user_id) do nothing;

create or replace function private.ensure_user_share_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_share_settings (user_id)
  values (new.user_id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function private.ensure_user_share_settings() from public, anon, authenticated;

drop trigger if exists profiles_ensure_user_share_settings on public.profiles;
create trigger profiles_ensure_user_share_settings
  after insert on public.profiles
  for each row execute function private.ensure_user_share_settings();

create or replace function public.generate_invite_code(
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
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  candidate text;
  bytes bytea;
  i integer;
  attempt integer;
  expires timestamptz := now() + interval '1 hour';
  next_share_todos boolean := coalesce(share_todos, true);
  next_share_buckets boolean := coalesce(share_buckets, true);
  next_share_memos boolean := coalesce(share_memos, true);
  next_share_calendar boolean := coalesce(share_calendar, true);
  next_share_stories boolean := coalesce(share_stories, true);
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

  insert into public.user_share_settings (
    user_id,
    share_todos,
    share_buckets,
    share_memos,
    share_calendar,
    share_stories,
    updated_at
  )
  values (
    me,
    next_share_todos,
    next_share_buckets,
    next_share_memos,
    next_share_calendar,
    next_share_stories,
    now()
  )
  on conflict (user_id) do update
  set
    share_todos = excluded.share_todos,
    share_buckets = excluded.share_buckets,
    share_memos = excluded.share_memos,
    share_calendar = excluded.share_calendar,
    share_stories = excluded.share_stories,
    updated_at = now();

  delete from public.invite_codes
  where user_id = me;

  for attempt in 1..8 loop
    candidate := '';
    bytes := extensions.gen_random_bytes(6);
    for i in 0..5 loop
      candidate := candidate || substr(alphabet, (get_byte(bytes, i) % 36) + 1, 1);
    end loop;

    begin
      insert into public.invite_codes (
        user_id,
        code,
        expires_at,
        share_todos,
        share_buckets,
        share_memos,
        share_calendar,
        share_stories
      )
      values (
        me,
        candidate,
        expires,
        next_share_todos,
        next_share_buckets,
        next_share_memos,
        next_share_calendar,
        next_share_stories
      );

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

revoke all on function public.generate_invite_code(boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.generate_invite_code(boolean, boolean, boolean, boolean, boolean) to authenticated, postgres, service_role;

create or replace function public.connect_with_invite_code(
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
  next_share_todos boolean := coalesce(share_todos, true);
  next_share_buckets boolean := coalesce(share_buckets, true);
  next_share_memos boolean := coalesce(share_memos, true);
  next_share_calendar boolean := coalesce(share_calendar, true);
  next_share_stories boolean := coalesce(share_stories, true);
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
        next_share_todos,
        next_share_buckets,
        next_share_memos,
        next_share_calendar,
        next_share_stories
      );

    insert into public.user_share_settings (
      user_id,
      share_todos,
      share_buckets,
      share_memos,
      share_calendar,
      share_stories,
      updated_at
    )
    values
      (
        inviter,
        invite_share_todos,
        invite_share_buckets,
        invite_share_memos,
        invite_share_calendar,
        invite_share_stories,
        now()
      ),
      (
        me,
        next_share_todos,
        next_share_buckets,
        next_share_memos,
        next_share_calendar,
        next_share_stories,
        now()
      )
    on conflict (user_id) do update
    set
      share_todos = excluded.share_todos,
      share_buckets = excluded.share_buckets,
      share_memos = excluded.share_memos,
      share_calendar = excluded.share_calendar,
      share_stories = excluded.share_stories,
      updated_at = now();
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
