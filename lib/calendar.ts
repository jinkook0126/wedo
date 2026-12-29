import type {
  CalendarDay,
  CalendarEvent,
  EventAlarm,
  EventRepeat,
} from '@/constants/sample-data';

import { visibleBucketUserIds } from '@/lib/bucket';
import { visibleShareUserIds } from '@/lib/share';
import { daysBetween, eachDay, toDateKey, toTimeKey } from '@/lib/date';
import { asTone, type DdayRow } from '@/lib/dday';
import { supabase } from '@/lib/supabase';
import type { TodoMember } from '@/lib/todo';
import { assigneeLabel } from '@/lib/todo';
import { themeTone } from '@/lib/todo-due';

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
    tone: dday ? asTone(dday.tone) : 'accent',
    assigneeTone: !dday && member ? themeTone(member.theme) : undefined,
    time: row.all_day ? undefined : toTimeKey(start),
    endTime: row.all_day ? undefined : toTimeKey(end),
    span: startKey !== endKey ? { start: startKey, end: endKey } : undefined,
    memo: row.memo ?? undefined,
    assigneeId: row.assignee_id,
    assignee: assigneeLabel(row.assignee_id, members),
    alarm: asEventAlarm(row.alarm),
    repeat: asEventRepeat(row.repeat),
    asDday: row.dday_id ? true : undefined,
    ddayId: row.dday_id ?? undefined,
  };
}

function occursOn(repeat: EventRepeat | undefined, start: Date, date: Date) {
  const offset = daysBetween(start, date);
  if (offset < 0) return false;
  if (repeat === 'daily') return true;
  if (repeat === 'weekly') return offset % 7 === 0;
  if (repeat === 'monthly') return date.getDate() === start.getDate();
  if (repeat === 'yearly') return date.getMonth() === start.getMonth() && date.getDate() === start.getDate();
  return offset === 0;
}

export function groupEventsByDay(
  events: CalendarEvent[], rows: CalendarEventRow[], cursor: Date,
): Record<string, CalendarDay> {
  const days: Record<string, CalendarDay> = {};
  const rowById = new Map(rows.map((row) => [row.id, row]));
  // Include both neighboring pages and the partial weeks at their edges.
  const first = new Date(cursor.getFullYear(), cursor.getMonth() - 1, -5);
  const last = new Date(cursor.getFullYear(), cursor.getMonth() + 2, 6);
  for (const event of events) {
    const row = rowById.get(event.id);
    if (!row) continue;
    const start = new Date(row.starts_at);
    const end = new Date(row.ends_at);
    const repeating = event.repeat && event.repeat !== 'none';
    if (start > last && daysBetween(last, start) > 0) continue;
    if (!repeating && end < first) continue;
    const duration = daysBetween(start, end);
    const earliest = new Date(first);
    earliest.setDate(first.getDate() - duration);
    const candidates = repeating ? eachDay(start > earliest ? start : earliest, last) : [start];
    for (const occurrence of candidates) {
      if (!occursOn(event.repeat, start, occurrence)) continue;
      const finish = new Date(occurrence);
      finish.setDate(occurrence.getDate() + duration);
      const item = repeating ? {
        ...event,
        seriesStart: toDateKey(start),
        span: duration ? { start: toDateKey(occurrence), end: toDateKey(finish) } : undefined,
      } : event;
      for (const date of eachDay(occurrence < first ? first : occurrence, finish > last ? last : finish)) {
        const key = toDateKey(date);
        const day = days[key] ??= { events: [] };
        const list = day.events ??= [];
        if (!list.some((entry) => entry.id === item.id)) list.push(item);
      }
    }
  }
  for (const day of Object.values(days)) {
    day.events?.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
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

export function calendarPeople(members: TodoMember[], userId: string | null) {
  return members.map((member) => {
    const name = member.nickname.trim();
    const duplicate = members.some((other) => other.userId !== member.userId && other.nickname.trim() === name);
    const role = member.userId === userId ? '나' : '상대';
    return {
      id: member.userId,
      label: !name ? role : duplicate || name === '함께' ? `${name} (${role})` : name,
      tone: themeTone(member.theme),
    };
  });
}
