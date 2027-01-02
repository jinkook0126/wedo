import { supabase } from '@/lib/supabase';

export type InviteCode = {
  code: string;
  expiresAt: string;
};

export type InviteShareSettings = {
  todos: boolean;
  buckets: boolean;
  memos: boolean;
  calendar: boolean;
  stories: boolean;
};

function readInvite(value: unknown): InviteCode | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as { code?: unknown; expires_at?: unknown };
  if (typeof record.code !== 'string' || typeof record.expires_at !== 'string') return null;
  if (!record.code.trim() || Number.isNaN(Date.parse(record.expires_at))) return null;
  return { code: record.code, expiresAt: record.expires_at };
}

export async function fetchActiveInviteCode(): Promise<InviteCode | null> {
  const { data, error } = await supabase
    .from('invite_codes')
    .select('code, expires_at')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return readInvite(data);
}

export async function generateInviteCode(shares: InviteShareSettings): Promise<InviteCode> {
  const { data, error } = await supabase.rpc('generate_invite_code', {
    share_todos: shares.todos,
    share_buckets: shares.buckets,
    share_memos: shares.memos,
    share_calendar: shares.calendar,
    share_stories: shares.stories,
  });
  if (error) throw error;
  const invite = readInvite(data);
  if (!invite) throw new Error('invite code missing');
  return invite;
}

export async function connectWithInviteCode(code: string, shares: InviteShareSettings) {
  const { data, error } = await supabase.rpc('connect_with_invite_code', {
    code,
    share_todos: shares.todos,
    share_buckets: shares.buckets,
    share_memos: shares.memos,
    share_calendar: shares.calendar,
    share_stories: shares.stories,
  });
  if (error) throw new Error(inviteConnectError(error));
  return data;
}

export function partnerNicknameFromConnect(data: unknown) {
  if (data && typeof data === 'object' && 'partner_nickname' in data && typeof data.partner_nickname === 'string') {
    return data.partner_nickname;
  }
  return '상대';
}

export function inviteConnectError(error: { message?: string } | null) {
  const message = error?.message ?? '';
  if (message.includes('유효기간') || message.includes('만료')) return '유효기간이 지났어요';
  if (message.includes('내 코드')) return '내 코드는 입력할 수 없어요';
  if (message.includes('이미 연결')) return '이미 연결되어 있어요';
  return '연결하지 못했어요. 코드를 다시 확인해 주세요';
}

export async function disconnectCouple(coupleId: string) {
  const { error } = await supabase.rpc('disconnect_couple', { expected_couple_id: coupleId });
  if (error) throw error;
}
