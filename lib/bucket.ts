import type { BucketItem } from '@/constants/memo-data';
import { visibleShareUserIds } from '@/lib/share';
import { supabase } from '@/lib/supabase';

export type BucketRow = {
  id: string;
  user_id: string;
  title: string;
  tag: string;
  note: string;
  done: boolean;
  completed_at: string | null;
  sort_order: number;
  story_id: string | null;
  created_at: string;
};

const BUCKET_COLUMNS =
  'id, user_id, title, tag, note, done, completed_at, sort_order, story_id, created_at';

export function todayStamp() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function mapBucketItem(row: BucketRow): BucketItem {
  return {
    id: row.id,
    title: row.title,
    tag: row.tag,
    note: row.note,
    done: row.done,
    completedAt: row.completed_at ?? undefined,
    storyId: row.story_id ?? undefined,
  };
}

export function sortBucketItems(rows: BucketRow[]): BucketRow[] {
  return [...rows].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (!a.done) {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.created_at.localeCompare(b.created_at);
    }
    return (b.completed_at ?? '').localeCompare(a.completed_at ?? '');
  });
}

export { visibleBucketUserIds } from '@/lib/share';

export async function fetchBucketRows(userId: string) {
  const ownerIds = await visibleShareUserIds(userId, 'buckets');
  const { data, error } = await supabase
    .from('bucket_items')
    .select(BUCKET_COLUMNS)
    .in('user_id', ownerIds);
  if (error) throw error;
  return sortBucketItems((data ?? []) as BucketRow[]);
}

export function nextOpenSortOrder(rows: BucketRow[]) {
  const open = rows.filter((row) => !row.done);
  if (open.length === 0) return 0;
  return Math.min(...open.map((row) => row.sort_order)) - 1;
}
