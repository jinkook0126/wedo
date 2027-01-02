import { useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { DateTimeField } from '@/components/calendar/DateTimeField';
import { AppIcon } from '@/components/ui/AppIcon';
import { SheetLayout } from '@/components/ui/FormSheet';
import { palette, radius, shadow } from '@/constants/theme';

export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={settingsStyles.group}>
      <Text style={settingsStyles.groupLabel}>{label}</Text>
      <View style={settingsStyles.card}>{children}</View>
    </View>
  );
}

export function Row({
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
      style={({ pressed }) => [settingsStyles.row, !last && settingsStyles.rowLine, pressed && settingsStyles.pressed]}>
      <Text style={settingsStyles.rowLabel}>{label}</Text>
      <View style={settingsStyles.rowSide}>
        {value ? <Text style={settingsStyles.rowValue}>{value}</Text> : null}
        {chevron ? <AppIcon name="chevronRight" color={palette.muted} size={16} /> : null}
      </View>
    </Pressable>
  );
}

export function Avatar({ size, color, uri }: { size: number; color: string; uri?: string | null }) {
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

export function DateEditor({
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

export const settingsStyles = StyleSheet.create({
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
  pressed: {
    opacity: 0.6,
  },
});
