import { visibleBucketUserIds } from '@/lib/bucket';
import { supabase } from '@/lib/supabase';

export type BirthdayPerson = {
  userId: string;
  nickname: string;
  theme: string;
  birthday: string;
};

type BirthdayRow = {
  user_id: string;
  nickname: string | null;
  theme: string | null;
  birthday: string | null;
};

export async function fetchBirthdayPeople(userId: string): Promise<BirthdayPerson[]> {
  const ownerIds = await visibleBucketUserIds(userId);
  const { data, error } = await supabase
    .from('profiles')
    .select('user_id, nickname, theme, birthday')
    .in('user_id', ownerIds);
  if (error) throw error;

  return ((data ?? []) as BirthdayRow[])
    .filter((row): row is BirthdayRow & { birthday: string } => Boolean(row.birthday))
    .map((row) => ({
      userId: row.user_id,
      nickname: row.nickname?.trim() ?? '',
      theme: row.theme ?? '',
      birthday: row.birthday,
    }))
    .sort((a, b) => {
      if (a.userId === userId) return -1;
      if (b.userId === userId) return 1;
      return a.nickname.localeCompare(b.nickname, 'ko');
    });
}
