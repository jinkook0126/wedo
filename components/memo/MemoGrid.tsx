import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { EmptyList } from '@/components/memo/EmptyList';
import { AppIcon } from '@/components/ui/AppIcon';
import type { Memo } from '@/constants/memo-data';
import { palette, radius, shadow } from '@/constants/theme';

export type CardAnchor = { x: number; y: number; width: number; height: number };

type Props = {
  memos: Memo[];
  loading?: boolean;
  error?: string | null;
  onPress: (id: string) => void;
  onLongPress?: (memo: Memo, anchor: CardAnchor) => void;
  selecting?: boolean;
  selectedIds?: ReadonlySet<string>;
};

export function MemoGrid({
  memos,
  loading = false,
  error = null,
  onPress,
  onLongPress,
  selecting = false,
  selectedIds,
}: Props) {
  if (loading && memos.length === 0) {
    return <EmptyList title="메모를 불러오는 중이에요" subtitle="잠시만 기다려 주세요" />;
  }

  if (error && memos.length === 0) {
    return <EmptyList title="메모를 불러오지 못했어요" subtitle="잠시 후 다시 열어 주세요" />;
  }

  if (memos.length === 0) {
    return (
      <EmptyList
        title="잊고 싶지 않은 이야기를 남겨요"
        subtitle="사소한 생각도 남겨도 괜찮아요"
      />
    );
  }

  const rows: Memo[][] = [];
  for (let index = 0; index < memos.length; index += 2) {
    rows.push(memos.slice(index, index + 2));
  }

  return (
    <View style={styles.grid}>
      {rows.map((row) => (
        <View key={row[0].id} style={styles.row}>
          {row.map((memo) => (
            <MemoCard
              key={memo.id}
              memo={memo}
              selecting={selecting}
              selected={selectedIds?.has(memo.id) ?? false}
              onPress={() => onPress(memo.id)}
              onLongPress={onLongPress}
            />
          ))}
          {row.length === 1 && <View style={styles.spacer} />}
        </View>
      ))}
    </View>
  );
}

function MemoCard({
  memo,
  selecting,
  selected,
  onPress,
  onLongPress,
}: {
  memo: Memo;
  selecting: boolean;
  selected: boolean;
  onPress: () => void;
  onLongPress?: (memo: Memo, anchor: CardAnchor) => void;
}) {
  const slotRef = useRef<ViewInstance>(null);
  const meta = memo.author ? `${memo.author} · ${memo.date}` : memo.date;

  const handleLongPress = () => {
    const node = slotRef.current as
      | (ViewInstance & {
          measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void;
        })
      | null;
    node?.measureInWindow((x, y, width, height) => {
      if (width === 0 || height === 0) return;
      onLongPress?.(memo, { x, y, width, height });
    });
  };

  return (
    <View ref={slotRef} style={styles.slot} collapsable={false}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress ? handleLongPress : undefined}
        delayLongPress={400}
        accessibilityRole="button"
        accessibilityLabel={`${memo.title}, ${meta}${selected ? ', 선택됨' : ''}`}
        accessibilityState={{ selected }}
        accessibilityHint={selecting ? '누르면 선택을 바꿉니다' : '길게 누르면 메뉴가 열립니다'}
        style={styles.press}>
        <MemoCardFace memo={memo} selecting={selecting} selected={selected} />
      </Pressable>
    </View>
  );
}

export function MemoCardFace({
  memo,
  selecting = false,
  selected = false,
}: {
  memo: Memo;
  selecting?: boolean;
  selected?: boolean;
}) {
  const meta = memo.author ? `${memo.author} · ${memo.date}` : memo.date;

  return (
    <View
      style={[
        styles.card,
        memo.favorite && styles.favorite,
        selecting && styles.selectionBorder,
        selected && styles.selected,
      ]}>
      <View style={styles.titleRow}>
        <Text style={styles.title} numberOfLines={2}>
          {memo.title}
        </Text>
        {memo.favorite && <AppIcon name="pin" color={palette.accent} size={14} />}
      </View>
      <Text style={styles.body} numberOfLines={4}>
        {memo.body}
      </Text>
      <View style={styles.footer}>
        <Text style={styles.meta}>{meta}</Text>
        {selecting && (
          <View style={[styles.mark, selected && styles.markOn]}>
            {selected && <AppIcon name="check" color="#FFFFFF" size={12} />}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  spacer: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
  press: {
    flex: 1,
  },
  card: {
    flex: 1,
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  favorite: {
    backgroundColor: palette.soft,
  },
  selectionBorder: {
    borderWidth: 2,
    borderColor: 'transparent',
  },
  selected: {
    borderColor: palette.ink,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  body: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
    letterSpacing: -0.15,
    color: palette.muted,
  },
  footer: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  meta: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  mark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#D0D0CB',
    backgroundColor: palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markOn: {
    backgroundColor: palette.ink,
    borderColor: palette.ink,
  },
});
