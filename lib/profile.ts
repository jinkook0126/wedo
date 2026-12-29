import { signedCoverUrl } from '@/lib/cover';
import { supabase } from '@/lib/supabase';

export type PartnerSnapshot = {
  nickname: string;
  theme: string;
  photoUrl: string | null;
};

export type ProfileSnapshot = {
  nickname: string;
  theme: string;
  birthday: string | null;
  avatarPath: string | null;
  coverPath: string | null;
  photoUrl: string | null;
  coverUrl: string | null;
  paired: boolean;
  coupleId: string | null;
  partner: PartnerSnapshot | null;
};

async function signedAvatarUrl(path: string | null | undefined) {
  if (!path) return null;
  const signed = await supabase.storage.from('avatars').createSignedUrl(path, 60 * 60);
  return signed.data?.signedUrl ?? null;
}

async function fetchPartnerSnapshot(userId: string, coupleId: string): Promise<PartnerSnapshot | null> {
  const { data: members, error: membersError } = await supabase
    .from('couple_members')
    .select('user_id')
    .eq('couple_id', coupleId);
  if (membersError) throw membersError;

  const partnerId = (members ?? []).map((member) => member.user_id).find((id) => id !== userId);
  if (!partnerId) return null;

  const { data: partner, error: partnerError } = await supabase
    .from('profiles')
    .select('nickname, theme, avatar_path')
    .eq('user_id', partnerId)
    .maybeSingle();
  if (partnerError) throw partnerError;

  return {
    nickname: partner?.nickname?.trim() ?? '',
    theme: partner?.theme ?? '',
    photoUrl: await signedAvatarUrl(partner?.avatar_path),
  };
}

export async function fetchProfileSnapshot(userId: string): Promise<ProfileSnapshot> {
  const [{ data: row, error }, { data: membership, error: memberError }] = await Promise.all([
    supabase
      .from('profiles')
      .select('nickname, theme, birthday, avatar_path, cover_path')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.from('couple_members').select('couple_id').eq('user_id', userId).maybeSingle(),
  ]);
  if (error) throw error;
  if (memberError) throw memberError;

  const coupleId = membership?.couple_id ?? null;
  const [photoUrl, coverUrl, partner] = await Promise.all([
    signedAvatarUrl(row?.avatar_path),
    row?.cover_path ? signedCoverUrl(row.cover_path) : Promise.resolve(null),
    coupleId ? fetchPartnerSnapshot(userId, coupleId) : Promise.resolve(null),
  ]);

  return {
    nickname: row?.nickname?.trim() ?? '',
    theme: row?.theme ?? '',
    birthday: row?.birthday ?? null,
    avatarPath: row?.avatar_path ?? null,
    coverPath: row?.cover_path ?? null,
    photoUrl,
    coverUrl,
    paired: Boolean(coupleId),
    coupleId: coupleId == null ? null : String(coupleId),
    partner,
  };
}
