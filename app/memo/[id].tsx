import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useMemos } from '@/components/memo/MemosProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { Pill } from '@/components/ui/Pill';
import { CURRENT_USER } from '@/constants/story-data';
import { palette, spacing } from '@/constants/theme';

function focusInput(input: TextInputInstance | null) {
  (input as (TextInputInstance & { focus?: () => void }) | null)?.focus?.();
}

function formatMemoStamp(date: Date) {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const period = hours < 12 ? '오전' : '오후';
  const hour = hours % 12 || 12;
  const time = minutes === 0 ? `${period} ${hour}시` : `${period} ${hour}시 ${minutes}분`;

  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((day.getTime() - todayStart.getTime()) / 86_400_000);
  if (diff === 0) return `오늘 ${time}`;
  if (diff === -1) return `어제 ${time}`;
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${time}`;
}

export default function MemoDetailScreen() {
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const isNew = id === 'new';
  const navigation = useNavigation();
  const { memos, addMemo, updateMemo, removeMemo } = useMemos();
  const memo = memos.find((item) => item.id === id);

  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = isNew || editingId === id;
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [favorite, setFavorite] = useState(false);
  const titleRef = useRef<TextInputInstance>(null);
  const bodyRef = useRef<TextInputInstance>(null);
  const removed = useRef(false);

  const savedTitle = memo?.title ?? '';
  const savedBody = memo?.body ?? '';
  const savedFavorite = !!memo?.favorite;
  const hasWriting = title.trim().length > 0 || body.trim().length > 0;
  const textChanged = title.trim() !== savedTitle.trim() || body.trim() !== savedBody.trim();
  const dirty = editing && (isNew ? hasWriting : textChanged || favorite !== savedFavorite);
  const canSave = hasWriting;
  const titleValue = editing ? title : savedTitle;
  const bodyValue = editing ? body : savedBody;

  const requestClose = useCallback(() => {
    if (!dirty) {
      router.back();
      return;
    }
    Alert.alert('작성 중인 내용이 사라져요', undefined, [
      { text: '계속 작성', style: 'cancel' },
      { text: '나가기', style: 'destructive', onPress: () => router.back() },
    ]);
  }, [dirty]);

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !dirty });
  }, [navigation, dirty]);

  useEffect(() => {
    if (!dirty) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      requestClose();
      return true;
    });
    return () => subscription.remove();
  }, [dirty, requestClose]);

  useEffect(() => {
    if (!isNew) return;
    const timer = setTimeout(() => focusInput(titleRef.current), 300);
    return () => clearTimeout(timer);
  }, [isNew]);

  useEffect(() => {
    if (!id || isNew || memo || removed.current) return;
    router.back();
  }, [id, isNew, memo]);

  const startEditing = () => {
    if (!memo) return;
    setTitle(memo.title);
    setBody(memo.body);
    setFavorite(!!memo.favorite);
    setEditingId(memo.id);
  };

  const togglePin = () => {
    if (editing) {
      setFavorite((value) => !value);
      return;
    }
    if (!memo) return;
    updateMemo(memo.id, { favorite: !memo.favorite });
  };

  const save = () => {
    if (!canSave) return;
    const next = {
      title: title.trim() || body.trim().split('\n')[0].slice(0, 40),
      body: body.trim(),
      favorite,
    };
    if (isNew) {
      const memoId = addMemo({
        ...next,
        author: CURRENT_USER,
        date: formatMemoStamp(new Date()),
      });
      router.replace({ pathname: '/memo/[id]', params: { id: memoId } });
      return;
    }
    if (!memo) return;
    updateMemo(memo.id, next);
    setEditingId(null);
  };

  const remove = () => {
    if (!memo) return;
    Alert.alert('메모를 삭제할까요?', undefined, [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          removed.current = true;
          removeMemo(memo.id);
          router.back();
        },
      },
    ]);
  };

  if (!isNew && !memo) return null;

  const pinned = editing ? favorite : !!memo?.favorite;
  const author = memo?.author ?? CURRENT_USER;
  const dateLabel = isNew ? formatMemoStamp(new Date()) : (memo?.date ?? '');
  const meta = author ? `${author} · ${dateLabel}` : dateLabel;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <Pressable
          onPress={requestClose}
          accessibilityRole="button"
          accessibilityLabel={dirty ? '취소' : '뒤로 가기'}
          hitSlop={8}
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <AppIcon name="chevronLeft" color={palette.ink} size={22} />
        </Pressable>
        <View style={styles.actions}>
          <Pressable
            onPress={togglePin}
            accessibilityRole="button"
            accessibilityLabel={pinned ? '고정 해제' : '고정'}
            accessibilityState={{ selected: pinned }}
            hitSlop={8}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <AppIcon name={pinned ? 'pin' : 'pinOutline'} color={pinned ? palette.accent : palette.ink} size={20} />
          </Pressable>
          {editing ? (
            <Pressable
              onPress={save}
              disabled={!canSave}
              accessibilityRole="button"
              accessibilityLabel="저장"
              accessibilityState={{ disabled: !canSave }}
              hitSlop={8}
              style={({ pressed }) => [styles.iconButton, pressed && canSave && styles.pressed]}>
              <AppIcon name="check" color={canSave ? palette.accent : palette.muted} size={22} />
            </Pressable>
          ) : (
            <Pressable
              onPress={startEditing}
              accessibilityRole="button"
              accessibilityLabel="수정"
              hitSlop={8}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
              <AppIcon name="pencil" color={palette.ink} size={20} />
            </Pressable>
          )}
          {!isNew && (
            <Pressable
              onPress={remove}
              accessibilityRole="button"
              accessibilityLabel="삭제"
              hitSlop={8}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
              <AppIcon name="trash" color={palette.ink} size={20} />
            </Pressable>
          )}
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}>
          <View style={styles.metaRow}>
            {pinned && <Pill label="고정됨" tone="accent" />}
            <Text style={styles.meta}>{meta}</Text>
          </View>
          <TextInput
            ref={titleRef}
            value={titleValue}
            onChangeText={setTitle}
            editable={editing}
            readOnly={!editing}
            caretHidden={!editing}
            pointerEvents={editing ? 'auto' : 'none'}
            placeholder={editing ? '제목' : undefined}
            placeholderTextColor={palette.muted}
            autoFocus={isNew}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => focusInput(bodyRef.current)}
            scrollEnabled={false}
            selectionColor={palette.accent}
            cursorColor={palette.accent}
            underlineColorAndroid="transparent"
            accessibilityLabel="제목"
            style={styles.title}
          />
          {(editing || bodyValue.length > 0) && (
            <View style={editing ? styles.bodySlot : undefined}>
              <TextInput
                ref={bodyRef}
                value={bodyValue}
                onChangeText={setBody}
                editable={editing}
                readOnly={!editing}
                caretHidden={!editing}
                pointerEvents={editing ? 'auto' : 'none'}
                placeholder={editing ? '잊고 싶지 않은 이야기를 적어주세요' : undefined}
                placeholderTextColor={palette.muted}
                multiline
                scrollEnabled={false}
                textAlignVertical="top"
                selectionColor={palette.accent}
                cursorColor={palette.accent}
                underlineColorAndroid="transparent"
                accessibilityLabel="내용"
                style={styles.body}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const field = {
  margin: 0,
  paddingTop: 0,
  paddingBottom: 0,
  paddingHorizontal: 0,
  includeFontPadding: false,
} as const;

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  flex: {
    flex: 1,
  },
  header: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 8,
    paddingRight: 8,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
  content: {
    paddingTop: 12,
    paddingHorizontal: spacing.screen,
    paddingBottom: 40,
    gap: 16,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  meta: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  title: {
    ...field,
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 30,
    letterSpacing: -0.45,
    color: palette.ink,
  },
  body: {
    ...field,
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 26,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  bodySlot: {
    minHeight: 120,
  },
});
