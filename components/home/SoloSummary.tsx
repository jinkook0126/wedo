import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { palette, radius } from '@/constants/theme';

const AVATAR_SIZE = 36;
const RING_SIZE = 42;

type Props = {
  nickname: string;
  photo: string | null;
  themeColor: string;
  onConnect: () => void;
};

export function SoloSummary({ nickname, photo, themeColor, onConnect }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.people}>
        <View
          accessible
          accessibilityLabel={`${nickname} 프로필`}
          style={[styles.ring, { borderColor: themeColor }]}>
          {photo ? (
            <Image source={{ uri: photo }} accessibilityIgnoresInvertColors style={styles.photo} />
          ) : (
            <View style={[styles.photo, { backgroundColor: themeColor }]} />
          )}
        </View>
        <Pressable
          onPress={onConnect}
          accessibilityRole="button"
          accessibilityLabel="커플 연결하기"
          style={({ pressed }) => [styles.plus, pressed && styles.pressed]}>
          <AppIcon name="plus" color={palette.muted} size={16} />
        </Pressable>
        <Text style={styles.name} numberOfLines={1}>
          {nickname}
        </Text>
      </View>
      <Pressable
        onPress={onConnect}
        accessibilityRole="button"
        accessibilityLabel="커플 연결하기"
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <AppIcon name="heartFill" color={palette.accent} size={11} />
        <Text style={styles.buttonLabel}>커플 연결하기</Text>
        <AppIcon name="chevronRight" color={palette.accent} size={12} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  people: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  ring: {
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.bg,
  },
  photo: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
  },
  plus: {
    width: RING_SIZE,
    height: RING_SIZE,
    marginLeft: -10,
    borderRadius: RING_SIZE / 2,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C9C4BB',
    backgroundColor: palette.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    flexShrink: 1,
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.32,
    color: palette.ink,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
  },
  buttonLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.26,
    color: palette.accent,
  },
  pressed: {
    opacity: 0.6,
  },
});
