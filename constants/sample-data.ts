import type { Tone } from "./theme";

export const COVER_PHOTO_URI =
  "https://framerusercontent.com/images/CCoboAdc6y3Cv1T8CjixRefc.png";

export const couple = {
  names: "지현과 진국",
  leftName: "지현",
  rightName: "진국",
  tagline: "언제나 너와 함께",
  startDate: new Date(2023, 5, 21),
  anniversary: { label: "우리의 기념일", date: new Date(2026, 10, 20) },
};

export type UpcomingDay = {
  id: string;
  title: string;
  date: Date;
  tone: Tone;
  /** When several days are coming up, this one is the large card. */
  pinned?: boolean;
  repeatsYearly?: boolean;
  alarm?: DdayAlarm;
};

export type DdayAlarm =
  | "none"
  | "same-day-9"
  | "day-before-9"
  | "week-before-9";

export const ddayAlarmLabel: Record<DdayAlarm, string> = {
  none: "없음",
  "same-day-9": "당일 오전 9시",
  "day-before-9": "하루 전 오전 9시",
  "week-before-9": "일주일 전 오전 9시",
};

export const upcomingDays: UpcomingDay[] = [];

export type TodoItem = {
  id: string;
  title: string;
  assignee: string;
  done: boolean;
};

export const initialTodos: TodoItem[] = [
  { id: "1", title: "함께 장보기", assignee: "함께", done: false },
  {
    id: "2",
    title: "기념일 저녁 식사 예약하기",
    assignee: "진국",
    done: false,
  },
  { id: "3", title: "우리 집 식물에 물 주기", assignee: "지현", done: true },
];

export type EventAlarm =
  | "none"
  | "at-time"
  | "10-min"
  | "30-min"
  | "1-hour"
  | "1-day"
  | "same-day-9"
  | "day-before-9"
  | "week-before-9";

export type EventRepeat = "none" | "daily" | "weekly" | "monthly" | "yearly";

export const eventAlarmLabel: Record<EventAlarm, string> = {
  none: "알림 없음",
  "at-time": "정각",
  "10-min": "10분 전",
  "30-min": "30분 전",
  "1-hour": "1시간 전",
  "1-day": "하루 전",
  "same-day-9": "당일 오전 9시",
  "day-before-9": "하루 전 오전 9시",
  "week-before-9": "일주일 전 오전 9시",
};

export const eventRepeatLabel: Record<EventRepeat, string> = {
  none: "반복 안 함",
  daily: "매일",
  weekly: "매주",
  monthly: "매월",
  yearly: "매년",
};

export type CalendarEvent = {
  id: string;
  title: string;
  tone: Tone;
  assigneeTone?: { fg: string; bg: string };
  /** 24-hour "HH:mm"; omitted for all-day events. */
  time?: string;
  endTime?: string;
  /** Date keys of the first and last day, only for events spanning several days. */
  span?: { start: string; end: string };
  memo?: string;
  assignee?: string;
  assigneeId?: string | null;
  alarm?: EventAlarm;
  repeat?: EventRepeat;
  seriesStart?: string;
  asDday?: boolean;
  /** Linked home countdown, when this event is shown as a D-day. */
  ddayId?: string;
  /** Story post recorded on this event. */
  storyId?: string;
};

export type CalendarDay = {
  events?: CalendarEvent[];
  photo?: string;
};

export const calendarDays: Record<string, CalendarDay> = {};
