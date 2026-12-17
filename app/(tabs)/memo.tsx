import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BucketList } from '@/components/memo/BucketList';
import {
  ACHIEVEMENT_TOAST_BOTTOM,
  ACHIEVEMENT_TOAST_HEIGHT,
  AchievementToast,
} from '@/components/memo/AchievementToast';
import { MemoContextMenu } from '@/components/memo/MemoContextMenu';
import { MemoGrid, type CardAnchor } from '@/components/memo/MemoGrid';
import { AddBucketSheet, EditBucketSheet, type NewBucketItem } from '@/components/memo/MemoSheets';
import { AddTodoSheet, EditTodoSheet, type NewTodo } from '@/components/memo/TodoSheets';
import { MemoTabs } from '@/components/memo/MemoTabs';
import { useMemos } from '@/components/memo/MemosProvider';
import { SharedTodos } from '@/components/memo/SharedTodos';
import { FAB_SIZE, FloatingAddButton } from '@/components/ui/FloatingAddButton';
import { useOverlayHost } from '@/components/ui/OverlayHost';
import {
  initialBucketItems,
  initialSharedTodos,
  type BucketItem,
  type Memo,
  type SharedTodo,
} from '@/constants/memo-data';
import { palette, spacing } from '@/constants/theme';

const DESTRUCTIVE = '#E15B4A';

const TABS = [
  { value: 'bucket', label: '버킷리스트' },
  { value: 'memo', label: '메모' },
  { value: 'todo', label: '할 일' },
] as const;

type TabValue = (typeof TABS)[number]['value'];

const ADD_LABELS: Record<TabValue, string> = {
  bucket: '버킷리스트 추가',
  memo: '메모 추가',
  todo: '할 일 추가',
};

function todayStamp() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function placeBucket(items: BucketItem[], id: string, done: boolean) {
  const current = items.find((item) => item.id === id);
  if (!current) return items;
  const next = done
    ? { ...current, done: true, completedAt: todayStamp() }
    : { ...current, done: false, completedAt: undefined };
  const rest = items.filter((item) => item.id !== id);
  const index = rest.findIndex((item) => item.done === done);
  if (index < 0) return done ? [...rest, next] : [next, ...rest];
  return [...rest.slice(0, index), next, ...rest.slice(index)];
}

function reorderBucketItems(items: BucketItem[], ids: string[], from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return items;
  const nextIds = [...ids];
  const moved = nextIds.splice(from, 1)[0];
  if (!moved) return items;
  nextIds.splice(to, 0, moved);
  const byId = new Map(items.map((item) => [item.id, item]));
  const idSet = new Set(ids);
  let cursor = 0;
  return items.map((item) => {
    if (!idSet.has(item.id)) return item;
    const id = nextIds[cursor];
    cursor += 1;
    return byId.get(id) ?? item;
  });
}

