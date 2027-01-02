-- Active membership remains the source of permissions. Archive IDs only, never content.
create table private.ended_couples (
  couple_id bigint primary key,
  ended_at timestamptz not null default now(),
  ended_by uuid not null,
  relationship jsonb not null,
  members jsonb not null
);
create table private.ended_links (
  couple_id bigint references private.ended_couples,
  source_table text not null,
  source_id uuid not null,
  links jsonb not null,
  primary key (couple_id, source_table, source_id)
);
revoke all on private.ended_couples, private.ended_links from public, anon, authenticated;

-- Preserve current grants. Only future pairs get a new boundary, even for the same two users.
alter table public.couples add column share_from timestamptz not null default '-infinity';
alter table public.couples alter column share_from set default now();
revoke update on public.couples from authenticated;
grant update(started_on) on public.couples to authenticated;

-- Existing permissive policies still check ownership and category switches.
create function private.current_pair_since() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select share_from from public.couples where id = (select private.my_couple_id())
$$;
revoke all on function private.current_pair_since() from public, anon;
grant execute on function private.current_pair_since() to authenticated;

create function private.keep_record_origin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
    new.user_id := old.user_id;
    new.id := old.id;
  end if;
  return new;
end $$;

do $$
declare relation text;
begin
  foreach relation in array array['stories','story_albums','todos','bucket_items','memos','calendar_events','ddays']
  loop
    execute format('create trigger keep_record_origin before insert or update on public.%I
      for each row execute function private.keep_record_origin()', relation);
    execute format('create policy current_relationship on public.%I as restrictive for all to authenticated
      using (user_id = (select auth.uid()) or created_at >= (select private.current_pair_since()))', relation);
  end loop;
end $$;

-- Reads and writes on children inherit the parent story RLS, including old comments.
create policy visible_parent on public.story_comments as restrictive for all to authenticated
  using (exists (select from public.stories s where s.id = story_id));
create policy visible_parent on public.story_photos as restrictive for all to authenticated
  using (exists (select from public.stories s where s.id = story_id));

-- The uploader may be different from the story owner. Never authorize an arbitrary
-- object through a forged photo row. The app uses uploader/story/photo.jpg.
create function private.check_story_path() returns trigger
language plpgsql set search_path = '' as $$
begin
  if split_part(new.storage_path,'/',2) is distinct from new.story_id::text then
    raise exception 'Invalid story photo path';
  end if;
  return new;
end $$;
create trigger check_story_path before insert or update on public.story_photos
  for each row execute function private.check_story_path();

create index if not exists story_photos_storage_path_idx on public.story_photos(storage_path);
create function private.story_object_access(object_name text, writing boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when exists (select from public.story_photos where storage_path = object_name)
    then exists (
      select from public.story_photos p join public.stories s on s.id=p.story_id
      where p.storage_path=object_name and (s.user_id=auth.uid() or
        (not writing and s.created_at >= private.current_pair_since()
          and private.partner_can_see(s.user_id,'stories')))
    )
    else split_part(object_name,'/',1)=auth.uid()::text end
$$;
revoke all on function private.story_object_access(text,boolean) from public, anon;
grant execute on function private.story_object_access(text,boolean) to authenticated;
alter policy stories_storage_select_visible on storage.objects
  using (bucket_id='stories' and private.story_object_access(name,false));
alter policy stories_storage_update_own on storage.objects
  using (bucket_id='stories' and split_part(name,'/',1)=auth.uid()::text and private.story_object_access(name,true))
  with check (bucket_id='stories' and split_part(name,'/',1)=auth.uid()::text and private.story_object_access(name,true));
alter policy stories_storage_delete_own on storage.objects
  using (bucket_id='stories' and private.story_object_access(name,true));

create or replace function public.disconnect_couple(expected_couple_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  cid bigint := expected_couple_id;
  ids uuid[];
begin
  if me is null or not exists (select from public.couple_members where user_id=me and couple_id=cid) then
    raise exception '현재 연결을 확인해 주세요' using errcode='42501';
  end if;
  perform 1 from public.profiles where user_id in
    (select user_id from public.couple_members where couple_id=cid) order by user_id for update;
  perform 1 from public.couples where id=cid for update;
  select array_agg(user_id) into ids from public.couple_members where couple_id=cid;
  if cardinality(ids) is distinct from 2 or not (me=any(ids)) then
    raise exception '이미 변경된 연결이에요' using errcode='42501';
  end if;

  insert into private.ended_couples(couple_id,ended_by,relationship,members)
    select cid,me,to_jsonb(c),(select jsonb_agg(to_jsonb(m)) from public.couple_members m where couple_id=cid)
    from public.couples c where c.id=cid;

  -- Capture only references that will change. Either end of a bucket link may be populated.
  insert into private.ended_links
    select cid,'stories',s.id,jsonb_strip_nulls(jsonb_build_object(
      'album_id',case when a.user_id<>s.user_id then a.id end,
      'bucket_item_id',case when b.user_id<>s.user_id then b.id end))
    from public.stories s left join public.story_albums a on a.id=s.album_id
    left join public.bucket_items b on b.id=s.bucket_item_id
    where s.user_id=any(ids) and (a.user_id<>s.user_id or b.user_id<>s.user_id)
    union all
    select cid,'bucket_items',b.id,jsonb_build_object('story_id',s.id)
    from public.bucket_items b join public.stories s on s.id=b.story_id
    where b.user_id=any(ids) and b.user_id<>s.user_id
    union all
    select cid,'todos',id,jsonb_build_object('assignee_id',assignee_id)
    from public.todos where user_id=any(ids) and assignee_id is distinct from user_id
    union all
    select cid,'calendar_events',e.id,jsonb_build_object('assignee_id',e.assignee_id,'dday_id',e.dday_id)
    from public.calendar_events e left join public.ddays d on d.id=e.dday_id
    where e.user_id=any(ids) and (e.assignee_id is distinct from e.user_id or d.user_id<>e.user_id);

  update public.stories s set
    album_id=case when l.links ? 'album_id' then null else s.album_id end,
    bucket_item_id=case when l.links ? 'bucket_item_id' then null else s.bucket_item_id end
    from private.ended_links l where l.couple_id=cid and l.source_table='stories' and s.id=l.source_id;
  update public.bucket_items b set story_id=null from private.ended_links l
    where l.couple_id=cid and l.source_table='bucket_items' and b.id=l.source_id;
  update public.todos set assignee_id=user_id where user_id=any(ids) and assignee_id is distinct from user_id;
  update public.calendar_events e set assignee_id=e.user_id,
    dday_id=case when exists(select from public.ddays d where d.id=e.dday_id and d.user_id<>e.user_id)
      then null else e.dday_id end
    from private.ended_links l where l.couple_id=cid and l.source_table='calendar_events' and e.id=l.source_id;

  -- Remove active grants only. Removing members first also preserves personal covers.
  delete from public.couple_share_settings where couple_id=cid;
  delete from public.couple_members where couple_id=cid;
  delete from public.couples where id=cid;
end $$;

-- Legacy clients must follow the same transaction.
create or replace function public.disconnect_couple()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.disconnect_couple(private.my_couple_id());
  return (select jsonb_build_object('cover_path',cover_path) from public.profiles where user_id=auth.uid());
end $$;
revoke all on function public.disconnect_couple() from public,anon;
grant execute on function public.disconnect_couple() to authenticated;

-- The push worker runs outside RLS.
create or replace function public.claim_calendar_push(worker_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare jobs jsonb; receipts jsonb;
begin
  if not exists (select 1 from vault.decrypted_secrets where name='calendar_push_key' and decrypted_secret=worker_key)
    then raise exception 'Unauthorized' using errcode='42501'; end if;
  delete from private.calendar_deliveries where claimed_at < now()-interval '8 days';
  with due as materialized (
    select e.id, e.title, e.all_day, e.alarm, e.alarm_timezone, t.occurrence, d.token
    from public.calendar_events e
    cross join lateral private.calendar_due(e.starts_at,e.alarm_timezone,e.repeat,e.alarm,now()) t
    join private.calendar_devices d on (e.assignee_id is null or d.user_id=e.assignee_id)
    join public.calendar_push_preferences p on p.user_id=d.user_id and p.enabled
    join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id and (s.not_after is null or s.not_after>now())
    where e.alarm <> 'none' and e.created_at <= t.fire_at
      and (e.user_id=d.user_id or exists (
        select 1 from public.couple_members owner
        join public.couple_members partner on partner.couple_id=owner.couple_id
        left join public.couple_share_settings sh on sh.couple_id=owner.couple_id and sh.user_id=owner.user_id
        where owner.user_id=e.user_id and partner.user_id=d.user_id and sh.share_calendar
          and e.created_at >= (select share_from from public.couples where id=owner.couple_id)
      ))
      and not exists (select 1 from private.calendar_deliveries x where x.event_id=e.id and x.token=d.token and x.occurrence=t.occurrence)
    order by t.fire_at,e.id,d.token limit 100
  ), claimed as (
    insert into private.calendar_deliveries(event_id,token,occurrence)
      select id,token,occurrence from due on conflict do nothing returning *
  )
  select jsonb_agg(jsonb_build_object('id',c.id::text,'token',c.token,'title',d.title,'alarm',d.alarm,
    'date',to_char(d.occurrence at time zone d.alarm_timezone,'YYYY-MM-DD'),
    'time',case when d.all_day then null else to_char(d.occurrence at time zone d.alarm_timezone,'HH24:MI') end))
  into jobs from claimed c join due d on d.id=c.event_id and d.token=c.token and d.occurrence=c.occurrence;

  select jsonb_agg(r) into receipts from (
    select id::text, ticket from private.calendar_deliveries
    where status='accepted' and claimed_at < now()-interval '15 minutes' order by claimed_at limit 300
  ) r;
  return jsonb_build_object('jobs',coalesce(jobs,'[]'::jsonb),'receipts',coalesce(receipts,'[]'::jsonb));
end $$;
