import { QueryClient, QueryClientProvider, focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, type ReactNode } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { useAuth } from '@/components/auth/AuthProvider';
import { coupleQueryKeys, queryKeys } from '@/lib/query-keys';
import { clearSignedUrls } from '@/lib/signed-url';
import { supabase } from '@/lib/supabase';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
    },
  },
});

function onAppStateChange(status: AppStateStatus) {
  if (Platform.OS !== 'web') {
    focusManager.setFocused(status === 'active');
  }
}

export function QueryProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', onAppStateChange);
    return () => subscription.remove();
  }, []);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export function clearCoupleData(client: QueryClient, userId: string, coupleId: string | null) {
  clearSignedUrls();
  if (coupleId) client.removeQueries({ queryKey: queryKeys.coupleDate(coupleId) });
  for (const queryKey of coupleQueryKeys(userId)) void client.resetQueries({ queryKey });
}

export function QuerySessionSync() {
  const { session } = useAuth();
  const client = useQueryClient();
  const userId = session?.user.id ?? null;

  const previous = useRef<{ userId: string; coupleId: string | null } | null>(null);
  // A disconnect on the other device must evict cached partner data here too.
  const { data: membership } = useQuery({
    queryKey: queryKeys.activeCouple(userId),
    enabled: !!userId,
    refetchOnWindowFocus: 'always',
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('couple_members')
        .select('couple_id').eq('user_id', userId!).maybeSingle();
      if (error) throw error;
      return { userId: userId!, coupleId: data ? String(data.couple_id) : null };
    },
  });

  useEffect(() => {
    if (!userId) {
      previous.current = null;
      clearSignedUrls();
      client.clear();
      return;
    }
    if (!membership) return;
    const old = previous.current;
    previous.current = membership;
    if (!old || old.userId !== userId || old.coupleId === membership.coupleId) return;
    clearCoupleData(client, userId, old.coupleId);
  }, [client, membership, userId]);

  return null;
}
