import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  Carousel,
  type CarouselItemAnimation,
  type CarouselRef,
} from 'react-native-reanimated-carousel';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { AppIcon } from '@/components/ui/AppIcon';
import { highlightPhotos } from '@/constants/story-data';

import { useStories } from './StoriesProvider';

const DURATION = 5000;
const HOLD_MS = 180;
const DISMISS_Y = 90;
const CUBE_MS = 360;

export function StoryViewer({ tagId }: { tagId: string }) {
  const { posts, tags } = useStories();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const tag = tags.find((item) => item.id === tagId);
  const photos = useMemo(() => highlightPhotos(posts, tagId), [posts, tagId]);
  const [index, setIndex] = useState(0);
  const progress = useSharedValue(0);
  const paused = useRef(false);
  const holding = useRef(false);
  const swiped = useRef(false);
  const indexRef = useRef(0);
  const photosLengthRef = useRef(photos.length);
  const carouselRef = useRef<CarouselRef>(null);

  const close = useCallback(() => {
    cancelAnimation(progress);
    if (router.canGoBack()) router.back();
  }, [progress]);

  const pause = useCallback(() => {
    paused.current = true;
    cancelAnimation(progress);
  }, [progress]);

  const advance = useCallback(() => {
    if (indexRef.current + 1 >= photosLengthRef.current) {
      close();
      return;
    }
    pause();
    carouselRef.current?.next();
  }, [close, pause]);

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

  const resume = useCallback(() => {
    if (!paused.current) return;
    playFrom(progress.value);
  }, [playFrom, progress]);

  const retreat = useCallback(() => {
    if (indexRef.current === 0) {
      playFrom(0);
      return;
    }
    pause();
    carouselRef.current?.prev();
  }, [pause, playFrom]);

  const handleTap = useCallback(
    (x: number) => {
      if (holding.current || swiped.current) return;
      if (x < width / 3) retreat();
      else advance();
    },
    [advance, retreat, width],
  );

  const onScrollStart = useCallback(() => {
    swiped.current = true;
    pause();
  }, [pause]);

  const onHoldStart = useCallback(() => {
    holding.current = true;
    pause();
  }, [pause]);

  const onHoldEnd = useCallback(() => {
    if (!holding.current) return;
    holding.current = false;
    resume();
  }, [resume]);

  const onSnapToItem = useCallback(
    (next: number) => {
      swiped.current = false;
      if (next === indexRef.current) {
        resume();
        return;
      }
      setIndex(next);
    },
    [resume],
  );

  useEffect(() => {
    indexRef.current = index;
    photosLengthRef.current = photos.length;
  }, [index, photos.length]);

  useEffect(() => {
    if (tag && photos.length > 0) return;
    close();
  }, [close, photos.length, tag]);

  useEffect(() => {
    if (photos.length === 0) return;
    playFrom(0);
    return () => cancelAnimation(progress);
  }, [index, photos.length, playFrom, progress]);

  const itemAnimation = useCallback<CarouselItemAnimation>(
    (value) => {
      'worklet';
      return {
        transform: [{ translateX: value * width }],
        opacity: Math.abs(value) >= 1 ? 0 : 1,
      };
    },
    [width],
  );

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

  const renderItem = useCallback(
    ({ item, index: photoIndex, relativeProgress }: { item: string; index: number; relativeProgress: SharedValue<number> }) => (
      <Pressable
        style={styles.page}
        delayLongPress={HOLD_MS}
        onLongPress={onHoldStart}
        onPressOut={onHoldEnd}
        onPress={(event) => handleTap(event.nativeEvent.locationX)}
        accessibilityRole="button"
        accessibilityLabel={`${tag?.label ?? ''} 사진 ${photoIndex + 1}`}>
        <CubePhoto
          uri={item}
          label={`${tag?.label ?? ''} 사진 ${photoIndex + 1}`}
          relativeProgress={relativeProgress}
          width={width}
          height={height}
        />
      </Pressable>
    ),
    [handleTap, height, onHoldEnd, onHoldStart, tag?.label, width],
  );

  if (!tag || photos.length === 0) return <View style={styles.screen} />;

  return (
    <GestureDetector gesture={dismiss}>
      <View style={styles.screen}>
        <StatusBar style="light" />
        <Carousel
          ref={carouselRef}
          data={photos}
          loop={false}
          style={{ width, height }}
          itemSize={width}
          renderWindowSize={3}
          animation={{ type: 'timing', duration: CUBE_MS, easing: Easing.out(Easing.cubic) }}
          itemAnimation={itemAnimation}
          onScrollStart={onScrollStart}
          onSnapToItem={onSnapToItem}
          onConfigurePanGesture={(gesture) => {
            gesture.activeOffsetX([-16, 16]);
            gesture.failOffsetY([-24, 24]);
          }}
          renderItem={renderItem}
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
      </View>
    </GestureDetector>
  );
}

function CubePhoto({
  uri,
  label,
  relativeProgress,
  width,
  height,
}: {
  uri: string;
  label: string;
  relativeProgress: SharedValue<number>;
  width: number;
  height: number;
}) {
  const size = { width, height };
  const edge = useDerivedValue(() => (relativeProgress.value < 0 ? width / 2 : -width / 2));
  const toEdge = useAnimatedStyle(() => ({
    transform: [{ translateX: edge.value }],
  }));
  const turn = useAnimatedStyle(() => ({
    transform: [
      { perspective: width * (900 / 330) },
      {
        rotateY: `${Math.max(-1, Math.min(1, relativeProgress.value)) * 90}deg`,
      },
    ],
  }));
  const fromEdge = useAnimatedStyle(() => ({
    transform: [{ translateX: -edge.value }],
  }));
  const maskStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      relativeProgress.value,
      [-1, 0, 1],
      ['#000000dd', 'transparent', '#000000dd'],
    ),
  }));

  return (
    <Animated.View style={[size, toEdge]}>
      <Animated.View style={[size, styles.face, turn]}>
        <Animated.View style={[size, fromEdge]}>
          <Image
            source={{ uri }}
            resizeMode="cover"
            blurRadius={28}
            accessibilityIgnoresInvertColors
            style={size}
          />
          <View pointerEvents="none" style={styles.backdrop} />
          <Image
            source={{ uri }}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
            accessibilityLabel={label}
            style={[size, styles.photo]}
          />
          <Animated.View pointerEvents="none" style={[styles.shade, maskStyle]} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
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
    overflow: 'hidden',
  },
  page: {
    flex: 1,
    backgroundColor: '#000000',
  },
  face: {
    backfaceVisibility: 'hidden',
    backgroundColor: '#000000',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.38)',
  },
  photo: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  shade: {
    ...StyleSheet.absoluteFill,
  },
  chrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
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
});
