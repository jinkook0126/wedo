import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { albumCoverPhotos, type StoryPost, type StoryTag } from '@/constants/story-data';
import { palette, spacing } from '@/constants/theme';

type Props = {
  tags: StoryTag[];
  posts: StoryPost[];
  onSelect: (id: string) => void;
};

const COVER = 88;
const STACK = 10;

export function StoryHighlights({ tags, posts, onSelect }: Props) {
  const albums = tags
    .map((tag) => {
      const photos = albumCoverPhotos(posts, tag.id);
      return { tag, photos, count: photos.length };
    })
    .filter((album) => album.count > 0);

  if (albums.length === 0) return null;

  return (
    <View style={styles.section}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroller}
        contentContainerStyle={styles.row}>
        {albums.map(({ tag, photos, count }) => (
          <Pressable
            key={tag.id}
            onPress={() => onSelect(tag.id)}
            accessibilityRole="button"
            accessibilityLabel={`${tag.label}, 사진 ${count}장`}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.72 }]}>
            <AlbumCover photos={photos} />
            <Text style={styles.label} numberOfLines={1}>
              {tag.label}
            </Text>
            <Text style={styles.count}>사진 {count}장</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function AlbumCover({ photos }: { photos: string[] }) {
  const stack = photos.slice(0, 3);
  const front = stack[0];
  const mid = stack[1];
  const back = stack[2];

  return (
    <View style={styles.cover}>
      {back ? (
        <Image
          source={{ uri: back }}
          fadeDuration={0}
          accessibilityIgnoresInvertColors
          style={[styles.photo, styles.back]}
        />
      ) : null}
      {mid ? (
        <Image
          source={{ uri: mid }}
          fadeDuration={0}
          accessibilityIgnoresInvertColors
          style={[styles.photo, back ? styles.mid : styles.back]}
        />
      ) : null}
      {front ? (
        <Image
          source={{ uri: front }}
          fadeDuration={0}
          accessibilityIgnoresInvertColors
          style={[styles.photo, styles.front]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  scroller: {
    marginHorizontal: -spacing.screen,
    flexGrow: 0,
  },
  row: {
    paddingHorizontal: spacing.screen,
    gap: 14,
  },
  item: {
    width: COVER + STACK,
    gap: 6,
  },
  cover: {
    width: COVER + STACK,
    height: COVER + 6,
  },
  photo: {
    position: 'absolute',
    width: COVER,
    height: COVER,
    borderRadius: 20,
    backgroundColor: palette.line,
    borderWidth: 2,
    borderColor: palette.bg,
  },
  back: {
    top: 6,
    left: STACK,
    transform: [{ rotate: '8deg' }],
  },
  mid: {
    top: 3,
    left: 5,
    transform: [{ rotate: '-5deg' }],
  },
  front: {
    top: 0,
    left: 0,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  count: {
    marginTop: -4,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
    letterSpacing: -0.1,
    color: palette.muted,
  },
});
