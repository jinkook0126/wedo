import { signedCoverUrl } from '@/lib/cover';
import { supabase } from '@/lib/supabase';

export type ProfileSnapshot = {
  nickname: string;
  theme: string;
  birthday: string | null;
  avatarPath: string | null;
  coverPath: string | null;
  inviteCode: string;
  photoUrl: string | null;
  coverUrl: string | null;
  paired: boolean;
};

export async function fetchProfileSnapshot(userId: string): Promise<ProfileSnapshot> {
  const [{ data: row, error }, { data: membership, error: memberError }] = await Promise.all([
    supabase
      .from('profiles')
      .select('nickname, theme, birthday, avatar_path, cover_path, invite_code')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.from('couple_members').select('couple_id').eq('user_id', userId).maybeSingle(),
  ]);
  if (error) throw error;
  if (memberError) throw memberError;

  let photoUrl: string | null = null;
  if (row?.avatar_path) {
    const signed = await supabase.storage.from('avatars').createSignedUrl(row.avatar_path, 60 * 60);
    photoUrl = signed.data?.signedUrl ?? null;
  }
  const coverUrl = row?.cover_path ? await signedCoverUrl(row.cover_path) : null;

  return {
    nickname: row?.nickname?.trim() ?? '',
    theme: row?.theme ?? '',
    birthday: row?.birthday ?? null,
    avatarPath: row?.avatar_path ?? null,
    coverPath: row?.cover_path ?? null,
    inviteCode: row?.invite_code ?? '',
    photoUrl,
    coverUrl,
    paired: Boolean(membership?.couple_id),
  };
}
