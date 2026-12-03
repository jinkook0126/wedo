import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { StoryTag } from '@/constants/story-data';
import { palette, radius, spacing, typography } from '@/constants/theme';

type Props = {
  tags: StoryTag[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

export function StoryHighlights({ tags, selectedId, onSelect }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroller}
      contentContainerStyle={styles.row}>
      {tags.map((tag) => {
        const selected = tag.id === selectedId;
        return (
          <Pressable
            key={tag.id}
            onPress={() => onSelect(tag.id)}
            accessibilityRole="button"
            accessibilityLabel={tag.label}
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}>
            <View style={[styles.ring, selected && styles.ringSelected]}>
              <View style={[styles.swatch, { backgroundColor: tag.color }]} />
            </View>
            <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
              {tag.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const RING = 64;

const styles = StyleSheet.create({
  scroller: {
    marginHorizontal: -spacing.screen,
    flexGrow: 0,
  },
  row: {
    paddingHorizontal: spacing.screen,
    gap: 14,
  },
  item: {
    width: RING + 8,
    alignItems: 'center',
    gap: 8,
  },
  ring: {
    width: RING,
    height: RING,
    padding: 3,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: palette.accent,
  },
  ringSelected: {
    borderWidth: 2.5,
  },
  swatch: {
    flex: 1,
    borderRadius: radius.pill,
  },
  label: {
    ...typography.micro,
    fontWeight: '600',
    color: palette.ink,
    textAlign: 'center',
  },
  labelSelected: {
    color: palette.accent,
  },
});
