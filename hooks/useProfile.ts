import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/components/auth/AuthProvider';
import { fetchProfileSnapshot } from '@/lib/profile';
import { queryKeys } from '@/lib/query-keys';

export function useProfile() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  return useQuery({
    queryKey: queryKeys.profile(userId ?? ''),
    queryFn: () => fetchProfileSnapshot(userId!),
    enabled: Boolean(userId),
  });
}
