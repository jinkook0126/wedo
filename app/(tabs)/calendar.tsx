import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddEventSheet, type SavedEvent } from '@/components/calendar/AddEventSheet';
import { CalendarGrid } from '@/components/calendar/CalendarGrid';
import { DaySchedule } from '@/components/calendar/DaySchedule';
import { MonthPicker } from '@/components/calendar/MonthPicker';
import { useDays } from '@/components/home/DaysProvider';
import { useStories } from '@/components/story/StoriesProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { FAB_SIZE, FloatingAddButton } from '@/components/ui/FloatingAddButton';
import { useOverlayHost } from '@/components/ui/OverlayHost';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { MEMBERS } from '@/constants/memo-data';
import {
  calendarDays,
  type CalendarDay,
  type CalendarEvent,
  type DdayAlarm,
  type EventAlarm,
} from '@/constants/sample-data';
import { palette, radius, shadow, spacing, typography, type Tone } from '@/constants/theme';
import { eachDay, isSameDay, toDateKey, toTimeKey } from '@/lib/date';

const FILTERS = ['전체', '함께', ...MEMBERS] as const;
type Filter = (typeof FILTERS)[number];

const EVENT_TONES: Tone[] = ['accent', 'green', 'blue'];

function sortByTime(events: CalendarEvent[]) {
  return [...events].sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
}

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function isSameMonth(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function applyFilter(days: Record<string, CalendarDay>, filter: Filter) {
  if (filter === '전체') return days;
  return Object.fromEntries(
    Object.entries(days).map(([key, day]) => [
      key,
      { ...day, events: (day.events ?? []).filter((event) => event.assignee === filter) },
    ]),
  );
}

function toDdayAlarm(alarm: EventAlarm): DdayAlarm | undefined {
  if (alarm === 'none' || alarm === 'same-day-9' || alarm === 'day-before-9' || alarm === 'week-before-9') {
    return alarm;
  }
  return undefined;
}

export default function CalendarScreen() {
  const today = startOfToday();
  const { days: countdowns, addDay, removeDay, updateDay } = useDays();
  const { posts } = useStories();
  const { measureHost, setOverlay } = useOverlayHost();
  const titleRef = useRef<ViewInstance>(null);
  const [cursor, setCursor] = useState(() => startOfMonth(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const [days, setDays] = useState(calendarDays);
  const [filter, setFilter] = useState<Filter>('전체');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const isShowingToday = isSameMonth(cursor, today) && isSameDay(selectedDate, today);
  const daysWithStories = useMemo(() => {
    const next: Record<string, CalendarDay> = { ...days };
    for (const post of [...posts].reverse()) {
      const photo = post.photos[0];
      if (!photo) continue;
      next[post.date] = { ...next[post.date], photo };
    }
    return next;
  }, [days, posts]);
  const visibleDays = applyFilter(daysWithStories, filter);

  const focusDate = (date: Date) => {
    setSelectedDate(date);
    if (!isSameMonth(date, cursor)) setCursor(startOfMonth(date));
  };

  const selectDate = (date: Date) => {
    if (isSameDay(date, selectedDate)) openCreate();
    else focusDate(date);
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setEditing(null);
  };

  const openCreate = () => {
    setOverlay(null);
    setEditing(null);
    setSheetOpen(true);
  };

  const openEdit = (event: CalendarEvent) => {
    setOverlay(null);
    setEditing(event);
    setSheetOpen(true);
  };

  const saveEvent = (draft: SavedEvent) => {
    const dates = eachDay(draft.start, draft.end);
    const startKey = toDateKey(draft.start);
    const id = draft.id ?? `${Date.now()}`;
    const ddayId = draft.asDday ? (draft.ddayId ?? `d${id}`) : undefined;
    const countdown = {
      id: ddayId ?? '',
      title: draft.title,
      date: new Date(draft.start.getFullYear(), draft.start.getMonth(), draft.start.getDate()),
      tone: draft.tone,
      pinned: draft.pinned,
      repeatsYearly: draft.repeat === 'yearly' || undefined,
      alarm: toDdayAlarm(draft.alarm),
    };
    if (draft.asDday && ddayId) {
      if (draft.ddayId && countdowns.some((day) => day.id === draft.ddayId)) updateDay(ddayId, countdown);
      else addDay({ ...countdown, id: ddayId });
    } else if (draft.ddayId) {
      removeDay(draft.ddayId);
    }
    setDays((prev) => {
      const next = { ...prev };
      if (draft.id) {
        for (const key of Object.keys(next)) {
          const events = next[key].events?.filter((event) => event.id !== draft.id);
          if (events && events.length !== (next[key].events?.length ?? 0)) next[key] = { ...next[key], events };
        }
      }
      const event: CalendarEvent = {
        id,
        title: draft.title,
        memo: draft.memo,
        assignee: draft.assignee,
        alarm: draft.alarm,
        repeat: draft.repeat,
        asDday: draft.asDday || undefined,
        ddayId,
        storyId: draft.storyId,
        time: draft.allDay ? undefined : toTimeKey(draft.start),
        endTime: draft.allDay ? undefined : toTimeKey(draft.end),
        span: dates.length > 1 ? { start: startKey, end: toDateKey(draft.end) } : undefined,
        tone: draft.asDday ? draft.tone : (draft.id ? draft.tone : EVENT_TONES[(next[startKey]?.events?.length ?? 0) % EVENT_TONES.length]),
      };
      for (const date of dates) {
        const key = toDateKey(date);
        next[key] = { ...next[key], events: sortByTime([...(next[key]?.events ?? []), event]) };
      }
      return next;
    });
    closeSheet();
    focusDate(draft.start);
  };

  const deleteEvent = (event: CalendarEvent) => {
    if (event.ddayId) removeDay(event.ddayId);
    setDays((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        const events = next[key].events?.filter((item) => item.id !== event.id);
        if (events && events.length !== (next[key].events?.length ?? 0)) next[key] = { ...next[key], events };
      }
      return next;
    });
    closeSheet();
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1);
    setCursor(next);
    setSelectedDate(isSameMonth(next, today) ? today : next);
  };

  const goToToday = () => {
    setCursor(startOfMonth(today));
    setSelectedDate(today);
  };

  const openMonthPicker = () => {
    const node = titleRef.current as (ViewInstance & {
      measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
    }) | null;
    if (!node?.measureInWindow) return;
    node.measureInWindow((x, y, width, height) => {
      measureHost((frame) => {
        if (frame.width === 0) return;
        setOverlay(
          <MonthPicker
            year={cursor.getFullYear()}
            month={cursor.getMonth()}
            anchor={{ x: x - frame.x, y: y - frame.y, width, height }}
            frame={{ width: frame.width, height: frame.height }}
            onClose={() => setOverlay(null)}
            onSelect={(year, month) => {
              const next = new Date(year, month, 1);
              setCursor(next);
              setSelectedDate(isSameMonth(next, today) ? today : next);
              setOverlay(null);
            }}
          />,
        );
      });
    });
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => setOverlay(null)}>
        <View style={styles.headerBlock}>
        <ScreenHeader
          title={
            <View ref={titleRef} collapsable={false}>
              <Pressable
                onPress={openMonthPicker}
                accessibilityRole="button"
                accessibilityLabel={`${cursor.getFullYear()}년 ${cursor.getMonth() + 1}월, 연월 선택`}
                hitSlop={6}
                style={({ pressed }) => [styles.monthButton, pressed && { opacity: 0.6 }]}>
                <Text style={typography.title}>{`${cursor.getFullYear()}년 ${cursor.getMonth() + 1}월`}</Text>
                <AppIcon name="chevronDown" color={palette.ink} size={14} />
              </Pressable>
            </View>
          }
          right={
            <View style={styles.nav}>
              <Pressable
                onPress={goToToday}
                disabled={isShowingToday}
                accessibilityRole="button"
                accessibilityLabel="오늘로 이동"
                accessibilityState={{ disabled: isShowingToday }}
                hitSlop={6}
                style={({ pressed }) => [
                  styles.todayButton,
                  isShowingToday && styles.todayButtonIdle,
                  pressed && { opacity: 0.6 },
                ]}>
                <Text style={[styles.todayLabel, isShowingToday && styles.todayLabelIdle]}>
                  오늘
                </Text>
              </Pressable>
              <NavButton icon="chevronLeft" label="이전 달" onPress={() => shiftMonth(-1)} />
              <NavButton icon="chevronRight" label="다음 달" onPress={() => shiftMonth(1)} />
            </View>
          }
        />
        <View style={styles.filters} accessibilityRole="tablist">
          {FILTERS.map((option) => {
            const selected = option === filter;
            return (
              <Pressable
                key={option}
                onPress={() => setFilter(option)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`${option} 일정`}
                style={[styles.chip, selected && styles.chipSelected]}>
                <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{option}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setFilter('전체')}
            disabled={filter === '전체'}
            accessibilityRole="button"
            accessibilityLabel="필터 초기화"
            accessibilityState={{ disabled: filter === '전체' }}
            style={({ pressed }) => [styles.reset, pressed && filter !== '전체' && { opacity: 0.6 }]}>
            <Text style={[styles.resetLabel, filter === '전체' && styles.resetIdle]}>초기화</Text>
          </Pressable>
        </View>
        </View>
        <CalendarGrid
          year={cursor.getFullYear()}
          month={cursor.getMonth()}
          days={visibleDays}
          selectedDate={selectedDate}
          onSelectDate={selectDate}
          today={today}
        />
        <DaySchedule
          date={selectedDate}
          day={visibleDays[toDateKey(selectedDate)]}
          filtered={filter !== '전체'}
          onPressEvent={openEdit}
        />
      </ScrollView>

      <FloatingAddButton onPress={openCreate} accessibilityLabel="일정 추가" />

      <AddEventSheet
        visible={sheetOpen}
        initialDate={selectedDate}
        editing={editing}
        pinned={Boolean(editing?.ddayId && countdowns.some((day) => day.id === editing.ddayId && day.pinned))}
        onClose={closeSheet}
        onSave={saveEvent}
        onDelete={editing ? () => deleteEvent(editing) : undefined}
      />
    </SafeAreaView>
  );
}

type NavButtonProps = {
  icon: 'chevronLeft' | 'chevronRight';
  label: string;
  onPress: () => void;
};

function NavButton({ icon, label, onPress }: NavButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [styles.navButton, pressed && { opacity: 0.6 }]}>
      <AppIcon name={icon} color={palette.ink} size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  content: {
    paddingTop: 12,
    paddingHorizontal: spacing.screen,
    paddingBottom: FAB_SIZE + spacing.screen * 2,
    gap: spacing.section,
  },
  headerBlock: {
    gap: 14,
  },
  monthButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: palette.surface,
  },
  chipSelected: {
    borderColor: palette.accent,
    backgroundColor: palette.soft,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  chipLabelSelected: {
    color: palette.accent,
  },
  reset: {
    marginLeft: 'auto',
    paddingHorizontal: 4,
    paddingVertical: 7,
  },
  resetLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  resetIdle: {
    color: palette.muted,
  },
  nav: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 4,
  },
  todayButton: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayButtonIdle: {
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  todayLabel: {
    ...typography.caption,
    fontWeight: '700',
    color: palette.accent,
  },
  todayLabelIdle: {
    color: palette.muted,
  },
  navButton: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
