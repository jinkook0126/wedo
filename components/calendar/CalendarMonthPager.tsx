import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { runOnUISync, scheduleOnRN } from 'react-native-worklets';

import { CalendarGrid, CalendarWeekdays, calendarGridHeight } from '@/components/calendar/CalendarGrid';
import type { CalendarDay } from '@/constants/sample-data';
import { palette, radius, shadow } from '@/constants/theme';
import { isSameDay } from '@/lib/date';
import type { CelebrationMap } from '@/lib/celebrations';
import type { HolidayMap } from '@/lib/holiday';

const EMPTY_CELEBRATIONS: CelebrationMap = {};
const SETTLE = { duration: 240, easing: Easing.out(Easing.cubic) };
const DISTANCE_RATIO = 0.22;
const VELOCITY = 650;

type Month = { year: number; month: number };

type Props = {
  year: number;
  month: number;
  days: Record<string, CalendarDay>;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onPreviewMonth: (delta: number) => void;
  onCommitMonth: () => void;
  today?: Date;
  holidays?: HolidayMap;
  celebrations?: CelebrationMap;
};

function shiftMonth(year: number, month: number, delta: number): Month {
  const next = new Date(year, month + delta, 1);
  return { year: next.getFullYear(), month: next.getMonth() };
}

// Keep the measured width when resetting swipe state after a calendar mutation.
export function CalendarMonthPager({ revision, ...props }: Props & { revision: number }) {
  const [pageWidth, setPageWidth] = useState(0);
  return <MonthPager key={revision} {...props} pageWidth={pageWidth} setPageWidth={setPageWidth} />;
}

