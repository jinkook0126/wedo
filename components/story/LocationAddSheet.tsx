import { RNHostView } from '@expo/ui';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { ContentSheet } from '@/components/ui/ContentSheet';
import { palette, radius } from '@/constants/theme';
import type { DraftPhoto } from '@/lib/photo-location';

type Props = {
  visible: boolean;
  photos: DraftPhoto[];
  busy?: boolean;
  onClose: () => void;
  onUseCurrent: () => void;
  onSearch: () => void;
  onSkip: () => void;
};

export function LocationAddSheet({
  visible,
  photos,
  busy = false,
  onClose,
  onUseCurrent,
  onSearch,
  onSkip,
}: Props) {
  return (
    <ContentSheet
      isPresented={visible}
      onDismiss={onClose}
      containerColor={palette.surface}
      contentPadding={{ top: 8, left: 20, right: 20, bottom: 16 }}>
      <RNHostView matchContents={{ horizontal: false, vertical: true }}>
        {visible ? (
          <View style={styles.sheet}>
            <View style={styles.header}>
              <Text style={styles.title}>위치 추가가 필요한 사진</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeLabel}>{photos.length}장</Text>
              </View>
            </View>
            <Text style={styles.subtitle}>위치를 추가하면 지도에서 확인할 수 있어요.</Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.thumbs}>
              {photos.map((photo, index) => (
                <View key={`${photo.uri}-${index}`} style={styles.thumb}>
                  <Image source={{ uri: photo.uri }} style={styles.thumbImage} accessibilityIgnoresInvertColors />
                  <View style={styles.thumbBadge}>
                    <AppIcon name="help" color="#FFFFFF" size={10} />
                  </View>
                </View>
              ))}
            </ScrollView>

            <ActionRow
              icon="locate"
              title="현재 위치 사용"
              subtitle="지금 있는 위치를 기준으로 해요"
              disabled={busy}
              onPress={onUseCurrent}
            />
            <ActionRow
              icon="search"
              title="장소 검색"
              subtitle="지역, 식당, 관광지 등을 검색해요"
              disabled={busy}
              onPress={onSearch}
            />

            <Pressable
              onPress={onSkip}
              accessibilityRole="button"
              accessibilityLabel="위치 추가하지 않기"
              style={({ pressed }) => [styles.skip, pressed && { opacity: 0.6 }]}>
              <Text style={styles.skipLabel}>위치 추가하지 않기</Text>
            </Pressable>
          </View>
        ) : (
          <View />
        )}
      </RNHostView>
    </ContentSheet>
  );
}

function ActionRow({
  icon,
  title,
  subtitle,
  disabled,
  onPress,
}: {
  icon: 'locate' | 'search';
  title: string;
  subtitle: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }, disabled && { opacity: 0.5 }]}>
      <View style={styles.actionIcon}>
        <AppIcon name={icon} color={palette.ink} size={18} />
      </View>
      <View style={styles.actionText}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionSubtitle}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 24,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
  },
  badgeLabel: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
    color: palette.accent,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  thumbs: {
    gap: 8,
    paddingVertical: 4,
  },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: palette.line,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  thumbBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 18,
    height: 18,
    borderRadius: radius.pill,
    backgroundColor: '#8E9493',
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    minHeight: 64,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: palette.bg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    flex: 1,
    gap: 2,
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  actionSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  skip: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  skipLabel: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.accent,
  },
});
