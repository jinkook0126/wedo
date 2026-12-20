import { RNHostView } from '@expo/ui';
import * as ImagePicker from 'expo-image-picker';
import { router, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateTimeField } from '@/components/calendar/DateTimeField';
import { useBuckets } from '@/components/memo/BucketsProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { ContentSheet } from '@/components/ui/ContentSheet';
import { palette, radius } from '@/constants/theme';
import { toDateKey } from '@/lib/date';

import { useStories } from './StoriesProvider';
import { TagPickerSheet } from './TagPickerSheet';

const MAX_PHOTOS = 10;

type Picker = 'tag' | 'place' | 'bucket' | null;

export function StoryEditor({ postId }: { postId?: string }) {
  const navigation = useNavigation();
  const { posts, tags, addPost, updatePost, removePost } = useStories();
  const { items: bucketItems } = useBuckets();
  const post = postId ? posts.find((item) => item.id === postId) : undefined;
  const removed = useRef(false);

  const [photos, setPhotos] = useState<string[]>(() => post?.photos ?? []);
  const [caption, setCaption] = useState(() => post?.caption ?? '');
  const [date, setDate] = useState(() => (post ? dateFromKey(post.date) : new Date()));
  const [place, setPlace] = useState(() => post?.place ?? '');
  const [tagId, setTagId] = useState<string | null>(() => post?.tagId ?? null);
  const [bucketId, setBucketId] = useState<string | null>(() => post?.bucketId ?? null);
  const [picker, setPicker] = useState<Picker>(null);

  const tag = tags.find((item) => item.id === tagId);
  const bucket = bucketItems.find((item) => item.id === bucketId);
  const canSave = photos.length > 0;
  const dateKey = toDateKey(date);
  const dirty =
    photos.join('|') !== (post?.photos ?? []).join('|') ||
    caption !== (post?.caption ?? '') ||
    dateKey !== (post?.date ?? toDateKey(new Date())) ||
    place !== (post?.place ?? '') ||
    tagId !== (post?.tagId ?? null) ||
    bucketId !== (post?.bucketId ?? null);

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
    if (!postId || post || removed.current) return;
    router.back();
  }, [postId, post]);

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

  const pickPhotos = async () => {
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      orderedSelection: true,
      quality: 0.8,
    });
    if (result.canceled) return;
    setPhotos((prev) => [...prev, ...result.assets.map((asset) => asset.uri)].slice(0, MAX_PHOTOS));
  };

  const save = () => {
    if (!canSave) return;
    const draft = {
      photos,
      caption: caption.trim(),
      date: dateKey,
      place: place.trim(),
      tagId,
      bucketId,
    };
    if (post) updatePost(post.id, draft);
    else addPost(draft);
    router.back();
  };

  const confirmDelete = () => {
    if (!post) return;
    Alert.alert('스토리를 삭제할까요?', undefined, [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          removed.current = true;
          removePost(post.id);
          router.dismissTo('/story');
        },
      },
    ]);
  };

  if (postId && !post) return null;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <Text pointerEvents="none" style={styles.headerTitle}>
          {post ? '스토리 수정' : '새 스토리'}
        </Text>
        <Pressable
          onPress={requestClose}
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

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.photoScroller}
            contentContainerStyle={styles.photos}>
            {photos.map((uri, index) => (
              <View key={`${uri}-${index}`} style={styles.tile}>
                <Image source={{ uri }} style={styles.thumb} accessibilityIgnoresInvertColors />
                {index === 0 && (
                  <View style={styles.cover} pointerEvents="none">
                    <Text style={styles.coverLabel}>대표</Text>
                  </View>
                )}
                <Pressable
                  onPress={() => setPhotos((prev) => prev.filter((_, photoIndex) => photoIndex !== index))}
                  accessibilityRole="button"
                  accessibilityLabel={`사진 ${index + 1} 삭제`}
                  hitSlop={6}
                  style={styles.remove}>
                  <AppIcon name="close" color={palette.ink} size={10} />
                </Pressable>
              </View>
            ))}
            {photos.length < MAX_PHOTOS && (
              <Pressable
                onPress={pickPhotos}
                accessibilityRole="button"
                accessibilityLabel="사진 추가"
                style={({ pressed }) => [styles.tile, styles.addTile, pressed && { opacity: 0.6 }]}>
                <AppIcon name="camera" color={palette.ink} size={22} />
                <Text style={styles.addCount}>
                  {photos.length} / {MAX_PHOTOS}
                </Text>
              </Pressable>
            )}
          </ScrollView>

          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="이날의 이야기를 남겨 보세요"
            placeholderTextColor={palette.muted}
            multiline
            maxLength={500}
            textAlignVertical="top"
            scrollEnabled={false}
            style={styles.caption}
          />

          <View style={styles.rows}>
            <View style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.rowLabel}>날짜</Text>
                <Text style={styles.hint}>달력의 이날 칸에 사진이 보여요</Text>
              </View>
              <DateTimeField mode="date" value={date} onChange={setDate} accessibilityLabel="날짜" />
            </View>
            <LinkRow
              label="위치"
              value={place || '추가'}
              onPress={() => setPicker('place')}
            />
            <LinkRow
              label="태그"
              value={tag?.label ?? '선택 안 함'}
              onPress={() => setPicker('tag')}
            />
            <LinkRow
              label="버킷리스트 연결"
              value={bucket?.title ?? '선택 안 함'}
              onPress={() => setPicker('bucket')}
            />
          </View>

          {post && (
            <Pressable
              onPress={confirmDelete}
              accessibilityRole="button"
              accessibilityLabel="스토리 삭제"
              style={({ pressed }) => [styles.deleteButton, pressed && { opacity: 0.6 }]}>
              <Text style={styles.deleteLabel}>스토리 삭제</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <TagPickerSheet
        visible={picker === 'tag'}
        selectedId={tagId}
        onClose={() => setPicker(null)}
        onChange={(id) => {
          setTagId(id);
          setPicker(null);
        }}
      />
      <PlaceSheet
        visible={picker === 'place'}
        value={place}
        onClose={() => setPicker(null)}
        onSave={(next) => {
          setPlace(next);
          setPicker(null);
        }}
      />
      <BucketSheet
        visible={picker === 'bucket'}
        items={bucketItems}
        selectedId={bucketId}
        onClose={() => setPicker(null)}
        onChange={(id) => {
          setBucketId(id);
          setPicker(null);
        }}
      />
    </SafeAreaView>
  );
}

