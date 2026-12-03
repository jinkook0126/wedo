import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { palette, radius } from '@/constants/theme';

export const ACHIEVEMENT_TOAST_HEIGHT = 52;
export const ACHIEVEMENT_TOAST_BOTTOM = 12;

type Props = {
  onStory: () => void;
};

export function AchievementToast({ onStory }: Props) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(10));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY]);

  return (
    <Animated.View style={[styles.toast, { opacity, transform: [{ translateY }] }]} accessibilityRole="alert">
      <Text style={styles.label}>달성했어요</Text>
      <Pressable
        onPress={onStory}
        accessibilityRole="button"
        accessibilityLabel="스토리에 남기기"
        hitSlop={6}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
        <Text style={styles.actionLabel}>스토리에 남기기</Text>
        <AppIcon name="chevronRight" color={palette.accent} size={14} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: ACHIEVEMENT_TOAST_BOTTOM,
    height: ACHIEVEMENT_TOAST_HEIGHT,
    paddingLeft: 22,
    paddingRight: 18,
    borderRadius: radius.pill,
    backgroundColor: '#2A2422',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  pressed: {
    opacity: 0.7,
  },
  actionLabel: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.accent,
  },
});
