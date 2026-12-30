-- Run in a transaction and roll back. No Expo requests are made.
do $$
declare
  sample record;
  hits integer;
begin
  for sample in select * from (values
    ('none','at-time','2026-12-29 00:30',1),
    ('none','10-min','2026-12-29 00:20',1),
    ('none','30-min','2026-12-29 00:00',1),
    ('none','1-hour','2026-12-28 23:30',1),
    ('none','1-day','2026-12-28 00:30',1),
    ('none','same-day-9','2026-12-29 09:00',1),
    ('none','day-before-9','2026-12-28 09:00',1),
    ('none','week-before-9','2026-12-22 09:00',1),
    ('none','none','2026-12-29 00:30',0),
    ('none','at-time','2026-12-29 00:35',0),
    ('daily','at-time','2026-12-30 00:31',1),
    ('weekly','30-min','2027-01-05 00:01',1),
    ('weekly','30-min','2027-01-06 00:01',0),
    ('monthly','10-min','2027-01-29 00:21',1),
    ('yearly','1-hour','2027-12-28 23:32',1),
    ('yearly','1-hour','2025-12-28 23:32',0)
  ) t(recurrence,alarm,clock_at,expected) loop
    select count(*) into hits from private.calendar_due('2026-12-29 00:30+09','Asia/Seoul',
      sample.recurrence,sample.alarm,sample.clock_at::timestamp at time zone 'Asia/Seoul');
    if hits<>sample.expected then raise exception 'Unexpected reminder: %',sample; end if;
  end loop;
  if has_function_privilege('authenticated','public.claim_calendar_push(text)','execute')
     or has_function_privilege('anon','public.register_calendar_device(text)','execute')
     or has_table_privilege('authenticated','private.calendar_devices','select')
  then raise exception 'Invalid push permissions'; end if;
end $$;
