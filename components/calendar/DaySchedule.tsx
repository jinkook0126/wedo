import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useStories } from '@/components/story/StoriesProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { Pill } from '@/components/ui/Pill';
import { eventRepeatLabel, type CalendarDay, type CalendarEvent } from '@/constants/sample-data';
import type { StoryPost } from '@/constants/story-data';
import { palette, radius, shadow, toneColors, typography } from '@/constants/theme';
import type { Celebration } from '@/lib/celebrations';
import { formatKoreanDate, formatKoreanTime, formatMonthDay, fromDateKey, toDateKey } from '@/lib/date';

type Props = {
  date: Date;
  day?: CalendarDay;
  holidayName?: string;
  celebrations?: Celebration[];
  filtered?: boolean;
  onCardLayout?: (top: number) => void;
  onPressEvent: (event: CalendarEvent) => void;
};

const EMPTY_CELEBRATIONS: Celebration[] = [];

function storiesFor(events: CalendarEvent[], posts: StoryPost[]) {
  const linked: StoryPost[] = [];
  const seen = new Set<string>();
  for (const event of events) {
    if (!event.storyId || seen.has(event.storyId)) continue;
    const post = posts.find((item) => item.id === event.storyId);
    if (!post) continue;
    seen.add(event.storyId);
    linked.push(post);
  }
  return linked;
}

export function DaySchedule({
  date,
  day,
  holidayName,
  celebrations = EMPTY_CELEBRATIONS,
  filtered = false,
  onCardLayout,
  onPressEvent,
}: Props) {
  const { posts } = useStories();
  const events = day?.events ?? [];
  const dated = posts.find((post) => post.date === toDateKey(date));
  const story = dated ?? storiesFor(events, posts)[0];
  const cover = story?.photos[0] ?? day?.photo;
  const isEmpty = events.length === 0 && !cover;

  return (
    <View style={styles.section}>
      <View style={styles.headingBlock}>
        <View style={styles.heading}>
          <Text style={typography.heading}>{formatKoreanDate(date)}</Text>
          {events.length > 0 && <Pill label={`일정 ${events.length}개`} tone="accent" />}
        </View>
        {celebrations.map((mark) => (
          <View
            key={mark.id}
            accessible
            accessibilityRole="text"
            accessibilityLabel={mark.label}
            style={styles.celebrationRow}>
            <AppIcon name={mark.icon} color={mark.color} size={14} />
            <Text style={[styles.celebrationName, { color: mark.color }]}>{mark.label}</Text>
          </View>
        ))}
        {holidayName ? (
          <Text
            accessibilityRole="text"
            accessibilityLabel={`공휴일, ${holidayName}`}
            style={styles.holidayName}>
            {holidayName}
          </Text>
        ) : null}
      </View>

      <View style={styles.card} onLayout={({ nativeEvent }) => onCardLayout?.(nativeEvent.layout.y)}>
        {isEmpty && (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {filtered ? '이 필터에 해당하는 일정이 없어요' : '등록된 일정이 없어요'}
            </Text>
            <Text style={styles.emptyHint}>날짜를 한 번 더 누르면 바로 추가할 수 있어요</Text>
          </View>
        )}

        {events.map((event, index) => (
          <Pressable
            key={event.id}
            onPress={() => onPressEvent(event)}
            accessibilityRole="button"
            accessibilityLabel={`${event.title} 수정`}
            style={({ pressed }) => [
              styles.row,
              index > 0 && styles.divider,
              pressed && styles.pressed,
            ]}>
            <View style={[styles.bar, { backgroundColor: (event.assigneeTone ?? toneColors[event.tone]).fg }]} />
            <View style={styles.details}>
              <Text style={typography.body}>{event.title}</Text>
              <Text style={styles.time}>{describeEvent(event)}</Text>
              {event.memo && <Text style={styles.memo}>{event.memo}</Text>}
            </View>
          </Pressable>
        ))}

        {cover && (
          <Pressable
            onPress={() =>
              story
                ? router.push({ pathname: '/story/[id]', params: { id: story.id } })
                : router.navigate('/story')
            }
            accessibilityRole="link"
            accessibilityLabel="이날의 스토리"
            style={({ pressed }) => [
              styles.photoBlock,
              events.length > 0 && styles.divider,
              pressed && styles.pressed,
            ]}>
            <Text style={styles.photoLabel}>이날의 스토리</Text>
            <Image source={{ uri: cover }} style={styles.photo} accessibilityIgnoresInvertColors />
          </Pressable>
        )}
      </View>
    </View>
  );
}

function describeEvent(event: CalendarEvent) {
  const { time, endTime, span } = event;
  const at = (t?: string) => (t ? ` ${formatKoreanTime(t)}` : '');
  const when = span
    ? `${formatMonthDay(fromDateKey(span.start))}${at(time)} ~ ${formatMonthDay(fromDateKey(span.end))}${at(endTime)}`
    : !time
      ? '하루 종일'
      : endTime
        ? `${formatKoreanTime(time)} ~ ${formatKoreanTime(endTime)}`
        : formatKoreanTime(time);
  const extra = [
    event.assignee,
    event.repeat && event.repeat !== 'none' ? eventRepeatLabel[event.repeat] : undefined,
  ].filter(Boolean);
  return extra.length > 0 ? `${when} · ${extra.join(' · ')}` : when;
}

const styles = StyleSheet.create({
  section: {
    gap: 13,
  },
  headingBlock: {
    gap: 4,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  card: {
    paddingVertical: 4,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  celebrationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  celebrationName: {
    ...typography.caption,
    fontWeight: '700',
  },
  holidayName: {
    ...typography.caption,
    color: palette.accent,
    fontWeight: '700',
  },
  empty: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 28,
  },
  emptyTitle: {
    ...typography.body,
    color: palette.muted,
  },
  emptyHint: {
    ...typography.micro,
    fontWeight: '600',
    color: palette.muted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: palette.line,
  },
  bar: {
    alignSelf: 'stretch',
    width: 4,
    minHeight: 34,
    borderRadius: radius.pill,
  },
  details: {
    flex: 1,
    gap: 3,
  },
  time: {
    ...typography.caption,
    color: palette.muted,
  },
  memo: {
    ...typography.caption,
    color: palette.ink,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.6,
  },
  photoBlock: {
    gap: 8,
    paddingTop: 14,
    paddingBottom: 12,
  },
  photoLabel: {
    ...typography.micro,
    color: palette.muted,
  },
  photo: {
    height: 160,
    borderRadius: radius.md,
    backgroundColor: palette.line,
  },
});
