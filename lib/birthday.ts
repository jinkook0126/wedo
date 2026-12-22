import { profileThemeColor } from '@/constants/theme';
import { visibleBucketUserIds } from '@/lib/bucket';
import { fromDateKey, toDateKey } from '@/lib/date';
import { supabase } from '@/lib/supabase';

export type BirthdayPerson = {
  userId: string;
  nickname: string;
  theme: string;
  birthday: string;
};

export type BirthdayMark = {
  userId: string;
  label: string;
  color: string;
};

export type BirthdayMap = Record<string, BirthdayMark[]>;

type BirthdayRow = {
  user_id: string;
  nickname: string | null;
  theme: string | null;
  birthday: string | null;
};

function isLeapYear(year: number) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function birthdayOnYear(birthday: Date, year: number) {
  const month = birthday.getMonth();
  const day = birthday.getDate();
  if (month === 1 && day === 29 && !isLeapYear(year)) return new Date(year, 1, 28);
  return new Date(year, month, day);
}

export function birthdayLabel(nickname: string) {
  const name = nickname.trim();
  return name ? `${name}님의생일` : '생일';
}

export function birthdaysForYears(people: BirthdayPerson[], years: number[]): BirthdayMap {
  const map: BirthdayMap = {};
  for (const year of years) {
    for (const person of people) {
      const key = toDateKey(birthdayOnYear(fromDateKey(person.birthday), year));
      const mark: BirthdayMark = {
        userId: person.userId,
        label: birthdayLabel(person.nickname),
        color: profileThemeColor(person.theme),
      };
      map[key] = [...(map[key] ?? []), mark];
    }
  }
  return map;
}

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
