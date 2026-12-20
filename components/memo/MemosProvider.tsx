import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/components/auth/AuthProvider';
import type { Memo } from '@/constants/memo-data';
import { fetchMemoRows, mapMemo, MEMO_COLUMNS, sortMemoRows, type MemoRow } from '@/lib/memo';
import { supabase } from '@/lib/supabase';

export type MemoInput = {
  title: string;
  body: string;
  favorite?: boolean;
};

type MemosContextValue = {
  memos: Memo[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  addMemo: (memo: MemoInput) => Promise<string>;
  updateMemo: (id: string, patch: Partial<MemoInput>) => Promise<void>;
  removeMemo: (id: string) => Promise<void>;
  removeMemos: (ids: string[]) => Promise<void>;
};

const MemosContext = createContext<MemosContextValue | null>(null);

export function MemosProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [rows, setRows] = useState<MemoRow[]>([]);
  const [nicknames, setNicknames] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const memos = useMemo(() => rows.map((row) => mapMemo(row, nicknames)), [nicknames, rows]);

  const applyLoaded = useCallback((next: { rows: MemoRow[]; nicknames: Map<string, string> }) => {
    setRows(next.rows);
    setNicknames(next.nicknames);
    setError(null);
  }, []);

  const reload = useCallback(async () => {
    if (!userId) {
      setRows([]);
      setNicknames(new Map());
      setLoading(false);
      setError(null);
      return;
    }
    try {
      applyLoaded(await fetchMemoRows(userId));
    } catch {
      setError('메모를 불러오지 못했어요');
    } finally {
      setLoading(false);
    }
  }, [applyLoaded, userId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetchMemoRows(userId)
      .then((next) => {
        if (cancelled) return;
        applyLoaded(next);
      })
      .catch(() => {
        if (!cancelled) setError('메모를 불러오지 못했어요');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyLoaded, userId]);

  const addMemo = useCallback(
    async (memo: MemoInput) => {
      if (!userId) throw new Error('signed out');
      const { data, error: insertError } = await supabase
        .from('memos')
        .insert({
          user_id: userId,
          title: memo.title,
          body: memo.body,
          pinned: !!memo.favorite,
        })
        .select(MEMO_COLUMNS)
        .single();
      if (insertError || !data) throw insertError ?? new Error('insert failed');
      if (!nicknames.has(userId)) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('nickname')
          .eq('user_id', userId)
          .maybeSingle();
        if (profile?.nickname) {
          setNicknames((prev) => new Map(prev).set(userId, profile.nickname));
        }
      }
      setRows((prev) => sortMemoRows([data as MemoRow, ...prev]));
      return (data as MemoRow).id;
    },
    [nicknames, userId],
  );

  const updateMemo = useCallback(async (id: string, patch: Partial<MemoInput>) => {
    const next: { title?: string; body?: string; pinned?: boolean } = {};
    if (patch.title != null) next.title = patch.title;
    if (patch.body != null) next.body = patch.body;
    if (patch.favorite != null) next.pinned = patch.favorite;

    const { data, error: updateError } = await supabase
      .from('memos')
      .update(next)
      .eq('id', id)
      .select(MEMO_COLUMNS)
      .single();
    if (updateError || !data) throw updateError ?? new Error('update failed');
    setRows((prev) => sortMemoRows(prev.map((row) => (row.id === id ? (data as MemoRow) : row))));
  }, []);

  const removeMemo = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from('memos').delete().eq('id', id);
    if (deleteError) throw deleteError;
    setRows((prev) => prev.filter((row) => row.id !== id));
  }, []);

  const removeMemos = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    const { error: deleteError } = await supabase.from('memos').delete().in('id', ids);
    if (deleteError) throw deleteError;
    const drop = new Set(ids);
    setRows((prev) => prev.filter((row) => !drop.has(row.id)));
  }, []);

  const value = useMemo(
    () => ({
      memos,
      loading,
      error,
      reload,
      addMemo,
      updateMemo,
      removeMemo,
      removeMemos,
    }),
    [addMemo, error, loading, memos, reload, removeMemo, removeMemos, updateMemo],
  );

  return <MemosContext.Provider value={value}>{children}</MemosContext.Provider>;
}

export function useMemos() {
  const value = useContext(MemosContext);
  if (!value) throw new Error('useMemos must be used within MemosProvider');
  return value;
}
