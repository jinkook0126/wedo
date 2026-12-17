import { createContext, useContext, useState, type ReactNode } from 'react';

import { COVER_PHOTO_URI } from '@/constants/sample-data';
import {
  CURRENT_USER,
  initialPosts,
  initialTags,
  TAG_COLORS,
  type StoryPost,
  type StoryTag,
} from '@/constants/story-data';

export type StoryDraft = {
  photos: string[];
  caption: string;
  date: string;
  place: string;
  tagId: string | null;
  bucketId: string | null;
};

type StoriesContextValue = {
  posts: StoryPost[];
  tags: StoryTag[];
  addPost: (draft: StoryDraft) => string;
  updatePost: (id: string, draft: StoryDraft) => void;
  removePost: (id: string) => void;
  toggleLike: (id: string) => void;
  addComment: (id: string, text: string) => void;
  addTag: (label: string) => string;
  touchTag: (id: string) => void;
};

const StoriesContext = createContext<StoriesContextValue | null>(null);

export function StoriesProvider({ children }: { children: ReactNode }) {
  const [posts, setPosts] = useState(initialPosts);
  const [tags, setTags] = useState(initialTags);

  const addPost = (draft: StoryDraft) => {
    const id = `p${Date.now()}`;
    setPosts((prev) => [
      {
        id,
        author: CURRENT_USER,
        avatar: COVER_PHOTO_URI,
        liked: false,
        likeCount: 0,
        comments: [],
        ...draft,
      },
      ...prev,
    ]);
    return id;
  };

  const updatePost = (id: string, draft: StoryDraft) => {
    setPosts((prev) => prev.map((post) => (post.id === id ? { ...post, ...draft } : post)));
  };

  const removePost = (id: string) => {
    setPosts((prev) => prev.filter((post) => post.id !== id));
  };

  const toggleLike = (id: string) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== id) return post;
        const liked = !post.liked;
        return { ...post, liked, likeCount: Math.max(0, post.likeCount + (liked ? 1 : -1)) };
      }),
    );
  };

  const addComment = (id: string, text: string) => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === id
          ? {
              ...post,
              comments: [
                ...post.comments,
                { id: `c${Date.now()}`, author: CURRENT_USER, text, createdAt: new Date().toISOString() },
              ],
            }
          : post,
      ),
    );
  };

  const addTag = (label: string) => {
    const id = `tag${Date.now()}`;
    setTags((prev) => [
      ...prev,
      {
        id,
        label: label.trim(),
        color: TAG_COLORS[prev.length % TAG_COLORS.length],
        recent: true,
        usedAt: Date.now(),
      },
    ]);
    return id;
  };

  const touchTag = (id: string) => {
    setTags((prev) => prev.map((tag) => (tag.id === id ? { ...tag, recent: true, usedAt: Date.now() } : tag)));
  };

  return (
    <StoriesContext.Provider
      value={{ posts, tags, addPost, updatePost, removePost, toggleLike, addComment, addTag, touchTag }}>
      {children}
    </StoriesContext.Provider>
  );
}

export function useStories() {
  const value = useContext(StoriesContext);
  if (!value) throw new Error('useStories must be used within StoriesProvider');
  return value;
}