export default function MemoScreen() {
  const { memos, updateMemo, removeMemo, removeMemos } = useMemos();
  const { measureHost, setOverlay } = useOverlayHost();
  const [tab, setTab] = useState<TabValue>('bucket');
  const [openSheet, setOpenSheet] = useState<Exclude<TabValue, 'memo'> | null>(null);
  const [bucketItems, setBucketItems] = useState<BucketItem[]>(initialBucketItems);
  const [editingBucket, setEditingBucket] = useState<BucketItem | null>(null);
  const [bucketDragging, setBucketDragging] = useState(false);
  const [achievedToast, setAchievedToast] = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [todos, setTodos] = useState<SharedTodo[]>(initialSharedTodos);
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const editingTodo = todos.find((item) => item.id === editingTodoId) ?? null;
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const closeSheet = () => setOpenSheet(null);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const showAchievedToast = () => {
    setAchievedToast((current) => current + 1);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setAchievedToast(0), 3200);
  };

  const openStory = () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setAchievedToast(0);
    router.push('/story/new');
  };

  const addBucketItem = (item: NewBucketItem) => {
    setBucketItems((prev) => [{ id: `b${Date.now()}`, ...item, done: false }, ...prev]);
    closeSheet();
  };

  const addTodo = (todo: NewTodo, keepOpen = false) => {
    setTodos((prev) => [...prev, { id: `t${Date.now()}`, ...todo, done: false }]);
    if (!keepOpen) closeSheet();
  };

  const toggleTodo = (id: string) => {
    setTodos((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return item.done
          ? { ...item, done: false, completedAt: undefined }
          : { ...item, done: true, completedAt: todayStamp() };
      }),
    );
  };

  const openAdd = () => {
    if (tab === 'memo') {
      router.push({ pathname: '/memo/[id]', params: { id: 'new' } });
      return;
    }
    setOpenSheet(tab);
  };

  const closeMenu = () => setOverlay(null);

  const openMenu = (memo: Memo, anchor: CardAnchor) => {
    measureHost((frame) => {
      if (frame.width === 0 || frame.height === 0) return;
      setOverlay(
        <MemoContextMenu
          memo={memo}
          anchor={{
            x: anchor.x - frame.x,
            y: anchor.y - frame.y,
            width: anchor.width,
            height: anchor.height,
          }}
          frame={{ width: frame.width, height: frame.height }}
          onClose={closeMenu}
          onPin={(item) => {
            updateMemo(item.id, { favorite: !item.favorite });
            closeMenu();
          }}
          onSelect={(item) => {
            setSelecting(true);
            setSelectedIds([item.id]);
            closeMenu();
          }}
          onDelete={(item) => {
            removeMemo(item.id);
            closeMenu();
          }}
        />,
      );
    });
  };

  const leaveSelection = () => {
    setSelecting(false);
    setSelectedIds([]);
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const changeTab = (value: TabValue) => {
    setTab(value);
    leaveSelection();
    setBucketDragging(false);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView
        scrollEnabled={!bucketDragging}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        {selecting && tab === 'memo' ? (
          <SelectionBar
            count={selectedIds.length}
            onCancel={leaveSelection}
            onDelete={() => {
              removeMemos(selectedIds);
              leaveSelection();
            }}
          />
        ) : (
          <MemoTabs options={TABS} value={tab} onChange={changeTab} />
        )}
        {tab === 'bucket' && (
          <BucketList
            items={bucketItems}
            onToggle={(id) => {
              const item = bucketItems.find((entry) => entry.id === id);
              if (!item) return;
              if (!item.done) showAchievedToast();
              setBucketItems((prev) => placeBucket(prev, id, !item.done));
            }}
            onPress={setEditingBucket}
            onDelete={(id) => {
              setBucketItems((prev) => prev.filter((item) => item.id !== id));
              setEditingBucket((current) => (current?.id === id ? null : current));
            }}
            onReorder={(ids, from, to) => setBucketItems((prev) => reorderBucketItems(prev, ids, from, to))}
            onDragActive={setBucketDragging}
          />
        )}
        {tab === 'memo' && (
          <MemoGrid
            memos={memos}
            selecting={selecting}
            selectedIds={new Set(selectedIds)}
            onPress={(id) => {
              if (selecting) {
                toggleSelected(id);
                return;
              }
              router.push({ pathname: '/memo/[id]', params: { id } });
            }}
            onLongPress={selecting ? undefined : openMenu}
          />
        )}
        {tab === 'todo' && (
          <SharedTodos
            items={todos}
            onToggle={toggleTodo}
            onPress={(item) => setEditingTodoId(item.id)}
            onDelete={(id) => {
              setTodos((prev) => prev.filter((item) => item.id !== id));
              setEditingTodoId((current) => (current === id ? null : current));
            }}
            onClearDone={(ids) => {
              const remove = new Set(ids);
              setTodos((prev) => prev.filter((item) => !remove.has(item.id)));
              setEditingTodoId((current) => (current && remove.has(current) ? null : current));
            }}
          />
        )}
      </ScrollView>

      {!selecting && (
        <FloatingAddButton
          onPress={openAdd}
          accessibilityLabel={ADD_LABELS[tab]}
          bottom={
            achievedToast > 0 && tab === 'bucket'
              ? ACHIEVEMENT_TOAST_BOTTOM + ACHIEVEMENT_TOAST_HEIGHT + 14
              : 20
          }
        />
      )}
      {achievedToast > 0 && tab === 'bucket' && <AchievementToast key={achievedToast} onStory={openStory} />}

      <AddBucketSheet visible={openSheet === 'bucket'} onClose={closeSheet} onSave={addBucketItem} />
      <EditBucketSheet
        visible={editingBucket != null}
        item={editingBucket}
        onClose={() => setEditingBucket(null)}
        onSave={(id, value) => {
          setBucketItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...value } : item)));
          setEditingBucket(null);
        }}
        onRevert={(id) => {
          setBucketItems((prev) => placeBucket(prev, id, false));
          setEditingBucket(null);
        }}
        onDelete={(id) => {
          setBucketItems((prev) => prev.filter((item) => item.id !== id));
          setEditingBucket(null);
        }}
      />
      <AddTodoSheet
        visible={openSheet === 'todo'}
        onClose={closeSheet}
        onSave={(todo) => addTodo(todo)}
        onSaveAndContinue={(todo) => addTodo(todo, true)}
      />
      <EditTodoSheet
        visible={editingTodo != null}
        item={editingTodo}
        onClose={() => setEditingTodoId(null)}
        onSave={(id, value) => {
          setTodos((prev) => prev.map((item) => (item.id === id ? { ...item, ...value } : item)));
          setEditingTodoId(null);
        }}
        onDelete={(id) => {
          setTodos((prev) => prev.filter((item) => item.id !== id));
          setEditingTodoId(null);
        }}
      />
    </SafeAreaView>
  );
}

function SelectionBar({
  count,
  onCancel,
  onDelete,
}: {
  count: number;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const canDelete = count > 0;

  return (
    <View style={styles.selectionBar}>
      <Text pointerEvents="none" style={styles.selectionTitle}>
        {count}개 선택됨
      </Text>
      <Pressable
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel="선택 취소"
        hitSlop={8}
        style={[styles.selectionSide, styles.selectionStart]}>
        <Text style={styles.cancelLabel}>취소</Text>
      </Pressable>
      <Pressable
        onPress={onDelete}
        disabled={!canDelete}
        accessibilityRole="button"
        accessibilityLabel="선택한 메모 삭제"
        accessibilityState={{ disabled: !canDelete }}
        hitSlop={8}
        style={[styles.selectionSide, styles.selectionEnd]}>
        <Text style={[styles.deleteLabel, !canDelete && styles.deleteLabelDisabled]}>삭제</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  selectionBar: {
    height: 36,
    justifyContent: 'center',
  },
  selectionTitle: {
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  selectionSide: {
    position: 'absolute',
    zIndex: 1,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  selectionStart: {
    left: 0,
  },
  selectionEnd: {
    right: 0,
  },
  cancelLabel: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  deleteLabel: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: DESTRUCTIVE,
  },
  deleteLabelDisabled: {
    color: palette.muted,
  },
  safe: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  content: {
    paddingTop: 8,
    paddingHorizontal: spacing.screen,
    paddingBottom: FAB_SIZE + spacing.screen * 2,
    gap: spacing.section,
  },
});
