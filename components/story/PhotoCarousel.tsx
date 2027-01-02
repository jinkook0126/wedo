import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { palette, radius, typography } from '@/constants/theme';

type Props = {
  photos: string[];
  photoLabel?: string;
  onPressPhoto?: (index: number) => void;
  rounded?: boolean;
};

export function PhotoCarousel({ photos, onPressPhoto, photoLabel = '스토리 보기', rounded = true }: Props) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  return (
    <View style={styles.block}>
      <View
        style={[styles.frame, rounded && styles.rounded]}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd}>
          {photos.map((uri, i) => {
            const image = (
              <Image
                source={{ uri }}
                fadeDuration={0}
                accessibilityIgnoresInvertColors
                accessibilityLabel={`사진 ${i + 1}`}
                style={[styles.photo, { width }]}
              />
            );
            if (!onPressPhoto) return <View key={i}>{image}</View>;
            return (
              <Pressable
                key={i}
                onPress={() => onPressPhoto(i)}
                accessibilityRole="button"
                accessibilityLabel={photoLabel}>
                {image}
              </Pressable>
            );
          })}
        </ScrollView>
        {photos.length > 1 && (
          <View style={styles.badge} pointerEvents="none">
            <Text style={styles.badgeLabel}>
              {index + 1} / {photos.length}
            </Text>
          </View>
        )}
        {photos.length > 1 && (
          <View style={styles.dots} pointerEvents="none">
            {photos.map((uri, i) => (
              <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 10,
  },
  frame: {
    overflow: 'hidden',
    backgroundColor: palette.line,
  },
  rounded: {
    borderRadius: radius.lg,
  },
  photo: {
    aspectRatio: 1,
  },
  badge: {
    position: 'absolute',
    top: 10,
    right: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  badgeLabel: {
    ...typography.micro,
    color: palette.ink,
  },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  dotActive: {
    width: 14,
    height: 5,
    backgroundColor: '#FFFFFF',
  },
});
