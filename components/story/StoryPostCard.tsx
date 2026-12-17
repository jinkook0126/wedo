import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import type { StoryPost } from '@/constants/story-data';
import { storyRelativeDay } from '@/constants/story-data';
import { palette, radius, shadow, typography } from '@/constants/theme';

import type { MenuAnchor } from './StoryActionsMenu';
import { PersonAvatar } from './PersonAvatar';
import { PhotoCarousel } from './PhotoCarousel';

type Props = {
  post: StoryPost;
  tagLabel?: string;
  onOpen: () => void;
  onOpenMenu: (anchor: MenuAnchor) => void;
};

export function StoryPostCard({ post, tagLabel, onOpen, onOpenMenu }: Props) {
  const moreRef = useRef<ViewInstance>(null);
  const meta = [post.place, storyRelativeDay(post.date)].filter(Boolean).join(' · ');
  const showMore = post.caption.length > 36;

  const openMenu = () => {
    const node = moreRef.current as (ViewInstance & {
      measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
    }) | null;
    node?.measureInWindow?.((x, y, width, height) => onOpenMenu({ x, y, width, height }));
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <PersonAvatar name={post.author} uri={post.avatar} size={36} />
        <View style={styles.headerText}>
          <Text style={typography.body}>{post.author}</Text>
          <Text style={styles.meta}>{meta}</Text>
        </View>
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

      <View style={styles.actions}>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`댓글 ${post.comments.length}개`}
          hitSlop={6}
          style={({ pressed }) => [styles.commentButton, pressed && { opacity: 0.5 }]}>
          <AppIcon name="comment" color={palette.ink} size={22} />
          <Text style={styles.count}>{post.comments.length}</Text>
        </Pressable>
        <View style={styles.spacer} />
        {tagLabel ? <Text style={styles.tag}>#{tagLabel}</Text> : null}
      </View>

      {(post.caption.length > 0 || post.comments.length > 0) && (
        <View style={styles.copy}>
          {post.caption.length > 0 && (
            <Pressable
              onPress={onOpen}
              accessibilityRole="button"
              accessibilityLabel="스토리 내용 보기"
              style={styles.captionWrap}>
              <Text style={styles.caption} numberOfLines={2}>
                <Text style={styles.author}>{post.author} </Text>
                {post.caption}
              </Text>
              {showMore && <Text style={styles.more}>더보기</Text>}
            </Pressable>
          )}
          {post.comments.length > 0 && (
            <Pressable onPress={onOpen} accessibilityRole="button" hitSlop={4}>
              <Text style={styles.commentLink}>댓글 {post.comments.length}개 모두 보기</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerText: {
    flex: 1,
    gap: 1,
  },
  meta: {
    ...typography.micro,
    fontWeight: '600',
    color: palette.muted,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  commentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  count: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.ink,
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
  copy: {
    gap: 6,
  },
  captionWrap: {
    position: 'relative',
  },
  caption: {
    ...typography.body,
    fontWeight: '500',
    lineHeight: 21,
  },
  author: {
    fontWeight: '800',
  },
  more: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    paddingLeft: 6,
    backgroundColor: palette.surface,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 21,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  commentLink: {
    ...typography.caption,
    fontWeight: '600',
    color: palette.muted,
  },
});
