import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';

import { useAuth } from '@/components/auth/AuthProvider';
import type { BucketItem } from '@/constants/memo-data';
import {
  fetchBucketRows,
  mapBucketItem,
  nextOpenSortOrder,
  sortBucketItems,
  todayStamp,
  type BucketRow,
} from '@/lib/bucket';
import { queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase';

export type NewBucketItem = { title: string; tag: string; note: string; completedAt?: string };

type BucketsContextValue = {
  items: BucketItem[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  addItem: (item: NewBucketItem) => Promise<void>;
  updateItem: (id: string, value: NewBucketItem) => Promise<void>;
  toggleItem: (id: string) => Promise<boolean>;
  revertItem: (id: string) => Promise<void>;
  removeItem: (id: string) => Promise<void>;
  reorderOpen: (ids: string[], from: number, to: number) => Promise<void>;
};

const BucketsContext = createContext<BucketsContextValue | null>(null);

const BUCKET_COLUMNS =
  'id, user_id, title, tag, note, done, completed_at, sort_order, story_id, created_at';

export function BucketsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: queryKeys.buckets(userId ?? ''),
    queryFn: () => fetchBucketRows(userId!),
    enabled: Boolean(userId),
  });

  const items = useMemo(() => (query.data ?? []).map(mapBucketItem), [query.data]);

  const write = useCallback(
    (updater: (current: BucketRow[]) => BucketRow[]) => {
      if (!userId) return;
      queryClient.setQueryData<BucketRow[]>(queryKeys.buckets(userId), (current) =>
        updater(current ?? []),
      );
    },
    [queryClient, userId],
  );

  const reload = useCallback(async () => {
    if (!userId) return;
    await query.refetch();
  }, [query, userId]);

  const addItem = useCallback(
    async (item: NewBucketItem) => {
      if (!userId) throw new Error('signed out');
      const current = queryClient.getQueryData<BucketRow[]>(queryKeys.buckets(userId)) ?? [];
      const sortOrder = nextOpenSortOrder(current);
      const { data, error: insertError } = await supabase
        .from('bucket_items')
        .insert({
          user_id: userId,
          title: item.title,
          tag: item.tag,
          note: item.note,
          done: false,
          sort_order: sortOrder,
        })
        .select(BUCKET_COLUMNS)
        .single();
      if (insertError || !data) throw insertError ?? new Error('insert failed');
      write((prev) => sortBucketItems([data as BucketRow, ...prev]));
    },
    [queryClient, userId, write],
  );

  const updateItem = useCallback(
    async (id: string, value: NewBucketItem) => {
      const patch: {
        title: string;
        tag: string;
        note: string;
        completed_at?: string;
      } = {
        title: value.title,
        tag: value.tag,
        note: value.note,
      };
      if (value.completedAt) patch.completed_at = value.completedAt;

      const { data, error: updateError } = await supabase
        .from('bucket_items')
        .update(patch)
        .eq('id', id)
        .select(BUCKET_COLUMNS)
        .single();
      if (updateError || !data) throw updateError ?? new Error('update failed');
      write((prev) => sortBucketItems(prev.map((row) => (row.id === id ? (data as BucketRow) : row))));
    },
    [write],
  );

  const toggleItem = useCallback(
    async (id: string) => {
      if (!userId) return false;
      const current = queryClient.getQueryData<BucketRow[]>(queryKeys.buckets(userId)) ?? [];
      const row = current.find((item) => item.id === id);
      if (!row) return false;

      const done = !row.done;
      const patch = done
        ? { done: true, completed_at: todayStamp() }
        : { done: false, completed_at: null, sort_order: nextOpenSortOrder(current) };

      write((prev) =>
        sortBucketItems(
          prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  done,
                  completed_at: done ? todayStamp() : null,
                  sort_order: done ? item.sort_order : nextOpenSortOrder(prev),
                }
              : item,
          ),
        ),
      );

      const { data, error: updateError } = await supabase
        .from('bucket_items')
        .update(patch)
        .eq('id', id)
        .select(BUCKET_COLUMNS)
        .single();
      if (updateError || !data) {
        queryClient.setQueryData(queryKeys.buckets(userId), current);
        throw updateError ?? new Error('toggle failed');
      }
      write((prev) => sortBucketItems(prev.map((item) => (item.id === id ? (data as BucketRow) : item))));
      return done;
    },
    [queryClient, userId, write],
  );

  const revertItem = useCallback(
    async (id: string) => {
      if (!userId) return;
      const current = queryClient.getQueryData<BucketRow[]>(queryKeys.buckets(userId)) ?? [];
      const sortOrder = nextOpenSortOrder(current);
      const { data, error: updateError } = await supabase
        .from('bucket_items')
        .update({ done: false, completed_at: null, sort_order: sortOrder })
        .eq('id', id)
        .select(BUCKET_COLUMNS)
        .single();
      if (updateError || !data) throw updateError ?? new Error('revert failed');
      write((prev) => sortBucketItems(prev.map((row) => (row.id === id ? (data as BucketRow) : row))));
    },
    [queryClient, userId, write],
  );

  const removeItem = useCallback(
    async (id: string) => {
      const { error: deleteError } = await supabase.from('bucket_items').delete().eq('id', id);
      if (deleteError) throw deleteError;
      write((prev) => prev.filter((row) => row.id !== id));
    },
    [write],
  );

  const reorderOpen = useCallback(
    async (ids: string[], from: number, to: number) => {
      if (!userId) return;
      if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return;
      const nextIds = [...ids];
      const moved = nextIds.splice(from, 1)[0];
      if (!moved) return;
      nextIds.splice(to, 0, moved);

      const previous = queryClient.getQueryData<BucketRow[]>(queryKeys.buckets(userId)) ?? [];
      write((prev) =>
        sortBucketItems(
          prev.map((row) => {
            const index = nextIds.indexOf(row.id);
            return index >= 0 ? { ...row, sort_order: index } : row;
          }),
        ),
      );

      const results = await Promise.all(
        nextIds.map((id, index) => supabase.from('bucket_items').update({ sort_order: index }).eq('id', id)),
      );
      if (results.some((result) => result.error)) {
        queryClient.setQueryData(queryKeys.buckets(userId), previous);
        throw new Error('reorder failed');
      }
    },
    [queryClient, userId, write],
  );

  const value = useMemo(
    () => ({
      items,
      loading: Boolean(userId) && query.isLoading,
      error: query.isError ? '버킷리스트를 불러오지 못했어요' : null,
      reload,
      addItem,
      updateItem,
      toggleItem,
      revertItem,
      removeItem,
      reorderOpen,
    }),
    [
      addItem,
      items,
      query.isError,
      query.isLoading,
      reload,
      removeItem,
      reorderOpen,
      revertItem,
      toggleItem,
      updateItem,
      userId,
    ],
  );

  return <BucketsContext.Provider value={value}>{children}</BucketsContext.Provider>;
}

export function useBuckets() {
  const value = useContext(BucketsContext);
  if (!value) throw new Error('useBuckets must be used within BucketsProvider');
  return value;
}
