import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FormSheet } from '@/components/ui/FormSheet';
import { AppIcon } from '@/components/ui/AppIcon';
import { useOverlayHost } from '@/components/ui/OverlayHost';
import type { SharedTodo } from '@/constants/memo-data';
import { palette, radius } from '@/constants/theme';
import { buildMonthWeeks, fromDateKey, isSameDay, toDateKey, weekdayLabels } from '@/lib/date';
import type { TodoMember } from '@/lib/todo';
import { assigneeTone, dueChipLabel, dueOverdueHint, themeTone } from '@/lib/todo-due';

const DESTRUCTIVE = '#E15B4A';

export type NewTodo = {
  title: string;
  assigneeId: string | null;
  dueDate?: string;
};

type AssigneeOption = {
  id: string | null;
  label: string;
  tone: { fg: string; bg: string };
};

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  members: TodoMember[];
  paired: boolean;
  userId: string | null;
};

function assigneeOptions(members: TodoMember[], paired: boolean, userId: string | null): AssigneeOption[] {
  const people = members.map((member) => ({
    id: member.userId,
    label: member.nickname,
    tone: themeTone(member.theme),
  }));
  if (!paired) {
    const self = people.find((option) => option.id === userId) ?? people[0];
    return self ? [self] : [];
  }
  return [{ id: null, label: '함께', tone: assigneeTone('함께') }, ...people];
}

export function AddTodoSheet({
  visible,
  onClose,
  members,
  paired,
  userId,
  onSave,
  onSaveAndContinue,
}: SheetProps & {
  onSave: (value: NewTodo) => void;
  onSaveAndContinue: (value: NewTodo) => void;
}) {
  return (
    <FormSheet visible={visible} onClose={onClose}>
      <TodoForm
        mode="create"
        members={members}
        paired={paired}
        userId={userId}
        onClose={onClose}
        onSave={onSave}
        onSaveAndContinue={onSaveAndContinue}
      />
    </FormSheet>
  );
}

export function EditTodoSheet({
  visible,
  item,
  members,
  paired,
  userId,
  onClose,
  onSave,
  onDelete,
}: SheetProps & {
  item: SharedTodo | null;
  onSave: (id: string, value: NewTodo) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <FormSheet visible={visible} onClose={onClose}>
      {item ? (
        <TodoForm
          mode="edit"
          initial={item}
          members={members}
          paired={paired}
          userId={userId}
          onClose={onClose}
          onSave={(value) => onSave(item.id, value)}
          onDelete={() => onDelete(item.id)}
        />
      ) : null}
    </FormSheet>
  );
}

function TodoForm({
  mode,
  initial,
  members,
  paired,
  userId,
  onClose,
  onSave,
  onSaveAndContinue,
  onDelete,
}: {
  mode: 'create' | 'edit';
  initial?: Pick<SharedTodo, 'title' | 'assigneeId' | 'dueDate'>;
  members: TodoMember[];
  paired: boolean;
  userId: string | null;
  onClose: () => void;
  onSave: (value: NewTodo) => void;
  onSaveAndContinue?: (value: NewTodo) => void;
  onDelete?: () => void;
}) {
  const options = useMemo(() => assigneeOptions(members, paired, userId), [members, paired, userId]);
  const defaultAssignee = paired ? (userId ?? options[0]?.id ?? null) : (userId ?? options[0]?.id ?? null);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [assigneeId, setAssigneeId] = useState<string | null>(initial?.assigneeId ?? defaultAssignee);
  const [dueDate, setDueDate] = useState<string | undefined>(initial?.dueDate);
  const canSave = title.trim().length > 0;
  const hint = dueOverdueHint(dueDate);

  const value = (): NewTodo => ({
    title: title.trim(),
    assigneeId: paired ? assigneeId : userId,
    dueDate,
  });

  const save = () => {
    if (!canSave) return;
    onSave(value());
  };

  const form = (
    <View style={styles.sheet}>
      <SheetHeader
        title={mode === 'create' ? '새 할 일' : '할 일'}
        onClose={onClose}
        onSave={mode === 'edit' ? save : undefined}
        canSave={canSave}
      />
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="무엇을 할까요?"
        placeholderTextColor={palette.muted}
        maxLength={40}
        returnKeyType="done"
        style={mode === 'create' ? styles.createInput : styles.editTitle}
      />
      {paired ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>담당</Text>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {options.map((option) => (
              <ToneChip
                key={option.id ?? 'together'}
                label={option.label}
                selected={option.id === assigneeId}
                tone={option.tone}
                onPress={() => setAssigneeId(option.id)}
              />
            ))}
          </View>
        </View>
      ) : null}
      <DueField dueDate={dueDate} onChange={setDueDate} />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {mode === 'edit' && onDelete ? (
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel="할 일 삭제"
          hitSlop={6}
          style={styles.deleteLink}>
          <Text style={styles.deleteLabel}>할 일 삭제</Text>
        </Pressable>
      ) : null}
      {mode === 'create' && (
        <View style={styles.actions}>
          <Pressable
            onPress={() => {
              if (!canSave) return;
              onSaveAndContinue?.(value());
              setTitle('');
            }}
            disabled={!canSave}
            accessibilityRole="button"
            accessibilityLabel="저장하고 계속 추가"
            accessibilityState={{ disabled: !canSave }}
            style={({ pressed }) => [
              styles.secondary,
              !canSave && styles.secondaryDisabled,
              pressed && canSave && styles.pressed,
            ]}>
            <Text style={styles.secondaryLabel}>저장하고 계속 추가</Text>
          </Pressable>
          <Pressable
            onPress={save}
            disabled={!canSave}
            accessibilityRole="button"
            accessibilityLabel="저장"
            accessibilityState={{ disabled: !canSave }}
            style={({ pressed }) => [
              styles.primary,
              !canSave && styles.primaryDisabled,
              pressed && canSave && styles.pressed,
            ]}>
            <Text style={[styles.primaryLabel, !canSave && styles.primaryLabelDisabled]}>저장</Text>
          </Pressable>
        </View>
      )}
    </View>
  );

  return form;
}

