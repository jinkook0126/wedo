import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Platform,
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

import { useAuth } from '@/components/auth/AuthProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { commentStamp, storyDetailDate } from '@/constants/story-data';
import { palette, radius } from '@/constants/theme';

import { PersonAvatar } from './PersonAvatar';
import { PhotoGallery } from './PhotoGallery';
import { PhotoCarousel } from './PhotoCarousel';
import { useStoryMenu } from './StoryActionsMenu';
import { useStories } from './StoriesProvider';

export function StoryDetail({ postId }: { postId: string }) {
  const { session } = useAuth();
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { posts, tags, addComment, changeComment, loading } = useStories();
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
  const value = edit?.text ?? draft;
  const canSend = !busy && value.trim().length > 0;
  const bottom = Platform.OS === 'android' ? insets.bottom + 16 : Math.max(insets.bottom, 8);

  const scrollToComments = () => {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  const submit = async () => {
    if (!canSend) return;
    setBusy(true);
    try {
      if (edit) {
        await changeComment(postId, edit.id, value.trim());
        setEdit(null);
      } else {
        await addComment(postId, value.trim());
        setDraft('');
        scrollToComments();
      }
    } catch {
      Alert.alert(edit ? '댓글을 수정하지 못했어요' : '댓글을 남기지 못했어요', '잠시 후 다시 시도해 주세요');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = (id: string) => {
    Alert.alert('댓글을 삭제할까요?', '삭제한 댓글은 복구할 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await changeComment(postId, id, null);
          } catch {
            Alert.alert('댓글을 삭제하지 못했어요', '잠시 후 다시 시도해 주세요');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const showMenu = () => {
    measureButton(moreRef.current, (x, y, width, height) =>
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

          <PhotoCarousel
            photos={post.photos}
            rounded={false}
            photoLabel="사진 크게 보기"
            onPressPhoto={(index) => {
              Keyboard.dismiss();
              setPhotoIndex(index);
            }}
          />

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
                    {session && comment.userId === session.user.id && !edit && (
                      <CommentMore
                        disabled={busy}
                        onOpen={(x, y, width, height) =>
                          openMenu(post.id, { x, y, width, height }, {
                            onEdit: () => setEdit({ id: comment.id, text: comment.text }),
                            onDelete: () => confirmDelete(comment.id),
                          })
                        }
                      />
                    )}
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>

        <View style={[styles.composer, { paddingBottom: keyboardOpen ? 8 : bottom }]}>
          {edit && (
            <Pressable disabled={busy} onPress={() => setEdit(null)} accessibilityRole="button" hitSlop={6}>
              <Text style={styles.tag}>취소</Text>
            </Pressable>
          )}
          <TextInput
            key={edit?.id ?? 'new'}
            autoFocus={!!edit}
            editable={!busy}
            value={value}
            onChangeText={(text) => edit ? setEdit({ ...edit, text }) : setDraft(text)}
            onFocus={scrollToComments}
            onSubmitEditing={submit}
            placeholder={edit ? '댓글 수정' : '댓글을 남겨 보세요'}
            placeholderTextColor={palette.muted}
            returnKeyType="send"
            maxLength={200}
            style={styles.input}
          />
          <Pressable
            onPress={submit}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={edit ? '댓글 수정 저장' : '댓글 남기기'}
            accessibilityState={{ disabled: !canSend }}
            style={({ pressed }) => [styles.send, canSend && styles.sendOn, pressed && canSend && styles.pressed]}>
            <AppIcon name={edit ? 'check' : 'arrowUp'} color={canSend ? '#FFFFFF' : palette.muted} size={16} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      {photoIndex !== null && post.photos.length > 0 && (
        <PhotoGallery photos={post.photos} initialIndex={photoIndex} onClose={() => setPhotoIndex(null)} />
      )}
    </SafeAreaView>
  );
}

type MeasureCallback = (x: number, y: number, width: number, height: number) => void;

function measureButton(view: ViewInstance | null, callback: MeasureCallback) {
  const node = view as (ViewInstance & { measureInWindow?: (fn: MeasureCallback) => void }) | null;
  node?.measureInWindow?.(callback);
}

function CommentMore({ disabled, onOpen }: { disabled: boolean; onOpen: MeasureCallback }) {
  const ref = useRef<ViewInstance>(null);
  return (
    <View ref={ref} collapsable={false}>
      <Pressable
        disabled={disabled}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="댓글 더보기"
        style={styles.commentMore}
        onPress={() => measureButton(ref.current, onOpen)}>
        <AppIcon name="more" color={palette.muted} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  commentMore: {
    padding: 8,
    transform: [{ rotate: '90deg' }],
  },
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
