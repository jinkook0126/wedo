import { useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddEventSheet, type SavedEvent } from '@/components/calendar/AddEventSheet';
import { useCalendarEvents } from '@/components/calendar/CalendarEventsProvider';
import { CalendarGrid } from '@/components/calendar/CalendarGrid';
import { DaySchedule } from '@/components/calendar/DaySchedule';
import { MonthPicker } from '@/components/calendar/MonthPicker';
import { useDays } from '@/components/home/DaysProvider';
import { useTodos } from '@/components/memo/TodosProvider';
import { useStories } from '@/components/story/StoriesProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { FAB_SIZE, FloatingAddButton } from '@/components/ui/FloatingAddButton';
import { useOverlayHost } from '@/components/ui/OverlayHost';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useAuth } from '@/components/auth/AuthProvider';
import { type CalendarDay, type CalendarEvent } from '@/constants/sample-data';
import { palette, radius, shadow, spacing, typography } from '@/constants/theme';
import { useProfile } from '@/hooks/useProfile';
import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';
import { isSameDay, toDateKey } from '@/lib/date';
import { queryKeys } from '@/lib/query-keys';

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

function applyFilter(days: Record<string, CalendarDay>, filter: string) {
  if (filter === '전체') return days;
  return Object.fromEntries(
    Object.entries(days).map(([key, day]) => [
      key,
      { ...day, events: (day.events ?? []).filter((event) => event.assignee === filter) },
    ]),
  );
}

function calendarError() {
  Alert.alert('저장하지 못했어요', '잠시 후 다시 시도해 주세요');
}

export default function CalendarScreen() {
  const today = startOfToday();
  const { days: countdowns } = useDays();
  const { days, saveEvent: persistEvent, removeEvent } = useCalendarEvents();
  const { posts } = useStories();
  const { members, paired, userId } = useTodos();
  const { session } = useAuth();
  const profile = useProfile();
  const { measureHost, setOverlay } = useOverlayHost();
  const titleRef = useRef<ViewInstance>(null);
  const [cursor, setCursor] = useState(() => startOfMonth(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const [filter, setFilter] = useState('전체');
  const refreshUserId = session?.user.id ?? '';
  useRefreshOnFocus([queryKeys.calendar(refreshUserId), queryKeys.ddays(refreshUserId), queryKeys.todos(refreshUserId)]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const self = members.find((member) => member.userId === userId);
  const partner = members.find((member) => member.userId !== userId);
  const selfName = self?.nickname.trim() || profile.data?.nickname.trim() || '';
  const partnerName = partner?.nickname.trim() || '';
  const showFilters = paired && selfName.length > 0 && partnerName.length > 0;
  const filters = showFilters ? ['전체', '함께', selfName, partnerName] : [];
  const activeFilter = showFilters && filters.includes(filter) ? filter : '전체';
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
  const visibleDays = applyFilter(daysWithStories, activeFilter);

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
    void persistEvent(draft)
      .then(() => {
        closeSheet();
        focusDate(draft.start);
      })
      .catch(calendarError);
  };

  const deleteEvent = (event: CalendarEvent) => {
    void removeEvent(event.id, event.ddayId)
      .then(() => closeSheet())
      .catch(calendarError);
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
        {showFilters ? (
          <View style={styles.filters} accessibilityRole="tablist">
            {filters.map((option) => {
              const selected = option === activeFilter;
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
          </View>
        ) : null}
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
          filtered={activeFilter !== '전체'}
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
