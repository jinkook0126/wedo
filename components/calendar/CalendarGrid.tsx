import { memo, useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import type { CalendarDay } from '@/constants/sample-data';
import { palette, radius, shadow, toneColors, typography } from '@/constants/theme';
import type { CelebrationMap, Celebration } from '@/lib/celebrations';
import { buildMonthWeeks, formatKoreanDate, isSameDay, toDateKey, weekdayLabels } from '@/lib/date';
import type { HolidayMap } from '@/lib/holiday';

const CELL_HEIGHT = 108;
const WEEK_BORDER = 1;
const GRID_PADDING_BOTTOM = 6;
const MAX_LABELS = 2;
const EMPTY_HOLIDAYS: HolidayMap = {};
const EMPTY_CELEBRATIONS: CelebrationMap = {};
const EMPTY_MARKS: Celebration[] = [];

export function calendarGridHeight(year: number, month: number) {
  return buildMonthWeeks(year, month).length * (CELL_HEIGHT + WEEK_BORDER) + GRID_PADDING_BOTTOM;
}

type Props = {
  year: number;
  month: number;
  days: Record<string, CalendarDay>;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  today?: Date;
  embedded?: boolean;
  showWeekdays?: boolean;
  holidays?: HolidayMap;
  celebrations?: CelebrationMap;
};

function CalendarGridView({
  year,
  month,
  days,
  selectedDate,
  onSelectDate,
  today = new Date(),
  embedded = false,
  showWeekdays = true,
  holidays = EMPTY_HOLIDAYS,
  celebrations = EMPTY_CELEBRATIONS,
}: Props) {
  const weeks = useMemo(() => buildMonthWeeks(year, month), [year, month]);
  const selectedKey = toDateKey(selectedDate);
  const todayKey = toDateKey(today);
  const onSelectDateRef = useRef(onSelectDate);
  useLayoutEffect(() => {
    onSelectDateRef.current = onSelectDate;
  }, [onSelectDate]);
  const pressDate = useCallback((date: Date) => {
    onSelectDateRef.current(date);
  }, []);

  return (
    <View style={embedded ? styles.embedded : styles.card}>
      {showWeekdays ? <CalendarWeekdays /> : null}

      {weeks.map((week) => (
        <View key={toDateKey(week[0])} style={styles.week}>
          {week.map((date) => {
            const dateKey = toDateKey(date);
            return (
              <DayCell
                key={dateKey}
                date={date}
                inMonth={date.getMonth() === month}
                isToday={dateKey === todayKey}
                isSelected={dateKey === selectedKey}
                day={days[dateKey]}
                holidayName={holidays[dateKey]}
                celebrations={celebrations[dateKey] ?? EMPTY_MARKS}
                onPressDate={pressDate}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

function sameGrid(prev: Props, next: Props) {
  return (
    prev.year === next.year &&
    prev.month === next.month &&
    prev.days === next.days &&
    prev.onSelectDate === next.onSelectDate &&
    prev.holidays === next.holidays &&
    prev.celebrations === next.celebrations &&
    prev.embedded === next.embedded &&
    prev.showWeekdays === next.showWeekdays &&
    isSameDay(prev.selectedDate, next.selectedDate) &&
    isSameDay(prev.today ?? prev.selectedDate, next.today ?? next.selectedDate)
  );
}

export const CalendarGrid = memo(CalendarGridView, sameGrid);

export function CalendarWeekdays() {
  return (
    <View style={styles.weekdays}>
      {weekdayLabels.map((label, i) => (
        <Text key={label} style={[styles.weekday, { color: weekdayColor(i) }]}>
          {label}
        </Text>
      ))}
    </View>
  );
}

type DayCellProps = {
  date: Date;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  day?: CalendarDay;
  holidayName?: string;
  celebrations: Celebration[];
  onPressDate: (date: Date) => void;
};

function sameDayCell(prev: DayCellProps, next: DayCellProps) {
  return (
    prev.date === next.date &&
    prev.inMonth === next.inMonth &&
    prev.isToday === next.isToday &&
    prev.isSelected === next.isSelected &&
    prev.day === next.day &&
    prev.holidayName === next.holidayName &&
    prev.celebrations === next.celebrations &&
    prev.onPressDate === next.onPressDate
  );
}

const DayCell = memo(function DayCell({
  date,
  inMonth,
  isToday,
  isSelected,
  day,
  holidayName,
  celebrations,
  onPressDate,
}: DayCellProps) {
  const events = inMonth ? (day?.events ?? []) : [];
  const photo = inMonth ? day?.photo : undefined;
  const showHeart = events.some((event) => event.asDday);
  const marks = celebrations.length + (holidayName ? 1 : 0);
  const maxLabels = marks > 0 ? Math.max(0, MAX_LABELS - marks) : MAX_LABELS;
  const hidden = events.length - maxLabels;
  const celebrationNames = celebrations.map((mark) => mark.label).join(', ');
  const dateColor = isToday
    ? '#FFFFFF'
    : isSelected || holidayName
      ? palette.accent
      : weekdayColor(date.getDay());

  return (
    <Pressable
      onPress={() => onPressDate(date)}
      accessibilityRole="button"
      accessibilityLabel={[formatKoreanDate(date), celebrationNames, holidayName].filter(Boolean).join(', ')}
      accessibilityState={{ selected: isSelected }}
      style={[
        styles.cell,
        !inMonth && styles.outside,
        isSelected && styles.selected,
      ]}>
      <View style={styles.dateSlot}>
        <View style={[styles.dateBadge, isToday && styles.todayBadge]}>
          <Text style={[styles.date, { color: dateColor }]}>{date.getDate()}</Text>
        </View>
        {showHeart && (
          <View pointerEvents="none">
            <AppIcon name="heartFill" color={palette.accent} size={11} />
          </View>
        )}
      </View>

      <View style={styles.labels}>
        {celebrations.map((mark) => (
          <View key={mark.id} style={styles.celebration}>
            <AppIcon name={mark.icon} color={mark.color} size={9} />
            <Text numberOfLines={1} style={[styles.celebrationText, { color: mark.color }]}>
              {mark.label}
            </Text>
          </View>
        ))}
        {holidayName ? (
          <Text numberOfLines={1} style={styles.holiday}>
            {holidayName}
          </Text>
        ) : null}
        {events.slice(0, maxLabels).map((event) => (
          <View
            key={event.id}
            style={[styles.label, { backgroundColor: (event.assigneeTone ?? toneColors[event.tone]).bg }]}>
            <Text
              numberOfLines={1}
              style={[styles.labelText, { color: (event.assigneeTone ?? toneColors[event.tone]).fg }]}>
              {event.title}
            </Text>
          </View>
        ))}
        {hidden > 0 && <Text style={styles.more}>+{hidden}</Text>}
      </View>

      {photo && <Image source={{ uri: photo }} style={styles.thumb} accessibilityIgnoresInvertColors />}
    </Pressable>
  );
}, sameDayCell);

function weekdayColor(weekday: number) {
  if (weekday === 0) return palette.accent;
  if (weekday === 6) return palette.blue;
  return palette.ink;
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 6,
    paddingBottom: 6,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  embedded: {
    paddingBottom: GRID_PADDING_BOTTOM,
  },
  weekdays: {
    flexDirection: 'row',
    paddingVertical: 12,
  },
  weekday: {
    ...typography.micro,
    flex: 1,
    textAlign: 'center',
  },
  week: {
    flexDirection: 'row',
    borderTopWidth: WEEK_BORDER,
    borderTopColor: palette.line,
  },
  cell: {
    flex: 1,
    height: CELL_HEIGHT,
    paddingTop: 6,
    paddingHorizontal: 2,
    paddingBottom: 4,
    alignItems: 'center',
    gap: 4,
    overflow: 'hidden',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  outside: {
    opacity: 0.3,
  },
  selected: {
    backgroundColor: palette.bg,
    borderColor: palette.accent,
  },
  dateSlot: {
    alignSelf: 'stretch',
    height: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dateBadge: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBadge: {
    backgroundColor: palette.accent,
  },
  date: {
    ...typography.caption,
    fontWeight: '700',
  },
  labels: {
    alignSelf: 'stretch',
    gap: 2,
  },
  celebration: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  celebrationText: {
    flexShrink: 1,
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  holiday: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: palette.accent,
    textAlign: 'center',
  },
  label: {
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 4,
  },
  labelText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  more: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
    color: palette.muted,
    textAlign: 'center',
  },
  thumb: {
    marginTop: 'auto',
    alignSelf: 'stretch',
    flexBasis: 30,
    flexShrink: 1,
    minHeight: 14,
    borderRadius: 6,
    backgroundColor: palette.line,
  },
});
