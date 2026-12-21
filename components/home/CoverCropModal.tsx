import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COVER_HEIGHT, COVER_OVERLAP } from '@/constants/cover';
import { palette } from '@/constants/theme';
import { cropCoverImage, readCoverImageSize, type CoverCropRect } from '@/lib/cover';

const MAX_ZOOM = 4;

type Props = {
  uri: string | null;
  visible: boolean;
  saving: boolean;
  onCancel: () => void;
  onConfirm: (uri: string) => void;
};

type Transform = {
  zoom: number;
  x: number;
  y: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function touchDistance(touches: readonly { pageX: number; pageY: number }[]) {
  const [first, second] = touches;
  if (!first || !second) return 0;
  return Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
}

export function CoverCropModal({ uri, visible, saving, onCancel, onConfirm }: Props) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onCancel}>
      <StatusBar style="light" />
      {uri ? (
        <CoverCropEditor key={uri} uri={uri} saving={saving} onCancel={onCancel} onConfirm={onConfirm} />
      ) : (
        <View style={styles.screen} />
      )}
    </Modal>
  );
}

function CoverCropEditor({
  uri,
  saving,
  onCancel,
  onConfirm,
}: {
  uri: string;
  saving: boolean;
  onCancel: () => void;
  onConfirm: (uri: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width: cropWidth } = useWindowDimensions();
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [transform, setTransform] = useState<Transform>({ zoom: 1, x: 0, y: 0 });
  const transformRef = useRef(transform);
  const startRef = useRef(transform);
  const pinchStart = useRef(0);
  const grantPoint = useRef({ x: 0, y: 0 });

  const minScale =
    imageSize && cropWidth > 0
      ? Math.max(cropWidth / imageSize.width, COVER_HEIGHT / imageSize.height)
      : 1;
  const layoutRef = useRef({ cropWidth, minScale, imageSize });
  const scale = minScale * transform.zoom;
  const displayWidth = imageSize ? imageSize.width * scale : 0;
  const displayHeight = imageSize ? imageSize.height * scale : 0;

  const applyTransform = (next: Transform) => {
    const layout = layoutRef.current;
    if (!layout.imageSize) return;
    const nextScale = layout.minScale * next.zoom;
    const width = layout.imageSize.width * nextScale;
    const height = layout.imageSize.height * nextScale;
    const clamped = {
      zoom: next.zoom,
      x: clamp(next.x, layout.cropWidth - width, 0),
      y: clamp(next.y, COVER_HEIGHT - height, 0),
    };
    transformRef.current = clamped;
    setTransform(clamped);
  };

  useEffect(() => {
    layoutRef.current = { cropWidth, minScale, imageSize };
  }, [cropWidth, imageSize, minScale]);

  useEffect(() => {
    let cancelled = false;
    void readCoverImageSize(uri)
      .then((size) => {
        if (cancelled) return;
        const nextMin = Math.max(cropWidth / size.width, COVER_HEIGHT / size.height);
        const next = {
          zoom: 1,
          x: (cropWidth - size.width * nextMin) / 2,
          y: (COVER_HEIGHT - size.height * nextMin) / 2,
        };
        layoutRef.current = { cropWidth, minScale: nextMin, imageSize: size };
        transformRef.current = next;
        setImageSize(size);
        setTransform(next);
      })
      .catch(() => {
        if (!cancelled) {
          Alert.alert('사진을 불러오지 못했어요', '잠시 후 다시 시도해 주세요.');
          onCancel();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cropWidth, uri, onCancel]);

  const onResponderGrant = (event: { nativeEvent: { touches: readonly { pageX: number; pageY: number }[]; pageX: number; pageY: number } }) => {
    startRef.current = transformRef.current;
    pinchStart.current = touchDistance(event.nativeEvent.touches);
    grantPoint.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
  };

  const onResponderMove = (event: { nativeEvent: { touches: readonly { pageX: number; pageY: number }[]; pageX: number; pageY: number } }) => {
    const layout = layoutRef.current;
    const touches = event.nativeEvent.touches;
    if (touches.length >= 2 && pinchStart.current > 0) {
      const nextZoom = clamp(
        startRef.current.zoom * (touchDistance(touches) / pinchStart.current),
        1,
        MAX_ZOOM,
      );
      const startScale = layout.minScale * startRef.current.zoom;
      const nextScale = layout.minScale * nextZoom;
      const centerX = layout.cropWidth / 2;
      const centerY = COVER_HEIGHT / 2;
      const imageX = (centerX - startRef.current.x) / startScale;
      const imageY = (centerY - startRef.current.y) / startScale;
      applyTransform({
        zoom: nextZoom,
        x: centerX - imageX * nextScale,
        y: centerY - imageY * nextScale,
      });
      return;
    }
    applyTransform({
      zoom: startRef.current.zoom,
      x: startRef.current.x + (event.nativeEvent.pageX - grantPoint.current.x),
      y: startRef.current.y + (event.nativeEvent.pageY - grantPoint.current.y),
    });
  };

  const ready = Boolean(imageSize && cropWidth > 0 && displayWidth > 0);
  const confirming = saving || busy;
  const overlayTop = Math.min(insets.top, COVER_HEIGHT - COVER_OVERLAP - 48);

  const confirm = async () => {
    if (!imageSize || !ready || confirming) return;
    const current = transformRef.current;
    const currentScale = minScale * current.zoom;
    const rect: CoverCropRect = {
      originX: -current.x / currentScale,
      originY: -current.y / currentScale,
      width: cropWidth / currentScale,
      height: COVER_HEIGHT / currentScale,
    };
    setBusy(true);
    try {
      const cropped = await cropCoverImage(uri, rect, imageSize);
      onConfirm(cropped.uri);
    } catch {
      Alert.alert('사진을 자르지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={onCancel}
          disabled={confirming}
          accessibilityRole="button"
          accessibilityLabel="취소"
          hitSlop={8}
          style={({ pressed }) => [styles.headerSide, pressed && styles.pressed]}>
          <Text style={styles.cancel}>취소</Text>
        </Pressable>
        <Text style={styles.title}>대문 사진 위치</Text>
        <Pressable
          onPress={() => {
            void confirm();
          }}
          disabled={!ready || confirming}
          accessibilityRole="button"
          accessibilityLabel="완료"
          accessibilityState={{ disabled: !ready || confirming }}
          hitSlop={8}
          style={({ pressed }) => [styles.headerSide, styles.headerEnd, pressed && styles.pressed]}>
          {confirming ? <ActivityIndicator color={palette.accent} /> : <Text style={styles.done}>완료</Text>}
        </Pressable>
      </View>

      <View style={styles.stage}>
        <View
          style={styles.crop}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={onResponderGrant}
          onResponderMove={onResponderMove}>
          {imageSize && displayWidth > 0 ? (
            <Image
              source={{ uri }}
              resizeMode="stretch"
              style={[
                styles.image,
                {
                  width: displayWidth,
                  height: displayHeight,
                  transform: [{ translateX: transform.x }, { translateY: transform.y }],
                },
              ]}
            />
          ) : (
            <View style={styles.loading}>
              <ActivityIndicator color="#FFFFFF" />
            </View>
          )}
          <View pointerEvents="none" style={[styles.band, styles.bandTop, { height: overlayTop }]}>
            <Text style={styles.bandLabel}>상태바 영역</Text>
          </View>
          <View pointerEvents="none" style={[styles.band, styles.bandBottom, { height: COVER_OVERLAP + 18 }]}>
            <Text style={styles.bandLabel}>정보 영역에 가려져요</Text>
          </View>
        </View>
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Text style={styles.hint}>사진을 움직여서 보여 줄 부분을 골라 주세요</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    minHeight: 52,
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSide: {
    minWidth: 52,
    minHeight: 32,
    justifyContent: 'center',
  },
  headerEnd: {
    alignItems: 'flex-end',
  },
  cancel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#FFFFFF',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  done: {
    fontSize: 16,
    fontWeight: '700',
    color: palette.accent,
  },
  stage: {
    flex: 1,
    justifyContent: 'center',
  },
  crop: {
    width: '100%',
    height: COVER_HEIGHT,
    overflow: 'hidden',
    backgroundColor: '#1A1A1A',
  },
  image: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  bandTop: {
    top: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#FFFFFF',
  },
  bandBottom: {
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#FFFFFF',
  },
  bandLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 28,
    alignItems: 'center',
  },
  hint: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
