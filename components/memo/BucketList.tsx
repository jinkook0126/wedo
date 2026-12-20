import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Swipeable, { SwipeDirection } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { EmptyList } from '@/components/memo/EmptyList';
import { Checkbox } from '@/components/ui/Checkbox';
import type { BucketItem } from '@/constants/memo-data';
import { palette, radius, shadow } from '@/constants/theme';

const DESTRUCTIVE = '#E15B4A';
const ROW_FALLBACK = 72;

type Filter = 'open' | 'done';

type Props = {
  items: BucketItem[];
  loading?: boolean;
  error?: string | null;
  onToggle: (id: string) => void;
  onPress: (item: BucketItem) => void;
  onDelete: (id: string) => void;
  onReorder: (ids: string[], from: number, to: number) => void;
  onDragActive: (active: boolean) => void;
};

function rowHeight(heights: number[], index: number) {
  'worklet';
  return heights[index] ?? ROW_FALLBACK;
}

function clampTranslation(from: number, y: number, heights: number[], count: number) {
  'worklet';
  let max = 0;
  for (let index = from + 1; index < count; index += 1) max += rowHeight(heights, index);
  let min = 0;
  for (let index = 0; index < from; index += 1) min -= rowHeight(heights, index);
  return Math.min(max, Math.max(min, y));
}

function settleIndex(from: number, y: number, heights: number[], count: number) {
  'worklet';
  if (from < 0 || count <= 0) return Math.max(0, from);
  let target = from;
  if (y > 0) {
    let cursor = 0;
    while (target < count - 1) {
      const next = rowHeight(heights, target + 1);
      if (cursor + next / 2 > y) break;
      cursor += next;
      target += 1;
    }
  } else if (y < 0) {
    let cursor = 0;
    while (target > 0) {
      const previous = rowHeight(heights, target - 1);
      if (cursor + previous / 2 > -y) break;
      cursor += previous;
      target -= 1;
    }
  }
  return target;
}

function restOffset(from: number, to: number, heights: number[]) {
  'worklet';
  if (to > from) {
    let sum = 0;
    for (let index = from + 1; index <= to; index += 1) sum += rowHeight(heights, index);
    return sum;
  }
  if (to < from) {
    let sum = 0;
    for (let index = to; index < from; index += 1) sum -= rowHeight(heights, index);
    return sum;
  }
  return 0;
}

function achievedLabel(item: BucketItem) {
  if (item.completedAt) {
    const [, month, day] = item.completedAt.split('-');
    if (month && day) return `${Number(month)}월 ${Number(day)}일 달성`;
  }
  return item.note;
}

function groupByYear(items: BucketItem[]) {
  const groups: { year: string; items: BucketItem[] }[] = [];
  for (const item of items) {
    const year = item.completedAt?.slice(0, 4) ?? '날짜 없음';
    const last = groups[groups.length - 1];
    if (last && last.year === year) last.items.push(item);
    else groups.push({ year, items: [item] });
  }
  return groups;
}

