import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';

import { useAuth } from '@/components/auth/AuthProvider';
import type { UpcomingDay } from '@/constants/sample-data';
import { ddayDateKey, DDAY_COLUMNS, fetchDdayState, mapDday, type DdayRow } from '@/lib/dday';
import { queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase';

export type DdayInput = {
  title: string;
  date: Date;
  tone: UpcomingDay['tone'];
  pinned?: boolean;
  repeatsYearly?: boolean;
  alarm?: UpcomingDay['alarm'];
};

type DdayQueryData = {
  rows: DdayRow[];
  ownerIds: string[];
};

type DaysContextValue = {
  days: UpcomingDay[];
  loading: boolean;
  addDay: (day: DdayInput) => Promise<UpcomingDay>;
  removeDay: (id: string) => Promise<void>;
  pinDay: (id: string) => Promise<void>;
  unpinDay: (id: string) => Promise<void>;
  updateDay: (id: string, patch: Partial<DdayInput>) => Promise<void>;
};

const DaysContext = createContext<DaysContextValue | null>(null);

const emptyDays: DdayQueryData = {
  rows: [],
  ownerIds: [],
};

function stamp() {
  return new Date().toISOString();
}

export function DaysProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: queryKeys.ddays(userId ?? ''),
    queryFn: () => fetchDdayState(userId!),
    enabled: Boolean(userId),
  });

  const days = useMemo(() => (query.data?.rows ?? []).map(mapDday), [query.data]);

  const write = useCallback(
    (updater: (current: DdayQueryData) => DdayQueryData) => {
      if (!userId) return;
      queryClient.setQueryData<DdayQueryData>(queryKeys.ddays(userId), (current) =>
        updater(current ?? emptyDays),
      );
    },
    [queryClient, userId],
  );

  const refreshCalendar = useCallback(async () => {
    if (!userId) return;
    await queryClient.invalidateQueries({ queryKey: queryKeys.calendar(userId) });
  }, [queryClient, userId]);

  const clearOtherPins = useCallback(
    async (keepId?: string) => {
      const ownerIds = query.data?.ownerIds ?? (userId ? [userId] : []);
      if (ownerIds.length === 0) return;
      let request = supabase
        .from('ddays')
        .update({ pinned: false, updated_at: stamp() })
        .in('user_id', ownerIds)
        .eq('pinned', true);
      if (keepId) request = request.neq('id', keepId);
      const { error } = await request;
      if (error) throw error;
      write((current) => ({
        ...current,
        rows: current.rows.map((row) => (row.id === keepId ? row : { ...row, pinned: false })),
      }));
    },
    [query.data?.ownerIds, userId, write],
  );

  const addDay = useCallback(
    async (day: DdayInput) => {
      if (!userId) throw new Error('signed out');
      if (day.pinned) await clearOtherPins();
      const { data, error } = await supabase
        .from('ddays')
        .insert({
          user_id: userId,
          title: day.title,
          date: ddayDateKey(day.date),
          tone: day.tone,
          pinned: Boolean(day.pinned),
          repeats_yearly: Boolean(day.repeatsYearly),
          alarm: day.alarm ?? 'none',
        })
        .select(DDAY_COLUMNS)
        .single();
      if (error || !data) throw error ?? new Error('insert failed');
      write((current) => ({
        ...current,
        rows: [data as DdayRow, ...current.rows],
      }));
      await refreshCalendar();
      return mapDday(data as DdayRow);
    },
    [clearOtherPins, refreshCalendar, userId, write],
  );

  const updateDay = useCallback(
    async (id: string, patch: Partial<DdayInput>) => {
      if (patch.pinned) await clearOtherPins(id);
      const next: Record<string, string | boolean> = { updated_at: stamp() };
      if (patch.title != null) next.title = patch.title;
      if (patch.date) next.date = ddayDateKey(patch.date);
      if (patch.tone) next.tone = patch.tone;
      if (patch.pinned != null) next.pinned = patch.pinned;
      if (patch.repeatsYearly != null) next.repeats_yearly = patch.repeatsYearly;
      if (patch.alarm) next.alarm = patch.alarm;

      const { data, error } = await supabase.from('ddays').update(next).eq('id', id).select(DDAY_COLUMNS).single();
      if (error || !data) throw error ?? new Error('update failed');
      write((current) => ({
        ...current,
        rows: current.rows.map((row) => (row.id === id ? (data as DdayRow) : row)),
      }));
      await refreshCalendar();
    },
    [clearOtherPins, refreshCalendar, write],
  );

  const removeDay = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('ddays').delete().eq('id', id);
      if (error) throw error;
      write((current) => ({
        ...current,
        rows: current.rows.filter((row) => row.id !== id),
      }));
      await refreshCalendar();
    },
    [refreshCalendar, write],
  );

  const pinDay = useCallback(
    async (id: string) => {
      await updateDay(id, { pinned: true });
    },
    [updateDay],
  );

  const unpinDay = useCallback(
    async (id: string) => {
      await updateDay(id, { pinned: false });
    },
    [updateDay],
  );

  const value = useMemo(
    () => ({
      days,
      loading: Boolean(userId) && query.isLoading,
      addDay,
      removeDay,
      pinDay,
      unpinDay,
      updateDay,
    }),
    [addDay, days, pinDay, query.isLoading, removeDay, unpinDay, updateDay, userId],
  );

  return <DaysContext.Provider value={value}>{children}</DaysContext.Provider>;
}

export function useDays() {
  const value = useContext(DaysContext);
  if (!value) throw new Error('useDays must be used within DaysProvider');
  return value;
}
