import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { palette, radius, shadow } from '@/constants/theme';

const DEFAULT_COVER = require('../../assets/images/default-cover.jpg') as ImageSourcePropType;

const HINTS = [
  { icon: 'camera' as const, label: '사진 고르기' },
  { icon: 'location' as const, label: '장소 남기기' },
  { icon: 'bookmark' as const, label: '앨범에 담기' },
];

type Props = {
  onWrite: () => void;
};

export function StoryEmptyFeed({ onWrite }: Props) {
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onWrite}
        accessibilityRole="button"
        accessibilityLabel="첫 스토리 남기기"
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        <View style={styles.stage}>
          <View style={[styles.polaroid, styles.back]}>
            <View style={[styles.photo, styles.photoBack]} />
          </View>
          <View style={[styles.polaroid, styles.mid]}>
            <View style={[styles.photo, styles.photoMid]} />
          </View>
          <View style={[styles.polaroid, styles.front]}>
            <Image
              source={DEFAULT_COVER}
              accessibilityIgnoresInvertColors
              resizeMode="cover"
              style={styles.photo}
            />
            <View style={styles.captionBar}>
              <View style={styles.captionLine} />
              <View style={[styles.captionLine, styles.captionLineShort]} />
            </View>
          </View>
          <View style={styles.heart}>
            <AppIcon name="heartFill" color={palette.accent} size={16} />
          </View>
        </View>

        <Text style={styles.title}>첫 장면을 남겨 볼까요</Text>
        <Text style={styles.body}>사진 한 장과 짧은 이야기면 충분해요.{'\n'}오늘의 하루가 여기에 쌓입니다.</Text>

        <View style={styles.hints}>
          {HINTS.map((hint) => (
            <View key={hint.label} style={styles.hint}>
              <AppIcon name={hint.icon} color={palette.accent} size={14} />
              <Text style={styles.hintLabel}>{hint.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.button}>
          <AppIcon name="plus" color="#FFFFFF" size={16} />
          <Text style={styles.buttonLabel}>스토리 남기기</Text>
        </View>
      </Pressable>
    </View>
  );
}

const POLAROID = 148;

const styles = StyleSheet.create({
  wrap: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 24,
  },
  card: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 24,
    borderRadius: radius.xl,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  pressed: {
    opacity: 0.86,
  },
  stage: {
    width: 220,
    height: 196,
    marginBottom: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  polaroid: {
    position: 'absolute',
    width: POLAROID,
    padding: 8,
    paddingBottom: 22,
    borderRadius: 16,
    backgroundColor: '#FFFCFA',
    borderWidth: 1,
    borderColor: '#F0EBE4',
    boxShadow: '0px 10px 22px rgba(35, 45, 40, 0.10)',
  },
  back: {
    transform: [{ rotate: '11deg' }, { translateX: 28 }, { translateY: 8 }],
  },
  mid: {
    transform: [{ rotate: '-9deg' }, { translateX: -26 }, { translateY: 10 }],
  },
  front: {
    transform: [{ rotate: '-2deg' }],
    zIndex: 2,
  },
  photo: {
    width: '100%',
    height: 118,
    borderRadius: 10,
    backgroundColor: palette.soft,
  },
  photoBack: {
    backgroundColor: '#F3E4D8',
  },
  photoMid: {
    backgroundColor: '#E7F0EA',
  },
  captionBar: {
    marginTop: 8,
    gap: 4,
  },
  captionLine: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#EFE8E1',
  },
  captionLineShort: {
    width: '58%',
  },
  heart: {
    position: 'absolute',
    right: 28,
    top: 18,
    zIndex: 3,
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 6px 14px rgba(231, 131, 114, 0.22)',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 30,
    letterSpacing: -0.4,
    color: palette.ink,
    textAlign: 'center',
  },
  body: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 21,
    letterSpacing: -0.2,
    color: palette.muted,
    textAlign: 'center',
  },
  hints: {
    marginTop: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
  },
  hintLabel: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
    letterSpacing: -0.2,
    color: palette.accent,
  },
  button: {
    marginTop: 20,
    minWidth: 168,
    height: 46,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: palette.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: '#FFFFFF',
  },
});
