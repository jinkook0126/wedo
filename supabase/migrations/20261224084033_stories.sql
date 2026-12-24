-- Story albums, posts, photos, and comments.
-- Rows stay owned by user_id so solo data remains after couple matching.

create table if not exists public.story_albums (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  label text not null,
  color text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint story_albums_label_len check (char_length(label) >= 1 and char_length(label) <= 40),
  constraint story_albums_user_label_key unique (user_id, label)
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  album_id uuid references public.story_albums (id) on delete set null,
  bucket_item_id uuid references public.bucket_items (id) on delete set null,
  story_date date not null,
  caption text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stories_caption_len check (char_length(caption) <= 2000),
  constraint stories_bucket_item_id_key unique (bucket_item_id)
);

create table if not exists public.story_photos (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories (id) on delete cascade,
  storage_path text not null,
  sort_order smallint not null,
  latitude double precision,
  longitude double precision,
  place text,
  location_source text not null default 'none',
  created_at timestamptz not null default now(),
  constraint story_photos_sort_order_nonnegative check (sort_order >= 0),
  constraint story_photos_story_sort_key unique (story_id, sort_order),
  constraint story_photos_location_pair check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null)
  ),
  constraint story_photos_location_source_allowed check (
    location_source in ('exif', 'manual', 'none')
  ),
  constraint story_photos_place_len check (place is null or char_length(place) <= 120)
);

create table if not exists public.story_comments (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint story_comments_body_len check (char_length(body) >= 1 and char_length(body) <= 500)
);

create index if not exists story_albums_user_id_idx on public.story_albums (user_id);
create index if not exists stories_user_id_idx on public.stories (user_id);
create index if not exists stories_album_id_idx on public.stories (album_id);
create index if not exists stories_story_date_idx on public.stories (story_date desc, created_at desc);
create index if not exists story_photos_story_id_idx on public.story_photos (story_id);
create index if not exists story_comments_story_id_idx on public.story_comments (story_id);
create index if not exists story_comments_user_id_idx on public.story_comments (user_id);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'bucket_items_story_id_fkey'
      and conrelid = 'public.bucket_items'::regclass
  ) then
    alter table public.bucket_items
      add constraint bucket_items_story_id_fkey
      foreign key (story_id) references public.stories (id) on delete set null;
  end if;
end $$;

create index if not exists bucket_items_story_id_idx on public.bucket_items (story_id);

create or replace function public.set_story_albums_updated_at()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.set_stories_updated_at()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.preserve_story_album_owner()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.user_id is distinct from old.user_id then
    new.user_id := old.user_id;
  end if;
  return new;
end;
$$;

create or replace function public.preserve_story_owner()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.user_id is distinct from old.user_id then
    new.user_id := old.user_id;
  end if;
  return new;
end;
$$;

create or replace function public.preserve_story_comment_owner()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.user_id is distinct from old.user_id then
    new.user_id := old.user_id;
  end if;
  if new.story_id is distinct from old.story_id then
    new.story_id := old.story_id;
  end if;
  return new;
end;
$$;

drop trigger if exists story_albums_set_updated_at on public.story_albums;
create trigger story_albums_set_updated_at
  before update on public.story_albums
  for each row execute function public.set_story_albums_updated_at();

drop trigger if exists stories_set_updated_at on public.stories;
create trigger stories_set_updated_at
  before update on public.stories
  for each row execute function public.set_stories_updated_at();

drop trigger if exists story_albums_preserve_owner on public.story_albums;
create trigger story_albums_preserve_owner
  before update on public.story_albums
  for each row execute function public.preserve_story_album_owner();

drop trigger if exists stories_preserve_owner on public.stories;
create trigger stories_preserve_owner
  before update on public.stories
  for each row execute function public.preserve_story_owner();

drop trigger if exists story_comments_preserve_owner on public.story_comments;
create trigger story_comments_preserve_owner
  before update on public.story_comments
  for each row execute function public.preserve_story_comment_owner();

revoke all on table public.story_albums from anon, authenticated;
revoke all on table public.stories from anon, authenticated;
revoke all on table public.story_photos from anon, authenticated;
revoke all on table public.story_comments from anon, authenticated;

grant select, insert, update, delete on table public.story_albums to authenticated;
grant select, insert, update, delete on table public.stories to authenticated;
grant select, insert, update, delete on table public.story_photos to authenticated;
grant select, insert, update, delete on table public.story_comments to authenticated;
grant select, insert, update, delete on table public.story_albums to service_role;
grant select, insert, update, delete on table public.stories to service_role;
grant select, insert, update, delete on table public.story_photos to service_role;
grant select, insert, update, delete on table public.story_comments to service_role;

alter table public.story_albums enable row level security;
alter table public.stories enable row level security;
alter table public.story_photos enable row level security;
alter table public.story_comments enable row level security;

drop policy if exists story_albums_select_visible on public.story_albums;
create policy story_albums_select_visible
  on public.story_albums
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or user_id in (
      select member.user_id
      from public.couple_members member
      where member.couple_id = (select private.my_couple_id())
    )
  );

