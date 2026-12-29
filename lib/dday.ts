import type { DdayAlarm, UpcomingDay } from '@/constants/sample-data';
import { ddayThemes, type Tone } from '@/constants/theme';
import { daysBetween, fromDateKey, toDateKey } from '@/lib/date';
import { visibleShareUserIds } from '@/lib/share';
import { supabase } from '@/lib/supabase';

export type DdayRow = {
  id: string;
  user_id: string;
  title: string;
  date: string;
  tone: string;
  pinned: boolean;
  repeats_yearly: boolean;
  alarm: string;
  created_at: string;
  updated_at: string;
};

export const DDAY_COLUMNS =
  'id, user_id, title, date, tone, pinned, repeats_yearly, alarm, created_at, updated_at';

const DDAY_ALARMS: DdayAlarm[] = ['none', 'same-day-9', 'day-before-9', 'week-before-9'];

export function asTone(value: string | null | undefined): Tone {
  return ddayThemes.find(({ id }) => id === value)?.id ?? 'accent';
}

export function asDdayAlarm(value: string | null | undefined): DdayAlarm {
  return DDAY_ALARMS.includes(value as DdayAlarm) ? (value as DdayAlarm) : 'none';
}

export function mapDday(row: DdayRow): UpcomingDay {
  return {
    id: row.id,
    title: row.title,
    date: fromDateKey(row.date),
    tone: asTone(row.tone),
    pinned: row.pinned || undefined,
    repeatsYearly: row.repeats_yearly || undefined,
    alarm: asDdayAlarm(row.alarm),
  };
}

export function ddayDateKey(date: Date) {
  return toDateKey(date);
}

export function isUpcomingDday(day: UpcomingDay, today = new Date()) {
  return Boolean(day.repeatsYearly) || daysBetween(today, day.date) >= 0;
}

export function activePinnedDay(days: UpcomingDay[], exceptId?: string, today = new Date()) {
  return days.find((day) => day.pinned && day.id !== exceptId && isUpcomingDday(day, today));
}

export async function fetchDdayState(userId: string) {
  const ownerIds = await visibleShareUserIds(userId, 'calendar');
  const { data, error } = await supabase.from('ddays').select(DDAY_COLUMNS).in('user_id', ownerIds);
  if (error) throw error;
  return {
    rows: (data ?? []) as DdayRow[],
    ownerIds,
  };
}
