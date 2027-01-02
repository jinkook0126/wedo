import { router } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Alert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { useOverlayHost, type HostFrame } from '@/components/ui/OverlayHost';
import { palette, radius } from '@/constants/theme';

import { useStories } from './StoriesProvider';

const MENU_WIDTH = 148;

export type MenuAnchor = { x: number; y: number; width: number; height: number };

type MenuProps = {
  anchor: MenuAnchor;
  frame: Pick<HostFrame, 'width' | 'height'>;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function StoryActionsMenu({ anchor, frame, onClose, onEdit, onDelete }: MenuProps) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  let left = anchor.x + anchor.width - MENU_WIDTH;
  left = Math.max(12, Math.min(left, frame.width - 12 - MENU_WIDTH));
  const menuHeight = 96;
  const below = anchor.y + anchor.height + 8;
  const top = below + menuHeight < frame.height - 8 ? below : Math.max(8, anchor.y - menuHeight - 8);

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="메뉴 닫기" />
      <View style={[styles.menu, { top, left }]} accessibilityRole="menu">
        <Pressable
          onPress={onEdit}
          accessibilityRole="menuitem"
          style={({ pressed }) => [styles.row, styles.rowBorder, pressed && styles.pressed]}>
          <Text style={styles.label}>수정</Text>
        </Pressable>
        <Pressable
          onPress={onDelete}
          accessibilityRole="menuitem"
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text style={[styles.label, styles.destructive]}>삭제</Text>
        </Pressable>
      </View>
    </View>
  );
}

type OpenOptions = {
  onEdit?: () => void;
  onDelete?: () => void;
  onDeleted?: () => void;
};

export function useStoryMenu() {
  const { measureHost, setOverlay } = useOverlayHost();
  const { removePost } = useStories();

  const closeMenu = useCallback(() => setOverlay(null), [setOverlay]);

  const openMenu = useCallback(
    (postId: string, anchor: MenuAnchor, options?: OpenOptions) => {
      measureHost((frame) => {
        if (frame.width === 0 || frame.height === 0) return;
        const close = () => setOverlay(null);
        setOverlay(
          <StoryActionsMenu
            anchor={{
              x: anchor.x - frame.x,
              y: anchor.y - frame.y,
              width: anchor.width,
              height: anchor.height,
            }}
            frame={{ width: frame.width, height: frame.height }}
            onClose={close}
            onEdit={() => {
              close();
              if (options?.onEdit) return options.onEdit();
              router.push({ pathname: '/story/edit', params: { id: postId } });
            }}
            onDelete={() => {
              close();
              if (options?.onDelete) return options.onDelete();
              Alert.alert('스토리를 삭제할까요?', undefined, [
                { text: '취소', style: 'cancel' },
                {
                  text: '삭제',
                  style: 'destructive',
                  onPress: () => {
                    void removePost(postId)
                      .then(() => options?.onDeleted?.())
                      .catch(() => {
                        Alert.alert('삭제하지 못했어요', '잠시 후 다시 시도해 주세요');
                      });
                  },
                },
              ]);
            }}
          />,
        );
      });
    },
    [measureHost, removePost, setOverlay],
  );

  return { openMenu, closeMenu };
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
    overflow: 'hidden',
    boxShadow: '0px 8px 24px rgba(35, 45, 40, 0.16)',
  },
  row: {
    minHeight: 46,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  pressed: {
    backgroundColor: palette.bg,
  },
  label: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  destructive: {
    color: palette.accent,
    fontWeight: '700',
  },
});
