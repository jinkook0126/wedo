import { useLocalSearchParams } from 'expo-router';

import { StoryEditor } from '@/components/story/StoryEditor';

export default function EditStoryScreen() {
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!id) return null;
  return <StoryEditor key={id} postId={id} />;
}