export function BucketList({
  items,
  loading = false,
  error = null,
  onToggle,
  onPress,
  onDelete,
  onReorder,
  onDragActive,
}: Props) {
  const [filter, setFilter] = useState<Filter>('open');
  const openItems = items.filter((item) => !item.done);
  const doneItems = items
    .filter((item) => item.done)
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
  const progress = items.length === 0 ? 0 : doneItems.length / items.length;

  if (loading && items.length === 0) {
    return <EmptyList title="버킷리스트를 불러오는 중이에요" subtitle="잠시만 기다려 주세요" />;
  }

  if (error && items.length === 0) {
    return <EmptyList title="버킷리스트를 불러오지 못했어요" subtitle="잠시 후 다시 열어 주세요" />;
  }

  if (items.length === 0) {
    return (
      <EmptyList
        title="우리의 다음을 꿈꿔 볼까요?"
        subtitle="함께 해 보고 싶은 일을 적어 두면 하나씩 이룰 수 있어요"
      />
    );
  }

  const visible = filter === 'open' ? openItems : doneItems;

  return (
    <View style={styles.container}>
      <View style={styles.progressCard}>
        <View style={styles.progressHeader}>
          <Text style={styles.progressLabel}>함께 달성한 버킷리스트</Text>
          <Text style={styles.count}>
            <Text style={styles.countDone}>{doneItems.length}</Text>
            <Text style={styles.countTotal}>{` / ${items.length}`}</Text>
          </Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        </View>
      </View>

      <BucketFilters
        value={filter}
        openCount={openItems.length}
        doneCount={doneItems.length}
        onChange={setFilter}
      />

      {visible.length === 0 ? (
        <Text style={styles.emptyFilter}>
          {filter === 'open' ? '진행 중인 버킷이 없어요' : '달성한 버킷이 아직 없어요'}
        </Text>
      ) : filter === 'open' ? (
        <SortableCard
          items={visible}
          onToggle={onToggle}
          onPress={onPress}
          onDelete={onDelete}
          onDragActive={onDragActive}
          onReorder={(from, to) => onReorder(visible.map((item) => item.id), from, to)}
        />
      ) : (
        <View style={styles.groups}>
          {groupByYear(visible).map((group) => (
            <View key={group.year} style={styles.group}>
              <Text style={styles.year}>{group.year}</Text>
              <SortableCard
                sortable={false}
                items={group.items}
                onToggle={onToggle}
                onPress={onPress}
                onDelete={onDelete}
                onDragActive={onDragActive}
                onReorder={(from, to) => onReorder(group.items.map((item) => item.id), from, to)}
              />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function BucketFilters({
  value,
  openCount,
  doneCount,
  onChange,
}: {
  value: Filter;
  openCount: number;
  doneCount: number;
  onChange: (value: Filter) => void;
}) {
  const options = [
    { value: 'open' as const, label: `진행 중 ${openCount}` },
    { value: 'done' as const, label: `달성 ${doneCount}` },
  ];

  return (
    <View style={styles.filters} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.filter, selected && styles.filterOn]}>
            <Text style={[styles.filterLabel, selected && styles.filterLabelOn]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function SortableCard({
  items,
  sortable = true,
  onToggle,
  onPress,
  onDelete,
  onReorder,
  onDragActive,
}: {
  items: BucketItem[];
  sortable?: boolean;
  onToggle: (id: string) => void;
  onPress: (item: BucketItem) => void;
  onDelete: (id: string) => void;
  onReorder: (from: number, to: number) => void;
  onDragActive: (active: boolean) => void;
}) {
  const dragFrom = useSharedValue(-1);
  const dragY = useSharedValue(0);
  const heights = useSharedValue<number[]>([]);
  const reorderRef = useRef(onReorder);
  const dragActiveRef = useRef(onDragActive);

  useEffect(() => {
    reorderRef.current = onReorder;
    dragActiveRef.current = onDragActive;
  }, [onDragActive, onReorder]);

  const reorder = useCallback((from: number, to: number) => {
    reorderRef.current(from, to);
  }, []);
  const setDragActive = useCallback((active: boolean) => {
    dragActiveRef.current(active);
  }, []);

  useEffect(() => () => setDragActive(false), [setDragActive]);

  return (
    <View style={styles.cardShadow}>
      <View style={styles.cardClip}>
        {items.map((item, index) => (
          <BucketRow
            key={item.id}
            item={item}
            index={index}
            count={items.length}
            dragFrom={dragFrom}
            dragY={dragY}
            heights={heights}
            reorder={reorder}
            setDragActive={setDragActive}
            sortable={sortable}
            onToggle={onToggle}
            onPress={onPress}
            onDelete={onDelete}
          />
        ))}
      </View>
    </View>
  );
}

function BucketRow({
  item,
  index,
  count,
  dragFrom,
  dragY,
  heights,
  reorder,
  setDragActive,
  sortable,
  onToggle,
  onPress,
  onDelete,
}: {
  item: BucketItem;
  index: number;
  count: number;
  dragFrom: { value: number };
  dragY: { value: number };
  heights: { value: number[] };
  reorder: (from: number, to: number) => void;
  setDragActive: (active: boolean) => void;
  sortable: boolean;
  onToggle: (id: string) => void;
  onPress: (item: BucketItem) => void;
  onDelete: (id: string) => void;
}) {
  const detail = item.done ? achievedLabel(item) : item.note;

  // Shared values are created by the parent card and written from these gesture worklets.
  /* eslint-disable react-hooks/immutability */
  const gesture = usePanGesture({
    enabled: sortable && count > 1,
    activeOffsetY: [-6, 6],
    failOffsetX: [-24, 24],
    onActivate: () => {
      'worklet';
      dragFrom.value = index;
      scheduleOnRN(setDragActive, true);
    },
    onUpdate: (event) => {
      'worklet';
      dragY.value = clampTranslation(dragFrom.value, event.translationY, heights.value, count);
    },
    onDeactivate: (event) => {
      'worklet';
      if (event.canceled) return;
      const from = dragFrom.value;
      if (from < 0) return;
      const to = settleIndex(from, dragY.value, heights.value, count);
      const destination = restOffset(from, to, heights.value);
      dragY.value = withTiming(destination, { duration: 150 }, (finished) => {
        dragFrom.value = -1;
        dragY.value = 0;
        if (finished && to !== from) scheduleOnRN(reorder, from, to);
        scheduleOnRN(setDragActive, false);
      });
    },
    onFinalize: (event) => {
      'worklet';
      if (!event.canceled) return;
      dragFrom.value = -1;
      dragY.value = 0;
      scheduleOnRN(setDragActive, false);
    },
  });
  /* eslint-enable react-hooks/immutability */

  const animatedStyle = useAnimatedStyle(() => {
    const from = dragFrom.value;
    const y = dragY.value;
    const measured = heights.value;
    if (from < 0) return { zIndex: 0, elevation: 0, transform: [{ translateY: 0 }] };
    if (from === index) {
      return { zIndex: 2, elevation: 3, transform: [{ translateY: y }] };
    }
    const target = settleIndex(from, y, measured, count);
    let shift = 0;
    if (target > from && index > from && index <= target) shift = -rowHeight(measured, from);
    if (target < from && index < from && index >= target) shift = rowHeight(measured, from);
    return { zIndex: 0, elevation: 0, transform: [{ translateY: shift }] };
  });

  const onLayout = (event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    const next = heights.value.slice();
    if (next[index] === height) return;
    next[index] = height;
    // eslint-disable-next-line react-hooks/immutability -- measured row height stored for drag math
    heights.value = next;
  };

  return (
    <Animated.View style={[index > 0 && styles.divider, animatedStyle]} onLayout={onLayout}>
      <Swipeable
        overshootRight={false}
        friction={1}
        rightThreshold={72}
        requireToFail={sortable ? gesture : undefined}
        renderRightActions={() => <DeleteAction />}
        onSwipeableOpen={(direction) => {
          if (direction === SwipeDirection.LEFT) onDelete(item.id);
        }}>
        <View style={[styles.row, !sortable && styles.rowStill]}>
          <Pressable
            onPress={() => onToggle(item.id)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.done }}
            accessibilityLabel={item.done ? `${item.title} 완료 해제` : `${item.title} 완료`}
            hitSlop={8}
            style={styles.check}>
            <Checkbox checked={item.done} round checkedColor={palette.ink} borderColor="#D0D0CB" />
          </Pressable>
          <Pressable
            onPress={() => onPress(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${item.tag}${detail ? `, ${detail}` : ''}`}
            accessibilityHint="누르면 수정하고, 왼쪽으로 밀면 삭제합니다"
            accessibilityActions={[{ name: 'delete', label: '삭제' }]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'delete') onDelete(item.id);
            }}
            style={({ pressed }) => [styles.details, pressed && styles.pressed]}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{item.title}</Text>
              <View style={styles.tag}>
                <Text style={styles.tagLabel}>{item.tag}</Text>
              </View>
            </View>
            {detail.length > 0 && <Text style={styles.note}>{detail}</Text>}
          </Pressable>
          {sortable && (
          <GestureDetector gesture={gesture}>
            <View
              collapsable={false}
              accessibilityRole="adjustable"
              accessibilityLabel={`${item.title} 순서 변경`}
              accessibilityHint="위아래로 끌어 순서를 바꿉니다"
              accessibilityActions={[
                { name: 'increment', label: '위로 이동' },
                { name: 'decrement', label: '아래로 이동' },
              ]}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === 'increment' && index > 0) reorder(index, index - 1);
                if (event.nativeEvent.actionName === 'decrement' && index < count - 1) {
                  reorder(index, index + 1);
                }
              }}
              style={styles.handle}>
              <GripIcon />
            </View>
          </GestureDetector>
          )}
        </View>
      </Swipeable>
    </Animated.View>
  );
}

function DeleteAction() {
  return (
    <View style={styles.delete}>
      <Text style={styles.deleteLabel}>삭제</Text>
    </View>
  );
}

function GripIcon() {
  return (
    <View style={styles.grip} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2].map((row) => (
        <View key={row} style={styles.gripRow}>
          <View style={styles.gripDot} />
          <View style={styles.gripDot} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  progressCard: {
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 18,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  progressLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  count: {
    fontVariant: ['tabular-nums'],
  },
  countDone: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 26,
    letterSpacing: -0.4,
    color: palette.accent,
  },
  countTotal: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
    color: palette.muted,
  },
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: palette.track,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: palette.accent,
  },
  filters: {
    flexDirection: 'row',
    gap: 8,
  },
  filter: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: '#F1F0EC',
  },
  filterOn: {
    backgroundColor: '#F6D4C8',
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  filterLabelOn: {
    color: palette.ink,
  },
  emptyFilter: {
    paddingVertical: 28,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  groups: {
    gap: 16,
  },
  group: {
    gap: 8,
  },
  year: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  cardShadow: {
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  cardClip: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: palette.surface,
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: palette.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingLeft: 16,
    paddingRight: 4,
    backgroundColor: palette.surface,
  },
  rowStill: {
    paddingRight: 16,
  },
  check: {
    alignSelf: 'flex-start',
    marginTop: 1,
  },
  details: {
    flex: 1,
    gap: 4,
  },
  pressed: {
    opacity: 0.6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  tag: {
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: palette.track,
  },
  tagLabel: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 14,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  note: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  handle: {
    width: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grip: {
    gap: 3,
  },
  gripRow: {
    flexDirection: 'row',
    gap: 3,
  },
  gripDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#C5C5BE',
  },
  delete: {
    width: 76,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DESTRUCTIVE,
  },
  deleteLabel: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    color: '#FFFFFF',
  },
});
