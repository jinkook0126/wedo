import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FormSheet } from '@/components/ui/FormSheet';
import { palette, radius } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

type Props = {
  visible: boolean;
  inviteCode: string;
  onClose: () => void;
  onConnected: () => void;
};

function normalizeCode(value: string) {
  return value.replace(/[\s·.\-]/g, '').toUpperCase();
}

export function CoupleConnectSheet({ visible, inviteCode, onClose, onConnected }: Props) {
  return (
    <FormSheet visible={visible} onClose={onClose}>
      <ConnectForm inviteCode={inviteCode} onConnected={onConnected} />
    </FormSheet>
  );
}

function ConnectForm({
  inviteCode,
  onConnected,
}: {
  inviteCode: string;
  onConnected: () => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canConnect = normalizeCode(code).length > 0 && !connecting;
  const displayCode = inviteCode.trim();

  useEffect(() => {
    return () => {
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

  const connect = async () => {
    const next = normalizeCode(code);
    if (!next || connecting) return;
    if (inviteCode && next === normalizeCode(inviteCode)) {
      setError('내 코드는 입력할 수 없어요');
      return;
    }

    setConnecting(true);
    setError('');
    const { error: connectError } = await supabase.rpc('connect_with_invite_code', { code: next });
    setConnecting(false);
    if (connectError) {
      setError('연결하지 못했어요. 코드를 다시 확인해 주세요');
      return;
    }
    onConnected();
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.intro}>
        <Text style={styles.title}>커플 연결하기</Text>
        <Text style={styles.subtitle}>내 코드를 공유하거나, 받은 코드를 입력해 주세요</Text>
      </View>

      <View accessible accessibilityLabel={`내 초대 코드 ${inviteCode}`} style={styles.codePanel}>
        <Text style={styles.codeKicker}>내 초대 코드</Text>
        <Text style={styles.codeValue}>{displayCode || '------'}</Text>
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
        onSubmitEditing={() => {
          void connect();
        }}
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
        onPress={() => {
          void connect();
        }}
        disabled={!canConnect}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canConnect }}
        accessibilityLabel="연결하기"
        style={({ pressed }) => [
          styles.connectButton,
          !canConnect && styles.connectButtonOff,
          pressed && canConnect && styles.pressed,
        ]}>
        <Text style={[styles.connectLabel, !canConnect && styles.connectLabelOff]}>
          {connecting ? '연결 중' : '연결하기'}
        </Text>
      </Pressable>
    </View>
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
