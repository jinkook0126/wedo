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
import { waitForPlacePick } from '@/lib/place-search-session';
import {
  currentPlace,
  hasPhotoLocation,
  resolvePickedPhoto,
  storyPlaceFromPhotos,
  type DraftPhoto,
  type PlacePick,
} from '@/lib/photo-location';

import { LocationAddSheet } from './LocationAddSheet';
import { useStories } from './StoriesProvider';
import { TagPickerSheet } from './TagPickerSheet';

const MAX_PHOTOS = 10;

type Picker = 'tag' | 'location' | 'bucket' | null;

type StoryEditorProps = { postId?: string; initialBucketId?: string };

export function StoryEditor({ postId, initialBucketId }: StoryEditorProps) {
  const navigation = useNavigation();
  const { posts, tags, addPost, updatePost, removePost, loading } = useStories();
  const { items: bucketItems } = useBuckets();
  const post = postId ? posts.find((item) => item.id === postId) : undefined;
  const removed = useRef(false);

  const [photos, setPhotos] = useState<DraftPhoto[]>(() =>
    (post?.photoItems ?? []).map((photo) => ({
      uri: photo.uri,
      storagePath: photo.storagePath,
      latitude: photo.latitude,
      longitude: photo.longitude,
      place: photo.place,
      locationSource: photo.locationSource,
    })),
  );
  const [saving, setSaving] = useState(false);
  const [caption, setCaption] = useState(() => post?.caption ?? '');
  const [date, setDate] = useState(() => (post ? dateFromKey(post.date) : new Date()));
  const [tagId, setTagId] = useState<string | null>(() => post?.tagId ?? null);
  const originalBucketId = post?.bucketId ?? initialBucketId ?? null;
  const [bucketId, setBucketId] = useState<string | null>(originalBucketId);
  const [picker, setPicker] = useState<Picker>(null);
  const [locating, setLocating] = useState(false);
  const [locationTargets, setLocationTargets] = useState<number[]>([]);
  const photosRef = useRef(photos);
  const locationTargetsRef = useRef<number[]>([]);

  const tag = tags.find((item) => item.id === tagId);
  const bucket = bucketItems.find((item) => item.id === bucketId);
  const canSave = photos.length > 0 && !saving;
  const dateKey = toDateKey(date);
  const locatedCount = photos.filter(hasPhotoLocation).length;
  const missingPhotos = photos.flatMap((photo, index) =>
    hasPhotoLocation(photo) ? [] : [{ photo, index }],
  );
  const place = storyPlaceFromPhotos(photos, post?.place ?? '');
  const dirty =
    photos.map((photo) => photo.uri).join('|') !== (post?.photos ?? []).join('|') ||
    caption !== (post?.caption ?? '') ||
    dateKey !== (post?.date ?? toDateKey(new Date())) ||
    place !== (post?.place ?? '') ||
    tagId !== (post?.tagId ?? null) ||
    bucketId !== originalBucketId;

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
    if (!postId || loading || post || removed.current) return;
    router.back();
  }, [loading, postId, post]);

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
    photosRef.current = photos;
  }, [photos]);

  const pickPhotos = async () => {
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      orderedSelection: true,
      quality: 0.8,
      exif: true,
    });
    if (result.canceled) return;
    const picked = await Promise.all(result.assets.map((asset) => resolvePickedPhoto(asset)));
    setPhotos((prev) => [...prev, ...picked].slice(0, MAX_PHOTOS));
  };

  const setTargets = (indexes: number[]) => {
    locationTargetsRef.current = indexes;
    setLocationTargets(indexes);
  };

  const missingIndexes = (list: DraftPhoto[]) =>
    list.flatMap((photo, index) => (hasPhotoLocation(photo) ? [] : [index]));

  const openLocationSheet = (photoIndex?: number) => {
    const missing = missingIndexes(photos);
    if (missing.length === 0) return;
    const initial =
      photoIndex != null && missing.includes(photoIndex)
        ? [photoIndex]
        : missing.length === 1
          ? missing
          : [];
    setTargets(initial);
    setPicker('location');
  };

  const toggleLocationTarget = (index: number) => {
    setTargets(
      locationTargetsRef.current.includes(index)
        ? locationTargetsRef.current.filter((item) => item !== index)
        : [...locationTargetsRef.current, index],
    );
  };

  const toggleAllLocationTargets = () => {
    const missing = missingPhotos.map((item) => item.index);
    setTargets(locationTargets.length === missing.length ? [] : missing);
  };

  const applyPlace = (picked: PlacePick) => {
    const targets = new Set(locationTargetsRef.current);
    if (targets.size === 0) return;
    const next = photosRef.current.map((photo, index) =>
      targets.has(index)
        ? {
            ...photo,
            latitude: picked.latitude,
            longitude: picked.longitude,
            place: picked.name,
            locationSource: 'manual' as const,
          }
        : photo,
    );
    photosRef.current = next;
    setPhotos(next);
    const remaining = missingIndexes(next);
    if (remaining.length === 0) {
      setTargets([]);
      setPicker(null);
      return;
    }
    setTargets(remaining.length === 1 ? remaining : []);
    setPicker('location');
  };

  const useCurrentLocation = async () => {
    if (locationTargetsRef.current.length === 0) return;
    setLocating(true);
    try {
      const picked = await currentPlace();
      if (!picked) {
        Alert.alert('위치 권한이 필요해요', '현재 위치를 쓰려면 위치 접근을 허용해 주세요.');
        return;
      }
      applyPlace(picked);
    } catch {
      Alert.alert('현재 위치를 가져오지 못했어요');
    } finally {
      setLocating(false);
    }
  };

  const searchPlace = async () => {
    if (locationTargetsRef.current.length === 0) return;
    setPicker(null);
    const pendingPick = waitForPlacePick();
    router.push('/story/place-search');
    const picked = await pendingPick;
    if (picked) applyPlace(picked);
  };

  const save = async (completeBucket: boolean) => {
    if (!canSave) return;
    const draft = {
      photos,
      caption: caption.trim(),
      date: dateKey,
      tagId,
      bucketId,
      completeBucket,
    };
    setSaving(true);
    try {
      if (post) await updatePost(post.id, draft);
      else await addPost(draft);
      router.back();
    } catch {
      Alert.alert('저장하지 못했어요', '잠시 후 다시 시도해 주세요');
    } finally {
      setSaving(false);
    }
  };

  const requestSave = () => {
    if (!canSave) return;
    if (bucketId && !bucket && bucketId !== post?.bucketId) {
      Alert.alert('버킷리스트 항목을 찾을 수 없어요', '연결할 항목을 다시 선택해 주세요.');
      return;
    }
    if (!bucket || bucket.done || bucket.id === post?.bucketId) {
      void save(false);
      return;
    }

    const question = '이 버킷리스트를 달성으로 표시할까요?';
    const message = `‘${bucket.title}’의 달성일은 오늘로 기록돼요.`;
    if (Platform.OS === 'web') {
      void save(window.confirm(`${question}\n${message}\n취소하면 스토리만 연결돼요.`));
      return;
    }
    Alert.alert(question, message, [
      { text: '연결만 하기', onPress: () => void save(false) },
      { text: '달성으로 표시', onPress: () => void save(true) },
    ]);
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
          void removePost(post.id)
            .then(() => router.dismissTo('/story'))
            .catch(() => {
              removed.current = false;
              Alert.alert('삭제하지 못했어요', '잠시 후 다시 시도해 주세요');
            });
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
          onPress={requestSave}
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
            {photos.map((photo, index) => {
              const located = hasPhotoLocation(photo);
              return (
                <Pressable
                  key={`${photo.uri}-${index}`}
                  onPress={() => {
                    if (!located) openLocationSheet(index);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    located ? `사진 ${index + 1}` : `사진 ${index + 1}, 위치 추가`
                  }
                  style={styles.tile}>
                  <Image source={{ uri: photo.uri }} style={styles.thumb} accessibilityIgnoresInvertColors />
                  <View
                    style={[styles.locationBadge, located ? styles.locationOn : styles.locationOff]}
                    pointerEvents="none">
                    <AppIcon name={located ? 'location' : 'help'} color="#FFFFFF" size={10} />
                  </View>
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
                </Pressable>
              );
            })}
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

          {photos.length > 0 && (
            <View style={styles.locationCard}>
              <View style={styles.locationHead}>
                <View style={styles.locationTitle}>
                  <AppIcon name="location" color={palette.ink} size={16} />
                  <Text style={styles.locationLabel}>위치 정보</Text>
                </View>
                <Text style={styles.locationCount}>
                  {locatedCount} / {photos.length}장 위치 확인
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${photos.length === 0 ? 0 : (locatedCount / photos.length) * 100}%` },
                  ]}
                />
              </View>
              {missingPhotos.length > 0 ? (
                <View style={styles.locationFoot}>
                  <Text style={styles.locationMissing}>위치 없는 사진 {missingPhotos.length}장</Text>
                  <Pressable
                    onPress={() => openLocationSheet()}
                    accessibilityRole="button"
                    accessibilityLabel="위치 추가하기"
                    hitSlop={6}
                    style={({ pressed }) => [styles.locationAdd, pressed && { opacity: 0.6 }]}>
                    <Text style={styles.locationAddLabel}>위치 추가하기</Text>
                    <AppIcon name="chevronRight" color={palette.muted} size={14} />
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.locationDone} numberOfLines={1}>
                  {place || '모든 사진에 위치가 있어요'}
                </Text>
              )}
            </View>
          )}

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
              <Text style={styles.rowLabel}>날짜</Text>
              <DateTimeField mode="date" value={date} onChange={setDate} accessibilityLabel="날짜" />
            </View>
            <LinkRow
              label="앨범"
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
      <LocationAddSheet
        visible={picker === 'location'}
        photos={missingPhotos}
        selectedIndexes={locationTargets}
        busy={locating}
        onClose={() => setPicker(null)}
        onToggle={toggleLocationTarget}
        onToggleAll={toggleAllLocationTargets}
        onUseCurrent={useCurrentLocation}
        onSearch={searchPlace}
        onSkip={() => setPicker(null)}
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
  locationBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationOn: {
    backgroundColor: palette.green,
  },
  locationOff: {
    backgroundColor: '#8E9493',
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
  locationCard: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: palette.surface,
    gap: 10,
  },
  locationHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  locationTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locationLabel: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  locationCount: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: palette.track,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: palette.green,
  },
  locationFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  locationMissing: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  locationAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  locationAddLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  locationDone: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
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
  rowLabel: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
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
  sheetHeader: {
    height: 48,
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
