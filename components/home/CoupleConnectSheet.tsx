import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/components/auth/AuthProvider';
import { InviteShareSheet } from '@/components/home/InviteShareSheet';
import { FormSheet } from '@/components/ui/FormSheet';
import { palette, radius } from '@/constants/theme';
import {
  connectWithInviteCode,
  fetchActiveInviteCode,
  generateInviteCode,
  type InviteShareSettings,
} from '@/lib/invite';
import { fetchMyShareSettings } from '@/lib/share';

type Props = {
  visible: boolean;
  onClose: () => void;
  onConnected: () => void;
};

function normalizeCode(value: string) {
  return value.replace(/[\s·.\-]/g, '').toUpperCase();
}

export function CoupleConnectSheet({ visible, onClose, onConnected }: Props) {
  return (
    <FormSheet visible={visible} onClose={onClose}>
      <ConnectForm onConnected={onConnected} />
    </FormSheet>
  );
}

function ConnectForm({ onConnected }: { onConnected: () => void }) {
  const { session } = useAuth();
  const [inviteCode, setInviteCode] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [connectShareOpen, setConnectShareOpen] = useState(false);
  const [inviteShares, setInviteShares] = useState<InviteShareSettings | null>(null);
  const [connectShares, setConnectShares] = useState<InviteShareSettings | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canConnect = normalizeCode(code).length > 0;
  const displayCode = inviteCode.trim();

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

  const copyInvite = async () => {
    if (!inviteCode) return;
    await Clipboard.setStringAsync(inviteCode);
    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1600);
  };

  const loadShareSettings = (onLoaded: (shares: InviteShareSettings) => void) => {
    const userId = session?.user.id;
    if (!userId) return;
    void fetchMyShareSettings(userId)
      .then(onLoaded)
      .catch(() => {
        setError('공유 설정을 불러오지 못했어요');
      });
  };

  const openInviteShare = () => {
    loadShareSettings((shares) => {
      setInviteShares(shares);
      setShareOpen(true);
    });
  };

  const openConnectShare = () => {
    const next = normalizeCode(code);
    if (!next) return;
    if (inviteCode && next === normalizeCode(inviteCode)) {
      setError('내 코드는 입력할 수 없어요');
      return;
    }
    setError('');
    loadShareSettings((shares) => {
      setConnectShares(shares);
      setConnectShareOpen(true);
    });
  };

  return (
    <>
    <View style={styles.sheet}>
      <View style={styles.intro}>
        <Text style={styles.title}>커플 연결하기</Text>
        <Text style={styles.subtitle}>초대 코드를 만들거나, 받은 코드를 입력해 주세요</Text>
      </View>

      {displayCode ? (
        <>
          <View accessible accessibilityLabel={`내 초대 코드 ${inviteCode}`} style={styles.codePanel}>
            <Text style={styles.codeKicker}>내 초대 코드</Text>
            <Text style={styles.codeValue}>{displayCode}</Text>
            <Text style={styles.codeHint}>1시간 동안 유효해요</Text>
          </View>

          <Pressable
            onPress={() => {
              void copyInvite();
            }}
            accessibilityRole="button"
            accessibilityLabel={copied ? '초대 코드를 복사했어요' : '초대 코드 복사'}
            style={({ pressed }) => [styles.copyButton, pressed && styles.pressed]}>
            <Text style={styles.copyLabel}>{copied ? '복사됨' : '복사'}</Text>
          </Pressable>
        </>
      ) : (
        <Pressable
          onPress={openInviteShare}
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
        onChangeText={(value) => {
          setCode(value);
          if (error) setError('');
        }}
        onSubmitEditing={openConnectShare}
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
        onPress={openConnectShare}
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
        onConnected();
      }}
    />
    </>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: 14,
    paddingBottom: 8,
  },
  intro: {
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 24,
    letterSpacing: -0.36,
    color: palette.ink,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    textAlign: 'center',
    color: palette.muted,
  },
  codePanel: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 20,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#F8E8E0',
  },
  codeKicker: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: palette.accent,
  },
  codeValue: {
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 36,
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
  pressed: {
    opacity: 0.6,
  },
});
