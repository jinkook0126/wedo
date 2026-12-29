import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Swipeable, { SwipeDirection } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { EmptyList } from '@/components/memo/EmptyList';
import { AppIcon } from '@/components/ui/AppIcon';
import { Checkbox } from '@/components/ui/Checkbox';
import type { SharedTodo } from '@/constants/memo-data';
import { palette, radius, shadow, toneColors } from '@/constants/theme';
import type { TodoMember } from '@/lib/todo';
import { assigneeTone, compareByDueDate, dueListLabel, themeTone } from '@/lib/todo-due';

const DESTRUCTIVE = '#E15B4A';

type Props = {
  items: SharedTodo[];
  members: TodoMember[];
  paired: boolean;
  loading?: boolean;
  error?: string | null;
  onToggle: (id: string) => void;
  onPress: (item: SharedTodo) => void;
  onDelete: (id: string) => void;
  onClearDone: (ids: string[]) => void;
};

export function SharedTodos({
  items,
  members,
  paired,
  loading = false,
  error = null,
  onToggle,
  onPress,
  onDelete,
  onClearDone,
}: Props) {
  const filters = paired
    ? [
        { id: 'shared', label: '함께', tone: toneColors.accent },
        ...members.map(({ userId, nickname, theme }) => ({ id: userId, label: nickname, tone: themeTone(theme) })),
      ]
    : [];
  const [filter, setFilter] = useState<string | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  const activeFilter = filters.find(({ id }) => id === filter)?.id;
  const visible = activeFilter
    ? items.filter((item) => activeFilter === 'shared' ? item.shared : item.assigneeId === activeFilter)
    : items;
  const openItems = visible.filter((item) => !item.done).sort(compareByDueDate);
  const doneItems = visible
    .filter((item) => item.done)
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

  if (loading && items.length === 0) {
    return <EmptyList title="할 일을 불러오는 중이에요" subtitle="잠시만 기다려 주세요" />;
  }

  if (error && items.length === 0) {
    return <EmptyList title="할 일을 불러오지 못했어요" subtitle="잠시 후 다시 열어 주세요" />;
  }

  if (items.length === 0) {
    return <EmptyList title="챙길 일이 아직 없어요" subtitle="할 일이 생기면 여기에 모아 둘게요" />;
  }

  return (
    <View style={styles.container}>
      {filters.length > 1 ? (
        <View style={styles.filters}>
          {filters.map(({ id, label, tone }) => {
            const selected = id === activeFilter;
            return (
              <Pressable
                key={id}
                onPress={() => setFilter(selected ? null : id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`${label} 할 일`}
                style={[styles.chip, selected && { backgroundColor: tone.bg, borderColor: tone.fg }]}>
                <Text style={[styles.chipLabel, selected && { color: tone.fg }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {visible.length === 0 ? (
        <Text style={styles.emptyFilter}>해당하는 할 일이 없어요</Text>
      ) : (
        <View style={styles.card}>
          {openItems.map((item, index) => (
            <TodoRow
              key={item.id}
              item={item}
              divider={index > 0}
              onToggle={onToggle}
              onPress={onPress}
              onDelete={onDelete}
            />
          ))}

          {doneItems.length > 0 && (
            <>
              <Pressable
                onPress={() => setDoneOpen((open) => !open)}
                accessibilityRole="button"
                accessibilityState={{ expanded: doneOpen }}
                accessibilityLabel={`완료 ${doneItems.length}개, ${doneOpen ? '펼쳐짐' : '접힘'}`}
                style={({ pressed }) => [
                  styles.doneToggle,
                  openItems.length > 0 && styles.divider,
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.doneLabel}>완료 {doneItems.length}개</Text>
                <AppIcon name={doneOpen ? 'chevronUp' : 'chevronRight'} color={palette.muted} size={16} />
              </Pressable>
              {doneOpen &&
                doneItems.map((item) => (
                  <TodoRow key={item.id} item={item} divider onToggle={onToggle} onPress={onPress} onDelete={onDelete} />
                ))}
              {doneOpen && (
                <Pressable
                  onPress={() => onClearDone(doneItems.map((item) => item.id))}
                  accessibilityRole="button"
                  accessibilityLabel="완료 항목 모두 지우기"
                  style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
                  <Text style={styles.clearLabel}>완료 항목 모두 지우기</Text>
                </Pressable>
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}

function TodoRow({
  item,
  divider,
  onToggle,
  onPress,
  onDelete,
}: {
  item: SharedTodo;
  divider: boolean;
  onToggle: (id: string) => void;
  onPress: (item: SharedTodo) => void;
  onDelete: (id: string) => void;
}) {
  const tone = assigneeTone(item.assignee, item.tone);
  const due = item.done ? null : dueListLabel(item.dueDate);

  return (
    <View style={[styles.swipeHost, divider && styles.divider]}>
      <Swipeable
        overshootRight={false}
        friction={1}
        rightThreshold={72}
        renderRightActions={() => (
          <View style={styles.delete}>
            <Text style={styles.deleteText}>삭제</Text>
          </View>
        )}
        onSwipeableOpen={(direction) => {
          if (direction === SwipeDirection.LEFT) onDelete(item.id);
        }}>
        <View style={styles.row}>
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
            accessibilityLabel={`${item.title}${due ? `, ${due}` : ''}, ${item.assignee}`}
            accessibilityHint="누르면 수정하고, 왼쪽으로 밀면 삭제합니다"
            accessibilityActions={[{ name: 'delete', label: '삭제' }]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'delete') onDelete(item.id);
            }}
            style={({ pressed }) => [styles.details, pressed && styles.pressed]}>
            <View style={styles.text}>
              {item.done ? <StruckTitle title={item.title} /> : <Text style={styles.title}>{item.title}</Text>}
              {due ? <Text style={styles.due}>{due}</Text> : null}
            </View>
            <View style={[styles.pill, { backgroundColor: tone.bg }]}>
              <Text style={[styles.pillLabel, { color: tone.fg }]}>{item.assignee}</Text>
            </View>
          </Pressable>
        </View>
      </Swipeable>
    </View>
  );
}

function StruckTitle({ title }: { title: string }) {
  return (
    <View style={styles.titleStrikeHost}>
      <Text style={styles.doneTitle}>{title}</Text>
      <View pointerEvents="none" collapsable={false} style={styles.strike} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: radius.pill,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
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
  card: {
    paddingVertical: 4,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
    overflow: 'hidden',
  },
  swipeHost: {
    marginHorizontal: -16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 16,
    backgroundColor: palette.surface,
  },
  delete: {
    width: 76,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DESTRUCTIVE,
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: '#FFFFFF',
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: palette.line,
  },
  check: {
    paddingVertical: 14,
    paddingRight: 8,
  },
  details: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
  },
  pressed: {
    opacity: 0.6,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 21,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  due: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  titleStrikeHost: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  doneTitle: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 21,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  strike: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 1,
    marginTop: -0.5,
    backgroundColor: palette.muted,
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  pillLabel: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 14,
    letterSpacing: -0.1,
  },
  doneToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  doneLabel: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  clear: {
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 14,
  },
  clearLabel: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
});
