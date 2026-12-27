import type { InviteShareSettings } from '@/lib/invite';
import { supabase } from '@/lib/supabase';

export type ShareCategory = 'todos' | 'buckets' | 'memos' | 'calendar' | 'stories';

export const DEFAULT_SHARES: InviteShareSettings = {
  todos: true,
  buckets: true,
  memos: true,
  calendar: true,
  stories: true,
};

const SHARE_COLUMNS = 'share_todos, share_buckets, share_memos, share_calendar, share_stories';

function readShareSettings(value: {
  share_todos?: boolean | null;
  share_buckets?: boolean | null;
  share_memos?: boolean | null;
  share_calendar?: boolean | null;
  share_stories?: boolean | null;
} | null): InviteShareSettings {
  if (!value) return DEFAULT_SHARES;
  return {
    todos: Boolean(value.share_todos),
    buckets: Boolean(value.share_buckets),
    memos: Boolean(value.share_memos),
    calendar: Boolean(value.share_calendar),
    stories: Boolean(value.share_stories),
  };
}

function shareRow(shares: InviteShareSettings) {
  return {
    share_todos: shares.todos,
    share_buckets: shares.buckets,
    share_memos: shares.memos,
    share_calendar: shares.calendar,
    share_stories: shares.stories,
  };
}

export async function fetchMyShareSettings(userId: string): Promise<InviteShareSettings> {
  const { data: coupleShares, error: coupleError } = await supabase
    .from('couple_share_settings')
    .select(SHARE_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();
  if (coupleError) throw coupleError;
  if (coupleShares) return readShareSettings(coupleShares);

  const { data, error } = await supabase
    .from('user_share_settings')
    .select(SHARE_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return readShareSettings(data);
}

export async function updateMyShareSettings(userId: string, shares: InviteShareSettings) {
  const row = shareRow(shares);
  const { data, error } = await supabase
    .from('user_share_settings')
    .upsert({ user_id: userId, ...row, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    .select('user_id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('share settings missing');

  const { data: coupleShares, error: coupleReadError } = await supabase
    .from('couple_share_settings')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (coupleReadError) throw coupleReadError;
  if (!coupleShares) return;

  const { data: updated, error: coupleUpdateError } = await supabase
    .from('couple_share_settings')
    .update(row)
    .eq('user_id', userId)
    .select('user_id')
    .maybeSingle();
  if (coupleUpdateError) throw coupleUpdateError;
  if (!updated) throw new Error('share settings missing');
}

export async function visibleBucketUserIds(userId: string) {
  const { data: membership, error } = await supabase
    .from('couple_members')
    .select('couple_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!membership?.couple_id) return [userId];

  const { data: members, error: membersError } = await supabase
    .from('couple_members')
    .select('user_id')
    .eq('couple_id', membership.couple_id);
  if (membersError) throw membersError;

  const ids = (members ?? []).map((member) => member.user_id);
  return ids.length > 0 ? ids : [userId];
}

export async function visibleShareUserIds(userId: string, category: ShareCategory) {
  const memberIds = await visibleBucketUserIds(userId);
  if (memberIds.length < 2) return memberIds;

  const partnerId = memberIds.find((id) => id !== userId);
  if (!partnerId) return [userId];

  const { data, error } = await supabase
    .from('couple_share_settings')
    .select(SHARE_COLUMNS)
    .eq('user_id', partnerId)
    .maybeSingle();
  if (error) throw error;

  const shared =
    category === 'todos'
      ? data?.share_todos
      : category === 'buckets'
        ? data?.share_buckets
        : category === 'memos'
          ? data?.share_memos
          : category === 'calendar'
            ? data?.share_calendar
            : data?.share_stories;

  return shared ? memberIds : [userId];
}
