import { useFocusEffect } from 'expo-router';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

export function useRefreshOnFocus(queryKeys: QueryKey[]) {
  const queryClient = useQueryClient();
  const firstFocus = useRef(true);
  const keysRef = useRef(queryKeys);
  keysRef.current = queryKeys;
  const keySignature = queryKeys.map((key) => JSON.stringify(key)).join('|');

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      for (const queryKey of keysRef.current) {
        void queryClient.refetchQueries({ queryKey, stale: true, type: 'active' });
      }
    }, [keySignature, queryClient]),
  );
}
