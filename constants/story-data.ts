import { daysBetween, formatKoreanDate, formatKoreanTime, formatMonthDay, formatShortDate, fromDateKey, toDateKey, toTimeKey } from '@/lib/date';

import { COVER_PHOTO_URI } from './sample-data';

export const BAKERY_PHOTO_URI = 'https://framerusercontent.com/images/XzGKQtwVsJlNQRjFQqslUxSOd64.jpg';

export const CURRENT_USER = '지현';

export const TAG_COLORS = ['#C4894A', '#7A9AA8', '#A89888', '#8AA8B0', '#B5A294', '#C47B45', '#618B79', '#779BAE'];

export type StoryTag = {
  id: string;
  label: string;
  color: string;
  recent: boolean;
  usedAt: number;
};

export const initialTags: StoryTag[] = [
  { id: 'tag-month', label: '이번 달', color: '#C4844E', recent: true, usedAt: 2 },
  { id: 'tag-jeju', label: '제주도 여행', color: '#7E9AA6', recent: true, usedAt: 1 },
  { id: 'tag-100', label: '백일 기념', color: '#A89890', recent: false, usedAt: 0 },
  { id: 'tag-weekend', label: '우리의 주말', color: '#C4A06A', recent: true, usedAt: 3 },
  { id: 'tag-small', label: '작은 순간', color: '#8AA4AE', recent: false, usedAt: 0 },
  { id: 'tag-first', label: '첫 여행', color: '#B5A294', recent: false, usedAt: 0 },
  { id: 'tag-anni', label: '기념일', color: '#C47B45', recent: false, usedAt: 0 },
];

export type StoryComment = {
  userId?: string;
  id: string;
  author: string;
  avatar?: string;
  text: string;
  createdAt: string;
};

export type StoryPhotoItem = {
  uri: string;
  storagePath: string;
  latitude?: number;
  longitude?: number;
  place?: string;
  locationSource: 'exif' | 'manual' | 'none';
};

export type StoryPost = {
  id: string;
  author: string;
  avatar: string;
  place: string;
  date: string;
  photos: string[];
  photoItems?: StoryPhotoItem[];
  caption: string;
  tagId: string | null;
  bucketId: string | null;
  comments: StoryComment[];
};

function dayKey(offset: number) {
  const today = new Date();
  return toDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset));
}

function at(offset: number, hours: number, minutes: number) {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, hours, minutes).toISOString();
}

export const initialPosts: StoryPost[] = [
  {
    id: 'p1',
    author: '지현',
    avatar: COVER_PHOTO_URI,
    place: '성수동 카페',
    date: dayKey(-1),
    photos: [BAKERY_PHOTO_URI, COVER_PHOTO_URI],
    caption: '갓 구운 빵 냄새에 이끌려 들어간 곳. 특별한 계획 없이 걸어도 너와 함께라면 언제나 좋은 하루.',
    tagId: 'tag-weekend',
    bucketId: null,
    comments: [
      { id: 'c1', author: '진국', text: '여기 또 가자! 빵 냄새 진짜 좋았어', createdAt: at(-1, 15, 20) },
      { id: 'c2', author: '지현', text: '다음엔 아침 일찍 와서 먹자', createdAt: at(-1, 15, 42) },
    ],
  },
  {
    id: 'p2',
    author: '진국',
    avatar: COVER_PHOTO_URI,
    place: '제주 바닷가',
    date: '2026-11-02',
    photos: [COVER_PHOTO_URI, BAKERY_PHOTO_URI],
    caption: '바다를 보며 나란히 앉아 있던 오후. 아무 말 없이도 충분했던 우리만의 시간.',
    tagId: 'tag-jeju',
    bucketId: null,
    comments: [
      {
        id: 'c3',
        author: '지현',
        text: '이 순간이 제일 좋았어.',
        createdAt: new Date(2026, 10, 2, 18, 5).toISOString(),
      },
    ],
  },
  {
    id: 'p3',
    author: '지현',
    avatar: COVER_PHOTO_URI,
    place: '첫 캠핑',
    date: '2025-10-18',
    photos: [COVER_PHOTO_URI, BAKERY_PHOTO_URI, COVER_PHOTO_URI],
    caption: '텐트를 처음으로 둘이서 쳤어요.',
    tagId: 'tag-first',
    bucketId: 'b4',
    comments: [
      {
        id: 'c4',
        author: '진국',
        text: '다음 캠핑도 우리 둘이 가자.',
        createdAt: new Date(2025, 9, 18, 21, 10).toISOString(),
      },
    ],
  },
];

const MONTH_HIGHLIGHT_ID = 'tag-month';

function monthPrefix(today: Date) {
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
}

/** Photos for a top highlight, oldest first. "이번 달" uses this month's posts. */
export function highlightPhotos(posts: StoryPost[], tagId: string, today = new Date()) {
  const matched = posts.filter((post) =>
    tagId === MONTH_HIGHLIGHT_ID ? post.date.startsWith(monthPrefix(today)) : post.tagId === tagId,
  );
  return [...matched]
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .flatMap((post) => post.photos.filter((uri) => uri.length > 0));
}

/** Newest photos first, for album covers. */
export function albumCoverPhotos(posts: StoryPost[], tagId: string, today = new Date()) {
  return [...highlightPhotos(posts, tagId, today)].reverse();
}

/** "11월 3일 화요일" */
export function storyDiaryDate(dateKey: string) {
  return formatKoreanDate(fromDateKey(dateKey));
}

/** "오늘" / "어제" / "11월 2일" */
export function storyRelativeDay(dateKey: string, today = new Date()) {
  const diff = daysBetween(fromDateKey(dateKey), today);
  if (diff === 0) return '오늘';
  if (diff === 1) return '어제';
  return formatMonthDay(fromDateKey(dateKey));
}

/** "11월 3일 (화)" */
export function storyDetailDate(dateKey: string) {
  return formatShortDate(fromDateKey(dateKey));
}

/** "어제 오후 3:20" */
export function commentStamp(iso: string, today = new Date()) {
  const date = new Date(iso);
  const diff = daysBetween(date, today);
  const day = diff === 0 ? '오늘' : diff === 1 ? '어제' : formatMonthDay(date);
  return `${day} ${formatKoreanTime(toTimeKey(date))}`;
}
