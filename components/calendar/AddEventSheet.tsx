import { useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type ViewInstance,
} from 'react-native';

import { DateTimeField } from '@/components/calendar/DateTimeField';
import { useDays } from '@/components/home/DaysProvider';
import { useTodos } from '@/components/memo/TodosProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { FormSheet } from '@/components/ui/FormSheet';
import {
  eventAlarmLabel,
  eventRepeatLabel,
  type CalendarEvent,
  type EventAlarm,
  type EventRepeat,
} from '@/constants/sample-data';
import { palette, radius, toneColors, type Tone } from '@/constants/theme';
import { useProfile } from '@/hooks/useProfile';
import { daysBetween, fromDateKey } from '@/lib/date';
import { assigneeTone, themeTone } from '@/lib/todo-due';

export type NewEvent = {
  title: string;
  memo?: string;
  start: Date;
  end: Date;
  allDay: boolean;
  assignee: string;
  asDday: boolean;
  tone: Tone;
  pinned: boolean;
  alarm: EventAlarm;
  repeat: EventRepeat;
};

export type SavedEvent = NewEvent & {
  id?: string;
  ddayId?: string;
  storyId?: string;
};

function applyTime(day: Date, time?: string) {
  const [hours, minutes] = time ? time.split(':').map(Number) : [0, 0];
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes);
}

function initialRange(initialDate: Date, event?: CalendarEvent | null) {
  if (!event) {
    const nextHour = (new Date().getHours() + 1) % 24;
    const start = new Date(initialDate.getFullYear(), initialDate.getMonth(), initialDate.getDate(), nextHour);
    return { start, end: new Date(start.getTime() + HOUR_MS) };
  }
  const startDay = event.span ? fromDateKey(event.span.start) : initialDate;
  const endDay = event.span ? fromDateKey(event.span.end) : startDay;
  return { start: applyTime(startDay, event.time), end: applyTime(endDay, event.endTime ?? event.time) };
}

function initialAlarm(event?: CalendarEvent | null): EventAlarm {
  if (event?.alarm) return event.alarm;
  if (event && !event.time) return 'day-before-9';
  return '30-min';
}

const HOUR_MS = 60 * 60 * 1000;
const THEMES: Tone[] = ['accent', 'green', 'blue'];
const TIMED_ALARMS: EventAlarm[] = ['none', 'at-time', '10-min', '30-min', '1-hour', '1-day'];
const ALL_DAY_ALARMS: EventAlarm[] = ['none', 'same-day-9', 'day-before-9', 'week-before-9'];
const REPEATS: EventRepeat[] = ['none', 'daily', 'weekly', 'monthly', 'yearly'];
const THEME_LABEL: Record<Tone, string> = { accent: '코랄', green: '초록', blue: '파랑' };

function withDate(base: Date, date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), base.getHours(), base.getMinutes());
}

function withTime(base: Date, time: Date) {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), time.getHours(), time.getMinutes());
}

function countdownLabel(start: Date) {
  const days = daysBetween(new Date(), start);
  if (days === 0) return 'D-Day';
  const count = Math.abs(days).toLocaleString('ko-KR');
  return days > 0 ? `D-${count}` : `D+${count}`;
}

type Props = {
  visible: boolean;
  initialDate: Date;
  editing?: CalendarEvent | null;
  pinned?: boolean;
  onClose: () => void;
  onSave: (event: SavedEvent) => void;
  onDelete?: () => void;
};

export function AddEventSheet({ visible, initialDate, editing, pinned, onClose, onSave, onDelete }: Props) {
  return (
    <FormSheet visible={visible} onClose={onClose}>
      <SheetForm
        initialDate={initialDate}
        editing={editing}
        pinned={pinned}
        onClose={onClose}
        onSave={onSave}
        onDelete={onDelete}
      />
    </FormSheet>
  );
}

type SheetFormProps = Omit<Props, 'visible'>;
type MenuKind = 'alarm' | 'repeat';
type MenuState = { kind: MenuKind; rowTop: number; rowHeight: number };

