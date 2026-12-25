import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type Region } from 'react-native-maps';

import { AppIcon } from '@/components/ui/AppIcon';
import type { StoryPhotoItem, StoryPost, StoryTag } from '@/constants/story-data';
import { palette, radius, shadow } from '@/constants/theme';
import { formatMonthDay, fromDateKey } from '@/lib/date';

const SEOUL: Region = {
  latitude: 37.5665,
  longitude: 126.978,
  latitudeDelta: 0.18,
  longitudeDelta: 0.18,
};

type PhotoPin = {
  id: string;
  place: string;
  latitude: number;
  longitude: number;
  color: string;
  posts: StoryPost[];
  photos: { uri: string; storyId: string }[];
};

type Props = {
  posts: StoryPost[];
  tags: StoryTag[];
};

export function StoryMap({ posts, tags }: Props) {
  const mapRef = useRef<MapView>(null);
  const [mapReady, setMapReady] = useState(false);
  const [tagId, setTagId] = useState<string | null>(null);
  const pins = useMemo(() => pinsFromPosts(posts, tags, tagId), [posts, tags, tagId]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = pins.find((pin) => pin.id === selectedId) ?? pins[0] ?? null;

  useEffect(() => {
    if (!mapReady || pins.length === 0) return;
    const frame = requestAnimationFrame(() => {
      mapRef.current?.animateToRegion(regionFor(pinsForViewport(pins, pins[0] ?? null)), 350);
    });
    return () => cancelAnimationFrame(frame);
  }, [mapReady, pins]);

  const selectTag = (id: string | null) => {
    setTagId(id);
  };

  return (
    <View style={styles.fill}>
      <MapView
        ref={mapRef}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        style={styles.map}
        initialRegion={regionFor(pinsForViewport(pins, pins[0] ?? null))}
        onMapReady={() => setMapReady(true)}
        accessibilityLabel="스토리 지도">
        {pins.map((pin) => {
          const selectedPin = pin.id === selected?.id;
          return (
            <PhotoMarker
              key={`${pin.id}:${selectedPin ? 'on' : 'off'}`}
              pin={pin}
              selected={selectedPin}
              onPress={() => setSelectedId(pin.id)}
            />
          );
        })}
      </MapView>
      {pins.length === 0 && (
        <View pointerEvents="none" style={styles.emptyWrap}>
          <Text style={styles.empty}>
            {tagId ? '이 앨범으로 표시할 장소가 없어요' : '위치가 있는 사진이 아직 없어요'}
          </Text>
        </View>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chips}
        contentContainerStyle={styles.chipRow}>
        <FilterChip label="전체" selected={tagId === null} onPress={() => selectTag(null)} />
        {tags.map((tag) => (
          <FilterChip
            key={tag.id}
            label={tag.label}
            selected={tag.id === tagId}
            onPress={() => selectTag(tag.id === tagId ? null : tag.id)}
          />
        ))}
      </ScrollView>
      {selected && <PlaceCard pin={selected} />}
    </View>
  );
}

function pinsFromPosts(posts: StoryPost[], tags: StoryTag[], tagId: string | null): PhotoPin[] {
  const groups = new Map<string, PhotoPin>();
  for (const post of posts) {
    if (tagId && post.tagId !== tagId) continue;
    const located = (post.photoItems ?? []).filter(hasCoordinates);
    for (const photo of located) {
      const place = photo.place?.trim() || post.place.trim() || '위치';
      const key = placeKey(place, photo.latitude, photo.longitude);
      const current = groups.get(key);
      const thumb = photo.uri ? { uri: photo.uri, storyId: post.id } : null;
      if (!current) {
        groups.set(key, {
          id: key,
          place,
          latitude: photo.latitude,
          longitude: photo.longitude,
          color: tags.find((tag) => tag.id === post.tagId)?.color ?? palette.accent,
          posts: [post],
          photos: thumb ? [thumb] : [],
        });
        continue;
      }
      if (!current.posts.some((item) => item.id === post.id)) current.posts.push(post);
      if (thumb) current.photos.push(thumb);
    }
  }
  return [...groups.values()];
}

function hasCoordinates(photo: StoryPhotoItem): photo is StoryPhotoItem & { latitude: number; longitude: number } {
  return (
    photo.latitude != null &&
    photo.longitude != null &&
    Number.isFinite(photo.latitude) &&
    Number.isFinite(photo.longitude) &&
    Math.abs(photo.latitude) <= 90 &&
    Math.abs(photo.longitude) <= 180
  );
}

function placeKey(place: string, latitude: number, longitude: number) {
  return `${place}|${latitude.toFixed(4)}|${longitude.toFixed(4)}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function longitudeDistance(a: number, b: number) {
  const delta = Math.abs(a - b) % 360;
  return delta > 180 ? 360 - delta : delta;
}

function pinsForViewport(pins: PhotoPin[], selected: PhotoPin | null) {
  if (pins.length === 0) return pins;
  const region = regionFor(pins);
  if (region.longitudeDelta <= 40 && region.latitudeDelta <= 30) return pins;
  const anchor = selected ?? pins[0];
  const nearby = pins.filter(
    (pin) => Math.abs(pin.latitude - anchor.latitude) <= 8 && longitudeDistance(pin.longitude, anchor.longitude) <= 8,
  );
  return nearby.length > 0 ? nearby : [anchor];
}

function longitudeBounds(longitudes: number[]) {
  if (longitudes.length === 1) {
    return { center: longitudes[0], span: 0 };
  }
  const sorted = [...longitudes].sort((a, b) => a - b);
  let maxGap = -1;
  let gapIndex = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const next = i === sorted.length - 1 ? sorted[0] + 360 : sorted[i + 1];
    const gap = next - sorted[i];
    if (gap > maxGap) {
      maxGap = gap;
      gapIndex = i;
    }
  }
  const start = sorted[(gapIndex + 1) % sorted.length];
  const span = 360 - maxGap;
  let center = start + span / 2;
  if (center > 180) center -= 360;
  return { center, span };
}

function regionFor(pins: PhotoPin[]): Region {
  if (pins.length === 0) return SEOUL;
  const latitudes = pins.map((pin) => pin.latitude);
  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const lng = longitudeBounds(pins.map((pin) => pin.longitude));
  const latitudeDelta = clamp(Math.max(0.02, (maxLat - minLat) * 1.8), 0.02, 180);
  const longitudeDelta = clamp(Math.max(0.02, lng.span * 1.8), 0.02, 180);
  return {
    latitude: clamp((minLat + maxLat) / 2, -90 + latitudeDelta / 2, 90 - latitudeDelta / 2),
    longitude: clamp(lng.center, -180, 180),
    latitudeDelta,
    longitudeDelta,
  };
}

function PhotoMarker({ pin, selected, onPress }: { pin: PhotoPin; selected: boolean; onPress: () => void }) {
  const [tracks, setTracks] = useState(true);
  const cover = pin.photos[0]?.uri;
  const count = pin.photos.length;

  useEffect(() => {
    const timeout = setTimeout(() => setTracks(false), 1200);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <Marker
      coordinate={{ latitude: pin.latitude, longitude: pin.longitude }}
      tracksViewChanges={tracks}
      anchor={{ x: 0.5, y: 1 }}
      stopPropagation
      onPress={onPress}
      accessibilityLabel={`${pin.place}, 사진 ${count}장`}>
      <View collapsable={false} style={styles.markerWrap}>
        <View style={[styles.marker, selected && styles.markerSelected, { borderColor: pin.color }]}>
          {cover ? (
            <Image
              source={{ uri: cover }}
              style={styles.markerImage}
              onLoad={() => setTracks(false)}
              onError={() => setTracks(false)}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <View
              style={[styles.markerDot, { backgroundColor: pin.color }]}
              onLayout={() => setTracks(false)}
            />
          )}
          {count > 1 && (
            <View style={styles.badge}>
              <Text style={styles.badgeLabel}>{count}</Text>
            </View>
          )}
        </View>
      </View>
    </Marker>
  );
}

function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
    </Pressable>
  );
}

function PlaceCard({ pin }: { pin: PhotoPin }) {
  const dates = [...new Set(pin.posts.map((post) => post.date))].sort();
  const latest = dates[dates.length - 1];
  const when = latest ? formatMonthDay(fromDateKey(latest)) : '';
  const meta = `사진 ${pin.photos.length}장${when ? ` · ${when}` : ''}${dates.length > 1 ? ' 외' : ''}`;
  const thumbs = pin.photos.slice(0, 3);
  const openStory = (id: string) => router.push({ pathname: '/story/[id]', params: { id } });

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardText}>
          <Text style={styles.place} numberOfLines={1}>
            {pin.place}
          </Text>
          <Text style={styles.meta}>{meta}</Text>
        </View>
        <Pressable
          onPress={() => openStory(pin.posts[0].id)}
          accessibilityRole="button"
          accessibilityLabel={`${pin.place} 스토리 보기`}
          hitSlop={6}
          style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
          <Text style={styles.linkLabel}>스토리 보기</Text>
          <AppIcon name="chevronRight" color={palette.accent} size={14} />
        </Pressable>
      </View>
      {thumbs.length > 0 && (
        <View style={styles.thumbs}>
          {thumbs.map((thumb, index) => (
            <Pressable
              key={`${thumb.storyId}-${index}`}
              onPress={() => openStory(thumb.storyId)}
              accessibilityRole="button"
              accessibilityLabel="스토리 사진"
              style={styles.thumb}>
              <Image source={{ uri: thumb.uri }} style={styles.thumbImage} accessibilityIgnoresInvertColors />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  map: {
    ...StyleSheet.absoluteFill,
  },
  emptyWrap: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: '46%',
  },
  empty: {
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: palette.ink,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    overflow: 'hidden',
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chips: {
    position: 'absolute',
    top: 14,
    left: 0,
    right: 0,
    flexGrow: 0,
  },
  chipRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: palette.surface,
  },
  chipSelected: {
    backgroundColor: palette.ink,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  chipLabelSelected: {
    color: '#FFFFFF',
  },
  markerWrap: {
    paddingTop: 8,
    paddingRight: 8,
  },
  marker: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 3,
    overflow: 'visible',
    backgroundColor: palette.surface,
    boxShadow: '0px 6px 14px rgba(35, 45, 40, 0.22)',
  },
  markerSelected: {
    width: 64,
    height: 64,
    borderRadius: 18,
    borderWidth: 4,
  },
  markerImage: {
    width: '100%',
    height: '100%',
    borderRadius: 13,
  },
  markerDot: {
    flex: 1,
    borderRadius: 13,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    backgroundColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: {
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
    color: '#FFFFFF',
  },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    boxShadow: shadow.card,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardText: {
    flex: 1,
    gap: 3,
  },
  place: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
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
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  linkLabel: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.accent,
  },
  thumbs: {
    flexDirection: 'row',
    gap: 8,
  },
  thumb: {
    flex: 1,
    height: 78,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: palette.line,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
});
