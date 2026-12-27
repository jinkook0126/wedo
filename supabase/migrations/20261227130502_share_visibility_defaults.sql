-- Missing share settings must not expose a partner's private rows.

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
      join public.couple_share_settings as share
        on share.couple_id = me.couple_id
       and share.user_id = owner
      where me.user_id = (select auth.uid())
        and case category
          when 'todos' then share.share_todos
          when 'buckets' then share.share_buckets
          when 'memos' then share.share_memos
          when 'calendar' then share.share_calendar
          when 'stories' then share.share_stories
          else false
        end
    );
$$;

revoke all on function private.partner_can_see(uuid, text) from public, anon;
grant execute on function private.partner_can_see(uuid, text) to authenticated, postgres, service_role;