function SheetForm({ initialDate, editing, pinned: pinnedInitially = false, onClose, onSave, onDelete }: SheetFormProps) {
  const { height } = useWindowDimensions();
  const { days } = useDays();
  const { members, paired, userId } = useTodos();
  const profile = useProfile();
  const sheetRef = useRef<ViewInstance>(null);
  const alarmRowRef = useRef<ViewInstance>(null);
  const repeatRowRef = useRef<ViewInstance>(null);
  const self = members.find((member) => member.userId === userId);
  const partner = members.find((member) => member.userId !== userId);
  const selfName = self?.nickname.trim() || profile.data?.nickname.trim() || '';
  const partnerName = partner?.nickname.trim() || '';
  const showAssignees = paired && selfName.length > 0 && partnerName.length > 0;
  const assigneeChoices = showAssignees ? [selfName, partnerName, '함께'] : [];
  const [title, setTitle] = useState(editing?.title ?? '');
  const [memo, setMemo] = useState(editing?.memo ?? '');
  const [assignee, setAssignee] = useState<string | null>(editing?.assignee ?? null);
  const [allDay, setAllDay] = useState(editing ? !editing.time : false);
  const [asDday, setAsDday] = useState(editing?.asDday ?? false);
  const [tone, setTone] = useState<Tone>(editing?.tone ?? 'accent');
  const [pinned, setPinned] = useState(pinnedInitially);
  const [alarm, setAlarm] = useState<EventAlarm>(initialAlarm(editing));
  const [repeat, setRepeat] = useState<EventRepeat>(editing?.repeat ?? 'none');
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [range, setRange] = useState(() => initialRange(initialDate, editing));
  const { start, end } = range;
  const endBeforeStart = allDay ? daysBetween(start, end) < 0 : end < start;
  const canSave = title.trim().length > 0 && !endBeforeStart;
  const alarmChoices = allDay ? ALL_DAY_ALARMS : TIMED_ALARMS;
  const resolvedAssignee = !showAssignees
    ? selfName || assignee || '함께'
    : assignee && assigneeChoices.includes(assignee)
      ? assignee
      : editing?.assignee && assigneeChoices.includes(editing.assignee)
        ? editing.assignee
        : '함께';

  const personTone = (option: string) => {
    if (option === '함께') return assigneeTone('함께');
    const member = option === selfName ? self : option === partnerName ? partner : undefined;
    return member ? themeTone(member.theme) : assigneeTone(option);
  };

  const updateStart = (next: Date) =>
    setRange((prev) => ({
      start: next,
      end: new Date(next.getTime() + (prev.end.getTime() - prev.start.getTime())),
    }));
  const updateEnd = (next: Date) => setRange((prev) => ({ ...prev, end: next }));

  const changeAllDay = (next: boolean) => {
    setAllDay(next);
    setAlarm((current) => {
      const allowed = next ? ALL_DAY_ALARMS : TIMED_ALARMS;
      if (allowed.includes(current)) return current;
      return next ? 'day-before-9' : '30-min';
    });
    setMenu(null);
  };

  const closeMenu = () => setMenu(null);

  const openMenu = (kind: MenuKind, ref: RefObject<ViewInstance | null>) => {
    if (menu?.kind === kind) {
      setMenu(null);
      return;
    }
    const row = ref.current as (ViewInstance & {
      measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
    }) | null;
    const sheet = sheetRef.current as (ViewInstance & {
      measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
    }) | null;
    if (!row?.measureInWindow || !sheet?.measureInWindow) return;
    row.measureInWindow((_x, y, _width, rowHeight) => {
      sheet.measureInWindow((_sx, sy) => {
        setMenu({ kind, rowTop: y - sy, rowHeight });
      });
    });
  };

  const payload = (): SavedEvent => ({
    title: title.trim(),
    memo: memo.trim() || undefined,
    start,
    end,
    allDay,
    assignee: resolvedAssignee,
    asDday,
    tone,
    pinned,
    alarm,
    repeat,
    id: editing?.id,
    ddayId: editing?.ddayId,
    storyId: editing?.storyId,
  });

  const save = () => {
    if (!canSave) return;
    const next = payload();
    const other = next.asDday && next.pinned ? days.find((day) => day.pinned && day.id !== editing?.ddayId) : undefined;
    if (other) {
      Alert.alert('고정을 바꿀까요?', `지금은 "${other.title}"이 고정되어 있어요.\n바꿀 날: ${next.title}`, [
        { text: '취소', style: 'cancel' },
        { text: '바꾸기', onPress: () => onSave(next) },
      ]);
      return;
    }
    onSave(next);
  };

  const menuOptions =
    menu?.kind === 'alarm'
      ? alarmChoices.map((value) => ({ value, label: eventAlarmLabel[value] }))
      : REPEATS.map((value) => ({ value, label: eventRepeatLabel[value] }));

  return (
    <View ref={sheetRef} collapsable={false} style={[styles.frame, { maxHeight: height * 0.82 }]}>
    <ScrollView
      style={{ maxHeight: height * 0.82 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      onScrollBeginDrag={closeMenu}>
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text pointerEvents="none" style={styles.headerTitle}>
            {editing ? '일정' : '새 일정'}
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
          placeholder="일정 제목"
          placeholderTextColor={palette.muted}
          maxLength={40}
          returnKeyType="done"
          style={styles.titleInput}
        />

        {showAssignees ? (
          <View style={styles.chips} accessibilityRole="radiogroup">
            {assigneeChoices.map((option) => {
              const selected = option === resolvedAssignee;
              const person = personTone(option);
              return (
                <Pressable
                  key={option}
                  onPress={() => setAssignee(option)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${option}의 일정`}
                  style={[styles.chip, selected && { backgroundColor: person.bg, borderColor: person.fg }]}>
                  <Text style={[styles.chipLabel, selected && { color: person.fg }]}>{option}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View>
          <SwitchRow label="하루 종일" value={allDay} onValueChange={changeAllDay} />
          <Row label="시작">
            <View style={styles.pickers}>
              <DateTimeField
                mode="date"
                value={start}
                onChange={(date) => updateStart(withDate(start, date))}
                accessibilityLabel="시작 날짜"
              />
              {!allDay && (
                <DateTimeField
                  mode="time"
                  value={start}
                  onChange={(time) => updateStart(withTime(start, time))}
                  accessibilityLabel="시작 시간"
                />
              )}
            </View>
          </Row>
          <Row label="종료">
            <View style={styles.pickers}>
              <DateTimeField
                mode="date"
                value={end}
                onChange={(date) => updateEnd(withDate(end, date))}
                accessibilityLabel="종료 날짜"
                invalid={endBeforeStart}
              />
              {!allDay && (
                <DateTimeField
                  mode="time"
                  value={end}
                  onChange={(time) => updateEnd(withTime(end, time))}
                  accessibilityLabel="종료 시간"
                  invalid={endBeforeStart}
                />
              )}
            </View>
          </Row>
          <SwitchRow
            label="디데이로 표시"
            hint="홈에서 남은 날을 세어 둬요"
            value={asDday}
            onValueChange={setAsDday}
          />
          {asDday && (
            <View style={styles.ddayCard}>
              <Text style={styles.ddayPreview}>홈에는 {countdownLabel(start)}로 보여요</Text>
              <View style={styles.row}>
                <Text style={styles.rowLabel}>테마</Text>
                <View style={styles.themes} accessibilityRole="radiogroup">
                  {THEMES.map((option) => {
                    const selected = option === tone;
                    return (
                      <Pressable
                        key={option}
                        onPress={() => setTone(option)}
                        accessibilityRole="radio"
                        accessibilityLabel={`${THEME_LABEL[option]} 테마`}
                        accessibilityState={{ selected }}
                        style={[styles.swatch, { backgroundColor: toneColors[option].fg }]}>
                        {selected && <AppIcon name="check" color="#FFFFFF" size={14} />}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <SwitchRow
                label="홈에 고정"
                hint="홈 큰 카드에 항상 보여요"
                value={pinned}
                onValueChange={setPinned}
              />
            </View>
          )}
          <View ref={alarmRowRef} collapsable={false}>
            <ValueRow
              label="알림"
              value={eventAlarmLabel[alarm]}
              open={menu?.kind === 'alarm'}
              onPress={() => openMenu('alarm', alarmRowRef)}
            />
          </View>
          <View ref={repeatRowRef} collapsable={false}>
            <ValueRow
              label="반복"
              value={eventRepeatLabel[repeat]}
              open={menu?.kind === 'repeat'}
              onPress={() => openMenu('repeat', repeatRowRef)}
            />
          </View>
        </View>
        {endBeforeStart && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            종료가 시작보다 빠를 수 없어요
          </Text>
        )}

        <TextInput
          value={memo}
          onChangeText={setMemo}
          placeholder="메모"
          placeholderTextColor={palette.muted}
          maxLength={200}
          returnKeyType="done"
          style={styles.memoInput}
        />
        {onDelete && (
          <Pressable
            onPress={() =>
              Alert.alert('일정을 삭제할까요?', title.trim() || '이 일정', [
                { text: '취소', style: 'cancel' },
                { text: '삭제', style: 'destructive', onPress: onDelete },
              ])
            }
            accessibilityRole="button"
            accessibilityLabel="일정 삭제"
            style={({ pressed }) => [styles.deleteButton, pressed && { opacity: 0.6 }]}>
            <Text style={styles.deleteLabel}>일정 삭제</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
    {menu && (
      <OptionPopover
        anchorTop={menu.rowTop}
        anchorHeight={menu.rowHeight}
        options={menuOptions}
        selected={menu.kind === 'alarm' ? alarm : repeat}
        onSelect={(value) => {
          if (menu.kind === 'alarm') setAlarm(value as EventAlarm);
          else setRepeat(value as EventRepeat);
          setMenu(null);
        }}
        onClose={closeMenu}
      />
    )}
    </View>
  );
}

function Row({ label, divider, children }: { label: string; divider?: boolean; children: ReactNode }) {
  return (
    <View style={[styles.row, divider && styles.rowDivider]}>
      <Text style={styles.rowLabel}>{label}</Text>
      {children}
    </View>
  );
}

function SwitchRow({
  label,
  hint,
  value,
  onValueChange,
  divider,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  divider?: boolean;
}) {
  return (
    <View style={[styles.row, divider && styles.rowDivider]}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: palette.line, true: palette.accent }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={palette.line}
        accessibilityLabel={hint ? `${label}, ${hint}` : label}
      />
    </View>
  );
}

function ValueRow({
  label,
  value,
  open,
  onPress,
  divider,
}: {
  label: string;
  value: string;
  open: boolean;
  onPress: () => void;
  divider?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${label}, ${value}`}
      style={[styles.row, divider && styles.rowDivider]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.valueSide}>
        <Text style={styles.value}>{value}</Text>
        <AppIcon name="chevronRight" color={palette.muted} size={16} />
      </View>
    </Pressable>
  );
}

function OptionPopover<T extends string>({
  anchorTop,
  anchorHeight,
  options,
  selected,
  onSelect,
  onClose,
}: {
  anchorTop: number;
  anchorHeight: number;
  options: { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}) {
  const estimate = options.length * 38 + 12;
  const [height, setHeight] = useState(estimate);
  const above = anchorTop - height - 8;
  const top = above >= 8 ? above : anchorTop + anchorHeight + 8;

  return (
    <View style={[StyleSheet.absoluteFill, styles.menuLayer]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="옵션 닫기" />
      <View
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
        style={[styles.popover, { top }]}
        accessibilityRole="menu">
        {options.map((option) => {
          const on = option.value === selected;
          return (
            <Pressable
              key={option.value}
              onPress={() => onSelect(option.value)}
              accessibilityRole="menuitem"
              accessibilityState={{ selected: on }}
              style={styles.option}>
              <Text style={styles.optionLabel}>{option.label}</Text>
              {on && <AppIcon name="check" color={palette.accent} size={16} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'relative',
  },
  sheet: {
    gap: 16,
    paddingBottom: 8,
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
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  memoInput: {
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
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: palette.bg,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  ddayCard: {
    marginVertical: 4,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 2,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
  },
  ddayPreview: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 52,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: palette.line,
  },
  rowText: {
    flex: 1,
    gap: 2,
    paddingVertical: 10,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  hint: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  pickers: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  valueSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  value: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  themes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLayer: {
    zIndex: 5,
  },
  popover: {
    position: 'absolute',
    right: 12,
    alignSelf: 'flex-end',
    minWidth: 164,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    boxShadow: '0px 8px 24px rgba(35, 45, 40, 0.16)',
    elevation: 8,
  },
  option: {
    minHeight: 38,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 20,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  error: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: palette.accent,
  },
  deleteButton: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  deleteLabel: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.accent,
  },
});
