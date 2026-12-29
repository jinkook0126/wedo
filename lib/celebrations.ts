import { palette, profileThemeColor } from '@/constants/theme';
import type { BirthdayPerson } from '@/lib/birthday';
import { fromDateKey, toDateKey } from '@/lib/date';

export type Celebration = {
  id: string;
  icon: 'cake' | 'heartFill';
  label: string;
  color: string;
};

export type CelebrationMap = Record<string, Celebration[]>;

// 2월 29일은 평년에 2월 28일로 표시한다.
function annualKey(date: Date, year: number) {
  const month = date.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  return toDateKey(new Date(year, month, Math.min(date.getDate(), lastDay)));
}

export function celebrationsForYears(
  people: BirthdayPerson[],
  startedOn: string | null | undefined,
  years: number[],
): CelebrationMap {
  const map: CelebrationMap = {};
  const start = startedOn ? fromDateKey(startedOn) : null;
  for (const year of years) {
    if (start && year > start.getFullYear()) {
      map[annualKey(start, year)] = [{
        id: 'anniversary',
        icon: 'heartFill',
        label: `${year - start.getFullYear()}주년`,
        color: palette.accent,
      }];
    }
    for (const person of people) {
      const key = annualKey(fromDateKey(person.birthday), year);
      const name = person.nickname.trim();
      (map[key] ??= []).push({
        id: person.userId,
        icon: 'cake',
        label: name ? `${name}님의생일` : '생일',
        color: profileThemeColor(person.theme),
      });
    }
  }
  return map;
}
