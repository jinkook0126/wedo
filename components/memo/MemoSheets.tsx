import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';

import {
  ChoiceChips,
  FormSheet,
  SheetField,
  SheetInput,
  SheetLayout,
} from '@/components/ui/FormSheet';
import { AppIcon } from '@/components/ui/AppIcon';
import { useOverlayHost } from '@/components/ui/OverlayHost';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { BUCKET_TAGS, MEMBERS, type BucketItem } from '@/constants/memo-data';
import { findStoryPost } from '@/constants/story-data';
import { palette, radius } from '@/constants/theme';
import { formatFullDate, fromDateKey, toDateKey } from '@/lib/date';

type SheetProps<T> = {
  visible: boolean;
  onClose: () => void;
  onSave: (value: T) => void;
};

type FormProps<T> = Omit<SheetProps<T>, 'visible'>;

const DESTRUCTIVE = '#E15B4A';

export type NewBucketItem = { title: string; tag: string; note: string; completedAt?: string };

export function AddBucketSheet({ visible, onClose, onSave }: SheetProps<NewBucketItem>) {
  return (
    <FormSheet visible={visible} onClose={onClose}>
      <BucketForm onClose={onClose} onSave={onSave} />
    </FormSheet>
  );
}

export function EditBucketSheet({
  visible,
  item,
  onClose,
  onSave,
  onRevert,
  onDelete,
}: {
  visible: boolean;
  item: BucketItem | null;
  onClose: () => void;
  onSave: (id: string, value: NewBucketItem) => void;
  onRevert: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <FormSheet visible={visible} onClose={onClose}>
      {item ? (
        <BucketForm
          initial={item}
          onClose={onClose}
          onSave={(value) => onSave(item.id, value)}
          onRevert={item.done ? () => onRevert(item.id) : undefined}
          onDelete={item.done ? () => onDelete(item.id) : undefined}
        />
      ) : null}
    </FormSheet>
  );
}

