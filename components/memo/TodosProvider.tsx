import { focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/components/auth/AuthProvider';
import type { SharedTodo } from '@/constants/memo-data';
import { toDateKey } from '@/lib/date';
import { queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase';
import {
  fetchTodoState,
  mapTodo,
  sortTodoRows,
  todayStamp,
  TODO_COLUMNS,
  type TodoMember,
  type TodoRow,
} from '@/lib/todo';

export type TodoInput = {
  title: string;
  assigneeId: string | null;
  dueDate?: string;
};

type TodoQueryData = {
  rows: TodoRow[];
  members: Map<string, TodoMember>;
  paired: boolean;
};

type TodosContextValue = {
  todos: SharedTodo[];
  members: TodoMember[];
  paired: boolean;
  userId: string | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  addTodo: (todo: TodoInput) => Promise<void>;
  updateTodo: (id: string, value: TodoInput) => Promise<void>;
  toggleTodo: (id: string) => Promise<void>;
  removeTodo: (id: string) => Promise<void>;
  removeTodos: (ids: string[]) => Promise<void>;
};

const TodosContext = createContext<TodosContextValue | null>(null);

const emptyTodos: TodoQueryData = {
  rows: [],
  members: new Map(),
  paired: false,
};

function completionCutoff() {
  const date = new Date();
  date.setDate(date.getDate() - 7);
  return toDateKey(date);
}

function useCompletionCutoff() {
  const [cutoff, setCutoff] = useState(completionCutoff);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function scheduleMidnight() {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(refresh, midnight.getTime() - now.getTime());
    }
    function refresh() {
      clearTimeout(timer);
      setCutoff(completionCutoff());
      scheduleMidnight();
    }
    scheduleMidnight();
    const unsubscribe = focusManager.subscribe((focused) => {
      if (focused) refresh();
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  return cutoff;
}

export function TodosProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: queryKeys.todos(userId ?? ''),
    queryFn: () => fetchTodoState(userId!),
    enabled: Boolean(userId),
  });

  const members = query.data?.members ?? emptyTodos.members;
  const paired = query.data?.paired ?? false;

  const cutoff = useCompletionCutoff();
  const todos = useMemo(() => {
    const rows = query.data?.rows ?? [];
    const memberMap = query.data?.members ?? emptyTodos.members;
    return rows
      .filter((row) => !row.done || !row.completed_at || row.completed_at.slice(0, 10) > cutoff)
      .map((row) => mapTodo(row, memberMap));
  }, [query.data, cutoff]);
  const memberList = useMemo(() => {
    const list = [...members.values()];
    if (!userId) return list;
    return list.sort((a, b) => {
      if (a.userId === userId) return -1;
      if (b.userId === userId) return 1;
      return a.nickname.localeCompare(b.nickname, 'ko');
    });
  }, [members, userId]);

  const write = useCallback(
    (updater: (current: TodoQueryData) => TodoQueryData) => {
      if (!userId) return;
      queryClient.setQueryData<TodoQueryData>(queryKeys.todos(userId), (current) =>
        updater(current ?? emptyTodos),
      );
    },
    [queryClient, userId],
  );

  const reload = useCallback(async () => {
    if (!userId) return;
    await query.refetch();
  }, [query, userId]);

  const resolveAssignee = useCallback(
    (assigneeId: string | null) => {
      if (!userId) return assigneeId;
      if (!paired) return userId;
      return assigneeId;
    },
    [paired, userId],
  );

  const addTodo = useCallback(
    async (todo: TodoInput) => {
      if (!userId) throw new Error('signed out');
      const { data, error: insertError } = await supabase
        .from('todos')
        .insert({
          user_id: userId,
          assignee_id: resolveAssignee(todo.assigneeId),
          title: todo.title,
          due_date: todo.dueDate ?? null,
          done: false,
        })
        .select(TODO_COLUMNS)
        .single();
      if (insertError || !data) throw insertError ?? new Error('insert failed');
      write((current) => ({
        ...current,
        rows: sortTodoRows([data as TodoRow, ...current.rows]),
      }));
    },
    [resolveAssignee, userId, write],
  );

  const updateTodo = useCallback(
    async (id: string, value: TodoInput) => {
      const { data, error: updateError } = await supabase
        .from('todos')
        .update({
          title: value.title,
          assignee_id: resolveAssignee(value.assigneeId),
          due_date: value.dueDate ?? null,
        })
        .eq('id', id)
        .select(TODO_COLUMNS)
        .single();
      if (updateError || !data) throw updateError ?? new Error('update failed');
      write((current) => ({
        ...current,
        rows: sortTodoRows(current.rows.map((row) => (row.id === id ? (data as TodoRow) : row))),
      }));
    },
    [resolveAssignee, write],
  );

  const toggleTodo = useCallback(
    async (id: string) => {
      if (!userId) return;
      const current = queryClient.getQueryData<TodoQueryData>(queryKeys.todos(userId));
      const row = current?.rows.find((item) => item.id === id);
      if (!row) return;

      const done = !row.done;
      const completedAt = done ? todayStamp() : null;
      const previous = current;
      write((state) => ({
        ...state,
        rows: sortTodoRows(
          state.rows.map((item) => (item.id === id ? { ...item, done, completed_at: completedAt } : item)),
        ),
      }));

      const { data, error: updateError } = await supabase
        .from('todos')
        .update({ done, completed_at: completedAt })
        .eq('id', id)
        .select(TODO_COLUMNS)
        .single();
      if (updateError || !data) {
        if (previous) queryClient.setQueryData(queryKeys.todos(userId), previous);
        else await reload();
        throw updateError ?? new Error('toggle failed');
      }
      write((state) => ({
        ...state,
        rows: sortTodoRows(state.rows.map((item) => (item.id === id ? (data as TodoRow) : item))),
      }));
    },
    [queryClient, reload, userId, write],
  );

  const removeTodo = useCallback(
    async (id: string) => {
      const { error: deleteError } = await supabase.from('todos').delete().eq('id', id);
      if (deleteError) throw deleteError;
      write((current) => ({
        ...current,
        rows: current.rows.filter((row) => row.id !== id),
      }));
    },
    [write],
  );

  const removeTodos = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const { error: deleteError } = await supabase.from('todos').delete().in('id', ids);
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
      todos,
      members: memberList,
      paired,
      userId,
      loading: Boolean(userId) && query.isLoading,
      error: query.isError ? '할 일을 불러오지 못했어요' : null,
      reload,
      addTodo,
      updateTodo,
      toggleTodo,
      removeTodo,
      removeTodos,
    }),
    [
      addTodo,
      memberList,
      paired,
      query.isError,
      query.isLoading,
      reload,
      removeTodo,
      removeTodos,
      todos,
      toggleTodo,
      updateTodo,
      userId,
    ],
  );

  return <TodosContext.Provider value={value}>{children}</TodosContext.Provider>;
}

export function useTodos() {
  const value = useContext(TodosContext);
  if (!value) throw new Error('useTodos must be used within TodosProvider');
  return value;
}
