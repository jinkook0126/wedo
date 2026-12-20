import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/components/auth/AuthProvider';
import type { SharedTodo } from '@/constants/memo-data';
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

export function TodosProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [rows, setRows] = useState<TodoRow[]>([]);
  const [members, setMembers] = useState<Map<string, TodoMember>>(new Map());
  const [paired, setPaired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const todos = useMemo(() => rows.map((row) => mapTodo(row, members)), [members, rows]);
  const memberList = useMemo(() => {
    const list = [...members.values()];
    if (!userId) return list;
    return list.sort((a, b) => {
      if (a.userId === userId) return -1;
      if (b.userId === userId) return 1;
      return a.nickname.localeCompare(b.nickname, 'ko');
    });
  }, [members, userId]);

  const applyLoaded = useCallback(
    (next: { rows: TodoRow[]; members: Map<string, TodoMember>; paired: boolean }) => {
      setRows(next.rows);
      setMembers(next.members);
      setPaired(next.paired);
      setError(null);
    },
    [],
  );

  const reload = useCallback(async () => {
    if (!userId) {
      setRows([]);
      setMembers(new Map());
      setPaired(false);
      setLoading(false);
      setError(null);
      return;
    }
    try {
      applyLoaded(await fetchTodoState(userId));
    } catch {
      setError('할 일을 불러오지 못했어요');
    } finally {
      setLoading(false);
    }
  }, [applyLoaded, userId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetchTodoState(userId)
      .then((next) => {
        if (cancelled) return;
        applyLoaded(next);
      })
      .catch(() => {
        if (!cancelled) setError('할 일을 불러오지 못했어요');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyLoaded, userId]);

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
      setRows((prev) => sortTodoRows([data as TodoRow, ...prev]));
    },
    [resolveAssignee, userId],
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
      setRows((prev) => sortTodoRows(prev.map((row) => (row.id === id ? (data as TodoRow) : row))));
    },
    [resolveAssignee],
  );

  const toggleTodo = useCallback(
    async (id: string) => {
      const current = rows.find((row) => row.id === id);
      if (!current) return;
      const done = !current.done;
      const completedAt = done ? todayStamp() : null;
      setRows((prev) =>
        sortTodoRows(
          prev.map((row) => (row.id === id ? { ...row, done, completed_at: completedAt } : row)),
        ),
      );

      const { data, error: updateError } = await supabase
        .from('todos')
        .update({ done, completed_at: completedAt })
        .eq('id', id)
        .select(TODO_COLUMNS)
        .single();
      if (updateError || !data) {
        await reload();
        throw updateError ?? new Error('toggle failed');
      }
      setRows((prev) => sortTodoRows(prev.map((row) => (row.id === id ? (data as TodoRow) : row))));
    },
    [reload, rows],
  );

  const removeTodo = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from('todos').delete().eq('id', id);
    if (deleteError) throw deleteError;
    setRows((prev) => prev.filter((row) => row.id !== id));
  }, []);

  const removeTodos = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    const { error: deleteError } = await supabase.from('todos').delete().in('id', ids);
    if (deleteError) throw deleteError;
    const drop = new Set(ids);
    setRows((prev) => prev.filter((row) => !drop.has(row.id)));
  }, []);

  const value = useMemo(
    () => ({
      todos,
      members: memberList,
      paired,
      userId,
      loading,
      error,
      reload,
      addTodo,
      updateTodo,
      toggleTodo,
      removeTodo,
      removeTodos,
    }),
    [
      addTodo,
      error,
      loading,
      memberList,
      paired,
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
