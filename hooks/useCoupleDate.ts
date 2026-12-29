import { useQuery } from '@tanstack/react-query';

import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';
import { queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase';

export function useCoupleDate(coupleId: string | null | undefined) {
  const queryKey = queryKeys.coupleDate(coupleId ?? '');
  useRefreshOnFocus(coupleId ? [queryKey] : []);
  return useQuery({
    queryKey,
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase
        .from('couples')
        .select('started_on')
        .eq('id', coupleId!)
        .single();
      if (error) throw error;
      return data.started_on;
    },
  });
}
