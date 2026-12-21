import { palette, profileThemeColor, toneColors } from '@/constants/theme';
import { daysBetween, formatMonthDay, formatShortDate, fromDateKey } from '@/lib/date';

export type DueChoice = 'today' | 'tomorrow' | 'date' | 'none';

export function dueChoice(dueDate: string | undefined, today = new Date()): DueChoice {
  if (!dueDate) return 'none';
  const diff = daysBetween(today, fromDateKey(dueDate));
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  return 'date';
}

export function dueChipLabel(dueDate: string | undefined, today = new Date()) {
  if (dueChoice(dueDate, today) !== 'date' || !dueDate) return '날짜 선택';
  return formatShortDate(fromDateKey(dueDate));
}

/** 목록에 붙는 기한. 기한이 없으면 null. */
export function dueListLabel(dueDate: string | undefined, today = new Date()) {
  if (!dueDate) return null;
  const date = fromDateKey(dueDate);
  const diff = daysBetween(today, date);
  if (diff < 0) return `기한 지남 · ${formatMonthDay(date)}`;
  if (diff === 0) return '오늘';
  if (diff === 1) return '내일';
  return formatMonthDay(date);
}

export function dueOverdueHint(dueDate: string | undefined, today = new Date()) {
  if (!dueDate) return null;
  const overdue = daysBetween(fromDateKey(dueDate), today);
  if (overdue <= 0) return null;
  if (overdue === 1) return '기한이 하루 지났어요';
  return `기한이 ${overdue}일 지났어요`;
}

/** 기한이 가까운 할 일이 앞으로. 기한 없음은 맨 뒤. */
export function compareByDueDate(a: { dueDate?: string }, b: { dueDate?: string }) {
  if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
  if (a.dueDate) return -1;
  if (b.dueDate) return 1;
  return 0;
}

export function themeTone(theme: string | null | undefined) {
  if (theme === 'green') return toneColors.green;
  if (theme === 'blue') return toneColors.blue;
  return { fg: profileThemeColor(theme), bg: palette.soft };
}

export function assigneeTone(name: string, tone?: { fg: string; bg: string }) {
  if (name === '함께') return { fg: palette.accent, bg: palette.soft };
  if (tone) return tone;
  if (name === '지현') return toneColors.green;
  if (name === '진국') return toneColors.blue;
  return toneColors.blue;
}
