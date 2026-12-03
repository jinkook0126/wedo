import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useStories } from '@/components/story/StoriesProvider';
import { useStoryMenu } from '@/components/story/StoryActionsMenu';
import { StoryHighlights } from '@/components/story/StoryHighlights';
import { StoryPostCard } from '@/components/story/StoryPostCard';
import { FAB_SIZE, FloatingAddButton } from '@/components/ui/FloatingAddButton';
import { palette, spacing, typography } from '@/constants/theme';

export default function StoryScreen() {
  const { posts, tags } = useStories();
  const { openMenu, closeMenu } = useStoryMenu();
  const [tagId, setTagId] = useState<string | null>(null);
  const visible = tagId ? posts.filter((post) => post.tagId === tagId) : posts;

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView
        onScrollBeginDrag={closeMenu}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <StoryHighlights
          tags={tags}
          selectedId={tagId}
          onSelect={(id) => setTagId((current) => (current === id ? null : id))}
        />
        {visible.length === 0 ? (
          <Text style={styles.empty}>
            {tagId ? '이 태그의 스토리가 아직 없어요' : '아직 기록된 스토리가 없어요'}
          </Text>
        ) : (
          visible.map((post) => (
            <StoryPostCard
              key={post.id}
              post={post}
              tagLabel={tags.find((tag) => tag.id === post.tagId)?.label}
              onOpen={() => {
                closeMenu();
                router.push({ pathname: '/story/[id]', params: { id: post.id } });
              }}
              onOpenMenu={(anchor) => openMenu(post.id, anchor)}
            />
          ))
        )}
      </ScrollView>
      <FloatingAddButton
        accessibilityLabel="새 스토리"
        onPress={() => {
          closeMenu();
          router.push('/story/new');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  content: {
    paddingTop: 12,
    paddingHorizontal: spacing.screen,
    paddingBottom: FAB_SIZE + spacing.screen * 2,
    gap: spacing.section,
  },
  empty: {
    ...typography.body,
    fontWeight: '600',
    color: palette.muted,
    textAlign: 'center',
    paddingVertical: 32,
  },
});
