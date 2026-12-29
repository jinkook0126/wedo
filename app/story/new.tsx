import { useLocalSearchParams } from 'expo-router';

import { StoryEditor } from '@/components/story/StoryEditor';

export default function NewStoryScreen() {
  const { bucketId } = useLocalSearchParams<{ bucketId?: string }>();
  return <StoryEditor initialBucketId={bucketId} />;
}
