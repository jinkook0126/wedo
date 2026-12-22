-- Korean public holidays cached from the KASI special-day API.
-- Shared calendar data: signed-in users can read, only the service role writes.

create table if not exists public.holidays (
  locdate date primary key,
  year smallint not null,
  name text not null,
  updated_at timestamptz not null default now(),
  constraint holidays_year_matches_date check (year = extract(year from locdate)::smallint)
);

create index if not exists holidays_year_idx on public.holidays (year);

create table if not exists public.holiday_years (
  year smallint primary key,
  fetched_at timestamptz not null default now()
);

revoke all on table public.holidays from anon, authenticated;
revoke all on table public.holiday_years from anon, authenticated;

grant select on table public.holidays to authenticated;
grant select on table public.holiday_years to authenticated;
grant select, insert, update, delete on table public.holidays to service_role;
grant select, insert, update, delete on table public.holiday_years to service_role;

alter table public.holidays enable row level security;
alter table public.holiday_years enable row level security;

drop policy if exists holidays_select_authenticated on public.holidays;
create policy holidays_select_authenticated
  on public.holidays
  for select
  to authenticated
  using (true);

drop policy if exists holiday_years_select_authenticated on public.holiday_years;
create policy holiday_years_select_authenticated
  on public.holiday_years
  for select
  to authenticated
  using (true);