function MonthPager({
  pageWidth,
  setPageWidth,
  year,
  month,
  days,
  selectedDate,
  onSelectDate,
  onPreviewMonth,
  onCommitMonth,
  today = new Date(),
  holidays = {},
  celebrations = EMPTY_CELEBRATIONS,
}: Props & { pageWidth: number; setPageWidth: (width: number) => void }) {
  const [swipeFrom, setSwipeFrom] = useState<Month | null>(null);
  const [cover, setCover] = useState<Month | null>(null);
  const swipeFromRef = useRef<Month | null>(null);
  const previewDelta = useRef(0);
  const pageWidthSV = useSharedValue(0);
  const translateX = useSharedValue(0);
  const animating = useSharedValue(false);
  const heights = useSharedValue({ current: 0, prev: 0, next: 0 });

  const viewYear = swipeFrom?.year ?? year;
  const viewMonth = swipeFrom?.month ?? month;
  const view = useMemo(() => ({ year: viewYear, month: viewMonth }), [viewYear, viewMonth]);
  const prev = useMemo(() => shiftMonth(view.year, view.month, -1), [view]);
  const next = useMemo(() => shiftMonth(view.year, view.month, 1), [view]);
  const shown = cover ?? view;

  const resetTranslate = () => {
    const apply = () => {
      'worklet';
      translateX.value = 0;
      animating.value = false;
    };
    if (Platform.OS === 'web') apply();
    else runOnUISync(apply);
  };

  useLayoutEffect(() => {
    pageWidthSV.value = pageWidth;
  }, [pageWidth, pageWidthSV]);

  useLayoutEffect(() => {
    heights.value = {
      current: calendarGridHeight(shown.year, shown.month),
      prev: calendarGridHeight(prev.year, prev.month),
      next: calendarGridHeight(next.year, next.month),
    };
  }, [heights, next.month, next.year, prev.month, prev.year, shown.month, shown.year]);

  useLayoutEffect(() => {
    if (!cover) return;
    const apply = () => {
      'worklet';
      translateX.value = 0;
      animating.value = false;
    };
    if (Platform.OS === 'web') apply();
    else runOnUISync(apply);
  }, [animating, cover, translateX]);

  const freezeSwipe = () => {
    const from = { year, month };
    swipeFromRef.current = from;
    setSwipeFrom(from);
  };

  const previewShift = (delta: number) => {
    if (previewDelta.current === delta) return;
    previewDelta.current = delta;
    onPreviewMonth(delta);
  };

  const beginShift = (delta: number) => {
    const from = swipeFromRef.current ?? { year, month };
    swipeFromRef.current = from;
    setSwipeFrom(from);
    if (previewDelta.current !== delta) {
      previewDelta.current = delta;
      onPreviewMonth(delta);
    }
  };

  const finishShift = (delta: number) => {
    const from = swipeFromRef.current ?? { year, month };
    swipeFromRef.current = null;
    previewDelta.current = 0;
    onCommitMonth();
    setCover(shiftMonth(from.year, from.month, delta));
    setSwipeFrom(null);
  };

  const cancelShift = () => {
    swipeFromRef.current = null;
    previewDelta.current = 0;
    onPreviewMonth(0);
    setSwipeFrom(null);
    resetTranslate();
  };

  const endSwipe = () => {
    swipeFromRef.current = null;
    previewDelta.current = 0;
    onPreviewMonth(0);
    setSwipeFrom(null);
  };

  const clearCover = () => {
    setCover(null);
  };

  /* eslint-disable react-hooks/immutability */
  const gesture = usePanGesture({
    enabled: pageWidth > 0 && !cover,
    activeOffsetX: [-16, 16],
    failOffsetY: [-14, 14],
    onActivate: () => {
      'worklet';
      scheduleOnRN(freezeSwipe);
    },
    onUpdate: (event) => {
      'worklet';
      const width = pageWidthSV.value;
      if (width <= 0 || animating.value) return;
      const nextX = Math.min(width, Math.max(-width, event.translationX));
      translateX.value = nextX;
      const preview = nextX < -width * DISTANCE_RATIO ? 1 : nextX > width * DISTANCE_RATIO ? -1 : 0;
      scheduleOnRN(previewShift, preview);
    },
    onDeactivate: (event) => {
      'worklet';
      const width = pageWidthSV.value;
      if (width <= 0) return;
      animating.value = true;

      const snapBack = () => {
        'worklet';
        translateX.value = withTiming(0, SETTLE, () => {
          animating.value = false;
          scheduleOnRN(endSwipe);
        });
      };

      if (event.canceled) {
        snapBack();
        return;
      }

      const x = translateX.value;
      const goNext = x < -width * DISTANCE_RATIO || (event.velocityX < -VELOCITY && x < 0);
      const goPrev = x > width * DISTANCE_RATIO || (event.velocityX > VELOCITY && x > 0);
      const delta = goNext ? 1 : goPrev ? -1 : 0;
      if (delta === 0) {
        snapBack();
        return;
      }

      scheduleOnRN(beginShift, delta);
      const destination = delta === 1 ? -width : width;
      translateX.value = withTiming(destination, SETTLE, (finished) => {
        if (!finished) {
          animating.value = false;
          translateX.value = 0;
          scheduleOnRN(cancelShift);
          return;
        }
        scheduleOnRN(finishShift, delta);
      });
    },
  });
  /* eslint-enable react-hooks/immutability */

  const currentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));
  const prevStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value - pageWidthSV.value }],
  }));
  const nextStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value + pageWidthSV.value }],
  }));
  const viewportStyle = useAnimatedStyle(() => {
    const width = pageWidthSV.value;
    const currentHeight = heights.value.current;
    if (width <= 0 || currentHeight <= 0) return {};
    const progress = Math.min(1, Math.abs(translateX.value) / width);
    const neighbor = translateX.value < 0 ? heights.value.next : heights.value.prev;
    const target = neighbor || currentHeight;
    return { height: currentHeight + (target - currentHeight) * progress };
  });

  const onViewportLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0 && width !== pageWidth) setPageWidth(width);
  };

  const showPager = pageWidth > 0;

  return (
    <View style={styles.card}>
      <CalendarWeekdays />
      <Animated.View style={[styles.viewport, viewportStyle]} onLayout={onViewportLayout}>
        {showPager ? (
          <GestureDetector gesture={gesture}>
            <View style={{ width: pageWidth }}>
              <View pointerEvents="none" style={styles.sizer}>
                <MonthGrid
                  month={shown}
                  days={days}
                  selectedDate={selectedDate}
                  onSelectDate={onSelectDate}
                  today={today}
                  holidays={holidays}
                  celebrations={celebrations}
                />
              </View>
              <Animated.View style={[styles.page, { width: pageWidth }, prevStyle]}>
                <MonthGrid
                  month={prev}
                  days={days}
                  selectedDate={selectedDate}
                  onSelectDate={onSelectDate}
                  today={today}
                  holidays={holidays}
                  celebrations={celebrations}
                />
              </Animated.View>
              <Animated.View style={[styles.page, { width: pageWidth }, currentStyle]}>
                <MonthGrid
                  month={view}
                  days={days}
                  selectedDate={selectedDate}
                  onSelectDate={onSelectDate}
                  today={today}
                  holidays={holidays}
                  celebrations={celebrations}
                />
              </Animated.View>
              <Animated.View style={[styles.page, { width: pageWidth }, nextStyle]}>
                <MonthGrid
                  month={next}
                  days={days}
                  selectedDate={selectedDate}
                  onSelectDate={onSelectDate}
                  today={today}
                  holidays={holidays}
                  celebrations={celebrations}
                />
              </Animated.View>
            </View>
          </GestureDetector>
        ) : (
          <MonthGrid
            month={view}
            days={days}
            selectedDate={selectedDate}
            onSelectDate={onSelectDate}
            today={today}
            holidays={holidays}
            celebrations={celebrations}
          />
        )}
        {cover ? (
          <View
            style={[styles.cover, { width: pageWidth || '100%' }]}
            onLayout={() => {
              requestAnimationFrame(clearCover);
            }}>
            <MonthGrid
              month={cover}
              days={days}
              selectedDate={selectedDate}
              onSelectDate={onSelectDate}
              today={today}
              holidays={holidays}
              celebrations={celebrations}
            />
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const MonthGrid = memo(function MonthGrid({
  month,
  days,
  selectedDate,
  onSelectDate,
  today,
  holidays,
  celebrations,
}: {
  month: Month;
  days: Record<string, CalendarDay>;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  today: Date;
  holidays: HolidayMap;
  celebrations: CelebrationMap;
}) {
  return (
    <CalendarGrid
      year={month.year}
      month={month.month}
      days={days}
      selectedDate={selectedDate}
      onSelectDate={onSelectDate}
      today={today}
      holidays={holidays}
      celebrations={celebrations}
      embedded
      showWeekdays={false}
    />
  );
}, function sameMonthGrid(prev, next) {
  return (
    prev.month.year === next.month.year &&
    prev.month.month === next.month.month &&
    prev.days === next.days &&
    prev.holidays === next.holidays &&
    prev.celebrations === next.celebrations &&
    prev.onSelectDate === next.onSelectDate &&
    isSameDay(prev.selectedDate, next.selectedDate) &&
    isSameDay(prev.today, next.today)
  );
});

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 6,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
    overflow: 'hidden',
  },
  viewport: {
    overflow: 'hidden',
  },
  page: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  cover: {
    position: 'absolute',
    top: 0,
    left: 0,
    backgroundColor: palette.surface,
  },
  sizer: {
    opacity: 0,
  },
});
