import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import type { StoryPost, StoryTag } from '@/constants/story-data';
import { palette, radius, shadow } from '@/constants/theme';
import { formatMonthDay, fromDateKey } from '@/lib/date';

type Spot = { x: number; y: number };

const SPOTS: Spot[] = [
  { x: 0.54, y: 0.36 },
  { x: 0.7, y: 0.16 },
  { x: 0.24, y: 0.3 },
  { x: 0.32, y: 0.56 },
  { x: 0.74, y: 0.58 },
  { x: 0.48, y: 0.7 },
];

type PlaceGroup = {
  place: string;
  posts: StoryPost[];
  color: string;
  spot: Spot;
};

type Props = {
  posts: StoryPost[];
  tags: StoryTag[];
};

export function StoryMap({ posts, tags }: Props) {
  const [tagId, setTagId] = useState<string | null>(null);
  const groups = groupByPlace(posts, tags, tagId);
  const [selectedPlace, setSelectedPlace] = useState<string | null>(groups[0]?.place ?? null);
  const selected = groups.find((group) => group.place === selectedPlace) ?? groups[0] ?? null;

  const selectTag = (id: string | null) => {
    setTagId(id);
    const next = groupByPlace(posts, tags, id);
    setSelectedPlace(next[0]?.place ?? null);
  };

  return (
    <View style={styles.fill}>
      <View
        style={styles.map}
        accessibilityLabel="지도"
        accessibilityHint="지도는 아직 연결되지 않았어요. 장소가 있는 스토리만 이 영역에 표시해요">
        <MapBackdrop />
        {groups.map((group) => (
          <PlacePin
            key={group.place}
            group={group}
            selected={group.place === selected?.place}
            onPress={() => setSelectedPlace(group.place)}
          />
        ))}
        {groups.length === 0 && (
          <Text style={styles.empty}>
            {tagId ? '이 태그로 표시할 장소가 없어요' : '지도에 표시할 장소가 아직 없어요'}
          </Text>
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
        {selected && <PlaceCard group={selected} />}
      </View>
    </View>
  );
}

function groupByPlace(posts: StoryPost[], tags: StoryTag[], tagId: string | null): PlaceGroup[] {
  const placed = posts.filter((post) => post.place.trim().length > 0 && (tagId === null || post.tagId === tagId));
  const byPlace = new Map<string, StoryPost[]>();
  for (const post of placed) {
    const list = byPlace.get(post.place) ?? [];
    list.push(post);
    byPlace.set(post.place, list);
  }
  return [...byPlace.entries()].map(([place, items], index) => {
    const tag = tags.find((item) => item.id === items[0]?.tagId);
    const cycle = Math.floor(index / SPOTS.length);
    const base = SPOTS[index % SPOTS.length];
    return {
      place,
      posts: items,
      color: tag?.color ?? palette.accent,
      spot: {
        x: Math.min(0.86, base.x + cycle * 0.04),
        y: Math.min(0.72, base.y + cycle * 0.03),
      },
    };
  });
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

function PlacePin({ group, selected, onPress }: { group: PlaceGroup; selected: boolean; onPress: () => void }) {
  const count = group.posts.length;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${group.place}, 스토리 ${count}개`}
      accessibilityState={{ selected }}
      style={[styles.pin, { left: `${group.spot.x * 100}%`, top: `${group.spot.y * 100}%` }, selected && styles.pinSelected]}>
      <View style={[styles.pinHalo, selected && styles.pinHaloSelected]}>
        <View style={[styles.pinFace, { backgroundColor: group.color }, selected && styles.pinFaceSelected]} />
      </View>
      {count > 1 && (
        <View style={styles.badge}>
          <Text style={styles.badgeLabel}>{count}</Text>
        </View>
      )}
    </Pressable>
  );
}

function PlaceCard({ group }: { group: PlaceGroup }) {
  const dates = [...new Set(group.posts.map((post) => post.date))].sort();
  const latest = dates[dates.length - 1];
  const when = latest ? formatMonthDay(fromDateKey(latest)) : '';
  const meta = `스토리 ${group.posts.length}개${when ? ` · ${when}` : ''}${dates.length > 1 ? ' 외' : ''}`;
  const thumbs = group.posts.flatMap((post) => post.photos.map((uri) => ({ uri, id: post.id }))).slice(0, 3);
  const openStory = (id: string) => router.push({ pathname: '/story/[id]', params: { id } });

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardText}>
          <Text style={styles.place} numberOfLines={1}>
            {group.place}
          </Text>
          <Text style={styles.meta}>{meta}</Text>
        </View>
        <Pressable
          onPress={() => openStory(group.posts[0].id)}
          accessibilityRole="button"
          accessibilityLabel={`${group.place} 스토리 보기`}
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
              key={`${thumb.uri}-${index}`}
              onPress={() => openStory(thumb.id)}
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

function MapBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[18, 38, 58, 78].map((offset) => (
        <View key={`v-${offset}`} style={[styles.gridV, { left: `${offset}%` }]} />
      ))}
      {[22, 42, 62, 82].map((offset) => (
        <View key={`h-${offset}`} style={[styles.gridH, { top: `${offset}%` }]} />
      ))}
      <View style={[styles.park, { top: '8%', left: '8%', width: 78, height: 68 }]} />
      <View style={[styles.park, { top: '4%', right: '16%', width: 96, height: 78 }]} />
      <Text style={styles.parkLabel}>서울숲</Text>
    </View>
  );
}

const PIN = 64;

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  map: {
    flex: 1,
    marginTop: 4,
    backgroundColor: '#E7E1D4',
    overflow: 'hidden',
  },
  gridV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  gridH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  park: {
    position: 'absolute',
    borderRadius: 8,
    backgroundColor: '#D5E3D4',
  },
  parkLabel: {
    position: 'absolute',
    top: '7%',
    right: '22%',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: '#8E9A90',
  },
  empty: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: '46%',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: palette.muted,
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
  pin: {
    position: 'absolute',
    width: PIN,
    height: PIN,
    marginLeft: -PIN / 2,
    marginTop: -PIN / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinSelected: {
    zIndex: 2,
  },
  pinHalo: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    boxShadow: '0px 6px 14px rgba(35, 45, 40, 0.18)',
  },
  pinHaloSelected: {
    width: 58,
    height: 58,
    borderColor: palette.accent,
  },
  pinFace: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
  },
  pinFaceSelected: {
    width: 40,
    height: 40,
  },
  badge: {
    position: 'absolute',
    top: 0,
    right: 0,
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
