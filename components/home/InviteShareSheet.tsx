import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { FormSheet } from '@/components/ui/FormSheet';
import { palette, radius } from '@/constants/theme';
import type { InviteShareSettings } from '@/lib/invite';
import { DEFAULT_SHARES } from '@/lib/share';

const SHARE_ITEMS: { key: keyof InviteShareSettings; label: string }[] = [
  { key: 'todos', label: '할 일' },
  { key: 'buckets', label: '버킷리스트' },
  { key: 'memos', label: '메모' },
  { key: 'calendar', label: '일정' },
  { key: 'stories', label: '스토리' },
];

type Props = {
  visible: boolean;
  onClose: () => void;
  confirmLabel: string;
  pendingLabel: string;
  errorTitle: string;
  errorMessage: string;
  inlineError?: boolean;
  initialShares?: InviteShareSettings;
  onConfirm: (shares: InviteShareSettings) => Promise<void>;
};

export function InviteShareSheet({
  visible,
  onClose,
  confirmLabel,
  pendingLabel,
  errorTitle,
  errorMessage,
  inlineError = false,
  initialShares,
  onConfirm,
}: Props) {
  return (
    <FormSheet visible={visible} onClose={onClose}>
      <ShareForm
        confirmLabel={confirmLabel}
        pendingLabel={pendingLabel}
        errorTitle={errorTitle}
        errorMessage={errorMessage}
        inlineError={inlineError}
        initialShares={initialShares}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    </FormSheet>
  );
}

function ShareForm({
  confirmLabel,
  pendingLabel,
  errorTitle,
  errorMessage,
  inlineError,
  initialShares,
  onClose,
  onConfirm,
}: {
  confirmLabel: string;
  pendingLabel: string;
  errorTitle: string;
  errorMessage: string;
  inlineError: boolean;
  initialShares?: InviteShareSettings;
  onClose: () => void;
  onConfirm: (shares: InviteShareSettings) => Promise<void>;
}) {
  const [shares, setShares] = useState<InviteShareSettings>(initialShares ?? DEFAULT_SHARES);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await onConfirm(shares);
      onClose();
    } catch (caught) {
      const message =
        caught instanceof Error && caught.message.trim() ? caught.message : errorMessage;
      if (inlineError) setError(message);
      else Alert.alert(errorTitle, errorMessage);
    } finally {
      setPending(false);
    }
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.intro}>
        <Text style={styles.title}>공유할 데이터</Text>
        <Text style={styles.subtitle}>상대방과 함께 볼 항목을 골라 주세요</Text>
      </View>

      <View style={styles.card}>
        {SHARE_ITEMS.map((item, index) => (
          <View
            key={item.key}
            style={[styles.row, index < SHARE_ITEMS.length - 1 && styles.rowLine]}>
            <Text style={styles.rowLabel}>{item.label}</Text>
            <Switch
              value={shares[item.key]}
              onValueChange={(value) => {
                setShares((current) => ({ ...current, [item.key]: value }));
              }}
              trackColor={{ false: palette.line, true: palette.accent }}
              thumbColor="#FFFFFF"
              ios_backgroundColor={palette.line}
              accessibilityLabel={`${item.label} 공유`}
            />
          </View>
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        onPress={() => {
          void confirm();
        }}
        disabled={pending}
        accessibilityRole="button"
        accessibilityState={{ disabled: pending }}
        accessibilityLabel={confirmLabel}
        style={({ pressed }) => [styles.generateButton, pressed && !pending && styles.pressed]}>
        <Text style={styles.generateLabel}>{pending ? pendingLabel : confirmLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: 16,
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
  card: {
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    backgroundColor: palette.bg,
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
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  error: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    textAlign: 'center',
    color: palette.accent,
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
  pressed: {
    opacity: 0.6,
  },
});
