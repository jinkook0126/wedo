import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';

import { useAuth } from '@/components/auth/AuthProvider';
import { useDays } from '@/components/home/DaysProvider';
import type { CalendarDay, DdayAlarm, EventAlarm } from '@/constants/sample-data';
import type { SavedEvent } from '@/components/calendar/AddEventSheet';
import {
  CALENDAR_EVENT_COLUMNS,
  fetchCalendarState,
  groupEventsByDay,
  mapCalendarEvent,
  type CalendarEventRow,
} from '@/lib/calendar';
import type { DdayRow } from '@/lib/dday';
import { queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase';
import type { TodoMember } from '@/lib/todo';

type CalendarQueryData = {
  rows: CalendarEventRow[];
  members: Map<string, TodoMember>;
  ddays: Map<string, DdayRow>;
  ownerIds: string[];
  paired: boolean;
};

type CalendarEventsContextValue = {
  daysForMonth: (cursor: Date) => Record<string, CalendarDay>;
  loading: boolean;
  error: string | null;
  saveEvent: (draft: SavedEvent) => Promise<void>;
  removeEvent: (id: string, ddayId?: string) => Promise<void>;
};

const CalendarEventsContext = createContext<CalendarEventsContextValue | null>(null);

const emptyCalendar: CalendarQueryData = {
  rows: [],
  members: new Map(),
  ddays: new Map(),
  ownerIds: [],
  paired: false,
};

function toDdayAlarm(alarm: EventAlarm): DdayAlarm {
  if (alarm === 'same-day-9' || alarm === 'day-before-9' || alarm === 'week-before-9') return alarm;
  return 'none';
}

function stamp() {
  return new Date().toISOString();
}

export function CalendarEventsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const queryClient = useQueryClient();
  const { addDay, updateDay, removeDay } = useDays();

  const query = useQuery({
    queryKey: queryKeys.calendar(userId ?? ''),
    queryFn: () => fetchCalendarState(userId!),
    enabled: Boolean(userId),
  });

  const daysForMonth = useMemo(() => {
    const data = query.data ?? emptyCalendar;
    const events = data.rows.map((row) => mapCalendarEvent(row, data.members, data.ddays));
    return (cursor: Date) => groupEventsByDay(events, data.rows, cursor);
  }, [query.data]);

  const write = useCallback(
    (updater: (current: CalendarQueryData) => CalendarQueryData) => {
      if (!userId) return;
      queryClient.setQueryData<CalendarQueryData>(queryKeys.calendar(userId), (current) =>
        updater(current ?? emptyCalendar),
      );
    },
    [queryClient, userId],
  );

  const saveEvent = useCallback(
    async (draft: SavedEvent) => {
      if (!userId) throw new Error('signed out');
      const current = queryClient.getQueryData<CalendarQueryData>(queryKeys.calendar(userId)) ?? emptyCalendar;
      const assigneeId = current.paired ? draft.assigneeId : userId;
      if (assigneeId && assigneeId !== userId && !current.members.has(assigneeId)) {
        throw new Error('Assignee is no longer connected');
      }

      let ddayId = draft.asDday ? draft.ddayId : undefined;
      let createdDdayId: string | undefined;
      if (draft.asDday) {
        const ddayInput = {
          title: draft.title,
          date: new Date(draft.start.getFullYear(), draft.start.getMonth(), draft.start.getDate()),
          tone: draft.tone,
          pinned: draft.pinned,
          repeatsYearly: draft.repeat === 'yearly',
          alarm: toDdayAlarm(draft.alarm),
        };
        if (draft.ddayId) {
          await updateDay(draft.ddayId, ddayInput);
          ddayId = draft.ddayId;
        } else {
          const created = await addDay(ddayInput);
          ddayId = created.id;
          createdDdayId = created.id;
        }
      } else if (draft.ddayId) {
        await removeDay(draft.ddayId);
      }

      const payload = {
        assignee_id: assigneeId,
        title: draft.title,
        memo: draft.memo ?? null,
        starts_at: draft.start.toISOString(),
        ends_at: draft.end.toISOString(),
        all_day: draft.allDay,
        alarm: draft.alarm,
        alarm_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul',
        repeat: draft.repeat,
        dday_id: ddayId ?? null,
        updated_at: stamp(),
      };

      try {
        if (draft.id) {
          const { data, error } = await supabase
            .from('calendar_events')
            .update(payload)
            .eq('id', draft.id)
            .select(CALENDAR_EVENT_COLUMNS)
            .single();
          if (error || !data) throw error ?? new Error('update failed');
          write((state) => ({
            ...state,
            rows: state.rows.map((row) => (row.id === draft.id ? (data as CalendarEventRow) : row)),
          }));
        } else {
          const { data, error } = await supabase
            .from('calendar_events')
            .insert({ ...payload, user_id: userId })
            .select(CALENDAR_EVENT_COLUMNS)
            .single();
          if (error || !data) throw error ?? new Error('insert failed');
          write((state) => ({
            ...state,
            rows: [...state.rows, data as CalendarEventRow],
          }));
        }
      } catch (error) {
        if (createdDdayId) await removeDay(createdDdayId);
        throw error;
      }

      await queryClient.invalidateQueries({ queryKey: queryKeys.calendar(userId) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.ddays(userId) });
    },
    [addDay, queryClient, removeDay, updateDay, userId, write],
  );

  const removeEvent = useCallback(
    async (id: string, ddayId?: string) => {
      const { error } = await supabase.from('calendar_events').delete().eq('id', id);
      if (error) throw error;
      write((state) => ({
        ...state,
        rows: state.rows.filter((row) => row.id !== id),
      }));
      if (ddayId) await removeDay(ddayId);
      if (userId) await queryClient.invalidateQueries({ queryKey: queryKeys.calendar(userId) });
    },
    [queryClient, removeDay, userId, write],
  );

  const value = useMemo(
    () => ({
      daysForMonth,
      loading: Boolean(userId) && query.isLoading,
      error: query.isError ? '일정을 불러오지 못했어요' : null,
      saveEvent,
      removeEvent,
    }),
    [daysForMonth, query.isError, query.isLoading, removeEvent, saveEvent, userId],
  );

  return <CalendarEventsContext.Provider value={value}>{children}</CalendarEventsContext.Provider>;
}

export function useCalendarEvents() {
  const value = useContext(CalendarEventsContext);
  if (!value) throw new Error('useCalendarEvents must be used within CalendarEventsProvider');
  return value;
}
