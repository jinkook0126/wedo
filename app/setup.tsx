import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/components/auth/AuthProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { FormSheet } from '@/components/ui/FormSheet';
import { palette, radius, spacing } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

const NICKNAME_MAX = 5;

const THEMES = [
  { id: 'green', label: '초록', color: '#6E917C' },
  { id: 'blue', label: '하늘', color: '#7B8CC0' },
  { id: 'purple', label: '보라', color: '#8B78B4' },
  { id: 'gold', label: '노랑', color: '#C9A04A' },
  { id: 'teal', label: '청록', color: '#4A9A96' },
] as const;

type ThemeId = (typeof THEMES)[number]['id'];

function checkColor(hex: string) {
  const red = parseInt(hex.slice(1, 3), 16);
  const green = parseInt(hex.slice(3, 5), 16);
  const blue = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
  return luminance > 0.72 ? palette.ink : '#FFFFFF';
}

function formatBirthday(date: Date) {
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function dateOnly(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const AVATAR_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

function imageType(value: string | null | undefined) {
  if (!value) return null;
  const mime = value.split(';')[0]?.trim().toLowerCase();
  if (mime === 'image/jpg') return 'image/jpeg';
  return mime && AVATAR_TYPES[mime] ? mime : null;
}

function imageTypeFromName(name: string) {
  const path = name.split('?')[0]?.toLowerCase() ?? '';
  if (path.endsWith('.png')) return 'image/png';
  if (path.endsWith('.webp')) return 'image/webp';
  if (path.endsWith('.heic')) return 'image/heic';
  if (path.endsWith('.heif')) return 'image/heif';
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg';
  return null;
}

async function uploadAvatar(userId: string, uri: string, mimeHint: string | null) {
  const response = await fetch(uri);
  if (!response.ok) throw new Error('avatar fetch failed');
  const mime =
    imageType(mimeHint) ??
    imageType(response.headers.get('content-type')) ??
    imageTypeFromName(uri) ??
    'image/jpeg';
  const extension = AVATAR_TYPES[mime];
  if (!extension) throw new Error('avatar type');
  const body = await response.arrayBuffer();
  const path = `${userId}/avatar.${extension}`;
  const { error } = await supabase.storage.from('avatars').upload(path, body, {
    contentType: mime,
    upsert: true,
  });
  if (error) throw error;
  return path;
}

function textValue(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function nameValue(value: unknown) {
  if (typeof value === 'string') return value.trim();
  if (!value || typeof value !== 'object') return '';
  const record = value as Record<string, unknown>;
  const given = textValue(record, ['firstName', 'given_name', 'givenName']);
  const family = textValue(record, ['lastName', 'family_name', 'familyName']);
  return [given, family].filter(Boolean).join(' ').trim();
}

function profileDefaults(metadata: Record<string, unknown>) {
  const name =
    textValue(metadata, ['name', 'full_name', 'preferred_username', 'nickname']) ||
    nameValue(metadata.name) ||
    nameValue(metadata.full_name);
  const photo = textValue(metadata, [
    'avatar_url',
    'picture',
    'profile_image',
    'profile_image_url',
  ]);
  return {
    nickname: name.slice(0, NICKNAME_MAX),
    photo: photo || null,
  };
}

export default function SetupScreen() {
  const { session, createProfile, signOut } = useAuth();
  const defaults = profileDefaults({
    ...(session?.user.identities?.[0]?.identity_data ?? {}),
    ...(session?.user.user_metadata ?? {}),
  });
  const [photo, setPhoto] = useState<string | null>(defaults.photo);
  const [photoType, setPhotoType] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [nickname, setNickname] = useState(defaults.nickname);
  const [theme, setTheme] = useState<ThemeId>('green');
  const [birthday, setBirthday] = useState<Date | null>(null);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const savingRef = useRef(false);
  const selected = THEMES.find((item) => item.id === theme) ?? THEMES[0];
  const showingPhoto = Boolean(photo) && !photoFailed;
  const initial = Array.from(nickname.trim())[0] ?? '';

  const applyPhoto = (uri: string | undefined, mimeType?: string | null) => {
    if (!uri) return;
    setPhotoFailed(false);
    setPhotoType(mimeType ?? null);
    setPhoto(uri);
  };

  const pickFromLibrary = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (result.canceled) return;
      applyPhoto(result.assets[0]?.uri, result.assets[0]?.mimeType);
    } catch {
      return;
    }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('카메라를 사용할 수 없어요', '설정에서 카메라 접근을 허용해 주세요.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (result.canceled) return;
      applyPhoto(result.assets[0]?.uri, result.assets[0]?.mimeType);
    } catch {
      return;
    }
  };

  const choosePhoto = (action: 'library' | 'camera' | 'reset') => {
    setPhotoMenu(false);
    if (action === 'reset') {
      setPhotoFailed(false);
      setPhotoType(null);
      setPhoto(null);
      return;
    }
    setTimeout(() => {
      void (action === 'library' ? pickFromLibrary() : takePhoto());
    }, 280);
  };

  const logout = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      savingRef.current = false;
      setSigningOut(false);
      Alert.alert('로그아웃하지 못했어요', '잠시 후 다시 시도해 주세요.');
    }
  };

  const confirmLogout = () => {
    if (savingRef.current) return;
    Alert.alert('로그아웃할까요?', undefined, [
      { text: '취소', style: 'cancel' },
      { text: '로그아웃', style: 'destructive', onPress: () => void logout() },
    ]);
  };

  const complete = async () => {
    const name = nickname.trim();
    if (!name) {
      Alert.alert('닉네임을 입력해 주세요');
      return;
    }
    if (savingRef.current) return;
    const userId = session?.user.id;
    if (!userId) {
      Alert.alert('가입을 마치지 못했어요', '다시 로그인해 주세요.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const avatarPath = showingPhoto && photo ? await uploadAvatar(userId, photo, photoType) : null;
      await createProfile({
        nickname: name,
        theme,
        birthday: birthday ? dateOnly(birthday) : null,
        avatarPath,
      });
    } catch {
      Alert.alert('가입을 마치지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text style={styles.title}>어떻게 불러 드릴까요?</Text>
          <Text style={styles.subtitle}>상대방에게도 이 이름과 색으로 보여요</Text>
        </View>

        <View style={styles.avatarButton}>
          <Pressable
            onPress={() => setPhotoMenu(true)}
            accessibilityRole="button"
            accessibilityLabel="프로필 사진 바꾸기"
            style={styles.avatarHit}>
            <View style={[styles.avatar, { backgroundColor: selected.color }]}>
              {showingPhoto ? (
                <Image
                  source={{ uri: photo ?? undefined }}
                  accessibilityIgnoresInvertColors
                  resizeMode="cover"
                  style={styles.avatarImage}
                  onError={() => setPhotoFailed(true)}
                />
              ) : (
                <Text style={[styles.initial, { color: checkColor(selected.color) }]}>{initial}</Text>
              )}
            </View>
            <View style={styles.badge}>
              <AppIcon name="camera" color="#FFFFFF" size={14} />
            </View>
          </Pressable>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>닉네임</Text>
          <View style={styles.inputRow}>
            <TextInput
              value={nickname}
              onChangeText={(value) => setNickname(value.slice(0, NICKNAME_MAX))}
              maxLength={NICKNAME_MAX}
              placeholder="닉네임"
              placeholderTextColor="#C2BEB6"
              style={styles.input}
              accessibilityLabel="닉네임"
            />
            <Text style={styles.counter}>
              {nickname.length} / {NICKNAME_MAX}
            </Text>
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>테마 색</Text>
          <View style={styles.dots} accessibilityRole="radiogroup">
            {THEMES.map((item) => {
              const active = item.id === theme;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setTheme(item.id)}
                  accessibilityRole="radio"
                  accessibilityLabel={`${item.label} 테마`}
                  accessibilityState={{ selected: active }}
                  hitSlop={4}
                  style={[styles.dot, { backgroundColor: item.color }]}>
                  {active ? <AppIcon name="check" color={checkColor(item.color)} size={16} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.previewRow}>
          <Text style={styles.previewLabel}>미리 보기</Text>
          <View style={styles.chip}>
            <View style={[styles.chipDot, { backgroundColor: selected.color }]} />
            <Text style={styles.chipName} numberOfLines={1}>
              {nickname.trim() || '닉네임'}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <BirthdayRow value={birthday} onChange={setBirthday} />
      </ScrollView>

      <FormSheet visible={photoMenu} onClose={() => setPhotoMenu(false)}>
        <View style={styles.menu}>
          <MenuRow label="앨범에서 선택" onPress={() => choosePhoto('library')} />
          <MenuRow label="사진촬영" onPress={() => choosePhoto('camera')} />
          {showingPhoto ? (
            <MenuRow label="기본 이미지로 변경" onPress={() => choosePhoto('reset')} />
          ) : null}
          <MenuRow label="취소" onPress={() => setPhotoMenu(false)} last />
        </View>
      </FormSheet>

      <View style={styles.footer}>
        <Pressable
          onPress={() => void complete()}
          disabled={saving || signingOut}
          accessibilityRole="button"
          accessibilityLabel="시작하기"
          accessibilityState={{ disabled: saving || signingOut, busy: saving }}
          style={({ pressed }) => [styles.start, (pressed || saving || signingOut) && styles.pressed]}>
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.startLabel}>시작하기</Text>
          )}
        </Pressable>
        <Pressable
          onPress={confirmLogout}
          disabled={saving || signingOut}
          accessibilityRole="button"
          accessibilityLabel="로그아웃"
          accessibilityState={{ disabled: saving || signingOut, busy: signingOut }}
          style={({ pressed }) => [styles.logout, pressed && styles.pressed]}>
          {signingOut ? (
            <ActivityIndicator color="#9A968E" />
          ) : (
            <Text style={styles.logoutLabel}>로그아웃</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function MenuRow({ label, onPress, last }: { label: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.menuRow, !last && styles.menuLine, pressed && styles.pressed]}>
      <Text style={styles.menuLabel}>{label}</Text>
    </Pressable>
  );
}

function BirthdayRow({ value, onChange }: { value: Date | null; onChange: (date: Date) => void }) {
  const [open, setOpen] = useState(false);
  const current = value ?? new Date(2000, 0, 1);
  const label = value ? formatBirthday(value) : '입력';

  const choose = (date: Date) => {
    onChange(date);
    setOpen(false);
  };

  return (
    <View>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={value ? `생일 ${label}` : '생일 입력'}
        style={({ pressed }) => [styles.birthday, pressed && styles.pressed]}>
        <View style={styles.birthdayText}>
          <Text style={styles.birthdayTitle}>생일 선택</Text>
          <Text style={styles.birthdayHint}>입력하면 상대 달력에 기념일로 보여요</Text>
        </View>
        <View style={styles.birthdaySide}>
          <Text style={styles.birthdayAction}>{label}</Text>
          <AppIcon name="chevronRight" color="#B7B3AC" size={16} />
        </View>
      </Pressable>
      {open && Platform.OS === 'ios' ? (
        <DateTimePicker
          value={current}
          mode="date"
          display="spinner"
          locale="ko_KR"
          accentColor={palette.accent}
          onValueChange={(_, date) => onChange(date)}
        />
      ) : null}
      {open && Platform.OS === 'android' ? (
        <DateTimePicker
          value={current}
          mode="date"
          accentColor={palette.accent}
          positiveButton={{ label: '확인' }}
          negativeButton={{ label: '취소' }}
          style={styles.dialogHost}
          onValueChange={(_, date) => choose(date)}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F7F4F0',
  },
  content: {
    paddingTop: 28,
    paddingHorizontal: spacing.screen,
    paddingBottom: 24,
  },
  intro: {
    gap: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 32,
    letterSpacing: -0.5,
    color: palette.ink,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: '#9A968E',
  },
  avatarButton: {
    alignSelf: 'center',
    width: 104,
    height: 104,
    marginTop: 36,
    marginBottom: 32,
  },
  avatarHit: {
    width: 104,
    height: 104,
  },
  avatar: {
    width: 104,
    height: 104,
    borderRadius: 52,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 104,
    height: 104,
  },
  initial: {
    fontSize: 40,
    fontWeight: '800',
    lineHeight: 48,
  },
  menu: {
    paddingTop: 8,
  },
  menuRow: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  menuLabel: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    color: palette.ink,
  },
  badge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: '#F7F4F0',
    backgroundColor: '#1C1C1C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: {
    gap: 10,
    marginBottom: 26,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    color: '#9A968E',
  },
  inputRow: {
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4DFD6',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  input: {
    flex: 1,
    padding: 0,
    fontSize: 16,
    fontWeight: '600',
    color: palette.ink,
  },
  counter: {
    fontSize: 13,
    fontWeight: '500',
    color: '#B7B3AC',
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  dot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E6E1DA',
  },
  previewRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  previewLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: palette.ink,
  },
  chip: {
    maxWidth: '60%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 8,
    paddingRight: 14,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: '#F1EEE8',
  },
  chipDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  chipName: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
    color: palette.ink,
  },
  birthday: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
  },
  birthdayText: {
    flex: 1,
    gap: 4,
  },
  birthdayTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    color: palette.ink,
  },
  birthdayHint: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    color: '#9A968E',
  },
  birthdaySide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  birthdayAction: {
    fontSize: 14,
    fontWeight: '500',
    color: '#B7B3AC',
  },
  footer: {
    paddingHorizontal: spacing.screen,
    paddingBottom: 8,
  },
  start: {
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  logout: {
    alignSelf: 'center',
    marginTop: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9A968E',
  },
  pressed: {
    opacity: 0.7,
  },
  dialogHost: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
});
