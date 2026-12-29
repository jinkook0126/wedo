import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/components/auth/AuthProvider';
import { DateTimeField } from '@/components/calendar/DateTimeField';
import { CoverCropModal } from '@/components/home/CoverCropModal';
import { InviteShareSheet } from '@/components/home/InviteShareSheet';
import { AppIcon } from '@/components/ui/AppIcon';
import { FormSheet, SheetField, SheetInput, SheetLayout } from '@/components/ui/FormSheet';
import { palette, profileThemeColor, radius, shadow, spacing, profileThemes, type ProfileThemeId } from '@/constants/theme';
import { useCoupleDate } from '@/hooks/useCoupleDate';
import { useCalendarPushSetting } from '@/hooks/useCalendarPush';
import { useProfile } from '@/hooks/useProfile';
import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';
import { signedCoverUrl, uploadCover } from '@/lib/cover';
import {
  connectWithInviteCode,
  fetchActiveInviteCode,
  generateInviteCode,
  type InviteShareSettings,
} from '@/lib/invite';
import { fetchMyShareSettings, updateMyShareSettings } from '@/lib/share';
import { coupleQueryKeys, queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase';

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

type Editor = 'nickname' | 'birthday' | 'since' | null;

function normalizeCode(value: string) {
  return value.replace(/[\s·.\-]/g, '').toUpperCase();
}

function formatBirthday(date: Date) {
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function formatDotDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}.${month}.${day}`;
}

type ProfilePatch = {
  nickname?: string;
  theme?: string;
  birthday?: string | null;
  avatar_path?: string | null;
  cover_path?: string | null;
};

function textValue(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function accountName(metadata: Record<string, unknown>) {
  return textValue(metadata, ['name', 'full_name', 'preferred_username', 'nickname']);
}

function accountPhoto(metadata: Record<string, unknown>) {
  return textValue(metadata, ['avatar_url', 'picture', 'profile_image', 'profile_image_url']);
}

function isProfileThemeId(value: string): value is ProfileThemeId {
  return profileThemes.some((item) => item.id === value);
}

function parseDateKey(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function dateOnly(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const PROVIDER_LABELS: Record<string, string> = {
  kakao: '카카오',
  google: '구글',
  apple: '애플',
  naver: '네이버',
};

function providerLabel(session: { app_metadata?: Record<string, unknown>; identities?: { provider?: string }[] } | null | undefined) {
  const raw =
    (typeof session?.app_metadata?.provider === 'string' ? session.app_metadata.provider : '') ||
    session?.identities?.[0]?.provider ||
    '';
  const key = raw.replace(/^custom:/, '').toLowerCase();
  return PROVIDER_LABELS[key] ?? '';
}

function checkColor(hex: string) {
  const red = parseInt(hex.slice(1, 3), 16);
  const green = parseInt(hex.slice(3, 5), 16);
  const blue = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
  return luminance > 0.72 ? palette.ink : '#FFFFFF';
}

export default function MyPageScreen() {
  const { session, signOut } = useAuth();
  const queryClient = useQueryClient();
  const profileQuery = useProfile();
  const metadata = {
    ...(session?.user.identities?.[0]?.identity_data ?? {}),
    ...(session?.user.user_metadata ?? {}),
  };
  const email = session?.user.email ?? '';
  const signedInWith = providerLabel(session?.user);
  const [photoOverride, setPhotoOverride] = useState<string | null | undefined>(undefined);
  const [nicknameOverride, setNicknameOverride] = useState<string | null>(null);
  const [birthdayOverride, setBirthdayOverride] = useState<Date | null | undefined>(undefined);
  const push = useCalendarPushSetting();
  const [themeOverride, setThemeOverride] = useState<ProfileThemeId | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [copied, setCopied] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [connectShareOpen, setConnectShareOpen] = useState(false);
  const [settingsShareOpen, setSettingsShareOpen] = useState(false);
  const [inviteShares, setInviteShares] = useState<InviteShareSettings | null>(null);
  const [connectShares, setConnectShares] = useState<InviteShareSettings | null>(null);
  const [settingsShares, setSettingsShares] = useState<InviteShareSettings | null>(null);
  const [editor, setEditor] = useState<Editor>(null);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [coverMenu, setCoverMenu] = useState(false);
  const [coverOverride, setCoverOverride] = useState<{ path: string | null; uri: string | null } | null>(
    null,
  );
  const [cropUri, setCropUri] = useState<string | null>(null);
  const profile = profileQuery.data;
  const coupleId = profile?.coupleId;
  const coupleDate = useCoupleDate(coupleId);
  const since = coupleDate.data ? parseDateKey(coupleDate.data) : null;
  const [savingSince, setSavingSince] = useState(false);

  const saveSince = async (value: Date) => {
    if (!coupleId || savingSince) return;
    setSavingSince(true);
    setEditor(null);
    try {
      const { data, error } = await supabase
        .from('couples')
        .update({ started_on: dateOnly(value) })
        .eq('id', coupleId)
        .select('started_on')
        .single();
      if (error) throw error;
      const queryKey = queryKeys.coupleDate(coupleId);
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, data.started_on);
    } catch {
      Alert.alert('사귄 날짜를 저장하지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      setSavingSince(false);
    }
  };
  const paired = Boolean(profile?.paired);
  const partnerName = paired ? profile?.partner?.nickname.trim() || '상대' : null;
  const partnerPhoto = profile?.partner?.photoUrl ?? null;
  const partnerColor = profileThemeColor(profile?.partner?.theme);
  const nickname = nicknameOverride ?? (profile?.nickname || accountName(metadata) || '나');
  const birthday =
    birthdayOverride !== undefined
      ? birthdayOverride
      : profile?.birthday
        ? parseDateKey(profile.birthday)
        : null;
  const theme = themeOverride ?? (profile && isProfileThemeId(profile.theme) ? profile.theme : 'green');
  const photo =
    photoOverride !== undefined ? photoOverride : (profile?.photoUrl ?? accountPhoto(metadata) ?? null);
  const coverPath = coverOverride ? coverOverride.path : (profile?.coverPath ?? null);
  const coverUri = coverOverride ? coverOverride.uri : (profile?.coverUrl ?? null);
  const [coverSaving, setCoverSaving] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canConnect = normalizeCode(code).length > 0;
  useRefreshOnFocus(session?.user.id ? [queryKeys.profile(session.user.id)] : []);

  useEffect(() => {
    let cancelled = false;
    void fetchActiveInviteCode()
      .then((invite) => {
        if (!cancelled && invite) setInviteCode(invite.code);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  const refreshProfile = (userId: string) => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile(userId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.memos(userId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.todos(userId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.birthdays(userId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.calendar(userId) });
  };

  const saveProfile = (patch: ProfilePatch) => {
    const userId = session?.user.id;
    if (!userId) return;
    void supabase
      .from('profiles')
      .update(patch)
      .eq('user_id', userId)
      .then(({ error }) => {
        if (error) {
          if (patch.theme) setThemeOverride(null);
          Alert.alert('저장하지 못했어요', '잠시 후 다시 시도해 주세요.');
          return;
        }
        refreshProfile(userId);
      });
  };

  const markCopied = () => {
    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1600);
  };

  const applyPhoto = async (uri: string | undefined, mimeType?: string | null) => {
    const userId = session?.user.id;
    if (!uri || !userId) return;
    setPhotoOverride(uri);
    try {
      const avatarPath = await uploadAvatar(userId, uri, mimeType ?? null);
      saveProfile({ avatar_path: avatarPath });
    } catch {
      Alert.alert('사진을 저장하지 못했어요', '잠시 후 다시 시도해 주세요.');
    }
  };

  const pickFromLibrary = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('사진 보관함을 사용할 수 없어요', '설정에서 사진 접근을 허용해 주세요.');
        return null;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
      });
      if (result.canceled) return null;
      return result.assets[0] ?? null;
    } catch {
      return null;
    }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('카메라를 사용할 수 없어요', '설정에서 카메라 접근을 허용해 주세요.');
        return null;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 1,
      });
      if (result.canceled) return null;
      return result.assets[0] ?? null;
    } catch {
      return null;
    }
  };

  const choosePhoto = (action: 'library' | 'camera' | 'reset') => {
    setPhotoMenu(false);
    if (action === 'reset') {
      setPhotoOverride(null);
      saveProfile({ avatar_path: null });
      return;
    }
    setTimeout(() => {
      void (async () => {
        const asset = action === 'library' ? await pickFromLibrary() : await takePhoto();
        await applyPhoto(asset?.uri, asset?.mimeType);
      })();
    }, 280);
  };

  const saveCover = async (uri: string) => {
    const userId = session?.user.id;
    if (!userId) return;
    setCoverSaving(true);
    try {
      const nextPath = await uploadCover(userId, uri);
      const { error } = await supabase.from('profiles').update({ cover_path: nextPath }).eq('user_id', userId);
      if (error) throw error;
      const nextUrl = (await signedCoverUrl(nextPath)) ?? uri;
      setCoverOverride({ path: nextPath, uri: nextUrl });
      setCropUri(null);
      refreshProfile(userId);
    } catch {
      Alert.alert('대문 사진을 저장하지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      setCoverSaving(false);
    }
  };

  const chooseCover = (action: 'library' | 'camera' | 'reset') => {
    setCoverMenu(false);
    if (action === 'reset') {
      const userId = session?.user.id;
      setCoverOverride({ path: null, uri: null });
      if (!userId) return;
      void supabase
        .from('profiles')
        .update({ cover_path: null })
        .eq('user_id', userId)
        .then(({ error }) => {
          if (error) {
            Alert.alert('저장하지 못했어요', '잠시 후 다시 시도해 주세요.');
            return;
          }
          refreshProfile(userId);
        });
      return;
    }
    setTimeout(() => {
      void (async () => {
        const asset = action === 'library' ? await pickFromLibrary() : await takePhoto();
        if (asset?.uri) setCropUri(asset.uri);
      })();
    }, 280);
  };

  const closeCrop = useCallback(() => {
    if (!coverSaving) setCropUri(null);
  }, [coverSaving, setCropUri]);

  const copyInvite = async () => {
    if (!inviteCode) return;
    await Clipboard.setStringAsync(inviteCode);
    markCopied();
  };

  const loadShareSettings = (onLoaded: (shares: InviteShareSettings) => void) => {
    const userId = session?.user.id;
    if (!userId) return;
    void fetchMyShareSettings(userId)
      .then(onLoaded)
      .catch(() => {
        Alert.alert('공유 설정을 불러오지 못했어요', '잠시 후 다시 시도해 주세요.');
      });
  };

  const createInvite = () => {
    loadShareSettings((shares) => {
      setInviteShares(shares);
      setShareOpen(true);
    });
  };

  const openShareSettings = () => {
    loadShareSettings((shares) => {
      setSettingsShares(shares);
      setSettingsShareOpen(true);
    });
  };

  const connect = () => {
    const next = normalizeCode(code);
    if (!next) return;
    if (inviteCode && next === normalizeCode(inviteCode)) {
      setCodeError('내 코드는 입력할 수 없어요');
      return;
    }
    setCodeError('');
    loadShareSettings((shares) => {
      setConnectShares(shares);
      setConnectShareOpen(true);
    });
  };

  const exportData = async () => {
    const lines = [
      `닉네임: ${nickname}`,
      `이메일: ${email}`,
      ...(partnerName ? [`연결된 상대: ${partnerName}`] : []),
      `생일: ${birthday ? formatBirthday(birthday) : '없음'}`,
      ...(since ? [`사귄 날짜: ${formatDotDate(since)}`] : []),
    ];
    const message = lines.join('\n');
    try {
      await Share.share({ message });
    } catch {
      await Clipboard.setStringAsync(message);
    }
  };

  const confirmLogout = () => {
    Alert.alert('로그아웃할까요?', undefined, [
      { text: '취소', style: 'cancel' },
      {
        text: '로그아웃',
        style: 'destructive',
        onPress: () => {
          void signOut().catch(() => {
            Alert.alert('로그아웃하지 못했어요', '잠시 후 다시 시도해 주세요.');
          });
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}>
        <ProfileHeader
          name={nickname}
          color={profileThemeColor(theme)}
          photo={photo}
          onPickPhoto={() => setPhotoMenu(true)}
        />
        {partnerName ? (
          <PartnerCard name={partnerName} color={partnerColor} photo={partnerPhoto} />
        ) : profileQuery.isLoading ? null : (
          <InviteCard
            code={code}
            error={codeError}
            copied={copied}
            canConnect={canConnect}
            onChangeCode={(value) => {
              setCode(value);
              if (codeError) setCodeError('');
            }}
            inviteCode={inviteCode}
            onCopy={copyInvite}
            onGenerate={createInvite}
            onConnect={connect}
          />
        )}

        <Group label="내 정보">
          <Row label="닉네임" value={nickname} onPress={() => setEditor('nickname')} />
          <Row label="생일" value={birthday ? formatBirthday(birthday) : '선택 안 함'} onPress={() => setEditor('birthday')} />
          <ThemeRow
            value={theme}
            onChange={(next) => {
              setThemeOverride(next);
              saveProfile({ theme: next });
            }}
          />
        </Group>

        <Group label="설정">
          <Row
            label="대문 사진"
            value="변경"
            onPress={() => setCoverMenu(true)}
          />
          {push.supported && (push.failed ? (
            <Row label="일정 알림" value="다시 불러오기" onPress={() => void push.reload()} />
          ) : (
            <SwitchRow label="일정 알림" value={push.enabled} disabled={push.busy} onValueChange={push.toggle} />
          ))}
          <Row label="데이터 공유" value="변경" onPress={openShareSettings} />
          {partnerName ? (
            <Row
              label="사귄 날짜"
              value={
                savingSince ? '저장 중'
                  : coupleDate.isPending ? '불러오는 중'
                  : coupleDate.isError ? '다시 불러오기'
                  : since ? formatDotDate(since) : '선택 안 함'
              }
              onPress={() => {
                if (coupleDate.isError) void coupleDate.refetch();
                else if (!savingSince && !coupleDate.isPending) setEditor('since');
              }}
            />
          ) : null}
          <Row label="데이터 내보내기" onPress={exportData} last />
        </Group>

        <Group label="계정">
          <StaticRow label="이메일" value={email || '없음'} note={signedInWith} />
          <Row label="로그아웃" onPress={confirmLogout} chevron={false} last />
        </Group>
      </ScrollView>

      <InviteShareSheet
        visible={shareOpen}
        onClose={() => {
          setShareOpen(false);
          setInviteShares(null);
        }}
        confirmLabel="초대 코드 생성"
        pendingLabel="생성 중"
        errorTitle="초대 코드를 만들지 못했어요"
        errorMessage="잠시 후 다시 시도해 주세요."
        initialShares={inviteShares ?? undefined}
        onConfirm={async (shares) => {
          const invite = await generateInviteCode(shares);
          setInviteCode(invite.code);
          setCopied(false);
        }}
      />

      <InviteShareSheet
        visible={settingsShareOpen}
        onClose={() => {
          setSettingsShareOpen(false);
          setSettingsShares(null);
        }}
        confirmLabel="저장"
        pendingLabel="저장 중"
        errorTitle="공유 설정을 저장하지 못했어요"
        errorMessage="잠시 후 다시 시도해 주세요."
        initialShares={settingsShares ?? undefined}
        onConfirm={async (shares) => {
          const userId = session?.user.id;
          if (!userId) throw new Error('signed out');
          await updateMyShareSettings(userId, shares);
          for (const queryKey of coupleQueryKeys(userId)) {
            void queryClient.invalidateQueries({ queryKey });
          }
        }}
      />

      <InviteShareSheet
        visible={connectShareOpen}
        onClose={() => {
          setConnectShareOpen(false);
          setConnectShares(null);
        }}
        confirmLabel="연결하기"
        pendingLabel="연결 중"
        errorTitle="연결하지 못했어요"
        errorMessage="코드를 다시 확인해 주세요"
        inlineError
        initialShares={connectShares ?? undefined}
        onConfirm={async (shares) => {
          await connectWithInviteCode(normalizeCode(code), shares);
          setCode('');
          setCodeError('');
          const userId = session?.user.id;
          if (!userId) return;
          await Promise.all(
            coupleQueryKeys(userId).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
          );
        }}
      />

      <FormSheet visible={photoMenu} onClose={() => setPhotoMenu(false)}>
        <View style={styles.menu}>
          <MenuRow label="앨범에서 선택" onPress={() => choosePhoto('library')} />
          <MenuRow label="사진촬영" onPress={() => choosePhoto('camera')} />
          {photo ? <MenuRow label="기본 이미지로 변경" onPress={() => choosePhoto('reset')} /> : null}
          <MenuRow label="취소" onPress={() => setPhotoMenu(false)} last />
        </View>
      </FormSheet>

      <FormSheet visible={coverMenu} onClose={() => setCoverMenu(false)}>
        <View style={styles.menu}>
          <MenuRow label="앨범에서 선택" onPress={() => chooseCover('library')} />
          <MenuRow label="사진촬영" onPress={() => chooseCover('camera')} />
          {coverPath || coverUri ? (
            <MenuRow label="기본 이미지로 변경" onPress={() => chooseCover('reset')} />
          ) : null}
          <MenuRow label="취소" onPress={() => setCoverMenu(false)} last />
        </View>
      </FormSheet>

      <CoverCropModal
        uri={cropUri}
        visible={cropUri !== null}
        saving={coverSaving}
        onCancel={closeCrop}
        onConfirm={(uri) => {
          void saveCover(uri);
        }}
      />

      <FormSheet visible={editor !== null} onClose={() => setEditor(null)}>
        {editor === 'nickname' ? (
          <NicknameEditor
            initial={nickname}
            onClose={() => setEditor(null)}
            onSave={(value) => {
              setNicknameOverride(value);
              saveProfile({ nickname: value });
              setEditor(null);
            }}
          />
        ) : null}
        {editor === 'since' && paired ? (
          <DateEditor
            title="사귄 날짜"
            initial={since ?? new Date()}
            onClose={() => setEditor(null)}
            onSave={saveSince}
          />
        ) : null}
        {editor === 'birthday' ? (
          <DateEditor
            title="생일"
            initial={birthday ?? new Date(2000, 0, 1)}
            onClose={() => setEditor(null)}
            onSave={(value) => {
              setBirthdayOverride(value);
              saveProfile({ birthday: dateOnly(value) });
              setEditor(null);
            }}
          />
        ) : null}
      </FormSheet>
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

function ProfileHeader({
  name,
  color,
  photo,
  onPickPhoto,
}: {
  name: string;
  color: string;
  photo: string | null;
  onPickPhoto: () => void;
}) {
  return (
    <View style={styles.profile}>
      <Pressable
        onPress={onPickPhoto}
        accessibilityRole="button"
        accessibilityLabel="프로필 사진 바꾸기"
        style={styles.avatarButton}>
        <Avatar size={64} color={color} uri={photo} />
        <View style={styles.badge}>
          <AppIcon name="camera" color="#FFFFFF" size={12} />
        </View>
      </Pressable>
      <View style={styles.profileText}>
        <Text style={styles.profileName}>{name}</Text>
      </View>
    </View>
  );
}

function PartnerCard({ name, color, photo }: { name: string; color: string; photo: string | null }) {
  return (
    <View accessible accessibilityLabel={`${name}, 연결됨`} style={styles.partnerCard}>
      <Avatar size={44} color={color} uri={photo} />
      <View style={styles.partnerText}>
        <Text style={styles.partnerName}>{name}</Text>
        <Text style={styles.partnerStatus}>연결됨</Text>
      </View>
    </View>
  );
}

function InviteCard({
  code,
  error,
  copied,
  canConnect,
  onChangeCode,
  onCopy,
  onGenerate,
  onConnect,
  inviteCode,
}: {
  code: string;
  error: string;
  copied: boolean;
  canConnect: boolean;
  inviteCode: string;
  onChangeCode: (value: string) => void;
  onCopy: () => void;
  onGenerate: () => void;
  onConnect: () => void;
}) {
  return (
    <View style={styles.inviteCard}>
      <View style={styles.inviteIntro}>
        <Text style={styles.inviteTitle}>아직 연결된 상대가 없어요</Text>
        <Text style={styles.inviteSubtitle}>초대 코드를 만들거나, 받은 코드를 입력해 주세요</Text>
      </View>

      {inviteCode ? (
        <>
          <View
            accessible
            accessibilityLabel={`나의 초대 코드 ${inviteCode}`}
            style={styles.codePanel}>
            <Text style={styles.codeKicker}>나의 초대 코드</Text>
            <Text style={styles.codeValue}>{inviteCode}</Text>
            <Text style={styles.codeHint}>1시간 동안 유효해요</Text>
          </View>

          <Pressable
            onPress={onCopy}
            accessibilityRole="button"
            accessibilityLabel={copied ? '초대 코드를 복사했어요' : '초대 코드 복사'}
            style={({ pressed }) => [styles.copyButton, pressed && styles.pressed]}>
            <Text style={styles.copyLabel}>{copied ? '복사됨' : '복사'}</Text>
          </Pressable>
        </>
      ) : (
        <Pressable
          onPress={onGenerate}
          accessibilityRole="button"
          accessibilityLabel="초대 코드 생성"
          style={({ pressed }) => [styles.generateButton, pressed && styles.pressed]}>
          <Text style={styles.generateLabel}>초대 코드 생성</Text>
        </Pressable>
      )}

      <View style={styles.orRow}>
        <View style={styles.orLine} />
        <Text style={styles.orText}>또는</Text>
        <View style={styles.orLine} />
      </View>

      <TextInput
        value={code}
        onChangeText={onChangeCode}
        onSubmitEditing={onConnect}
        placeholder="상대방의 초대 코드 입력"
        placeholderTextColor={palette.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        spellCheck={false}
        maxLength={16}
        returnKeyType="done"
        style={styles.codeInput}
      />
      {error ? <Text style={styles.codeError}>{error}</Text> : null}

      <Pressable
        onPress={onConnect}
        disabled={!canConnect}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canConnect }}
        accessibilityLabel="연결하기"
        style={({ pressed }) => [
          styles.connectButton,
          !canConnect && styles.connectButtonOff,
          pressed && canConnect && styles.pressed,
        ]}>
        <Text style={[styles.connectLabel, !canConnect && styles.connectLabelOff]}>연결하기</Text>
      </Pressable>
    </View>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupLabel}>{label}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function StaticRow({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View
      style={[styles.row, styles.rowLine]}
      accessibilityLabel={note ? `${label}, ${value}, ${note}` : `${label}, ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.accountValue}>
        <Text style={styles.staticValue} numberOfLines={1}>
          {value}
        </Text>
        {note ? (
          <>
            <Text style={[styles.staticValue, styles.accountFixed]}>·</Text>
            <Text style={[styles.staticValue, styles.accountFixed]}>{note}</Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

function Row({
  label,
  value,
  onPress,
  last,
  chevron = true,
}: {
  label: string;
  value?: string;
  onPress: () => void;
  last?: boolean;
  chevron?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && styles.pressed]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowSide}>
        {value ? <Text style={styles.rowValue}>{value}</Text> : null}
        {chevron ? <AppIcon name="chevronRight" color={palette.muted} size={16} /> : null}
      </View>
    </Pressable>
  );
}

