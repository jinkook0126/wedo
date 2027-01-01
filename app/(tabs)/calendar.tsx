import { useLocalSearchParams } from 'expo-router';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddEventSheet, type SavedEvent } from '@/components/calendar/AddEventSheet';
import { useCalendarEvents } from '@/components/calendar/CalendarEventsProvider';
import { CalendarMonthPager } from '@/components/calendar/CalendarMonthPager';
import { DaySchedule } from '@/components/calendar/DaySchedule';
import { MonthPicker } from '@/components/calendar/MonthPicker';
import { useDays } from '@/components/home/DaysProvider';
import { useTodos } from '@/components/memo/TodosProvider';
import { useStories } from '@/components/story/StoriesProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { FAB_SIZE, FloatingAddButton } from '@/components/ui/FloatingAddButton';
import { useOverlayHost } from '@/components/ui/OverlayHost';
import { useAuth } from '@/components/auth/AuthProvider';
import { type CalendarDay, type CalendarEvent } from '@/constants/sample-data';
import { palette, radius, shadow, spacing, toneColors, typography } from '@/constants/theme';
import { useBirthdays } from '@/hooks/useBirthdays';
import { useHolidays } from '@/hooks/useHolidays';
import { useCoupleDate } from '@/hooks/useCoupleDate';
import { useProfile } from '@/hooks/useProfile';
import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';
import { celebrationsForYears } from '@/lib/celebrations';
import { daysBetween, fromDateKey, isSameDay, toDateKey } from '@/lib/date';
import { yearsForMonth } from '@/lib/holiday';
import { queryKeys } from '@/lib/query-keys';
import { calendarPeople } from '@/lib/calendar';

const scheduleEnter = FadeInDown.duration(200).withInitialValues({
  opacity: 0,
  transform: [{ translateY: 8 }],
});
const scheduleExit = FadeOut.duration(150);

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

function applyFilter(days: Record<string, CalendarDay>, filter: string | null) {
  if (filter === null) return days;
  return Object.fromEntries(
    Object.entries(days).map(([key, day]) => [
      key,
      { ...day, events: (day.events ?? []).filter((event) => (event.assigneeId ?? 'shared') === filter) },
    ]),
  );
}

function calendarError() {
  Alert.alert('저장하지 못했어요', '잠시 후 다시 시도해 주세요');
}

