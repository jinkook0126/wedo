import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/AppIcon';

const STEP = 60;

type Props = {
  photos: string[];
  initialIndex: number;
  onClose: () => void;
};

export function PhotoGallery({ photos, initialIndex, onClose }: Props) {
  const pages = useRef<FlatList<string>>(null);
  const strip = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState(initialIndex);
  const index = Math.min(selected, photos.length - 1);

  useEffect(() => {
    const overflow = photos.length * STEP + 24 - width;
    if (width && overflow > 0) {
      const x = 12 + (index + 0.5) * STEP - width / 2;
      strip.current?.scrollTo({ x: Math.max(0, Math.min(x, overflow)), animated: true });
    }
  }, [index, width, photos.length]);

  function goTo(next: number) {
    setSelected(next);
    pages.current?.scrollToIndex({ index: next, animated: Math.abs(next - index) === 1 });
  }

  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="사진 닫기">
            <AppIcon name="close" size={28} color="white" />
          </Pressable>
          <Text style={styles.count}>{index + 1} / {photos.length}</Text>
        </View>
        <View style={styles.stage} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 && (
            <FlatList
              key={width}
              ref={pages}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              data={photos}
              initialScrollIndex={index}
              initialNumToRender={3}
              windowSize={5}
              getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
              keyExtractor={(_, i) => String(i)}
              onMomentumScrollEnd={({ nativeEvent }) =>
                setSelected(Math.max(0, Math.round(nativeEvent.contentOffset.x / width)))
              }
              renderItem={({ item, index: i }) => (
                <Image source={{ uri: item }} resizeMode="contain" style={{ width, height: '100%' }}
                  accessibilityLabel={`사진 ${i + 1}`} />
              )}
            />
          )}
          {index > 0 && (
            <Pressable style={styles.prev} onPress={() => goTo(index - 1)} accessibilityRole="button" accessibilityLabel="이전 사진">
              <AppIcon name="chevronLeft" size={28} color="white" />
            </Pressable>
          )}
          {index < photos.length - 1 && (
            <Pressable style={styles.next} onPress={() => goTo(index + 1)} accessibilityRole="button" accessibilityLabel="다음 사진">
              <AppIcon name="chevronRight" size={28} color="white" />
            </Pressable>
          )}
        </View>
        {photos.length > 1 && (
          <ScrollView horizontal ref={strip} style={styles.strip} contentContainerStyle={styles.thumbs}
            showsHorizontalScrollIndicator={false}>
            {photos.map((uri, i) => (
              <Pressable key={i} onPress={() => goTo(i)} accessibilityRole="button"
                accessibilityLabel={`사진 ${i + 1} 보기`} accessibilityState={{ selected: index === i }}>
                <Image source={{ uri }} style={[styles.thumb, index === i && styles.active]} />
              </Pressable>
            ))}
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#101010' },
  header: { height: 56, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', left: 12, padding: 10 },
  count: { color: 'white', fontSize: 18, fontWeight: '600' },
  stage: { flex: 1, justifyContent: 'center' },
  prev: { position: 'absolute', left: 0, padding: 8 },
  next: { position: 'absolute', right: 0, padding: 8 },
  strip: { flexGrow: 0, flexShrink: 0 },
  thumbs: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 16 },
  thumb: { width: STEP - 8, height: STEP - 8, marginHorizontal: 4, borderRadius: 8, opacity: 0.65 },
  active: { borderWidth: 3, borderColor: 'white', opacity: 1 },
});