function dateFromKey(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function LinkRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      style={({ pressed }) => [styles.row, styles.rowDivider, pressed && { opacity: 0.6 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.valueSide}>
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
        <AppIcon name="chevronRight" color={palette.muted} size={16} />
      </View>
    </Pressable>
  );
}

function PlaceSheet({
  visible,
  value,
  onClose,
  onSave,
}: {
  visible: boolean;
  value: string;
  onClose: () => void;
  onSave: (place: string) => void;
}) {
  return (
    <ContentSheet
      isPresented={visible}
      onDismiss={onClose}
      containerColor={palette.surface}
      contentPadding={{ top: 0, left: 20, right: 20, bottom: 16 }}>
      <RNHostView matchContents={{ horizontal: false, vertical: true }}>
        {visible ? <PlaceForm value={value} onClose={onClose} onSave={onSave} /> : <View />}
      </RNHostView>
    </ContentSheet>
  );
}

function PlaceForm({
  value,
  onClose,
  onSave,
}: {
  value: string;
  onClose: () => void;
  onSave: (place: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <View style={styles.sheet}>
      <SheetHeader title="위치" action="완료" onClose={onClose} onAction={() => onSave(draft.trim())} />
      <TextInput
        value={draft}
        onChangeText={setDraft}
        placeholder="장소를 입력해 주세요"
        placeholderTextColor={palette.muted}
        maxLength={30}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => onSave(draft.trim())}
        style={styles.placeInput}
      />
    </View>
  );
}

function BucketSheet({
  visible,
  items,
  selectedId,
  onClose,
  onChange,
}: {
  visible: boolean;
  items: { id: string; title: string; tag: string; done: boolean }[];
  selectedId: string | null;
  onClose: () => void;
  onChange: (id: string | null) => void;
}) {
  return (
    <ContentSheet
      isPresented={visible}
      onDismiss={onClose}
      containerColor={palette.surface}
      contentPadding={{ top: 0, left: 20, right: 20, bottom: 12 }}>
      <RNHostView matchContents={{ horizontal: false, vertical: true }}>
        {visible ? (
          <View>
            <View style={styles.sheetHeader}>
              <Text pointerEvents="none" style={styles.headerTitle}>
                버킷리스트
              </Text>
              <Pressable
                onPress={() => onChange(null)}
                accessibilityRole="button"
                accessibilityLabel="선택 안 함"
                hitSlop={8}
                style={styles.sheetSideEnd}>
                <Text style={styles.clearAction}>선택 안 함</Text>
              </Pressable>
            </View>
            <ScrollView
              style={styles.bucketList}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {items.map((item) => {
                const selected = item.id === selectedId;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => onChange(item.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [styles.bucketRow, pressed && { opacity: 0.6 }]}>
                    <View style={styles.bucketText}>
                      <Text style={styles.bucketTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.bucketMeta}>{item.done ? '달성' : item.tag}</Text>
                    </View>
                    {selected && <AppIcon name="check" color={palette.accent} size={18} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : (
          <View />
        )}
      </RNHostView>
    </ContentSheet>
  );
}

function SheetHeader({
  title,
  action,
  onClose,
  onAction,
}: {
  title: string;
  action: string;
  onClose: () => void;
  onAction: () => void;
}) {
  return (
    <View style={styles.sheetHeader}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="취소" hitSlop={8} style={styles.sheetSideStart}>
        <Text style={styles.cancel}>취소</Text>
      </Pressable>
      <Text pointerEvents="none" style={styles.headerTitle}>
        {title}
      </Text>
      <Pressable
        onPress={onAction}
        accessibilityRole="button"
        accessibilityLabel={action}
        hitSlop={8}
        style={styles.sheetSideEnd}>
        <Text style={action === '완료' ? styles.save : styles.clearAction}>{action}</Text>
      </Pressable>
    </View>
  );
}

const TILE = 104;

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
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingHorizontal: 20,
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
    color: palette.ink,
  },
  save: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.accent,
  },
  saveDisabled: {
    color: '#C4C2BC',
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
    gap: 18,
  },
  photoScroller: {
    flexGrow: 0,
    height: TILE,
    marginHorizontal: -20,
  },
  photos: {
    gap: 10,
    paddingHorizontal: 20,
  },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: palette.line,
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  cover: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(41, 50, 54, 0.55)',
  },
  coverLabel: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 13,
    color: '#FFFFFF',
  },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#D5D2CC',
    backgroundColor: 'transparent',
  },
  addCount: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  caption: {
    minHeight: 108,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#F4F2EE',
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  rows: {
    marginTop: 4,
  },
  row: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
  },
  rowText: {
    flex: 1,
    gap: 2,
    paddingVertical: 10,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '700',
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
  valueSide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
  },
  value: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  deleteButton: {
    marginTop: 28,
    alignItems: 'center',
    paddingVertical: 12,
  },
  deleteLabel: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.accent,
  },
  sheet: {
    gap: 16,
  },
  sheetHeader: {
    height: 48,
    justifyContent: 'center',
  },
  sheetSideStart: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  sheetSideEnd: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  clearAction: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  placeInput: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
    color: palette.ink,
  },
  bucketList: {
    maxHeight: 360,
  },
  bucketRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bucketText: {
    flex: 1,
    gap: 2,
  },
  bucketTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  bucketMeta: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    letterSpacing: -0.1,
    color: palette.muted,
  },
});
