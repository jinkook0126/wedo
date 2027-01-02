import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';

import { useAuth } from '@/components/auth/AuthProvider';
import type { StoryPost, StoryTag } from '@/constants/story-data';
import { queryKeys } from '@/lib/query-keys';
import {
  createStory,
  createStoryAlbum,
  createStoryComment,
  changeStoryComment,
  deleteStory,
  fetchCommentAuthor,
  fetchStoryState,
  mapStoryAlbum,
  updateStory,
  type StoryDraftInput,
  type StoryQueryData,
} from '@/lib/story';

export type StoryDraft = StoryDraftInput;

type StoriesContextValue = {
  posts: StoryPost[];
  tags: StoryTag[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  addPost: (draft: StoryDraft) => Promise<string>;
  updatePost: (id: string, draft: StoryDraft) => Promise<void>;
  removePost: (id: string) => Promise<void>;
  changeComment: (postId: string, commentId: string, text: string | null) => Promise<void>;
  addComment: (id: string, text: string) => Promise<void>;
  addTag: (label: string) => Promise<string>;
  touchTag: (id: string) => void;
};

const StoriesContext = createContext<StoriesContextValue | null>(null);

const EMPTY_STATE: StoryQueryData = { posts: [], tags: [] };

export function StoriesProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const queryClient = useQueryClient();
  const queryKey = queryKeys.stories(userId ?? '');

  const query = useQuery({
    queryKey,
    queryFn: () => fetchStoryState(userId!),
    enabled: Boolean(userId),
  });

  const posts = query.data?.posts ?? EMPTY_STATE.posts;
  const tags = query.data?.tags ?? EMPTY_STATE.tags;

  const write = useCallback(
    (updater: (current: StoryQueryData) => StoryQueryData) => {
      if (!userId) return;
      queryClient.setQueryData<StoryQueryData>(queryKeys.stories(userId), (current) =>
        updater(current ?? EMPTY_STATE),
      );
    },
    [queryClient, userId],
  );

  const reload = useCallback(async () => {
    if (!userId) return;
    await query.refetch();
  }, [query, userId]);

  const addPost = useCallback(
    async (draft: StoryDraft) => {
      if (!userId) throw new Error('signed out');
      const id = await createStory(userId, draft);
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({ queryKey: queryKeys.buckets(userId) }),
      ]);
      return id;
    },
    [query, queryClient, userId],
  );

  const updatePost = useCallback(
    async (id: string, draft: StoryDraft) => {
      if (!userId) throw new Error('signed out');
      const current = queryClient.getQueryData<StoryQueryData>(queryKeys.stories(userId));
      const previous = current?.posts.find((post) => post.id === id);
      if (!previous) throw new Error('story missing');
      await updateStory(userId, id, draft, previous);
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({ queryKey: queryKeys.buckets(userId) }),
      ]);
    },
    [query, queryClient, userId],
  );

  const removePost = useCallback(
    async (id: string) => {
      const current = userId ? queryClient.getQueryData<StoryQueryData>(queryKeys.stories(userId)) : undefined;
      const story = current?.posts.find((post) => post.id === id);
      if (!story) throw new Error('story missing');
      await deleteStory(story);
      if (userId) void queryClient.invalidateQueries({ queryKey: queryKeys.buckets(userId) });
      write((state) => {
        const posts = state.posts.filter((post) => post.id !== id);
        return {
          posts,
          tags: state.tags.map((tag) => ({
            ...tag,
            recent: posts.some((post) => post.tagId === tag.id),
          })),
        };
      });
    },
    [queryClient, userId, write],
  );

  const changeComment = useCallback(
    async (postId: string, commentId: string, text: string | null) => {
      if (!userId) throw new Error('signed out');
      await changeStoryComment(userId, postId, commentId, text);
      write((state) => ({
        ...state,
        posts: state.posts.map((post) => {
          if (post.id !== postId) return post;
          const comments = text === null
            ? post.comments.filter((comment) => comment.id !== commentId)
            : post.comments.map((comment) => comment.id === commentId ? { ...comment, text } : comment);
          return { ...post, comments };
        }),
      }));
    },
    [userId, write],
  );

  const addComment = useCallback(
    async (id: string, text: string) => {
      if (!userId) throw new Error('signed out');
      const comment = await createStoryComment(userId, id, text);
      const author = await fetchCommentAuthor(userId);
      write((state) => ({
        ...state,
        posts: state.posts.map((post) =>
          post.id === id
            ? {
                ...post,
                comments: [
                  ...post.comments,
                  {
                    id: comment.id,
                    userId,
                    author: author.nickname,
                    avatar: author.avatar,
                    text: comment.body,
                    createdAt: comment.created_at,
                  },
                ],
              }
            : post,
        ),
      }));
    },
    [userId, write],
  );

  const addTag = useCallback(
    async (label: string) => {
      if (!userId) throw new Error('signed out');
      const album = await createStoryAlbum(userId, label, tags.length);
      write((state) => ({
        ...state,
        tags: [...state.tags, mapStoryAlbum(album, state.posts)],
      }));
      return album.id;
    },
    [tags.length, userId, write],
  );

  const touchTag = useCallback(
    (id: string) => {
      write((state) => ({
        ...state,
        tags: state.tags.map((tag) => (tag.id === id ? { ...tag, recent: true, usedAt: Date.now() } : tag)),
      }));
    },
    [write],
  );

  const value = useMemo(
    () => ({
      posts,
      tags,
      loading: Boolean(userId) && query.isLoading,
      error: query.isError ? '스토리를 불러오지 못했어요' : null,
      reload,
      addPost,
      updatePost,
      removePost,
      addComment,
      changeComment,
      addTag,
      touchTag,
    }),
    [addComment, changeComment, addPost, addTag, posts, query.isError, query.isLoading, reload, removePost, tags, touchTag, updatePost, userId],
  );

  return <StoriesContext.Provider value={value}>{children}</StoriesContext.Provider>;
}

export function useStories() {
  const value = useContext(StoriesContext);
  if (!value) throw new Error('useStories must be used within StoriesProvider');
  return value;
}