drop policy if exists story_albums_insert_own on public.story_albums;
create policy story_albums_insert_own
  on public.story_albums
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists story_albums_update_visible on public.story_albums;
create policy story_albums_update_visible
  on public.story_albums
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    or user_id in (
      select member.user_id
      from public.couple_members member
      where member.couple_id = (select private.my_couple_id())
    )
  )
  with check (
    user_id = (select auth.uid())
    or user_id in (
      select member.user_id
      from public.couple_members member
      where member.couple_id = (select private.my_couple_id())
    )
  );

drop policy if exists story_albums_delete_visible on public.story_albums;
create policy story_albums_delete_visible
  on public.story_albums
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or user_id in (
      select member.user_id
      from public.couple_members member
      where member.couple_id = (select private.my_couple_id())
    )
  );

drop policy if exists stories_select_visible on public.stories;
create policy stories_select_visible
  on public.stories
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or user_id in (
      select member.user_id
      from public.couple_members member
      where member.couple_id = (select private.my_couple_id())
    )
  );

drop policy if exists stories_insert_own on public.stories;
create policy stories_insert_own
  on public.stories
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists stories_update_visible on public.stories;
create policy stories_update_visible
  on public.stories
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    or user_id in (
      select member.user_id
      from public.couple_members member
      where member.couple_id = (select private.my_couple_id())
    )
  )
  with check (
    user_id = (select auth.uid())
    or user_id in (
      select member.user_id
      from public.couple_members member
      where member.couple_id = (select private.my_couple_id())
    )
  );

drop policy if exists stories_delete_visible on public.stories;
create policy stories_delete_visible
  on public.stories
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or user_id in (
      select member.user_id
      from public.couple_members member
      where member.couple_id = (select private.my_couple_id())
    )
  );

drop policy if exists story_photos_select_visible on public.story_photos;
create policy story_photos_select_visible
  on public.story_photos
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.stories story
      where story.id = story_photos.story_id
        and (
          story.user_id = (select auth.uid())
          or story.user_id in (
            select member.user_id
            from public.couple_members member
            where member.couple_id = (select private.my_couple_id())
          )
        )
    )
  );

drop policy if exists story_photos_insert_visible on public.story_photos;
create policy story_photos_insert_visible
  on public.story_photos
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.stories story
      where story.id = story_photos.story_id
        and (
          story.user_id = (select auth.uid())
          or story.user_id in (
            select member.user_id
            from public.couple_members member
            where member.couple_id = (select private.my_couple_id())
          )
        )
    )
  );

drop policy if exists story_photos_update_visible on public.story_photos;
create policy story_photos_update_visible
  on public.story_photos
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.stories story
      where story.id = story_photos.story_id
        and (
          story.user_id = (select auth.uid())
          or story.user_id in (
            select member.user_id
            from public.couple_members member
            where member.couple_id = (select private.my_couple_id())
          )
        )
    )
  )
  with check (
    exists (
      select 1
      from public.stories story
      where story.id = story_photos.story_id
        and (
          story.user_id = (select auth.uid())
          or story.user_id in (
            select member.user_id
            from public.couple_members member
            where member.couple_id = (select private.my_couple_id())
          )
        )
    )
  );

drop policy if exists story_photos_delete_visible on public.story_photos;
create policy story_photos_delete_visible
  on public.story_photos
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.stories story
      where story.id = story_photos.story_id
        and (
          story.user_id = (select auth.uid())
          or story.user_id in (
            select member.user_id
            from public.couple_members member
            where member.couple_id = (select private.my_couple_id())
          )
        )
    )
  );

drop policy if exists story_comments_select_visible on public.story_comments;
create policy story_comments_select_visible
  on public.story_comments
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.stories story
      where story.id = story_comments.story_id
        and (
          story.user_id = (select auth.uid())
          or story.user_id in (
            select member.user_id
            from public.couple_members member
            where member.couple_id = (select private.my_couple_id())
          )
        )
    )
  );

drop policy if exists story_comments_insert_own on public.story_comments;
create policy story_comments_insert_own
  on public.story_comments
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.stories story
      where story.id = story_comments.story_id
        and (
          story.user_id = (select auth.uid())
          or story.user_id in (
            select member.user_id
            from public.couple_members member
            where member.couple_id = (select private.my_couple_id())
          )
        )
    )
  );

drop policy if exists story_comments_update_own on public.story_comments;
create policy story_comments_update_own
  on public.story_comments
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists story_comments_delete_own on public.story_comments;
create policy story_comments_delete_own
  on public.story_comments
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public)
values ('stories', 'stories', false)
on conflict (id) do nothing;

drop policy if exists stories_storage_select_visible on storage.objects;
create policy stories_storage_select_visible
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'stories'
    and (
      (storage.foldername(name))[1] = ((select auth.uid())::text)
      or (storage.foldername(name))[1] in (
        select member.user_id::text
        from public.couple_members member
        where member.couple_id = (select private.my_couple_id())
      )
    )
  );

drop policy if exists stories_storage_insert_own on storage.objects;
create policy stories_storage_insert_own
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'stories'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists stories_storage_update_own on storage.objects;
create policy stories_storage_update_own
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'stories'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  )
  with check (
    bucket_id = 'stories'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists stories_storage_delete_own on storage.objects;
create policy stories_storage_delete_own
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'stories'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );
