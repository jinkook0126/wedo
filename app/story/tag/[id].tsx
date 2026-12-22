import { useLocalSearchParams } from 'expo-router';

import { StoryViewer } from '@/components/story/StoryViewer';

export default function StoryHighlightScreen() {
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!id) return null;
  return <StoryViewer key={id} tagId={id} />;
}
