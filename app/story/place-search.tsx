import { router, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/AppIcon';
import { palette, radius } from '@/constants/theme';
import { searchPlaces, type PlaceResult } from '@/lib/google-places';
import { finishPlacePick } from '@/lib/place-search-session';

type PlaceSearchNavigation = {
  addListener: (event: 'beforeRemove', callback: () => void) => () => void;
};

export default function PlaceSearchScreen() {
  const navigation = useNavigation<PlaceSearchNavigation>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const picked = useRef(false);
  const nextPageToken = useRef<string | null>(null);
  const loadingMoreRef = useRef(false);
  const trimmed = query.trim();
  const queryRef = useRef(trimmed);

  useEffect(() => {
    queryRef.current = trimmed;
  }, [trimmed]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', () => {
      if (!picked.current) finishPlacePick(null);
    });
    return unsubscribe;
  }, [navigation]);

  useEffect(() => {
    if (!trimmed) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      setLoadingMore(false);
      loadingMoreRef.current = false;
      nextPageToken.current = null;
      searchPlaces(trimmed)
        .then((page) => {
          if (cancelled) return;
          nextPageToken.current = page.nextPageToken;
          setResults(page.places);
          setError(page.places.length === 0 ? '검색 결과가 없어요' : '');
        })
        .catch((reason: unknown) => {
          if (cancelled) return;
          nextPageToken.current = null;
          setResults([]);
          setError(reason instanceof Error && reason.message ? reason.message : '장소를 검색하지 못했어요');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed]);

  const choose = (place: PlaceResult) => {
    picked.current = true;
    finishPlacePick(place);
    router.back();
  };

  const loadMore = () => {
    const token = nextPageToken.current;
    const requested = trimmed;
    if (!requested || !token || loading || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    searchPlaces(requested, token)
      .then((page) => {
        if (queryRef.current !== requested) return;
        nextPageToken.current = page.nextPageToken;
        setResults((prev) => {
          const seen = new Set(prev.map((item) => item.placeId));
          return [...prev, ...page.places.filter((item) => !seen.has(item.placeId))];
        });
      })
      .catch(() => {
        if (queryRef.current === requested) nextPageToken.current = null;
      })
      .finally(() => {
        if (queryRef.current !== requested) return;
        loadingMoreRef.current = false;
        setLoadingMore(false);
      });
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <Text pointerEvents="none" style={styles.title}>
          장소 검색
        </Text>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="닫기"
          hitSlop={8}
          style={styles.close}>
          <AppIcon name="close" color={palette.ink} size={18} />
        </Pressable>
      </View>

      <View style={styles.search}>
        <AppIcon name="search" color={palette.muted} size={16} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="장소 검색"
          placeholderTextColor={palette.muted}
          autoFocus
          returnKeyType="search"
          style={styles.searchInput}
        />
        {query.length > 0 && (
          <Pressable
            onPress={() => setQuery('')}
            accessibilityRole="button"
            accessibilityLabel="검색어 지우기"
            hitSlop={6}>
            <AppIcon name="close" color={palette.muted} size={14} />
          </Pressable>
        )}
      </View>

      {trimmed && loading ? (
        <ActivityIndicator color={palette.accent} style={styles.loading} />
      ) : (
        <FlatList
          data={trimmed ? results : []}
          keyExtractor={(item) => item.placeId}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            results.length > 0 ? (
              <View>
                {loadingMore ? <ActivityIndicator color={palette.accent} style={styles.more} /> : null}
                <Text style={styles.attribution}>Google</Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <Text style={styles.empty}>{trimmed ? error || '장소를 검색해 보세요' : '장소를 검색해 보세요'}</Text>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => choose(item)}
              accessibilityRole="button"
              accessibilityLabel={item.name}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
              <View style={styles.pin}>
                <AppIcon name="location" color={palette.green} size={18} />
              </View>
              <View style={styles.rowText}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.address} numberOfLines={2}>
                  {item.address}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  header: {
    height: 48,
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
  close: {
    position: 'absolute',
    left: 16,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  search: {
    marginHorizontal: 20,
    marginBottom: 8,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: palette.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
    color: palette.ink,
    paddingVertical: 0,
  },
  loading: {
    marginTop: 32,
  },
  more: {
    marginTop: 16,
  },
  list: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  empty: {
    marginTop: 32,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    color: palette.muted,
  },
  attribution: {
    marginTop: 16,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: -0.1,
    color: palette.muted,
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pin: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: palette.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  address: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    letterSpacing: -0.1,
    color: palette.muted,
  },
});