export default function CalendarScreen() {
  const [today] = useState(startOfToday);
  const { days: countdowns } = useDays();
  const { daysForMonth, saveEvent: persistEvent, removeEvent } = useCalendarEvents();
  const { posts } = useStories();
  const { members, paired, userId } = useTodos();
  const { session } = useAuth();
  const profile = useProfile();
  const { measureHost, setOverlay } = useOverlayHost();
  const titleRef = useRef<ViewInstance>(null);
  const [cursor, setCursor] = useState(() => startOfMonth(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const selectedKey = toDateKey(selectedDate);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const viewport = useRef({ key: selectedKey, offset: 0, height: 0, section: -1, card: -1, below: null as boolean | null });
  const [schedule, setSchedule] = useState<{ key: string; below: boolean } | null>(null);
  useLayoutEffect(() => {
    // Preserve scroll position, but wait for both measurements from this date.
    Object.assign(viewport.current, { key: selectedKey, section: -1, card: -1, below: null });
  }, [selectedKey]);
  const updateViewport = useCallback((change: Partial<Pick<typeof viewport.current, 'offset' | 'height' | 'section' | 'card'>>) => {
    if (viewport.current.key !== selectedKey) return;
    const metrics = Object.assign(viewport.current, change);
    const { offset, height, section, card } = metrics;
    if (!height || section < 0 || card < 0) return;
    // Keep the shortcut until the first event is readable, even with extra holiday headings.
    const below = offset + height < section + card + 44;
    if (below !== metrics.below) {
      metrics.below = below;
      setSchedule({ key: selectedKey, below });
    }
  }, [selectedKey]);
  const [filter, setFilter] = useState<string | null>(null);
  const refreshUserId = session?.user.id ?? '';
  useRefreshOnFocus([
    queryKeys.profile(refreshUserId),
    queryKeys.calendar(refreshUserId),
    queryKeys.stories(refreshUserId),
    queryKeys.ddays(refreshUserId),
    queryKeys.todos(refreshUserId),
    queryKeys.birthdays(refreshUserId),
  ]);
  const [saving, setSaving] = useState(false);
  const [pagerRevision, setPagerRevision] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const showFilters = paired && members.length > 1;
  const filters = [{ id: 'shared', label: '함께', tone: toneColors.accent }, ...calendarPeople(members, userId)];
  const activeFilter = showFilters && filters.some((entry) => entry.id === filter) ? filter : null;
  const { reminderDate, reminderId } = useLocalSearchParams<{ reminderDate?: string; reminderId?: string }>();
  const [openedReminder, setOpenedReminder] = useState<string>();
  if (reminderDate && reminderId && openedReminder !== reminderId) {
    setOpenedReminder(reminderId);
    const date = fromDateKey(reminderDate);
    if (toDateKey(date) === reminderDate) {
      setCursor(startOfMonth(date));
      setSelectedDate(date);
      setFilter(null);
    }
  }
  const days = useMemo(() => daysForMonth(cursor), [daysForMonth, cursor]);
  const daysWithStories = useMemo(() => {
    const next: Record<string, CalendarDay> = { ...days };
    for (const post of [...posts].reverse()) {
      const photo = post.photos[0];
      if (!photo) continue;
      next[post.date] = { ...next[post.date], photo };
    }
    return next;
  }, [days, posts]);
  const visibleDays = useMemo(
    () => applyFilter(daysWithStories, activeFilter),
    [daysWithStories, activeFilter],
  );
  const holidays = useHolidays(cursor.getFullYear(), cursor.getMonth());
  const birthdayPeople = useBirthdays();
  const { data: startedOn } = useCoupleDate(profile.data?.coupleId);
  const celebrations = useMemo(
    () => celebrationsForYears(birthdayPeople, startedOn, yearsForMonth(cursor.getFullYear(), cursor.getMonth())),
    [birthdayPeople, startedOn, cursor],
  );

  const focusDate = useCallback(
    (date: Date) => {
      setSelectedDate(date);
      if (!isSameMonth(date, cursor)) setCursor(startOfMonth(date));
    },
    [cursor],
  );

  const closeSheet = () => {
    setSheetOpen(false);
    setEditing(null);
  };

  const openCreate = useCallback(() => {
    if (saving) return;
    setOverlay(null);
    setEditing(null);
    setSheetOpen(true);
  }, [saving, setOverlay]);

  const openEdit = useCallback((event: CalendarEvent) => {
    if (saving) return;
    setOverlay(null);
    if (event.seriesStart) {
      const start = fromDateKey(event.seriesStart);
      const end = new Date(start);
      if (event.span) {
        const duration = daysBetween(fromDateKey(event.span.start), fromDateKey(event.span.end));
        end.setDate(start.getDate() + duration);
      }
      setEditing({ ...event, span: { start: event.seriesStart, end: toDateKey(end) } });
    } else {
      setEditing(event);
    }
    setSheetOpen(true);
  }, [saving, setOverlay]);

  const selectDate = useCallback(
    (date: Date) => {
      if (!isSameDay(date, selectedDate)) return focusDate(date);
      if (saving) return;
      const events = visibleDays[toDateKey(date)]?.events;
      if (!events?.length) return openCreate();

      const dismiss = () => setOverlay(null);
      setOverlay(
        <View style={styles.backdrop} accessibilityViewIsModal onAccessibilityEscape={dismiss}>
          <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={dismiss} />
          <View style={styles.popup}>
            <Text style={typography.heading}>{date.getMonth() + 1}월 {date.getDate()}일</Text>
            <Pressable accessibilityRole="button" onPress={openCreate}
              style={({ pressed }) => [styles.choice, styles.createChoice, pressed && styles.dim]}>
              <Text style={[typography.body, { color: palette.ink }]}>＋ 새 일정 추가</Text>
            </Pressable>
            <Text style={[typography.caption, { color: palette.muted }]}>수정할 일정 선택</Text>
            <ScrollView style={{ flexShrink: 1 }} bounces={false}>
              {events.map((event) => (
                <Pressable key={event.id} accessibilityRole="button"
                  accessibilityLabel={`${event.title} 수정`} onPress={() => openEdit(event)}
                  style={({ pressed }) => [styles.choice, pressed && styles.dim]}>
                  <View style={[styles.dot, { backgroundColor: (event.assigneeTone ?? toneColors[event.tone]).fg }]} />
                  <Text style={[typography.body, { flex: 1 }]} numberOfLines={2}>{event.title}</Text>
                  {event.time && <Text style={typography.caption}>{event.time}</Text>}
                  <AppIcon name="chevronRight" size={14} color={palette.muted} />
                </Pressable>
              ))}
            </ScrollView>
            <Pressable accessibilityRole="button" onPress={dismiss} style={styles.cancel}>
              <Text style={typography.body}>취소</Text>
            </Pressable>
          </View>
        </View>,
      );
    },
    [focusDate, openCreate, openEdit, saving, selectedDate, setOverlay, visibleDays],
  );

  const finishMutation = () => {
    closeSheet();
    swipeBase.current = null;
    setPagerRevision((revision) => revision + 1);
  };

  const saveEvent = async (draft: SavedEvent) => {
    setSaving(true);
    try {
      await persistEvent(draft);
    } catch {
      calendarError();
      return false;
    } finally {
      setSaving(false);
    }
    finishMutation();
    focusDate(draft.start);
    return true;
  };

  const deleteEvent = (event: CalendarEvent) => {
    void removeEvent(event.id, event.ddayId)
      .then(finishMutation)
      .catch(calendarError);
  };

  const swipeBase = useRef<{ cursor: Date; selectedDate: Date } | null>(null);

  const applyMonth = (next: Date, selected: Date) => {
    setCursor(next);
    setSelectedDate(selected);
  };

  const commitPreview = () => {
    swipeBase.current = null;
  };

  const shiftMonth = (delta: number) => {
    swipeBase.current = null;
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1);
    applyMonth(next, isSameMonth(next, today) ? today : next);
  };

  const previewMonth = (delta: number) => {
    if (delta === 0) {
      const base = swipeBase.current;
      swipeBase.current = null;
      if (!base) return;
      applyMonth(base.cursor, base.selectedDate);
      return;
    }
    if (!swipeBase.current) swipeBase.current = { cursor, selectedDate };
    const base = swipeBase.current.cursor;
    const next = new Date(base.getFullYear(), base.getMonth() + delta, 1);
    applyMonth(next, isSameMonth(next, today) ? today : next);
  };

  const goToToday = () => {
    swipeBase.current = null;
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
              swipeBase.current = null;
              setCursor(next);
              setSelectedDate(isSameMonth(next, today) ? today : next);
              setOverlay(null);
            }}
          />,
        );
      });
    });
  };

  const selectedDay = visibleDays[selectedKey];
  const eventCount = selectedDay?.events?.length ?? 0;
  if (schedule && schedule.key !== selectedKey) setSchedule(null);
  const scheduleBelow = schedule?.key === selectedKey ? schedule.below : null;
  const [seenDate, setSeenDate] = useState<string | null>(null);
  // Only changing dates resets the shortcut after the list has been seen.
  if (seenDate !== selectedKey) {
    if (eventCount > 0 && scheduleBelow === false) setSeenDate(selectedKey);
    else if (seenDate !== null) setSeenDate(null);
  }
  const scheduleLabel = `${selectedDate.getDate()}일 일정 ${eventCount}개`;

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView
        ref={scrollRef}
        onLayout={({ nativeEvent }) => updateViewport({ height: nativeEvent.layout.height })}
        onScroll={({ nativeEvent }) => updateViewport({ offset: Math.max(0, nativeEvent.contentOffset.y) })}
        scrollEventThrottle={32}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => setOverlay(null)}>
        <View style={styles.headerBlock}>
        <View style={styles.headerRow}>
          <View ref={titleRef} collapsable={false} style={styles.monthWrap}>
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
          <View style={styles.nav}>
            <NavButton icon="chevronLeft" label="이전 달" onPress={() => shiftMonth(-1)} />
            <Pressable
              onPress={goToToday}
              accessibilityRole="button"
              accessibilityLabel="오늘로 이동"
              hitSlop={6}
              style={({ pressed }) => [styles.todayButton, pressed && { opacity: 0.6 }]}>
              <Text style={styles.todayLabel}>오늘</Text>
            </Pressable>
            <NavButton icon="chevronRight" label="다음 달" onPress={() => shiftMonth(1)} />
          </View>
        </View>
        {showFilters ? (
          <View style={styles.filters}>
            {filters.map(({ id, label, tone }) => {
              const selected = id === activeFilter;
              return (
                <Pressable
                  key={id}
                  onPress={() => setFilter(selected ? null : id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label} 일정`}
                  style={[styles.chip, selected && { backgroundColor: tone.bg, borderColor: tone.fg }]}>
                  <Text style={[styles.chipLabel, selected && { color: tone.fg }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        </View>
        <CalendarMonthPager
          revision={pagerRevision}
          year={cursor.getFullYear()}
          month={cursor.getMonth()}
          days={visibleDays}
          selectedDate={selectedDate}
          onSelectDate={selectDate}
          onPreviewMonth={previewMonth}
          onCommitMonth={commitPreview}
          today={today}
          holidays={holidays}
          celebrations={celebrations}
        />
        <View key={selectedKey} onLayout={({ nativeEvent }) => updateViewport({ section: nativeEvent.layout.y })}>
          <DaySchedule
            date={selectedDate}
            day={selectedDay}
            onCardLayout={(card) => updateViewport({ card })}
            holidayName={holidays[toDateKey(selectedDate)]}
            celebrations={celebrations[toDateKey(selectedDate)]}
            filtered={activeFilter !== null}
            onPressEvent={openEdit}
          />
        </View>
      </ScrollView>

      {eventCount > 0 && scheduleBelow && seenDate !== selectedKey && (
        <Animated.View entering={scheduleEnter} exiting={scheduleExit} style={styles.schedulePosition}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${scheduleLabel} 보기`}
            onPress={() => scrollRef.current?.scrollTo({
              y: Math.max(0, viewport.current.section - spacing.section),
              animated: true,
            })}
            style={({ pressed }) => [styles.scheduleButton, pressed && styles.dim]}>
            <Text numberOfLines={1} style={styles.scheduleLabel}>{scheduleLabel}</Text>
            <AppIcon name="arrowDown" color={palette.surface} size={15} />
          </Pressable>
        </Animated.View>
      )}
      <FloatingAddButton onPress={openCreate} accessibilityLabel="일정 추가" />

      <AddEventSheet
        visible={sheetOpen}
        saving={saving}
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
      <AppIcon name={icon} color={palette.ink} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(29,35,38,0.32)',
  },
  popup: {
    width: '86%', maxWidth: 360, maxHeight: '82%', padding: 20, paddingBottom: 6,
    borderRadius: radius.lg, backgroundColor: palette.surface,
  },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingVertical: 10 },
  createChoice: { backgroundColor: palette.soft, borderRadius: radius.md, paddingHorizontal: 14, marginVertical: 14 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dim: { opacity: 0.55 },
  cancel: {
    minHeight: 48, alignItems: 'center', justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line,
  },
  schedulePosition: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 36,
    maxWidth: '48%',
  },
  scheduleButton: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: '#343938',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scheduleLabel: { ...typography.body, color: palette.surface, flexShrink: 1 },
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  monthWrap: {
    flex: 1,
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
  chipLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  todayButton: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayLabel: {
    ...typography.caption,
    fontWeight: '700',
    color: palette.accent,
  },
  navButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
