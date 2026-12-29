import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BucketList } from '@/components/memo/BucketList';
import {
  ACHIEVEMENT_TOAST_BOTTOM,
  ACHIEVEMENT_TOAST_HEIGHT,
  AchievementToast,
} from '@/components/memo/AchievementToast';
import { useBuckets } from '@/components/memo/BucketsProvider';
import { MemoContextMenu } from '@/components/memo/MemoContextMenu';
import { MemoGrid, type CardAnchor } from '@/components/memo/MemoGrid';
import { AddBucketSheet, EditBucketSheet, type NewBucketItem } from '@/components/memo/MemoSheets';
import { AddTodoSheet, EditTodoSheet, type NewTodo } from '@/components/memo/TodoSheets';
import { MemoTabs } from '@/components/memo/MemoTabs';
import { useMemos } from '@/components/memo/MemosProvider';
import { SharedTodos } from '@/components/memo/SharedTodos';
import { useTodos } from '@/components/memo/TodosProvider';
import { useAuth } from '@/components/auth/AuthProvider';
import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';
import { queryKeys } from '@/lib/query-keys';
import { FAB_SIZE, FloatingAddButton } from '@/components/ui/FloatingAddButton';
import { useOverlayHost } from '@/components/ui/OverlayHost';
import { type BucketItem, type Memo } from '@/constants/memo-data';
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

function bucketError() {
  Alert.alert('저장하지 못했어요', '잠시 후 다시 시도해 주세요');
}

function memoError() {
  Alert.alert('저장하지 못했어요', '잠시 후 다시 시도해 주세요');
}

function todoError() {
  Alert.alert('저장하지 못했어요', '잠시 후 다시 시도해 주세요');
}

export default function MemoScreen() {
  const {
    memos,
    loading: memoLoading,
    error: memoLoadError,
    updateMemo,
    removeMemo,
    removeMemos,
  } = useMemos();
  const {
    items: bucketItems,
    loading: bucketLoading,
    error: bucketLoadError,
    addItem,
    updateItem,
    toggleItem,
    revertItem,
    removeItem,
    reorderOpen,
  } = useBuckets();
  const {
    todos,
    members: todoMembers,
    paired: todoPaired,
    userId: todoUserId,
    loading: todoLoading,
    error: todoLoadError,
    addTodo: persistTodo,
    updateTodo,
    toggleTodo,
    removeTodo,
    removeTodos,
  } = useTodos();
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  useRefreshOnFocus([queryKeys.memos(userId), queryKeys.buckets(userId), queryKeys.todos(userId)]);
  const { measureHost, setOverlay } = useOverlayHost();
  const [tab, setTab] = useState<TabValue>('bucket');
  const [openSheet, setOpenSheet] = useState<Exclude<TabValue, 'memo'> | null>(null);
  const [editingBucket, setEditingBucket] = useState<BucketItem | null>(null);
  const [bucketDragging, setBucketDragging] = useState(false);
  const [achievedToast, setAchievedToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  const showAchievedToast = (id: string) => {
    setAchievedToast(id);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setAchievedToast(null), 3200);
  };

  const openStory = () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setAchievedToast(null);
    if (achievedToast) router.push({ pathname: '/story/new', params: { bucketId: achievedToast } });
  };

  const addBucketItem = (item: NewBucketItem) => {
    closeSheet();
    void addItem(item).catch(bucketError);
  };

  const addTodo = (todo: NewTodo, keepOpen = false) => {
    if (!keepOpen) closeSheet();
    void persistTodo(todo).catch(todoError);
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
            closeMenu();
            void updateMemo(item.id, { favorite: !item.favorite }).catch(memoError);
          }}
          onSelect={(item) => {
            setSelecting(true);
            setSelectedIds([item.id]);
            closeMenu();
          }}
          onDelete={(item) => {
            closeMenu();
            void removeMemo(item.id).catch(memoError);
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
              const ids = selectedIds;
              leaveSelection();
              void removeMemos(ids).catch(memoError);
            }}
          />
        ) : (
          <MemoTabs options={TABS} value={tab} onChange={changeTab} />
        )}
        {tab === 'bucket' && (
          <BucketList
            items={bucketItems}
            loading={bucketLoading}
            error={bucketLoadError}
            onToggle={(id) => {
              const item = bucketItems.find((entry) => entry.id === id);
              if (!item) return;
              if (!item.done && !item.storyId) showAchievedToast(id);
              void toggleItem(id).catch(() => {
                if (!item.done) setAchievedToast(null);
                bucketError();
              });
            }}
            onPress={setEditingBucket}
            onDelete={(id) => {
              setEditingBucket((current) => (current?.id === id ? null : current));
              void removeItem(id).catch(bucketError);
            }}
            onReorder={(ids, from, to) => {
              void reorderOpen(ids, from, to).catch(bucketError);
            }}
            onDragActive={setBucketDragging}
          />
        )}
        {tab === 'memo' && (
          <MemoGrid
            memos={memos}
            loading={memoLoading}
            error={memoLoadError}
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
            members={todoMembers}
            paired={todoPaired}
            loading={todoLoading}
            error={todoLoadError}
            onToggle={(id) => {
              void toggleTodo(id).catch(todoError);
            }}
            onPress={(item) => setEditingTodoId(item.id)}
            onDelete={(id) => {
              setEditingTodoId((current) => (current === id ? null : current));
              void removeTodo(id).catch(todoError);
            }}
            onClearDone={(ids) => {
              setEditingTodoId((current) => (current && ids.includes(current) ? null : current));
              void removeTodos(ids).catch(todoError);
            }}
          />
        )}
      </ScrollView>

      {!selecting && (
        <FloatingAddButton
          onPress={openAdd}
          accessibilityLabel={ADD_LABELS[tab]}
          bottom={
            achievedToast && tab === 'bucket'
              ? ACHIEVEMENT_TOAST_BOTTOM + ACHIEVEMENT_TOAST_HEIGHT + 14
              : 20
          }
        />
      )}
      {achievedToast && tab === 'bucket' && <AchievementToast key={achievedToast} onStory={openStory} />}

      <AddBucketSheet visible={openSheet === 'bucket'} onClose={closeSheet} onSave={addBucketItem} />
      <EditBucketSheet
        visible={editingBucket != null}
        item={editingBucket}
        onClose={() => setEditingBucket(null)}
        onSave={(id, value) => {
          setEditingBucket(null);
          void updateItem(id, value).catch(bucketError);
        }}
        onRevert={(id) => {
          setEditingBucket(null);
          void revertItem(id).catch(bucketError);
        }}
        onDelete={(id) => {
          setEditingBucket(null);
          void removeItem(id).catch(bucketError);
        }}
      />
      <AddTodoSheet
        visible={openSheet === 'todo'}
        members={todoMembers}
        paired={todoPaired}
        userId={todoUserId}
        onClose={closeSheet}
        onSave={(todo) => addTodo(todo)}
        onSaveAndContinue={(todo) => addTodo(todo, true)}
      />
      <EditTodoSheet
        visible={editingTodo != null}
        item={editingTodo}
        members={todoMembers}
        paired={todoPaired}
        userId={todoUserId}
        onClose={() => setEditingTodoId(null)}
        onSave={(id, value) => {
          setEditingTodoId(null);
          void updateTodo(id, value).catch(todoError);
        }}
        onDelete={(id) => {
          setEditingTodoId(null);
          void removeTodo(id).catch(todoError);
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
