import { RNHostView } from '@expo/ui';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { ContentSheet } from '@/components/ui/ContentSheet';
import { palette, radius } from '@/constants/theme';
import type { DraftPhoto } from '@/lib/photo-location';

export type LocationPhotoItem = {
  photo: DraftPhoto;
  index: number;
};

type Props = {
  visible: boolean;
  photos: LocationPhotoItem[];
  selectedIndexes: number[];
  busy?: boolean;
  onClose: () => void;
  onToggle: (index: number) => void;
  onToggleAll: () => void;
  onUseCurrent: () => void;
  onSearch: () => void;
  onSkip: () => void;
};

export function LocationAddSheet({
  visible,
  photos,
  selectedIndexes,
  busy = false,
  onClose,
  onToggle,
  onToggleAll,
  onUseCurrent,
  onSearch,
  onSkip,
}: Props) {
  const selected = new Set(selectedIndexes);
  const selectedCount = photos.filter((item) => selected.has(item.index)).length;
  const allSelected = photos.length > 0 && selectedCount === photos.length;
  const canApply = selectedCount > 0 && !busy;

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
              <Text style={styles.title}>위치를 넣을 사진 선택</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeLabel}>
                  {selectedCount} / {photos.length}장
                </Text>
              </View>
            </View>
            <Text style={styles.subtitle}>같은 장소 사진은 여러 장 고른 뒤 위치를 넣으면 돼요.</Text>

            {photos.length > 1 && (
              <Pressable
                onPress={onToggleAll}
                accessibilityRole="button"
                accessibilityLabel={allSelected ? '사진 선택 해제' : '사진 전체 선택'}
                hitSlop={6}
                style={({ pressed }) => [styles.selectAll, pressed && { opacity: 0.6 }]}>
                <Text style={styles.selectAllLabel}>{allSelected ? '선택 해제' : '전체 선택'}</Text>
              </Pressable>
            )}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.thumbs}>
              {photos.map((item) => {
                const checked = selected.has(item.index);
                return (
                  <Pressable
                    key={`${item.photo.uri}-${item.index}`}
                    onPress={() => onToggle(item.index)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    accessibilityLabel={`사진 ${item.index + 1}${checked ? ', 선택됨' : ''}`}
                    style={({ pressed }) => [
                      styles.thumb,
                      checked && styles.thumbSelected,
                      pressed && { opacity: 0.75 },
                    ]}>
                    <Image
                      source={{ uri: item.photo.uri }}
                      style={styles.thumbImage}
                      accessibilityIgnoresInvertColors
                    />
                    <View style={[styles.check, checked ? styles.checkOn : styles.checkOff]}>
                      {checked && <AppIcon name="check" color="#FFFFFF" size={10} />}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            {selectedCount === 0 && (
              <Text style={styles.hint}>위치를 넣을 사진을 먼저 골라 주세요.</Text>
            )}

            <ActionRow
              icon="locate"
              title="현재 위치 사용"
              subtitle="지금 있는 위치를 기준으로 해요"
              disabled={!canApply}
              onPress={onUseCurrent}
            />
            <ActionRow
              icon="search"
              title="장소 검색"
              subtitle="지역, 식당, 관광지 등을 검색해요"
              disabled={!canApply}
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
      accessibilityState={{ disabled: Boolean(disabled) }}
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
  selectAll: {
    alignSelf: 'flex-end',
  },
  selectAllLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.ink,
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
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbSelected: {
    borderColor: palette.accent,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  check: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    backgroundColor: palette.accent,
  },
  checkOff: {
    backgroundColor: 'rgba(41, 50, 54, 0.35)',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  hint: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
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
