import { Image, StyleSheet, View } from 'react-native';

import { palette } from '@/constants/theme';

export const HOME_AVATAR_SIZE = 36;
const RING_GAP = 1;
const RING_BORDER = 2;
export const HOME_AVATAR_RING = HOME_AVATAR_SIZE + (RING_GAP + RING_BORDER) * 2;

type Props = {
  uri?: string | null;
  color: string;
  size?: number;
  accessibilityLabel?: string;
};

export function ThemedAvatar({
  uri,
  color,
  size = HOME_AVATAR_SIZE,
  accessibilityLabel,
}: Props) {
  const ring = size + (RING_GAP + RING_BORDER) * 2;

  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.ring,
        {
          width: ring,
          height: ring,
          borderRadius: ring / 2,
          borderColor: color,
        },
      ]}>
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityIgnoresInvertColors
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    borderWidth: RING_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.bg,
  },
});
