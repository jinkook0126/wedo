import { RNHostView } from '@expo/ui';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { ContentSheet } from '@/components/ui/ContentSheet';
import { palette, radius, typography } from '@/constants/theme';

import { useStories } from './StoriesProvider';

type Props = {
  visible: boolean;
  selectedId: string | null;
  onClose: () => void;
  onChange: (tagId: string | null) => void;
};

function focusInput(input: TextInputInstance | null) {
  (input as (TextInputInstance & { focus?: () => void }) | null)?.focus?.();
}

export function TagPickerSheet({ visible, selectedId, onClose, onChange }: Props) {
  return (
    <ContentSheet
      isPresented={visible}
      onDismiss={onClose}
      containerColor={palette.surface}
      contentPadding={{ top: 0, left: 20, right: 20, bottom: 12 }}>
      <RNHostView matchContents={{ horizontal: false, vertical: true }}>
        {visible ? <TagPickerBody selectedId={selectedId} onChange={onChange} /> : <View />}
      </RNHostView>
    </ContentSheet>
  );
}

function TagPickerBody({
  selectedId,
  onChange,
}: {
  selectedId: string | null;
  onChange: (tagId: string | null) => void;
}) {
  const { tags, posts, addTag, touchTag } = useStories();
  const { height } = useWindowDimensions();
  const inputRef = useRef<TextInputInstance>(null);
  const [query, setQuery] = useState('');
  const name = query.trim();
  const matches = (label: string) => name.length === 0 || label.includes(name);
  const recent = tags.filter((tag) => tag.recent && matches(tag.label)).sort((a, b) => b.usedAt - a.usedAt);
  const rest = tags.filter((tag) => !tag.recent && matches(tag.label));

  const choose = (id: string | null) => {
    if (id) touchTag(id);
    onChange(id);
  };

  const create = () => {
    if (!name) {
      focusInput(inputRef.current);
      return;
    }
    const existing = tags.find((tag) => tag.label === name);
    if (existing) {
      choose(existing.id);
      return;
    }
    void addTag(name)
      .then((id) => onChange(id))
      .catch(() => {
        Alert.alert('앨범을 만들지 못했어요', '잠시 후 다시 시도해 주세요');
      });
  };

  return (
    <View>
      <View style={styles.header}>
        <Text pointerEvents="none" style={styles.title}>
          앨범 선택
        </Text>
        <Pressable
          onPress={() => choose(null)}
          accessibilityRole="button"
          accessibilityLabel="선택 안 함"
          hitSlop={8}
          style={styles.clear}>
          <Text style={styles.clearLabel}>선택 안 함</Text>
        </Pressable>
      </View>

      <View style={styles.search}>
        <AppIcon name="search" color={palette.muted} size={16} />
        <TextInput
          ref={inputRef}
          value={query}
          onChangeText={setQuery}
          placeholder="앨범 검색 또는 새로 만들기"
          placeholderTextColor={palette.muted}
          maxLength={20}
          returnKeyType="done"
          style={styles.searchInput}
        />
      </View>

      <Pressable
        onPress={create}
        accessibilityRole="button"
        accessibilityLabel="새 앨범 만들기"
        style={({ pressed }) => [styles.create, pressed && { opacity: 0.6 }]}>
        <View style={styles.createIcon}>
          <AppIcon name="plus" color={palette.accent} size={16} />
        </View>
        <Text style={styles.createLabel}>새 앨범 만들기</Text>
      </Pressable>

      <ScrollView
        style={{ maxHeight: Math.round(height * 0.46) }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <TagSection title="최근 사용" tags={recent} posts={posts} selectedId={selectedId} onSelect={choose} />
        <TagSection title="전체" tags={rest} posts={posts} selectedId={selectedId} onSelect={choose} />
      </ScrollView>
    </View>
  );
}

function TagSection({
  title,
  tags,
  posts,
  selectedId,
  onSelect,
}: {
  title: string;
  tags: { id: string; label: string; color: string }[];
  posts: { tagId: string | null }[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (tags.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {tags.map((tag) => {
        const selected = tag.id === selectedId;
        const count = posts.filter((post) => post.tagId === tag.id).length;
        return (
          <Pressable
            key={tag.id}
            onPress={() => onSelect(tag.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={tag.label}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
            <View style={[styles.swatch, { backgroundColor: tag.color }]} />
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{tag.label}</Text>
              <Text style={styles.rowMeta}>스토리 {count}개</Text>
            </View>
            {selected && <AppIcon name="check" color={palette.accent} size={18} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 44,
    justifyContent: 'center',
  },
  title: {
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  clear: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  clearLabel: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: palette.muted,
  },
  search: {
    height: 44,
    marginTop: 4,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: -0.2,
    color: palette.ink,
    paddingVertical: 0,
  },
  create: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    marginBottom: 4,
  },
  createIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createLabel: {
    ...typography.body,
    fontWeight: '700',
    color: palette.accent,
  },
  section: {
    marginTop: 16,
  },
  sectionTitle: {
    ...typography.caption,
    fontWeight: '600',
    color: palette.muted,
    marginBottom: 4,
  },
  row: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowPressed: {
    opacity: 0.6,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  rowMeta: {
    ...typography.caption,
    fontWeight: '500',
    color: palette.muted,
  },
});
