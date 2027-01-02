import { TAG_COLORS, type StoryComment, type StoryPost, type StoryTag } from '@/constants/story-data';
import { todayStamp, visibleBucketUserIds } from '@/lib/bucket';
import { visibleShareUserIds } from '@/lib/share';
import type { DraftPhoto } from '@/lib/photo-location';
import { readCachedSignedUrl, writeCachedSignedUrl } from '@/lib/signed-url';
import { supabase } from '@/lib/supabase';

const SIGNED_URL_TTL = 60 * 60;
const STORY_BUCKET = 'stories';

export type StoryAlbumRow = {
  id: string;
  user_id: string;
  label: string;
  color: string;
  created_at: string;
  updated_at: string;
};

export type StoryPhotoRow = {
  id: string;
  story_id: string;
  storage_path: string;
  sort_order: number;
  latitude: number | null;
  longitude: number | null;
  place: string | null;
  location_source: 'exif' | 'manual' | 'none';
};

export type StoryCommentRow = {
  id: string;
  story_id: string;
  user_id: string;
  body: string;
  created_at: string;
};

export type StoryRow = {
  id: string;
  user_id: string;
  album_id: string | null;
  bucket_item_id: string | null;
  story_date: string;
  caption: string;
  created_at: string;
  story_photos: StoryPhotoRow[] | null;
  story_comments: StoryCommentRow[] | null;
};

export type StoryPhotoItem = {
  uri: string;
  storagePath: string;
  latitude?: number;
  longitude?: number;
  place?: string;
  locationSource: 'exif' | 'manual' | 'none';
};

export type StoryDraftInput = {
  photos: DraftPhoto[];
  caption: string;
  date: string;
  tagId: string | null;
  bucketId: string | null;
  completeBucket: boolean;
};

export type StoryQueryData = {
  posts: StoryPost[];
  tags: StoryTag[];
};

const STORY_SELECT =
  'id, user_id, album_id, bucket_item_id, story_date, caption, created_at, story_photos(id, story_id, storage_path, sort_order, latitude, longitude, place, location_source), story_comments(id, story_id, user_id, body, created_at)';

function isRemoteUri(uri: string) {
  return uri.startsWith('https://') || uri.startsWith('http://');
}

function locationSourceOf(photo: DraftPhoto): StoryPhotoRow['location_source'] {
  if (photo.locationSource) return photo.locationSource;
  if (photo.latitude != null && photo.longitude != null) return photo.place ? 'manual' : 'exif';
  if (photo.place) return 'manual';
  return 'none';
}

async function signedStoryUrls(paths: string[]) {
  const unique = [...new Set(paths.filter(Boolean))];
  const urls = new Map<string, string>();
  const missing: string[] = [];
  for (const path of unique) {
    const cached = readCachedSignedUrl(STORY_BUCKET, path);
    if (cached) urls.set(path, cached);
    else missing.push(path);
  }
  if (missing.length === 0) return urls;

  const { data, error } = await supabase.storage.from(STORY_BUCKET).createSignedUrls(missing, SIGNED_URL_TTL);
  if (error) throw error;
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) {
      urls.set(item.path, item.signedUrl);
      writeCachedSignedUrl(STORY_BUCKET, item.path, item.signedUrl, SIGNED_URL_TTL);
    }
  }
  return urls;
}

async function signedAvatarUrls(paths: string[]) {
  const unique = [...new Set(paths.filter(Boolean))];
  const urls = new Map<string, string>();
  await Promise.all(
    unique.map(async (path) => {
      const cached = readCachedSignedUrl('avatars', path);
      if (cached) {
        urls.set(path, cached);
        return;
      }
      const signed = await supabase.storage.from('avatars').createSignedUrl(path, SIGNED_URL_TTL);
      if (signed.data?.signedUrl) {
        urls.set(path, signed.data.signedUrl);
        writeCachedSignedUrl('avatars', path, signed.data.signedUrl, SIGNED_URL_TTL);
      }
    }),
  );
  return urls;
}

