import type { SharedTodo } from '@/constants/memo-data';
import { todayStamp, visibleBucketUserIds } from '@/lib/bucket';
import { visibleShareUserIds } from '@/lib/share';
import { supabase } from '@/lib/supabase';
import { themeTone } from '@/lib/todo-due';

export type TodoRow = {
  id: string;
  user_id: string;
  assignee_id: string | null;
  title: string;
  due_date: string | null;
  done: boolean;
  completed_at: string | null;
  created_at: string;
};

export type TodoMember = {
  userId: string;
  nickname: string;
  theme: string;
};

export const TODO_COLUMNS =
  'id, user_id, assignee_id, title, due_date, done, completed_at, created_at';

export function assigneeLabel(assigneeId: string | null, members: Map<string, TodoMember>) {
  if (!assigneeId) return '함께';
  return members.get(assigneeId)?.nickname ?? '담당';
}

export function mapTodo(row: TodoRow, members: Map<string, TodoMember>): SharedTodo {
  const assignee = assigneeLabel(row.assignee_id, members);
  const member = row.assignee_id ? members.get(row.assignee_id) : undefined;
  return {
    id: row.id,
    title: row.title,
    assignee,
    assigneeId: row.assignee_id,
    shared: row.assignee_id == null,
    done: row.done,
    dueDate: row.due_date ?? undefined,
    completedAt: row.completed_at ?? undefined,
    tone: row.assignee_id ? themeTone(member?.theme) : undefined,
  };
}

export function sortTodoRows(rows: TodoRow[]) {
  return [...rows].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (!a.done) {
      if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
      if (a.due_date) return -1;
      if (b.due_date) return 1;
      return a.created_at.localeCompare(b.created_at);
    }
    return (b.completed_at ?? '').localeCompare(a.completed_at ?? '');
  });
}

export async function fetchTodoState(userId: string) {
  const [coupleIds, ownerIds] = await Promise.all([
    visibleBucketUserIds(userId),
    visibleShareUserIds(userId, 'todos'),
  ]);
  const [{ data, error }, { data: profiles, error: profileError }] = await Promise.all([
    supabase.from('todos').select(TODO_COLUMNS).in('user_id', ownerIds),
    supabase.from('profiles').select('user_id, nickname, theme').in('user_id', coupleIds),
  ]);
  if (error) throw error;
  if (profileError) throw profileError;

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

  return {
    rows: sortTodoRows((data ?? []) as TodoRow[]),
    members,
    paired: coupleIds.length > 1,
  };
}

export { todayStamp };
