import { Image, View } from 'react-native';

import { palette } from '@/constants/theme';

const COLORS: Record<string, string> = {
  지현: '#7E9AA6',
  진국: '#C4956A',
};

type Props = {
  name: string;
  uri?: string;
  size?: number;
};

export function PersonAvatar({ name, uri, size = 36 }: Props) {
  const radius = size / 2;
  if (uri) {
    return (
      <Image
        source={{ uri }}
        accessibilityIgnoresInvertColors
        style={{ width: size, height: size, borderRadius: radius, backgroundColor: palette.line }}
      />
    );
  }

  return (
    <View
      accessible={false}
      style={{ width: size, height: size, borderRadius: radius, backgroundColor: COLORS[name] ?? palette.blue }}
    />
  );
}
