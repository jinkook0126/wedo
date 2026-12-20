import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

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

export function BucketsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [rows, setRows] = useState<BucketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => rows.map(mapBucketItem), [rows]);

  const reload = useCallback(async () => {
    if (!userId) {
      setRows([]);
      setLoading(false);
      setError(null);
      return;
    }
    try {
      const next = await fetchBucketRows(userId);
      setRows(next);
      setError(null);
    } catch {
      setError('버킷리스트를 불러오지 못했어요');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetchBucketRows(userId)
      .then((next) => {
        if (cancelled) return;
        setRows(next);
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError('버킷리스트를 불러오지 못했어요');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const addItem = useCallback(
    async (item: NewBucketItem) => {
      if (!userId) throw new Error('signed out');
      const sortOrder = nextOpenSortOrder(rows);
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
        .select(
          'id, user_id, title, tag, note, done, completed_at, sort_order, story_id, created_at',
        )
        .single();
      if (insertError || !data) throw insertError ?? new Error('insert failed');
      setRows((prev) => sortBucketItems([data as BucketRow, ...prev]));
    },
    [rows, userId],
  );

  const updateItem = useCallback(async (id: string, value: NewBucketItem) => {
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
      .select('id, user_id, title, tag, note, done, completed_at, sort_order, story_id, created_at')
      .single();
    if (updateError || !data) throw updateError ?? new Error('update failed');
    setRows((prev) => sortBucketItems(prev.map((row) => (row.id === id ? (data as BucketRow) : row))));
  }, []);

  const toggleItem = useCallback(
    async (id: string) => {
      const current = rows.find((row) => row.id === id);
      if (!current) return false;
      const done = !current.done;
      const patch = done
        ? { done: true, completed_at: todayStamp() }
        : { done: false, completed_at: null, sort_order: nextOpenSortOrder(rows) };

      setRows((prev) =>
        sortBucketItems(
          prev.map((row) =>
            row.id === id
              ? {
                  ...row,
                  done,
                  completed_at: done ? todayStamp() : null,
                  sort_order: done ? row.sort_order : nextOpenSortOrder(prev),
                }
              : row,
          ),
        ),
      );

      const { data, error: updateError } = await supabase
        .from('bucket_items')
        .update(patch)
        .eq('id', id)
        .select('id, user_id, title, tag, note, done, completed_at, sort_order, story_id, created_at')
        .single();
      if (updateError || !data) {
        await reload();
        throw updateError ?? new Error('toggle failed');
      }
      setRows((prev) => sortBucketItems(prev.map((row) => (row.id === id ? (data as BucketRow) : row))));
      return done;
    },
    [reload, rows],
  );

  const revertItem = useCallback(
    async (id: string) => {
      const sortOrder = nextOpenSortOrder(rows);
      const { data, error: updateError } = await supabase
        .from('bucket_items')
        .update({ done: false, completed_at: null, sort_order: sortOrder })
        .eq('id', id)
        .select('id, user_id, title, tag, note, done, completed_at, sort_order, story_id, created_at')
        .single();
      if (updateError || !data) throw updateError ?? new Error('revert failed');
      setRows((prev) => sortBucketItems(prev.map((row) => (row.id === id ? (data as BucketRow) : row))));
    },
    [rows],
  );

  const removeItem = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from('bucket_items').delete().eq('id', id);
    if (deleteError) throw deleteError;
    setRows((prev) => prev.filter((row) => row.id !== id));
  }, []);

  const reorderOpen = useCallback(async (ids: string[], from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return;
    const nextIds = [...ids];
    const moved = nextIds.splice(from, 1)[0];
    if (!moved) return;
    nextIds.splice(to, 0, moved);

    const previous = rows;
    setRows((prev) =>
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
      setRows(previous);
      throw new Error('reorder failed');
    }
  }, [rows]);

  const value = useMemo(
    () => ({
      items,
      loading,
      error,
      reload,
      addItem,
      updateItem,
      toggleItem,
      revertItem,
      removeItem,
      reorderOpen,
    }),
    [addItem, error, items, loading, reload, removeItem, reorderOpen, revertItem, toggleItem, updateItem],
  );

  return <BucketsContext.Provider value={value}>{children}</BucketsContext.Provider>;
}

export function useBuckets() {
  const value = useContext(BucketsContext);
  if (!value) throw new Error('useBuckets must be used within BucketsProvider');
  return value;
}
