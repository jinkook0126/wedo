import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/components/auth/AuthProvider';
import { MemoTabs } from '@/components/memo/MemoTabs';
import { useStories } from '@/components/story/StoriesProvider';
import { useStoryMenu } from '@/components/story/StoryActionsMenu';
import { StoryEmptyFeed } from '@/components/story/StoryEmptyFeed';
import { StoryHighlights } from '@/components/story/StoryHighlights';
import { StoryMap } from '@/components/story/StoryMap';
import { StoryPostCard } from '@/components/story/StoryPostCard';
import { FAB_SIZE, FloatingAddButton } from '@/components/ui/FloatingAddButton';
import { highlightPhotos } from '@/constants/story-data';
import { palette, spacing, typography } from '@/constants/theme';
import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';
import { queryKeys } from '@/lib/query-keys';

const TABS = [
  { value: 'feed', label: '피드' },
  { value: 'map', label: '지도' },
] as const;

type StoryTab = (typeof TABS)[number]['value'];

export default function StoryScreen() {
  const { posts, tags, loading, error } = useStories();
  const { session } = useAuth();
  const { openMenu, closeMenu } = useStoryMenu();
  const [tab, setTab] = useState<StoryTab>('feed');
  useRefreshOnFocus([queryKeys.stories(session?.user.id ?? '')]);
  const showEmptyFeed = !loading && !error && posts.length === 0;

  const openNewStory = () => {
    closeMenu();
    router.push('/story/new');
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.tabs}>
        <MemoTabs
          options={TABS}
          value={tab}
          onChange={(next) => {
            closeMenu();
            setTab(next);
          }}
        />
      </View>
      {tab === 'feed' ? (
        <ScrollView
          onScrollBeginDrag={closeMenu}
          contentContainerStyle={[styles.content, showEmptyFeed && styles.contentFill]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          <StoryHighlights
            tags={tags}
            posts={posts}
            onSelect={(id) => {
              closeMenu();
              if (highlightPhotos(posts, id).length === 0) return;
              router.push({ pathname: '/story/tag/[id]', params: { id } });
            }}
          />
          {loading ? (
            <Text style={styles.empty}>스토리를 불러오는 중이에요</Text>
          ) : error ? (
            <Text style={styles.empty}>{error}</Text>
          ) : showEmptyFeed ? (
            <StoryEmptyFeed onWrite={openNewStory} />
          ) : (
            posts.map((post) => (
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
      ) : (
        <StoryMap posts={posts} tags={tags} />
      )}
      {tab === 'feed' && (
        <FloatingAddButton
          accessibilityLabel="새 스토리"
          onPress={openNewStory}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  tabs: {
    paddingTop: 8,
    paddingHorizontal: spacing.screen,
    paddingBottom: 14,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingBottom: FAB_SIZE + spacing.screen * 2,
    gap: 28,
  },
  contentFill: {
    flexGrow: 1,
  },
  empty: {
    ...typography.body,
    fontWeight: '600',
    color: palette.muted,
    textAlign: 'center',
    paddingVertical: 32,
  },
});
