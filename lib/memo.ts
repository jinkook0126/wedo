import type { Memo } from '@/constants/memo-data';
import { visibleBucketUserIds } from '@/lib/bucket';
import { visibleShareUserIds } from '@/lib/share';
import { supabase } from '@/lib/supabase';

export type MemoRow = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
};

const MEMO_COLUMNS = 'id, user_id, title, body, pinned, created_at, updated_at';

export function formatMemoListDate(iso: string) {
  const date = new Date(iso);
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((day.getTime() - todayStart.getTime()) / 86_400_000);
  if (diff === 0) return '오늘';
  if (diff === -1) return '어제';
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

export function formatMemoStamp(iso: string | Date) {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const period = hours < 12 ? '오전' : '오후';
  const hour = hours % 12 || 12;
  const time = minutes === 0 ? `${period} ${hour}시` : `${period} ${hour}시 ${minutes}분`;

  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((day.getTime() - todayStart.getTime()) / 86_400_000);
  if (diff === 0) return `오늘 ${time}`;
  if (diff === -1) return `어제 ${time}`;
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${time}`;
}

export function mapMemo(row: MemoRow, nicknames: Map<string, string>): Memo {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    date: formatMemoListDate(row.created_at),
    author: nicknames.get(row.user_id),
    favorite: row.pinned,
    createdAt: row.created_at,
  };
}

export function sortMemoRows(rows: MemoRow[]) {
  return [...rows].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.created_at.localeCompare(a.created_at);
  });
}

export async function fetchMemoRows(userId: string) {
  const [coupleIds, ownerIds] = await Promise.all([
    visibleBucketUserIds(userId),
    visibleShareUserIds(userId, 'memos'),
  ]);
  const [{ data, error }, { data: profiles, error: profileError }] = await Promise.all([
    supabase.from('memos').select(MEMO_COLUMNS).in('user_id', ownerIds),
    supabase.from('profiles').select('user_id, nickname').in('user_id', coupleIds),
  ]);
  if (error) throw error;
  if (profileError) throw profileError;

  const nicknames = new Map((profiles ?? []).map((profile) => [profile.user_id, profile.nickname]));
  return {
    rows: sortMemoRows((data ?? []) as MemoRow[]),
    nicknames,
  };
}

export { MEMO_COLUMNS };
