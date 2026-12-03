import { useEffect, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { MemoCardFace, type CardAnchor } from '@/components/memo/MemoGrid';
import { AppIcon } from '@/components/ui/AppIcon';
import type { Memo } from '@/constants/memo-data';
import { palette, radius } from '@/constants/theme';

const DESTRUCTIVE = '#E15B4A';
const MENU_HEIGHT = 126;

type Props = {
  memo: Memo;
  anchor: CardAnchor;
  frame: { width: number; height: number };
  onClose: () => void;
  onPin: (memo: Memo) => void;
  onSelect: (memo: Memo) => void;
  onDelete: (memo: Memo) => void;
};

export function MemoContextMenu({ memo, anchor, frame, onClose, onPin, onSelect, onDelete }: Props) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  const menuWidth = Math.min(Math.max(anchor.width, 176), frame.width - 24);
  let menuLeft = anchor.x;
  if (menuLeft + menuWidth > frame.width - 12) menuLeft = frame.width - 12 - menuWidth;
  if (menuLeft < 12) menuLeft = 12;

  const belowTop = anchor.y + anchor.height + 8;
  const fitsBelow = belowTop + MENU_HEIGHT < frame.height - 8;
  const menuTop = fitsBelow ? belowTop : Math.max(8, anchor.y - MENU_HEIGHT - 8);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable
        style={[StyleSheet.absoluteFill, styles.backdrop]}
        onPress={onClose}
        accessibilityLabel="메뉴 닫기"
      />
      <View
        pointerEvents="none"
        style={[styles.lifted, { top: anchor.y, left: anchor.x, width: anchor.width, height: anchor.height }]}>
        <MemoCardFace memo={memo} />
      </View>
      <View style={[styles.menuShadow, { top: menuTop, left: menuLeft, width: menuWidth }]}>
        <View style={styles.menu} accessibilityRole="menu">
          <MenuRow
            label={memo.favorite ? '고정 해제' : '고정'}
            onPress={() => onPin(memo)}
            icon={<AppIcon name={memo.favorite ? 'pin' : 'pinOutline'} color={palette.ink} size={16} />}
          />
          <MenuRow label="선택" onPress={() => onSelect(memo)} icon={<CircleCheck />} />
          <MenuRow
            label="삭제"
            destructive
            last
            onPress={() => onDelete(memo)}
            icon={<AppIcon name="trash" color={DESTRUCTIVE} size={16} />}
          />
        </View>
      </View>
    </View>
  );
}

function MenuRow({
  label,
  icon,
  onPress,
  destructive = false,
  last = false,
}: {
  label: string;
  icon: ReactNode;
  onPress: () => void;
  destructive?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="menuitem"
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && styles.rowPressed]}>
      <Text style={[styles.rowLabel, destructive && styles.destructive]}>{label}</Text>
      {icon}
    </Pressable>
  );
}

function CircleCheck() {
  return (
    <View style={styles.circle}>
      <AppIcon name="check" color={palette.ink} size={11} />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: 'rgba(62, 58, 54, 0.46)',
  },
  lifted: {
    position: 'absolute',
    boxShadow: '0px 12px 32px rgba(35, 45, 40, 0.18)',
  },
  menuShadow: {
    position: 'absolute',
    borderRadius: 16,
    backgroundColor: palette.surface,
    boxShadow: '0px 10px 28px rgba(35, 45, 40, 0.16)',
  },
  menu: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: palette.surface,
  },
  row: {
    minHeight: 42,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  rowPressed: {
    backgroundColor: palette.bg,
  },
  rowLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  destructive: {
    color: DESTRUCTIVE,
  },
  circle: {
    width: 18,
    height: 18,
    borderRadius: radius.pill,
    borderWidth: 1.25,
    borderColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
