import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/AppIcon';
import { commentStamp, storyDetailDate } from '@/constants/story-data';
import { palette, radius } from '@/constants/theme';

import { PersonAvatar } from './PersonAvatar';
import { PhotoCarousel } from './PhotoCarousel';
import { useStoryMenu } from './StoryActionsMenu';
import { useStories } from './StoriesProvider';

export function StoryDetail({ postId }: { postId: string }) {
  const { posts, tags, addComment, loading } = useStories();
  const { openMenu, closeMenu } = useStoryMenu();
  const insets = useSafeAreaInsets();
  const post = posts.find((item) => item.id === postId);
  const tag = tags.find((item) => item.id === post?.tagId);
  const moreRef = useRef<ViewInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const removed = useRef(false);
  const [draft, setDraft] = useState('');
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (loading || post || removed.current) return;
    router.back();
  }, [loading, post]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardOpen(true);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (!post) return null;

  const meta = [post.place, storyDetailDate(post.date)].filter(Boolean).join(' · ');
  const canSend = draft.trim().length > 0;

  const scrollToComments = () => {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    void addComment(post.id, text)
      .then(() => {
        setDraft('');
        scrollToComments();
      })
      .catch(() => {
        Alert.alert('댓글을 남기지 못했어요', '잠시 후 다시 시도해 주세요');
      });
  };

  const showMenu = () => {
    const node = moreRef.current as (ViewInstance & {
      measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
    }) | null;
    node?.measureInWindow?.((x, y, width, height) =>
      openMenu(post.id, { x, y, width, height }, {
        onDeleted: () => {
          removed.current = true;
          router.back();
        },
      }),
    );
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.nav}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          hitSlop={8}
          style={({ pressed }) => pressed && styles.pressed}>
          <AppIcon name="chevronLeft" color={palette.ink} size={22} />
        </Pressable>
        <View ref={moreRef} collapsable={false}>
          <Pressable
            onPress={showMenu}
            accessibilityRole="button"
            accessibilityLabel="게시물 옵션"
            hitSlop={8}
            style={({ pressed }) => pressed && styles.pressed}>
            <AppIcon name="more" color={palette.ink} size={20} />
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          ref={scrollRef}
          onScrollBeginDrag={closeMenu}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}>
          <View style={styles.author}>
            <PersonAvatar name={post.author} uri={post.avatar} size={40} />
            <View style={styles.authorText}>
              <Text style={styles.name}>{post.author}</Text>
              <Text style={styles.meta}>{meta}</Text>
            </View>
          </View>

          <PhotoCarousel photos={post.photos} rounded={false} />

          <View style={styles.body}>
            {tag ? <Text style={styles.tag}>#{tag.label}</Text> : null}

            {post.caption.length > 0 && <Text style={styles.caption}>{post.caption}</Text>}

            {post.comments.length > 0 && (
              <View style={styles.comments}>
                <Text style={styles.commentHeading}>댓글 {post.comments.length}</Text>
                {post.comments.map((comment) => (
                  <View key={comment.id} style={styles.comment}>
                    <PersonAvatar name={comment.author} uri={comment.avatar} size={32} />
                    <View style={styles.commentBody}>
                      <Text style={styles.commentText}>
                        <Text style={styles.commentAuthor}>{comment.author} </Text>
                        {comment.text}
                      </Text>
                      <Text style={styles.stamp}>{commentStamp(comment.createdAt)}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>

        <View style={[styles.composer, { paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 8) }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onFocus={scrollToComments}
            onSubmitEditing={submit}
            placeholder="댓글을 남겨 보세요"
            placeholderTextColor={palette.muted}
            returnKeyType="send"
            maxLength={200}
            style={styles.input}
          />
          <Pressable
            onPress={submit}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="댓글 남기기"
            accessibilityState={{ disabled: !canSend }}
            style={({ pressed }) => [styles.send, canSend && styles.sendOn, pressed && canSend && styles.pressed]}>
            <AppIcon name="arrowUp" color={canSend ? '#FFFFFF' : palette.muted} size={16} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  flex: {
    flex: 1,
  },
  nav: {
    height: 48,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pressed: {
    opacity: 0.5,
  },
  content: {
    paddingBottom: 24,
  },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  authorText: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  meta: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 4,
    gap: 14,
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
  comments: {
    gap: 16,
    marginTop: 4,
  },
  commentHeading: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  comment: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  commentBody: {
    flex: 1,
    gap: 3,
  },
  commentText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  commentAuthor: {
    fontWeight: '800',
  },
  stamp: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    letterSpacing: -0.1,
    color: palette.muted,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  input: {
    flex: 1,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: palette.surface,
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: -0.2,
    color: palette.ink,
  },
  send: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: palette.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOn: {
    backgroundColor: palette.accent,
  },
});
