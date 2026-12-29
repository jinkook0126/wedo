create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Legacy events were entered in Korea. New events retain their creation time zone.
alter table public.calendar_events add column alarm_timezone text not null default 'Asia/Seoul';
create function private.validate_alarm_timezone() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_timezone_names where name = new.alarm_timezone) then
    raise exception 'Invalid event time zone';
  end if;
  return new;
end $$;
create trigger calendar_alarm_timezone before insert or update of alarm_timezone on public.calendar_events
for each row execute function private.validate_alarm_timezone();

create table public.calendar_push_preferences (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  enabled boolean not null default false
);
alter table public.calendar_push_preferences enable row level security;
revoke all on public.calendar_push_preferences from public, anon, authenticated;
grant select, insert, update on public.calendar_push_preferences to authenticated;
create policy own_calendar_preference on public.calendar_push_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table private.calendar_devices (
  token text primary key check (token ~ '^(ExponentPushToken|ExpoPushToken)\[[a-zA-Z0-9_-]{8,200}\]$'),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  session_id uuid not null unique references auth.sessions(id) on delete cascade
);
revoke all on private.calendar_devices from public, anon, authenticated;

-- One device per authenticated session; never expose another person's token.
create function public.register_calendar_device(device_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (auth.jwt()->>'session_id')::uuid;
begin
  if not exists (select 1 from auth.sessions s where s.id=sid and s.user_id=uid)
    then raise exception 'No active session'; end if;
  delete from private.calendar_devices where session_id=sid and token is distinct from device_token;
  if device_token is not null then
    insert into private.calendar_devices(token,user_id,session_id) values(device_token,uid,sid)
      on conflict(token) do update set user_id=excluded.user_id, session_id=excluded.session_id;
  end if;
end $$;
revoke all on function public.register_calendar_device(text) from public, anon;
grant execute on function public.register_calendar_device(text) to authenticated;

create table private.calendar_deliveries (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.calendar_events(id) on delete cascade,
  token text not null references private.calendar_devices(token) on delete cascade on update cascade,
  occurrence timestamptz not null,
  claimed_at timestamptz not null default now(),
  status text not null default 'claimed',
  ticket text,
  unique(event_id, token, occurrence)
);
revoke all on private.calendar_deliveries from public, anon, authenticated;
create index calendar_receipt_queue on private.calendar_deliveries(claimed_at) where status='accepted';

-- Calculate only the dates that could fall in the catch-up window, even for years-old series.
create function private.calendar_due(start_time timestamptz, zone text, recurrence text, alarm text, clock_at timestamptz)
returns table (occurrence timestamptz, fire_at timestamptz) language sql stable set search_path = '' as $$
  with params as (
    select start_time at time zone zone as first_local,
      case alarm when 'at-time' then interval '0'
        when '10-min' then interval '10 minutes' when '30-min' then interval '30 minutes'
        when '1-hour' then interval '1 hour' when '1-day' then interval '1 day'
        when 'same-day-9' then interval '0' when 'day-before-9' then interval '1 day'
        when 'week-before-9' then interval '7 days' end as lead_time
  ), candidates as (
    select distinct first_local, lead_time, ((clock_at at time zone zone) + lead_time - lag_time)::date as day
    from params cross join (values (interval '0'),(interval '5 minutes')) lookback(lag_time)
    where lead_time is not null
  ), matches as (
    select (day + first_local::time) at time zone zone as occurrence,
      ((day + case when alarm like '%-9' then time '09:00' else first_local::time end) - lead_time)
        at time zone zone as fire_at
    from candidates
    where day >= first_local::date and (
      day = first_local::date or recurrence='daily'
      or (recurrence='weekly' and (day-first_local::date)%7=0)
      or (recurrence='monthly' and extract(day from day)=extract(day from first_local))
      or (recurrence='yearly' and to_char(day,'MM-DD')=to_char(first_local,'MM-DD'))
    )
  )
  select * from matches where fire_at > clock_at - interval '5 minutes' and fire_at <= clock_at
$$;

select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'calendar_push_key');

create function public.claim_calendar_push(worker_key text) returns jsonb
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
        where owner.user_id=e.user_id and partner.user_id=d.user_id and coalesce(sh.share_calendar,true)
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
revoke all on function public.claim_calendar_push(text) from public,anon,authenticated;
grant execute on function public.claim_calendar_push(text) to service_role;

create function public.finish_calendar_push(results jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.calendar_devices d using private.calendar_deliveries l,
    jsonb_to_recordset(results) as r(id bigint, status text)
    where l.id=r.id and d.token=l.token and r.status='DeviceNotRegistered';
  update private.calendar_deliveries l set status=r.status,ticket=coalesce(r.ticket,l.ticket)
    from jsonb_to_recordset(results) as r(id bigint,status text,ticket text) where l.id=r.id;
end $$;
revoke all on function public.finish_calendar_push(jsonb) from public,anon,authenticated;
grant execute on function public.finish_calendar_push(jsonb) to service_role;

-- Provision the project-specific endpoint in Vault after deploying the Edge Function.
create function private.dispatch_calendar_push() returns void language plpgsql set search_path='' as $$
declare endpoint text;
begin
  if not exists (select 1 from private.calendar_devices d join public.calendar_push_preferences p
    on p.user_id=d.user_id where p.enabled) then return; end if;
  select decrypted_secret into endpoint from vault.decrypted_secrets where name='calendar_push_url';
  if endpoint is null then return; end if;
  perform net.http_post(url:=endpoint, headers:=jsonb_build_object('Content-Type','application/json',
    'x-calendar-key',(select decrypted_secret from vault.decrypted_secrets where name='calendar_push_key')),
    body:='{}'::jsonb, timeout_milliseconds:=30000);
end $$;
revoke all on function private.dispatch_calendar_push() from public,anon,authenticated;
select cron.schedule('wedo-calendar-push','* * * * *','select private.dispatch_calendar_push()');
