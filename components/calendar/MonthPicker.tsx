import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { palette, radius, typography } from '@/constants/theme';

const MONTHS = Array.from({ length: 12 }, (_, index) => `${index + 1}월`);

type Anchor = { x: number; y: number; width: number; height: number };

type Props = {
  year: number;
  month: number;
  anchor: Anchor;
  frame: { width: number; height: number };
  onClose: () => void;
  onSelect: (year: number, month: number) => void;
};

export function MonthPicker({ year, month, anchor, frame, onClose, onSelect }: Props) {
  const [viewYear, setViewYear] = useState(year);
  const width = Math.min(300, frame.width - 24);
  let left = anchor.x;
  if (left + width > frame.width - 12) left = frame.width - 12 - width;
  if (left < 12) left = 12;
  const top = anchor.y + anchor.height + 8;

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="연월 선택 닫기" />
      <View style={[styles.card, { top, left, width }]}>
        <View style={styles.yearRow}>
          <Pressable
            onPress={() => setViewYear((current) => current - 1)}
            accessibilityRole="button"
            accessibilityLabel="이전 해"
            hitSlop={8}
            style={({ pressed }) => [styles.yearButton, pressed && styles.pressed]}>
            <AppIcon name="chevronLeft" color={palette.ink} size={16} />
          </Pressable>
          <Text style={styles.year}>{viewYear}년</Text>
          <Pressable
            onPress={() => setViewYear((current) => current + 1)}
            accessibilityRole="button"
            accessibilityLabel="다음 해"
            hitSlop={8}
            style={({ pressed }) => [styles.yearButton, pressed && styles.pressed]}>
            <AppIcon name="chevronRight" color={palette.ink} size={16} />
          </Pressable>
        </View>
        <View style={styles.months}>
          {Array.from({ length: 4 }, (_, row) => (
            <View key={row} style={styles.monthRow}>
              {MONTHS.slice(row * 3, row * 3 + 3).map((label, column) => {
                const index = row * 3 + column;
                const selected = viewYear === year && index === month;
                return (
                  <Pressable
                    key={label}
                    onPress={() => onSelect(viewYear, index)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${viewYear}년 ${label}`}
                    style={[styles.month, selected && styles.monthSelected]}>
                    <Text style={[styles.monthLabel, selected && styles.monthLabelSelected]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    padding: 16,
    borderRadius: 22,
    backgroundColor: palette.surface,
    boxShadow: '0px 10px 28px rgba(35, 45, 40, 0.16)',
    elevation: 8,
    gap: 14,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  yearButton: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  year: {
    ...typography.heading,
  },
  months: {
    gap: 8,
  },
  monthRow: {
    flexDirection: 'row',
    gap: 8,
  },
  month: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: palette.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthSelected: {
    borderColor: palette.accent,
    backgroundColor: palette.surface,
  },
  monthLabel: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  monthLabelSelected: {
    color: palette.accent,
  },
  pressed: {
    opacity: 0.6,
  },
});
