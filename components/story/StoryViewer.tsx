import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { AppIcon } from '@/components/ui/AppIcon';
import { highlightPhotos } from '@/constants/story-data';

import { useStories } from './StoriesProvider';

const DURATION = 5000;
const HOLD_MS = 180;
const DISMISS_Y = 90;

export function StoryViewer({ tagId }: { tagId: string }) {
  const { posts, tags } = useStories();
  const insets = useSafeAreaInsets();
  const tag = tags.find((item) => item.id === tagId);
  const photos = useMemo(() => highlightPhotos(posts, tagId), [posts, tagId]);
  const [index, setIndex] = useState(0);
  const progress = useSharedValue(0);
  const paused = useRef(false);
  const holding = useRef(false);

  const close = useCallback(() => {
    cancelAnimation(progress);
    if (router.canGoBack()) router.back();
  }, [progress]);

  const advance = useCallback(() => {
    if (index + 1 >= photos.length) {
      close();
      return;
    }
    setIndex(index + 1);
  }, [close, index, photos.length]);

  const playFrom = useCallback(
    (from: number) => {
      const start = Math.min(1, Math.max(0, from));
      paused.current = false;
      /* eslint-disable react-hooks/immutability */
      progress.value = start;
      progress.value = withTiming(
        1,
        { duration: Math.max(16, DURATION * (1 - start)), easing: Easing.linear },
        (finished) => {
          if (!finished) return;
          scheduleOnRN(advance);
        },
      );
      /* eslint-enable react-hooks/immutability */
    },
    [advance, progress],
  );

  const retreat = useCallback(() => {
    if (index === 0) {
      playFrom(0);
      return;
    }
    setIndex(index - 1);
  }, [index, playFrom]);

  const pause = useCallback(() => {
    paused.current = true;
    cancelAnimation(progress);
  }, [progress]);

  const resume = useCallback(() => {
    if (!paused.current) return;
    playFrom(progress.value);
  }, [playFrom, progress]);

  useEffect(() => {
    if (tag && photos.length > 0) return;
    close();
  }, [close, photos.length, tag]);

  useEffect(() => {
    if (photos.length === 0) return;
    playFrom(0);
    return () => cancelAnimation(progress);
  }, [index, photos.length, playFrom, progress]);

  const dismiss = usePanGesture({
    activeOffsetY: 16,
    failOffsetX: [-24, 24],
    onActivate: () => {
      'worklet';
      scheduleOnRN(pause);
    },
    onDeactivate: (event) => {
      'worklet';
      if (!event.canceled && event.translationY > DISMISS_Y) {
        scheduleOnRN(close);
        return;
      }
      scheduleOnRN(resume);
    },
    onFinalize: (event) => {
      'worklet';
      if (event.canceled) scheduleOnRN(resume);
    },
  });

  if (!tag || photos.length === 0) return <View style={styles.screen} />;

  const photo = photos[index] ?? photos[0];

  const onHoldStart = () => {
    holding.current = true;
    pause();
  };

  const onHoldEnd = () => {
    if (!holding.current) return;
    holding.current = false;
    resume();
  };

  const onTap = (direction: 'prev' | 'next') => {
    if (holding.current) return;
    if (direction === 'prev') retreat();
    else advance();
  };

  return (
    <GestureDetector gesture={dismiss}>
      <View style={styles.screen}>
        <StatusBar style="light" />
        <Image
          source={{ uri: photo }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          accessibilityLabel={`${tag.label} 사진 ${index + 1}`}
          style={styles.photo}
        />
        <View style={[styles.chrome, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <View style={styles.bars}>
            {photos.map((uri, photoIndex) => (
              <ProgressBar
                key={`${uri}-${photoIndex}`}
                filled={photoIndex < index}
                active={photoIndex === index}
                progress={progress}
              />
            ))}
          </View>
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={1}>
              {tag.label}
            </Text>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="스토리 닫기"
              hitSlop={8}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <AppIcon name="close" color="#FFFFFF" size={20} />
            </Pressable>
          </View>
        </View>
        <View style={styles.taps}>
          <Pressable
            style={styles.tapPrev}
            delayLongPress={HOLD_MS}
            onLongPress={onHoldStart}
            onPressOut={onHoldEnd}
            onPress={() => onTap('prev')}
            accessibilityRole="button"
            accessibilityLabel="이전 사진"
          />
          <Pressable
            style={styles.tapNext}
            delayLongPress={HOLD_MS}
            onLongPress={onHoldStart}
            onPressOut={onHoldEnd}
            onPress={() => onTap('next')}
            accessibilityRole="button"
            accessibilityLabel="다음 사진"
          />
        </View>
      </View>
    </GestureDetector>
  );
}

function ProgressBar({
  filled,
  active,
  progress,
}: {
  filled: boolean;
  active: boolean;
  progress: SharedValue<number>;
}) {
  const fillStyle = useAnimatedStyle(() => ({
    width: active ? `${progress.value * 100}%` : filled ? '100%' : '0%',
  }));

  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, fillStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  photo: {
    ...StyleSheet.absoluteFill,
  },
  chrome: {
    paddingHorizontal: 10,
    paddingBottom: 16,
    gap: 10,
    zIndex: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
  },
  bars: {
    flexDirection: 'row',
    gap: 4,
  },
  track: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  fill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 4,
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  close: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
  taps: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    zIndex: 1,
  },
  tapPrev: {
    flex: 1,
  },
  tapNext: {
    flex: 2,
  },
});