function SwitchRow({
  disabled,
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  disabled: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={[styles.row, styles.switchRow, styles.rowLine]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Switch
        disabled={disabled}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: palette.line, true: palette.accent }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={palette.line}
        accessibilityLabel={label}
        style={styles.switch}
      />
    </View>
  );
}

function ThemeRow({ value, onChange }: { value: ProfileThemeId; onChange: (id: ProfileThemeId) => void }) {
  return (
    <View style={[styles.row, styles.colorRow]}>
      <Text style={styles.rowLabel}>내 색상</Text>
      <View style={styles.dots} accessibilityRole="radiogroup">
        {profileThemes.map((item) => {
          const selected = item.id === value;
          return (
            <Pressable
              key={item.id}
              onPress={() => onChange(item.id)}
              accessibilityRole="radio"
              accessibilityLabel={`내 색상, ${item.label}`}
              accessibilityState={{ selected }}
              hitSlop={4}
              style={({ pressed }) => [styles.dot, { backgroundColor: item.color }, pressed && styles.pressed]}>
              {selected ? <AppIcon name="check" color={checkColor(item.color)} size={14} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Avatar({ size, color, uri }: { size: number; color: string; uri?: string | null }) {
  const avatarRadius = size / 2;
  if (uri) {
    return (
      <Image
        source={{ uri }}
        accessibilityIgnoresInvertColors
        style={{ width: size, height: size, borderRadius: avatarRadius, backgroundColor: color }}
      />
    );
  }
  return <View style={{ width: size, height: size, borderRadius: avatarRadius, backgroundColor: color }} />;
}

function NicknameEditor({
  initial,
  onClose,
  onSave,
}: {
  initial: string;
  onClose: () => void;
  onSave: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const trimmed = value.trim();
  const save = () => {
    if (trimmed) onSave(trimmed);
  };

  return (
    <SheetLayout title="닉네임" canSave={trimmed.length > 0} onClose={onClose} onSave={save}>
      <SheetField label="닉네임">
        <SheetInput
          value={value}
          onChangeText={setValue}
          autoFocus
          maxLength={12}
          returnKeyType="done"
          onSubmitEditing={save}
        />
      </SheetField>
    </SheetLayout>
  );
}

function DateEditor({
  title,
  initial,
  onClose,
  onSave,
}: {
  title: string;
  initial: Date;
  onClose: () => void;
  onSave: (value: Date) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <SheetLayout title={title} canSave onClose={onClose} onSave={() => onSave(value)}>
      <DateTimeField mode="date" value={value} onChange={setValue} accessibilityLabel={title} />
    </SheetLayout>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  content: {
    paddingTop: 12,
    paddingHorizontal: spacing.screen,
    paddingBottom: 32,
    gap: 22,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarButton: {
    width: 64,
    height: 64,
  },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: palette.bg,
    backgroundColor: '#1C1C1C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileText: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
    letterSpacing: -0.4,
    color: palette.ink,
  },
  partnerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  partnerText: {
    flex: 1,
    gap: 2,
  },
  partnerName: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  partnerStatus: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    color: palette.muted,
  },
  inviteCard: {
    gap: 14,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  inviteIntro: {
    gap: 4,
  },
  inviteTitle: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  inviteSubtitle: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    color: palette.muted,
  },
  codePanel: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 18,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#F8E8E0',
  },
  codeKicker: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: palette.muted,
  },
  codeValue: {
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 34,
    letterSpacing: 1,
    color: palette.accent,
  },
  codeHint: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: palette.muted,
  },
  generateButton: {
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  generateLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  copyButton: {
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#E6E1DA',
    backgroundColor: palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.ink,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  orLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.line,
  },
  orText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.muted,
  },
  codeInput: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#F4F1EC',
    fontSize: 15,
    fontWeight: '600',
    color: palette.ink,
    textAlign: 'center',
  },
  codeError: {
    marginTop: -6,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    textAlign: 'center',
    color: palette.accent,
  },
  connectButton: {
    height: 48,
    borderRadius: 14,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectButtonOff: {
    backgroundColor: '#E8E0D8',
  },
  connectLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  connectLabelOff: {
    color: '#A39E96',
  },
  group: {
    gap: 8,
  },
  groupLabel: {
    marginLeft: 4,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    color: palette.muted,
  },
  card: {
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  switchRow: {
    minHeight: 64,
    paddingVertical: 12,
  },
  switch: {
    alignSelf: 'center',
  },
  accountValue: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  accountFixed: {
    flexShrink: 0,
  },
  staticValue: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: palette.muted,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  rowSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  rowValue: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: palette.muted,
  },
  colorRow: {
    paddingVertical: 14,
    flexWrap: 'wrap',
  },
  dots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    maxWidth: 192,
    flexShrink: 1,
    rowGap: 12,
    alignItems: 'center',
    columnGap: 12,
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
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
  pressed: {
    opacity: 0.6,
  },
});