function BucketForm({
  initial,
  onClose,
  onSave,
  onRevert,
  onDelete,
}: {
  initial?: BucketItem;
  onClose: () => void;
  onSave: (value: NewBucketItem) => void;
  onRevert?: () => void;
  onDelete?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [tag, setTag] = useState<string>(initial?.tag ?? BUCKET_TAGS[0]);
  const [note, setNote] = useState(initial?.note ?? '');
  const [completedAt, setCompletedAt] = useState(initial?.completedAt ?? '');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const { setOverlay } = useOverlayHost();
  const canSave = title.trim().length > 0;
  const story = initial?.storyId ? findStoryPost(initial.storyId) : undefined;
  const completedDate = useMemo(
    () => (completedAt ? fromDateKey(completedAt) : new Date()),
    [completedAt],
  );
  useEffect(() => {
    if (!calendarOpen || Platform.OS !== 'android') return;

    setOverlay(
      <DateTimePicker
        style={styles.androidPickerHost}
        value={completedDate}
        mode="date"
        accentColor={palette.accent}
        positiveButton={{ label: '확인' }}
        negativeButton={{ label: '취소' }}
        onValueChange={(_, date) => {
          setCalendarOpen(false);
          setCompletedAt(toDateKey(date));
        }}
        onDismiss={() => setCalendarOpen(false)}
      />,
    );
    return () => setOverlay(null);
  }, [calendarOpen, completedDate, setOverlay]);

  const save = () =>
    onSave({
      title: title.trim(),
      tag,
      note: note.trim(),
      ...(initial?.done && completedAt ? { completedAt } : {}),
    });

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Text pointerEvents="none" style={styles.headerTitle}>
          버킷리스트
        </Text>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="취소"
          hitSlop={8}
          style={[styles.headerSide, styles.headerStart]}>
          <Text style={styles.cancel}>취소</Text>
        </Pressable>
        <Pressable
          onPress={save}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityLabel="저장"
          accessibilityState={{ disabled: !canSave }}
          hitSlop={8}
          style={[styles.headerSide, styles.headerEnd]}>
          <Text style={[styles.save, !canSave && styles.saveDisabled]}>저장</Text>
        </Pressable>
      </View>

      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="함께 이루고 싶은 일"
        placeholderTextColor={palette.muted}
        maxLength={40}
        returnKeyType="done"
        style={styles.titleInput}
      />

      <View style={styles.field}>
        <Text style={styles.fieldLabel}>카테고리</Text>
        <BucketChips value={tag} onChange={setTag} />
      </View>

      {initial?.done && completedAt ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>달성한 날</Text>
          <Pressable
            onPress={() => setCalendarOpen((open) => !open)}
            disabled={Platform.OS === 'web'}
            accessibilityRole="button"
            accessibilityLabel={`달성한 날, ${formatFullDate(completedDate)}`}
            accessibilityHint="누르면 달력에서 날짜를 바꿉니다"
            style={styles.valueBox}>
            <Text style={styles.valueText}>{formatFullDate(completedDate)}</Text>
            <AppIcon name="calendar" color={palette.muted} size={18} />
          </Pressable>
          {calendarOpen && Platform.OS === 'ios' ? (
            <DateTimePicker
              value={completedDate}
              mode="date"
              display="inline"
              locale="ko_KR"
              accentColor={palette.accent}
              onValueChange={(_, date) => setCompletedAt(toDateKey(date))}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.field}>
        <Text style={styles.fieldLabel}>메모</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="메모를 남겨 보세요"
          placeholderTextColor={palette.muted}
          maxLength={40}
          returnKeyType="done"
          style={styles.noteInput}
        />
      </View>

      {initial?.done && story ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>스토리</Text>
          <Pressable
            onPress={() => {
              onClose();
              router.navigate('/story');
            }}
            accessibilityRole="button"
            accessibilityLabel="연결된 스토리 보기"
            style={({ pressed }) => [styles.storyCard, pressed && styles.pressed]}>
            <Image source={{ uri: story.photos[0] }} style={styles.storyThumb} />
            <View style={styles.storyText}>
              <Text style={styles.storyTitle}>연결된 스토리</Text>
              <Text style={styles.storyMeta}>
                {story.when} · 사진 {story.photos.length}장
              </Text>
            </View>
            <View style={styles.storyLink}>
              <Text style={styles.storyLinkLabel}>스토리 보기</Text>
              <AppIcon name="chevronRight" color={palette.accent} size={13} />
            </View>
          </Pressable>
        </View>
      ) : null}

      {initial?.done && !story ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>스토리</Text>
          <Pressable
            onPress={() => {
              onClose();
              router.navigate('/story');
            }}
            accessibilityRole="button"
            accessibilityLabel="스토리에 남기기"
            accessibilityHint="사진과 코멘트로 이날을 기록해요"
            style={({ pressed }) => [styles.storyPrompt, pressed && styles.pressed]}>
            <View style={styles.storyPromptIcon}>
              <AppIcon name="photo" color={palette.ink} size={18} />
            </View>
            <View style={styles.storyText}>
              <Text style={styles.storyTitle}>스토리에 남기기</Text>
              <Text style={styles.storyMeta}>사진과 코멘트로 이날을 기록해요</Text>
            </View>
            <AppIcon name="chevronRight" color={palette.muted} size={16} />
          </Pressable>
        </View>
      ) : null}

      {initial?.done ? (
        <View style={styles.footer}>
          <Pressable onPress={onRevert} accessibilityRole="button" accessibilityLabel="진행 중으로 되돌리기" hitSlop={6}>
            <Text style={styles.revert}>진행 중으로 되돌리기</Text>
          </Pressable>
          <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel="삭제" hitSlop={6}>
            <Text style={styles.delete}>삭제</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function BucketChips({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup">
      {BUCKET_TAGS.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            style={[styles.chip, selected && styles.chipOn]}>
            <Text style={[styles.chipLabel, selected && styles.chipLabelOn]}>{option}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type NewTodo = { title: string; shared: boolean; assignee: string };

const TODO_KINDS = [
  { value: 'shared', label: '함께할 일' },
  { value: 'each', label: '서로할 일' },
] as const;

export function AddTodoSheet({ visible, onClose, onSave }: SheetProps<NewTodo>) {
  return (
    <FormSheet visible={visible} onClose={onClose}>
      <TodoForm onClose={onClose} onSave={onSave} />
    </FormSheet>
  );
}

function TodoForm({ onClose, onSave }: FormProps<NewTodo>) {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<(typeof TODO_KINDS)[number]['value']>('shared');
  const [assignee, setAssignee] = useState<string>(MEMBERS[0]);
  const shared = kind === 'shared';
  const canSave = title.trim().length > 0;

  return (
    <SheetLayout
      title="할 일 추가"
      onClose={onClose}
      canSave={canSave}
      onSave={() => onSave({ title: title.trim(), shared, assignee: shared ? '함께' : assignee })}>
      <SheetField label="할 일">
        <SheetInput
          value={title}
          onChangeText={setTitle}
          placeholder="예: 주말 장보기"
          maxLength={40}
          returnKeyType="done"
        />
      </SheetField>
      <SheetField label="구분">
        <SegmentedTabs options={TODO_KINDS} value={kind} onChange={setKind} />
      </SheetField>
      {!shared && (
        <SheetField label="담당자">
          <ChoiceChips options={MEMBERS} value={assignee} onChange={setAssignee} />
        </SheetField>
      )}
    </SheetLayout>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: 18,
  },
  header: {
    height: 40,
    justifyContent: 'center',
  },
  headerTitle: {
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  headerSide: {
    position: 'absolute',
    zIndex: 1,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  headerStart: {
    left: 0,
  },
  headerEnd: {
    right: 0,
  },
  cancel: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.muted,
  },
  save: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.accent,
  },
  saveDisabled: {
    color: palette.line,
  },
  titleInput: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
    fontSize: 17,
    fontWeight: '500',
    lineHeight: 24,
    letterSpacing: -0.4,
    color: palette.ink,
  },
  field: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  androidPickerHost: {
    position: 'absolute',
    width: 1,
    height: 1,
  },
  valueBox: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  valueText: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  noteInput: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: palette.bg,
  },
  chipOn: {
    backgroundColor: palette.ink,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  chipLabelOn: {
    color: '#FFFFFF',
  },
  storyPrompt: {
    minHeight: 72,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#D8D8D3',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  storyPromptIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: palette.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyCard: {
    minHeight: 72,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  storyThumb: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: palette.track,
  },
  storyText: {
    flex: 1,
    gap: 2,
  },
  storyTitle: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  storyMeta: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  storyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  storyLinkLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.accent,
  },
  pressed: {
    opacity: 0.75,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    paddingTop: 4,
  },
  revert: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  delete: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
    letterSpacing: -0.2,
    color: DESTRUCTIVE,
  },
});
