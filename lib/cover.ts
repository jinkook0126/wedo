import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image } from 'react-native';

import { supabase } from '@/lib/supabase';

const COVER_BUCKETS = ['covers', 'avatars'] as const;
const SIGNED_URL_TTL = 60 * 60;
const MAX_COVER_WIDTH = 1600;

export type CoverCropRect = {
  originX: number;
  originY: number;
  width: number;
  height: number;
};

export function readCoverImageSize(uri: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (error) => reject(error),
    );
  });
}

function clampCrop(rect: CoverCropRect, imageWidth: number, imageHeight: number): CoverCropRect {
  const originX = Math.max(0, Math.min(Math.round(rect.originX), imageWidth - 1));
  const originY = Math.max(0, Math.min(Math.round(rect.originY), imageHeight - 1));
  const width = Math.max(1, Math.min(Math.round(rect.width), imageWidth - originX));
  const height = Math.max(1, Math.min(Math.round(rect.height), imageHeight - originY));
  return { originX, originY, width, height };
}

export async function cropCoverImage(
  uri: string,
  rect: CoverCropRect,
  displaySize: { width: number; height: number },
) {
  const source = await ImageManipulator.manipulate(uri).renderAsync();
  const scaleX = displaySize.width > 0 ? source.width / displaySize.width : 1;
  const scaleY = displaySize.height > 0 ? source.height / displaySize.height : 1;
  const crop = clampCrop(
    {
      originX: rect.originX * scaleX,
      originY: rect.originY * scaleY,
      width: rect.width * scaleX,
      height: rect.height * scaleY,
    },
    source.width,
    source.height,
  );
  const context = ImageManipulator.manipulate(uri);
  context.crop(crop);
  if (crop.width > MAX_COVER_WIDTH) context.resize({ width: MAX_COVER_WIDTH });
  const rendered = await context.renderAsync();
  return rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.86 });
}

export async function uploadCover(userId: string, uri: string) {
  const response = await fetch(uri);
  if (!response.ok) throw new Error('cover fetch failed');
  const body = await response.arrayBuffer();
  const path = `${userId}/cover.jpg`;
  let lastError: unknown = new Error('cover upload failed');

  for (const bucket of COVER_BUCKETS) {
    const { error } = await supabase.storage.from(bucket).upload(path, body, {
      contentType: 'image/jpeg',
      upsert: true,
    });
    if (!error) return path;
    lastError = error;
  }

  throw lastError;
}

export async function signedCoverUrl(path: string) {
  for (const bucket of COVER_BUCKETS) {
    const signed = await supabase.storage.from(bucket).createSignedUrl(path, SIGNED_URL_TTL);
    if (signed.data?.signedUrl) return signed.data.signedUrl;
  }
  return null;
}
