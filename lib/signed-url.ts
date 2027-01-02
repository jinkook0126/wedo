const REFRESH_BEFORE_MS = 5 * 60 * 1000;

type CachedSignedUrl = {
  url: string;
  expiresAt: number;
};

const cache = new Map<string, CachedSignedUrl>();

function cacheKey(bucket: string, path: string) {
  return `${bucket}/${path}`;
}

export function readCachedSignedUrl(bucket: string, path: string) {
  const entry = cache.get(cacheKey(bucket, path));
  if (!entry) return null;
  if (entry.expiresAt - Date.now() <= REFRESH_BEFORE_MS) {
    cache.delete(cacheKey(bucket, path));
    return null;
  }
  return entry.url;
}

export function writeCachedSignedUrl(bucket: string, path: string, url: string, ttlSeconds: number) {
  cache.set(cacheKey(bucket, path), {
    url,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export function clearSignedUrls() {
  cache.clear();
}
