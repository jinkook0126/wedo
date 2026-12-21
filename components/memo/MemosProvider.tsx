import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';

import { useAuth } from '@/components/auth/AuthProvider';
import type { Memo } from '@/constants/memo-data';
import { fetchMemoRows, mapMemo, MEMO_COLUMNS, sortMemoRows, type MemoRow } from '@/lib/memo';
import { queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase';

export type MemoInput = {
  title: string;
  body: string;
  favorite?: boolean;
};

type MemoQueryData = {
  rows: MemoRow[];
  nicknames: Map<string, string>;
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
  const queryClient = useQueryClient();
  const queryKey = queryKeys.memos(userId ?? '');

  const query = useQuery({
    queryKey,
    queryFn: () => fetchMemoRows(userId!),
    enabled: Boolean(userId),
  });

  const memos = useMemo(() => {
    const rows = query.data?.rows ?? [];
    const nicknames = query.data?.nicknames ?? new Map<string, string>();
    return rows.map((row) => mapMemo(row, nicknames));
  }, [query.data]);

  const write = useCallback(
    (updater: (current: MemoQueryData) => MemoQueryData) => {
      if (!userId) return;
      queryClient.setQueryData<MemoQueryData>(queryKeys.memos(userId), (current) =>
        updater(current ?? { rows: [], nicknames: new Map() }),
      );
    },
    [queryClient, userId],
  );

  const reload = useCallback(async () => {
    if (!userId) return;
    await query.refetch();
  }, [query, userId]);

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

      let nextNicknames = queryClient.getQueryData<MemoQueryData>(queryKeys.memos(userId))?.nicknames;
      if (!nextNicknames?.has(userId)) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('nickname')
          .eq('user_id', userId)
          .maybeSingle();
        if (profile?.nickname) {
          nextNicknames = new Map(nextNicknames).set(userId, profile.nickname);
        }
      }

      write((current) => ({
        rows: sortMemoRows([data as MemoRow, ...current.rows]),
        nicknames: nextNicknames ?? current.nicknames,
      }));
      return (data as MemoRow).id;
    },
    [queryClient, userId, write],
  );

  const updateMemo = useCallback(
    async (id: string, patch: Partial<MemoInput>) => {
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
      write((current) => ({
        ...current,
        rows: sortMemoRows(current.rows.map((row) => (row.id === id ? (data as MemoRow) : row))),
      }));
    },
    [write],
  );

  const removeMemo = useCallback(
    async (id: string) => {
      const { error: deleteError } = await supabase.from('memos').delete().eq('id', id);
      if (deleteError) throw deleteError;
      write((current) => ({
        ...current,
        rows: current.rows.filter((row) => row.id !== id),
      }));
    },
    [write],
  );

  const removeMemos = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const { error: deleteError } = await supabase.from('memos').delete().in('id', ids);
      if (deleteError) throw deleteError;
      const drop = new Set(ids);
      write((current) => ({
        ...current,
        rows: current.rows.filter((row) => !drop.has(row.id)),
      }));
    },
    [write],
  );

  const value = useMemo(
    () => ({
      memos,
      loading: Boolean(userId) && query.isLoading,
      error: query.isError ? '메모를 불러오지 못했어요' : null,
      reload,
      addMemo,
      updateMemo,
      removeMemo,
      removeMemos,
    }),
    [addMemo, memos, query.isError, query.isLoading, reload, removeMemo, removeMemos, updateMemo, userId],
  );

  return <MemosContext.Provider value={value}>{children}</MemosContext.Provider>;
}

export function useMemos() {
  const value = useContext(MemosContext);
  if (!value) throw new Error('useMemos must be used within MemosProvider');
  return value;
}
