import { useLocalSearchParams } from 'expo-router';

import { StoryDetail } from '@/components/story/StoryDetail';

export default function StoryDetailScreen() {
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!id) return null;
  return <StoryDetail key={id} postId={id} />;
}
