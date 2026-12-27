import type {
  CalendarDay,
  CalendarEvent,
  EventAlarm,
  EventRepeat,
} from '@/constants/sample-data';
import type { Tone } from '@/constants/theme';
import { visibleBucketUserIds } from '@/lib/bucket';
import { visibleShareUserIds } from '@/lib/share';
import { eachDay, toDateKey, toTimeKey } from '@/lib/date';
import { asTone, type DdayRow } from '@/lib/dday';
import { supabase } from '@/lib/supabase';
import type { TodoMember } from '@/lib/todo';
import { assigneeLabel } from '@/lib/todo';

export type CalendarEventRow = {
  id: string;
  user_id: string;
  assignee_id: string | null;
  title: string;
  memo: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  alarm: string;
  repeat: string;
  dday_id: string | null;
  created_at: string;
  updated_at: string;
};

export const CALENDAR_EVENT_COLUMNS =
  'id, user_id, assignee_id, title, memo, starts_at, ends_at, all_day, alarm, repeat, dday_id, created_at, updated_at';

const EVENT_ALARMS: EventAlarm[] = [
  'none',
  'at-time',
  '10-min',
  '30-min',
  '1-hour',
  '1-day',
  'same-day-9',
  'day-before-9',
  'week-before-9',
];
const EVENT_REPEATS: EventRepeat[] = ['none', 'daily', 'weekly', 'monthly', 'yearly'];

function asEventAlarm(value: string): EventAlarm {
  return EVENT_ALARMS.includes(value as EventAlarm) ? (value as EventAlarm) : 'none';
}

function asEventRepeat(value: string): EventRepeat {
  return EVENT_REPEATS.includes(value as EventRepeat) ? (value as EventRepeat) : 'none';
}

function memberTone(member: TodoMember | undefined): Tone {
  if (member?.theme === 'green' || member?.theme === 'blue') return member.theme;
  return 'accent';
}

export function mapCalendarEvent(
  row: CalendarEventRow,
  members: Map<string, TodoMember>,
  ddays: Map<string, DdayRow>,
): CalendarEvent {
  const start = new Date(row.starts_at);
  const end = new Date(row.ends_at);
  const startKey = toDateKey(start);
  const endKey = toDateKey(end);
  const dday = row.dday_id ? ddays.get(row.dday_id) : undefined;
  const member = row.assignee_id ? members.get(row.assignee_id) : undefined;

  return {
    id: row.id,
    title: row.title,
    tone: dday ? asTone(dday.tone) : memberTone(member),
    time: row.all_day ? undefined : toTimeKey(start),
    endTime: row.all_day ? undefined : toTimeKey(end),
    span: startKey !== endKey ? { start: startKey, end: endKey } : undefined,
    memo: row.memo ?? undefined,
    assignee: assigneeLabel(row.assignee_id, members),
    alarm: asEventAlarm(row.alarm),
    repeat: asEventRepeat(row.repeat),
    asDday: row.dday_id ? true : undefined,
    ddayId: row.dday_id ?? undefined,
  };
}

export function groupEventsByDay(events: CalendarEvent[], rows: CalendarEventRow[]): Record<string, CalendarDay> {
  const days: Record<string, CalendarDay> = {};
  const rowById = new Map(rows.map((row) => [row.id, row]));

  for (const event of events) {
    const row = rowById.get(event.id);
    if (!row) continue;
    const start = new Date(row.starts_at);
    const end = new Date(row.ends_at);
    for (const date of eachDay(start, end)) {
      const key = toDateKey(date);
      const current = days[key]?.events ?? [];
      days[key] = {
        ...days[key],
        events: [...current, event].sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '')),
      };
    }
  }

  return days;
}

export async function fetchCalendarState(userId: string) {
  const [coupleIds, ownerIds] = await Promise.all([
    visibleBucketUserIds(userId),
    visibleShareUserIds(userId, 'calendar'),
  ]);
  const [{ data, error }, { data: profiles, error: profileError }, { data: ddays, error: ddayError }] =
    await Promise.all([
      supabase.from('calendar_events').select(CALENDAR_EVENT_COLUMNS).in('user_id', ownerIds),
      supabase.from('profiles').select('user_id, nickname, theme').in('user_id', coupleIds),
      supabase.from('ddays').select('id, tone').in('user_id', ownerIds),
    ]);
  if (error) throw error;
  if (profileError) throw profileError;
  if (ddayError) throw ddayError;

  const members = new Map(
    (profiles ?? []).map((profile) => [
      profile.user_id,
      {
        userId: profile.user_id,
        nickname: profile.nickname,
        theme: profile.theme,
      } satisfies TodoMember,
    ]),
  );
  const ddayMap = new Map((ddays ?? []).map((row) => [row.id, row as DdayRow]));
  const rows = (data ?? []) as CalendarEventRow[];

  return {
    rows,
    members,
    ddays: ddayMap,
    ownerIds,
    paired: coupleIds.length > 1,
  };
}

export function resolveAssigneeId(
  assignee: string,
  members: Map<string, TodoMember>,
  userId: string,
  paired: boolean,
) {
  if (!paired) return userId;
  if (assignee === '함께') return null;
  for (const member of members.values()) {
    if (member.nickname === assignee) return member.userId;
  }
  return userId;
}
