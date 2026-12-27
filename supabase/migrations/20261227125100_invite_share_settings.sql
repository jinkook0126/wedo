-- Invite codes carry the inviter's share choices. After pairing, each member's
-- flags decide which of their rows the partner can see.

alter table public.invite_codes
  add column if not exists share_todos boolean not null default true,
  add column if not exists share_buckets boolean not null default true,
  add column if not exists share_memos boolean not null default true,
  add column if not exists share_calendar boolean not null default true,
  add column if not exists share_stories boolean not null default true;

comment on column public.invite_codes.share_todos is '연결 후 초대자가 할 일을 상대에게 공유할지.';
comment on column public.invite_codes.share_buckets is '연결 후 초대자가 버킷리스트를 상대에게 공유할지.';
comment on column public.invite_codes.share_memos is '연결 후 초대자가 메모를 상대에게 공유할지.';
comment on column public.invite_codes.share_calendar is '연결 후 초대자가 일정을 상대에게 공유할지.';
comment on column public.invite_codes.share_stories is '연결 후 초대자가 스토리를 상대에게 공유할지.';

create table if not exists public.couple_share_settings (
  couple_id bigint not null references public.couples (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  share_todos boolean not null default true,
  share_buckets boolean not null default true,
  share_memos boolean not null default true,
  share_calendar boolean not null default true,
  share_stories boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (couple_id, user_id)
);

comment on table public.couple_share_settings is '커플 각자가 상대에게 공개하는 데이터 범위.';

create index if not exists couple_share_settings_user_id_idx
  on public.couple_share_settings (user_id);

alter table public.couple_share_settings enable row level security;

drop policy if exists couple_share_settings_select_couple on public.couple_share_settings;
create policy couple_share_settings_select_couple
  on public.couple_share_settings
  for select
  to authenticated
  using (couple_id = (select private.my_couple_id()));

revoke all on table public.couple_share_settings from public, anon, authenticated;
grant select on table public.couple_share_settings to authenticated;
grant all on table public.couple_share_settings to postgres, service_role;

create or replace function private.partner_can_see(owner uuid, category text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    owner is not null
    and owner <> (select auth.uid())
    and exists (
      select 1
      from public.couple_members as me
      join public.couple_members as partner
        on partner.couple_id = me.couple_id
       and partner.user_id = owner
      left join public.couple_share_settings as share
        on share.couple_id = me.couple_id
       and share.user_id = owner
      where me.user_id = (select auth.uid())
        and case category
          when 'todos' then coalesce(share.share_todos, true)
          when 'buckets' then coalesce(share.share_buckets, true)
          when 'memos' then coalesce(share.share_memos, true)
          when 'calendar' then coalesce(share.share_calendar, true)
          when 'stories' then coalesce(share.share_stories, true)
          else false
        end
    );
$$;

revoke all on function private.partner_can_see(uuid, text) from public, anon;
grant execute on function private.partner_can_see(uuid, text) to authenticated, postgres, service_role;

drop function if exists public.generate_invite_code();

create function public.generate_invite_code(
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
        coalesce(share_todos, true),
        coalesce(share_buckets, true),
        coalesce(share_memos, true),
        coalesce(share_calendar, true),
        coalesce(share_stories, true)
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
      (new_id, me, true, true, true, true, true);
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

revoke all on function public.generate_invite_code(boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.generate_invite_code(boolean, boolean, boolean, boolean, boolean) to authenticated, postgres, service_role;

revoke all on function public.connect_with_invite_code(text) from public, anon;
grant execute on function public.connect_with_invite_code(text) to authenticated, postgres, service_role;

-- Visibility now depends on the owner's share flags.

drop policy if exists todos_select_visible on public.todos;
create policy todos_select_visible on public.todos for select to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'todos')));
drop policy if exists todos_update_visible on public.todos;
create policy todos_update_visible on public.todos for update to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'todos')))
with check ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'todos')));
drop policy if exists todos_delete_visible on public.todos;
create policy todos_delete_visible on public.todos for delete to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'todos')));

drop policy if exists bucket_items_select_visible on public.bucket_items;
create policy bucket_items_select_visible on public.bucket_items for select to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'buckets')));
drop policy if exists bucket_items_update_visible on public.bucket_items;
create policy bucket_items_update_visible on public.bucket_items for update to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'buckets')))
with check ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'buckets')));
drop policy if exists bucket_items_delete_visible on public.bucket_items;
create policy bucket_items_delete_visible on public.bucket_items for delete to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'buckets')));