function sortPhotos(rows: StoryPhotoRow[]) {
  return [...rows].sort((a, b) => a.sort_order - b.sort_order);
}

function sortComments(rows: StoryCommentRow[]) {
  return [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function mapStoryPost(
  row: StoryRow,
  nicknames: Map<string, string>,
  avatars: Map<string, string>,
  photoUrls: Map<string, string>,
): StoryPost {
  const photos = sortPhotos(row.story_photos ?? []);
  const photoItems: StoryPhotoItem[] = photos.map((photo) => ({
    uri: photoUrls.get(photo.storage_path) ?? '',
    storagePath: photo.storage_path,
    latitude: photo.latitude ?? undefined,
    longitude: photo.longitude ?? undefined,
    place: photo.place ?? undefined,
    locationSource: photo.location_source,
  }));
  const comments: StoryComment[] = sortComments(row.story_comments ?? []).map((comment) => ({
    id: comment.id,
    userId: comment.user_id,
    author: nicknames.get(comment.user_id) ?? '이전 사용자',
    avatar: avatars.get(comment.user_id) ?? '',
    text: comment.body,
    createdAt: comment.created_at,
  }));

  return {
    id: row.id,
    author: nicknames.get(row.user_id) ?? '',
    avatar: avatars.get(row.user_id) ?? '',
    place: photoItems.find((photo) => photo.place)?.place?.trim() ?? '',
    date: row.story_date,
    photos: photoItems.map((photo) => photo.uri).filter((uri) => uri.length > 0),
    photoItems,
    caption: row.caption,
    tagId: row.album_id,
    bucketId: row.bucket_item_id,
    comments,
  };
}

export function mapStoryAlbum(row: StoryAlbumRow, posts: StoryPost[]): StoryTag {
  const used = posts.filter((post) => post.tagId === row.id);
  const usedAt = used.reduce((latest, post) => Math.max(latest, Date.parse(post.date) || 0), 0);
  return {
    id: row.id,
    label: row.label,
    color: row.color,
    recent: used.length > 0,
    usedAt: usedAt || Date.parse(row.updated_at) || 0,
  };
}

export async function fetchStoryState(userId: string): Promise<StoryQueryData> {
  const [coupleIds, ownerIds] = await Promise.all([
    visibleBucketUserIds(userId),
    visibleShareUserIds(userId, 'stories'),
  ]);
  const [{ data: storyRows, error: storyError }, { data: albumRows, error: albumError }, { data: profiles, error: profileError }] =
    await Promise.all([
      supabase.from('stories').select(STORY_SELECT).in('user_id', ownerIds).order('story_date', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('story_albums').select('id, user_id, label, color, created_at, updated_at').in('user_id', ownerIds),
      supabase.from('profiles').select('user_id, nickname, avatar_path').in('user_id', coupleIds),
    ]);
  if (storyError) throw storyError;
  if (albumError) throw albumError;
  if (profileError) throw profileError;

  const stories = (storyRows ?? []) as StoryRow[];
  const albums = (albumRows ?? []) as StoryAlbumRow[];
  const nicknames = new Map((profiles ?? []).map((profile) => [profile.user_id, profile.nickname]));
  const avatarPaths = new Map(
    (profiles ?? [])
      .filter((profile) => profile.avatar_path)
      .map((profile) => [profile.user_id, profile.avatar_path as string]),
  );
  const [photoUrls, avatarUrls] = await Promise.all([
    signedStoryUrls(stories.flatMap((story) => (story.story_photos ?? []).map((photo) => photo.storage_path))),
    signedAvatarUrls([...avatarPaths.values()]),
  ]);
  const avatars = new Map(
    [...avatarPaths.entries()].flatMap(([id, path]) => {
      const url = avatarUrls.get(path);
      return url ? [[id, url] as const] : [];
    }),
  );

  const posts = stories.map((row) => mapStoryPost(row, nicknames, avatars, photoUrls));
  return {
    posts,
    tags: albums.map((album) => mapStoryAlbum(album, posts)),
  };
}

async function uploadStoryPhoto(userId: string, storyId: string, uri: string) {
  const response = await fetch(uri);
  if (!response.ok) throw new Error('story photo fetch failed');
  const body = await response.arrayBuffer();
  const photoId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const path = `${userId}/${storyId}/${photoId}.jpg`;
  const { error } = await supabase.storage.from(STORY_BUCKET).upload(path, body, {
    contentType: 'image/jpeg',
    upsert: true,
  });
  if (error) throw error;
  return path;
}

async function resolvePhotoPath(userId: string, storyId: string, photo: DraftPhoto) {
  if (photo.storagePath) return photo.storagePath;
  if (isRemoteUri(photo.uri)) throw new Error('story photo path missing');
  return uploadStoryPhoto(userId, storyId, photo.uri);
}

async function replaceStoryPhotos(userId: string, storyId: string, photos: DraftPhoto[], previousPaths: string[]) {
  const nextRows = [];
  for (const [index, photo] of photos.entries()) {
    const storagePath = await resolvePhotoPath(userId, storyId, photo);
    const latitude = photo.latitude ?? null;
    const longitude = photo.longitude ?? null;
    nextRows.push({
      story_id: storyId,
      storage_path: storagePath,
      sort_order: index,
      latitude,
      longitude,
      place: photo.place?.trim() || null,
      location_source: locationSourceOf(photo),
    });
  }

  const { error: deleteError } = await supabase.from('story_photos').delete().eq('story_id', storyId);
  if (deleteError) throw deleteError;

  if (nextRows.length > 0) {
    const { error: insertError } = await supabase.from('story_photos').insert(nextRows);
    if (insertError) throw insertError;
  }

  const kept = new Set(nextRows.map((row) => row.storage_path));
  const removed = previousPaths.filter((path) => !kept.has(path));
  if (removed.length > 0) {
    await supabase.storage.from(STORY_BUCKET).remove(removed);
  }
}

async function syncBucketLink(storyId: string, draft: StoryDraftInput, previousBucketId: string | null) {
  const { bucketId, completeBucket } = draft;
  if (previousBucketId && previousBucketId !== bucketId) {
    const { error } = await supabase
      .from('bucket_items')
      .update({ story_id: null })
      .eq('id', previousBucketId)
      .eq('story_id', storyId);
    if (error) throw error;
  }
  if (!bucketId) return;

  const { data: taken, error: takenError } = await supabase
    .from('stories')
    .select('id')
    .eq('bucket_item_id', bucketId)
    .neq('id', storyId);
  if (takenError) throw takenError;
  if ((taken ?? []).length > 0) {
    const { error } = await supabase
      .from('stories')
      .update({ bucket_item_id: null })
      .eq('bucket_item_id', bucketId)
      .neq('id', storyId);
    if (error) throw error;
  }

  if (completeBucket) {
    // 작성 도중 상대가 먼저 달성했다면 기존 달성일을 유지하고 연결만 한다.
    const { data, error } = await supabase
      .from('bucket_items')
      .update({ story_id: storyId, done: true, completed_at: todayStamp() })
      .eq('id', bucketId)
      .eq('done', false)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (data) return;
  }

  const { error } = await supabase
    .from('bucket_items')
    .update({ story_id: storyId })
    .eq('id', bucketId)
    .select('id')
    .single();
  if (error) throw error;
}

async function clearBucketStoryLinks(bucketId: string, keepStoryId?: string) {
  let storyQuery = supabase.from('stories').update({ bucket_item_id: null }).eq('bucket_item_id', bucketId);
  if (keepStoryId) storyQuery = storyQuery.neq('id', keepStoryId);
  const { error: storyError } = await storyQuery;
  if (storyError) throw storyError;

  let bucketQuery = supabase.from('bucket_items').update({ story_id: null }).eq('id', bucketId);
  if (keepStoryId) bucketQuery = bucketQuery.neq('story_id', keepStoryId);
  const { error: bucketError } = await bucketQuery;
  if (bucketError) throw bucketError;
}

export async function createStory(userId: string, draft: StoryDraftInput) {
  if (draft.bucketId) await clearBucketStoryLinks(draft.bucketId);

  const { data, error } = await supabase
    .from('stories')
    .insert({
      user_id: userId,
      album_id: draft.tagId,
      bucket_item_id: draft.bucketId,
      story_date: draft.date,
      caption: draft.caption,
    })
    .select('id')
    .single();
  if (error || !data) throw error ?? new Error('story insert failed');

  try {
    await replaceStoryPhotos(userId, data.id, draft.photos, []);
    await syncBucketLink(data.id, draft, null);
  } catch (cause) {
    await supabase.from('stories').delete().eq('id', data.id);
    throw cause;
  }

  return data.id as string;
}

export async function updateStory(userId: string, storyId: string, draft: StoryDraftInput, previous: StoryPost) {
  const linkChanged = draft.bucketId !== previous.bucketId;
  if (linkChanged && draft.bucketId) await clearBucketStoryLinks(draft.bucketId, storyId);

  const { error } = await supabase
    .from('stories')
    .update({
      album_id: draft.tagId,
      bucket_item_id: draft.bucketId,
      story_date: draft.date,
      caption: draft.caption,
    })
    .eq('id', storyId);
  if (error) throw error;

  const previousPaths = (previous.photoItems ?? []).map((photo) => photo.storagePath);
  await replaceStoryPhotos(userId, storyId, draft.photos, previousPaths);
  if (linkChanged) await syncBucketLink(storyId, draft, previous.bucketId);
}

export async function deleteStory(story: StoryPost) {
  const paths = (story.photoItems ?? []).map((photo) => photo.storagePath);
  const { error } = await supabase.from('stories').delete().eq('id', story.id);
  if (error) throw error;
  if (paths.length > 0) await supabase.storage.from(STORY_BUCKET).remove(paths);
}

export async function createStoryAlbum(userId: string, label: string, existingCount: number) {
  const { data, error } = await supabase
    .from('story_albums')
    .insert({
      user_id: userId,
      label: label.trim(),
      color: TAG_COLORS[existingCount % TAG_COLORS.length],
    })
    .select('id, user_id, label, color, created_at, updated_at')
    .single();
  if (error || !data) throw error ?? new Error('album insert failed');
  return data as StoryAlbumRow;
}

export async function fetchCommentAuthor(userId: string) {
  const { data: profile } = await supabase
    .from('profiles')
    .select('nickname, avatar_path')
    .eq('user_id', userId)
    .maybeSingle();
  let avatar = '';
  if (profile?.avatar_path) {
    const signed = await signedAvatarUrls([profile.avatar_path]);
    avatar = signed.get(profile.avatar_path) ?? '';
  }
  return {
    nickname: profile?.nickname ?? '',
    avatar,
  };
}

export async function createStoryComment(userId: string, storyId: string, body: string) {
  const { data, error } = await supabase
    .from('story_comments')
    .insert({
      story_id: storyId,
      user_id: userId,
      body: body.trim(),
    })
    .select('id, story_id, user_id, body, created_at')
    .single();
  if (error || !data) throw error ?? new Error('comment insert failed');
  return data as StoryCommentRow;
}

export { STORY_BUCKET, STORY_SELECT };

export async function changeStoryComment(userId: string, storyId: string, id: string, text: string | null) {
  const comments = supabase.from('story_comments');
  const mutation = text === null ? comments.delete() : comments.update({ body: text });
  const { error } = await mutation
    .eq('id', id)
    .eq('story_id', storyId)
    .eq('user_id', userId)
    .select('id')
    .single();
  if (error) throw error;
}