function SheetHeader({
  title,
  onClose,
  onSave,
  canSave,
}: {
  title: string;
  onClose: () => void;
  onSave?: () => void;
  canSave?: boolean;
}) {
  return (
    <View style={styles.header}>
      <Text pointerEvents="none" style={styles.headerTitle}>
        {title}
      </Text>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="취소"
        hitSlop={8}
        style={[styles.headerSide, styles.headerStart]}>
        <Text style={styles.cancel}>취소</Text>
      </Pressable>
      {onSave ? (
        <Pressable
          onPress={onSave}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityLabel="저장"
          accessibilityState={{ disabled: !canSave }}
          hitSlop={8}
          style={[styles.headerSide, styles.headerEnd]}>
          <Text style={[styles.save, !canSave && styles.saveDisabled]}>저장</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ToneChip({
  label,
  selected,
  tone,
  onPress,
}: {
  label: string;
  selected: boolean;
  tone: { fg: string; bg: string };
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && { backgroundColor: tone.bg, borderColor: tone.fg }]}>
      <Text style={[styles.chipLabel, selected && { color: tone.fg }]}>{label}</Text>
    </Pressable>
  );
}

function DueField({ dueDate, onChange }: { dueDate?: string; onChange: (value: string | undefined) => void }) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const today = useMemo(() => new Date(), []);
  const pickerDate = useMemo(() => (dueDate ? fromDateKey(dueDate) : today), [dueDate, today]);
  const pickedLabel = dueChipLabel(dueDate, today);
  const picked = pickedLabel !== '날짜 선택';

  const choose = (next: string | undefined) => {
    setCalendarOpen(false);
    onChange(next);
  };

  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>기한</Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        <InkChip label="오늘" selected={isSameKey(dueDate, today)} onPress={() => choose(toDateKey(today))} />
        <InkChip
          label="내일"
          selected={isSameKey(dueDate, addDays(today, 1))}
          onPress={() => choose(toDateKey(addDays(today, 1)))}
        />
        <InkChip label={pickedLabel} selected={picked} onPress={() => setCalendarOpen((open) => !open)} />
        <InkChip label="없음" selected={!dueDate} onPress={() => choose(undefined)} />
      </View>
      {calendarOpen && Platform.OS === 'ios' ? (
        <DateTimePicker
          value={pickerDate}
          mode="date"
          display="inline"
          locale="ko_KR"
          accentColor={palette.ink}
          onValueChange={(_, date) => {
            const key = toDateKey(date);
            if (!dueDate && key === toDateKey(pickerDate)) return;
            onChange(key);
          }}
        />
      ) : null}
      {calendarOpen && Platform.OS === 'android' ? (
        <AndroidDueDialog
          value={pickerDate}
          onConfirm={(date) => {
            setCalendarOpen(false);
            onChange(toDateKey(date));
          }}
          onCancel={() => setCalendarOpen(false)}
        />
      ) : null}
      {calendarOpen && Platform.OS === 'web' ? (
        <WebDueCalendar
          value={dueDate ? pickerDate : null}
          onChange={(date) => {
            setCalendarOpen(false);
            onChange(toDateKey(date));
          }}
        />
      ) : null}
    </View>
  );
}

function InkChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.chipInk]}>
      <Text style={[styles.chipLabel, selected && styles.chipLabelInk]}>{label}</Text>
    </Pressable>
  );
}

function AndroidDueDialog({
  value,
  onConfirm,
  onCancel,
}: {
  value: Date;
  onConfirm: (date: Date) => void;
  onCancel: () => void;
}) {
  const { setOverlay } = useOverlayHost();
  const confirmRef = useRef(onConfirm);
  const cancelRef = useRef(onCancel);

  useEffect(() => {
    confirmRef.current = onConfirm;
    cancelRef.current = onCancel;
  }, [onConfirm, onCancel]);

  useEffect(() => {
    setOverlay(
      <DateTimePicker
        style={styles.androidPickerHost}
        value={value}
        mode="date"
        accentColor={palette.ink}
        positiveButton={{ label: '확인' }}
        negativeButton={{ label: '취소' }}
        onValueChange={(_, date) => confirmRef.current(date)}
        onDismiss={() => cancelRef.current()}
      />,
    );
    return () => setOverlay(null);
  }, [setOverlay, value]);

  return null;
}

function WebDueCalendar({ value, onChange }: { value: Date | null; onChange: (date: Date) => void }) {
  const [cursor, setCursor] = useState(() => {
    const base = value ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const weeks = buildMonthWeeks(cursor.getFullYear(), cursor.getMonth());

  return (
    <View style={styles.calendar}>
      <View style={styles.calendarNav}>
        <Pressable
          onPress={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          accessibilityRole="button"
          accessibilityLabel="이전 달"
          hitSlop={8}
          style={styles.calendarNavButton}>
          <AppIcon name="chevronLeft" color={palette.ink} size={18} />
        </Pressable>
        <Text style={styles.calendarTitle}>
          {cursor.getFullYear()}년 {cursor.getMonth() + 1}월
        </Text>
        <Pressable
          onPress={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          accessibilityRole="button"
          accessibilityLabel="다음 달"
          hitSlop={8}
          style={styles.calendarNavButton}>
          <AppIcon name="chevronRight" color={palette.ink} size={18} />
        </Pressable>
      </View>
      <View style={styles.weekdays}>
        {weekdayLabels.map((label) => (
          <Text key={label} style={styles.weekday}>
            {label}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={toDateKey(week[0])} style={styles.week}>
          {week.map((date) => {
            const inMonth = date.getMonth() === cursor.getMonth();
            const selected = value != null && isSameDay(date, value);
            return (
              <Pressable
                key={toDateKey(date)}
                onPress={() => onChange(new Date(date.getFullYear(), date.getMonth(), date.getDate()))}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`${date.getMonth() + 1}월 ${date.getDate()}일`}
                style={styles.day}>
                <View style={[styles.dayMark, selected && styles.dayMarkOn]}>
                  <Text style={[styles.dayLabel, !inMonth && styles.dayOutside, selected && styles.dayLabelOn]}>
                    {date.getDate()}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function isSameKey(dueDate: string | undefined, date: Date) {
  return dueDate === toDateKey(date);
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
  createInput: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  editTitle: {
    paddingVertical: 2,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
    letterSpacing: -0.3,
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
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: palette.bg,
  },
  chipInk: {
    backgroundColor: palette.ink,
    borderColor: palette.ink,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  chipLabelInk: {
    color: '#FFFFFF',
  },
  hint: {
    marginTop: -6,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: DESTRUCTIVE,
  },
  deleteLink: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  deleteLabel: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
    letterSpacing: -0.2,
    color: DESTRUCTIVE,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  secondary: {
    flex: 1.45,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E4E2DC',
    backgroundColor: palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  secondaryDisabled: {
    opacity: 0.4,
  },
  secondaryLabel: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  primary: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryDisabled: {
    backgroundColor: palette.line,
  },
  primaryLabel: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  primaryLabelDisabled: {
    color: palette.muted,
  },
  pressed: {
    opacity: 0.8,
  },
  androidPickerHost: {
    position: 'absolute',
    width: 1,
    height: 1,
  },
  calendar: {
    gap: 8,
    padding: 8,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
  },
  calendarNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calendarNavButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarTitle: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  weekdays: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
    color: palette.muted,
  },
  week: {
    flexDirection: 'row',
  },
  day: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
  },
  dayMark: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayMarkOn: {
    backgroundColor: palette.ink,
  },
  dayLabel: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    color: palette.ink,
  },
  dayOutside: {
    color: palette.line,
  },
  dayLabelOn: {
    color: '#FFFFFF',
  },
});