drop policy if exists memos_select_visible on public.memos;
create policy memos_select_visible on public.memos for select to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'memos')));
drop policy if exists memos_update_visible on public.memos;
create policy memos_update_visible on public.memos for update to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'memos')))
with check ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'memos')));
drop policy if exists memos_delete_visible on public.memos;
create policy memos_delete_visible on public.memos for delete to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'memos')));

drop policy if exists calendar_events_select_visible on public.calendar_events;
create policy calendar_events_select_visible on public.calendar_events for select to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'calendar')));
drop policy if exists calendar_events_update_visible on public.calendar_events;
create policy calendar_events_update_visible on public.calendar_events for update to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'calendar')))
with check ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'calendar')));
drop policy if exists calendar_events_delete_visible on public.calendar_events;
create policy calendar_events_delete_visible on public.calendar_events for delete to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'calendar')));

drop policy if exists ddays_select_visible on public.ddays;
create policy ddays_select_visible on public.ddays for select to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'calendar')));
drop policy if exists ddays_update_visible on public.ddays;
create policy ddays_update_visible on public.ddays for update to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'calendar')))
with check ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'calendar')));
drop policy if exists ddays_delete_visible on public.ddays;
create policy ddays_delete_visible on public.ddays for delete to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'calendar')));

drop policy if exists stories_select_visible on public.stories;
create policy stories_select_visible on public.stories for select to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'stories')));
drop policy if exists stories_update_visible on public.stories;
create policy stories_update_visible on public.stories for update to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'stories')))
with check ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'stories')));
drop policy if exists stories_delete_visible on public.stories;
create policy stories_delete_visible on public.stories for delete to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'stories')));

drop policy if exists story_albums_select_visible on public.story_albums;
create policy story_albums_select_visible on public.story_albums for select to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'stories')));
drop policy if exists story_albums_update_visible on public.story_albums;
create policy story_albums_update_visible on public.story_albums for update to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'stories')))
with check ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'stories')));
drop policy if exists story_albums_delete_visible on public.story_albums;
create policy story_albums_delete_visible on public.story_albums for delete to authenticated
using ((select auth.uid()) = user_id or (select private.partner_can_see(user_id, 'stories')));

drop policy if exists story_photos_select_visible on public.story_photos;
create policy story_photos_select_visible on public.story_photos for select to authenticated
using (
  exists (
    select 1 from public.stories as story
    where story.id = story_id
      and ((select auth.uid()) = story.user_id or (select private.partner_can_see(story.user_id, 'stories')))
  )
);
drop policy if exists story_photos_insert_visible on public.story_photos;
create policy story_photos_insert_visible on public.story_photos for insert to authenticated
with check (
  exists (
    select 1 from public.stories as story
    where story.id = story_id
      and ((select auth.uid()) = story.user_id or (select private.partner_can_see(story.user_id, 'stories')))
  )
);
drop policy if exists story_photos_update_visible on public.story_photos;
create policy story_photos_update_visible on public.story_photos for update to authenticated
using (
  exists (
    select 1 from public.stories as story
    where story.id = story_id
      and ((select auth.uid()) = story.user_id or (select private.partner_can_see(story.user_id, 'stories')))
  )
)
with check (
  exists (
    select 1 from public.stories as story
    where story.id = story_id
      and ((select auth.uid()) = story.user_id or (select private.partner_can_see(story.user_id, 'stories')))
  )
);
drop policy if exists story_photos_delete_visible on public.story_photos;
create policy story_photos_delete_visible on public.story_photos for delete to authenticated
using (
  exists (
    select 1 from public.stories as story
    where story.id = story_id
      and ((select auth.uid()) = story.user_id or (select private.partner_can_see(story.user_id, 'stories')))
  )
);

drop policy if exists story_comments_select_visible on public.story_comments;
create policy story_comments_select_visible on public.story_comments for select to authenticated
using (
  exists (
    select 1 from public.stories as story
    where story.id = story_id
      and ((select auth.uid()) = story.user_id or (select private.partner_can_see(story.user_id, 'stories')))
  )
);
drop policy if exists story_comments_insert_own on public.story_comments;
create policy story_comments_insert_own on public.story_comments for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.stories as story
    where story.id = story_id
      and ((select auth.uid()) = story.user_id or (select private.partner_can_see(story.user_id, 'stories')))
  )
);

drop policy if exists stories_storage_select_visible on storage.objects;
create policy stories_storage_select_visible
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'stories'
    and (
      (storage.foldername(name))[1] = ((select auth.uid()))::text
      or exists (
        select 1
        from public.couple_members as member
        where member.couple_id = (select private.my_couple_id())
          and member.user_id::text = (storage.foldername(name))[1]
          and (select private.partner_can_see(member.user_id, 'stories'))
      )
    )
  );
