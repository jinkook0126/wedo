import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import type { StoryPost } from '@/constants/story-data';
import { storyDiaryDate } from '@/constants/story-data';
import { palette } from '@/constants/theme';

import type { MenuAnchor } from './StoryActionsMenu';
import { PhotoCarousel } from './PhotoCarousel';

type Props = {
  post: StoryPost;
  tagLabel?: string;
  onOpen: () => void;
  onOpenMenu: (anchor: MenuAnchor) => void;
};

export function StoryPostCard({ post, tagLabel, onOpen, onOpenMenu }: Props) {
  const moreRef = useRef<ViewInstance>(null);
  const commentLabel = `댓글 ${post.comments.length}`;

  const openMenu = () => {
    const node = moreRef.current as (ViewInstance & {
      measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
    }) | null;
    node?.measureInWindow?.((x, y, width, height) => onOpenMenu({ x, y, width, height }));
  };

  return (
    <View style={styles.entry}>
      <View style={styles.header}>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel="스토리 내용 보기"
          style={styles.heading}>
          <Text style={styles.date}>{storyDiaryDate(post.date)}</Text>
          {post.place ? (
            <Text style={styles.place} numberOfLines={1}>
              {post.place}
            </Text>
          ) : null}
        </Pressable>
        <View ref={moreRef} collapsable={false}>
          <Pressable
            onPress={openMenu}
            accessibilityRole="button"
            accessibilityLabel="게시물 옵션"
            hitSlop={8}
            style={({ pressed }) => pressed && { opacity: 0.5 }}>
            <AppIcon name="more" color={palette.muted} size={18} />
          </Pressable>
        </View>
      </View>

      <PhotoCarousel photos={post.photos} onPressPhoto={onOpen} />

      <View style={styles.meta}>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`댓글 ${post.comments.length}개`}
          hitSlop={6}
          style={({ pressed }) => pressed && { opacity: 0.5 }}>
          <Text style={styles.comments}>{commentLabel}</Text>
        </Pressable>
        <View style={styles.spacer} />
        {tagLabel ? <Text style={styles.tag}>#{tagLabel}</Text> : null}
      </View>

      {post.caption.length > 0 && (
        <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel="스토리 내용 보기">
          <Text style={styles.caption}>{post.caption}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  entry: {
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  date: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  place: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  comments: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  spacer: {
    flex: 1,
  },
  tag: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.accent,
  },
  caption: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
    letterSpacing: -0.2,
    color: palette.ink,
  },
});
