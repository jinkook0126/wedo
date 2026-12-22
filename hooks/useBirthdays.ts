import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/components/auth/AuthProvider';
import { fetchBirthdayPeople, type BirthdayPerson } from '@/lib/birthday';
import { queryKeys } from '@/lib/query-keys';

const emptyPeople: BirthdayPerson[] = [];

export function useBirthdays() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const query = useQuery({
    queryKey: queryKeys.birthdays(userId ?? ''),
    queryFn: () => fetchBirthdayPeople(userId!),
    enabled: Boolean(userId),
  });

  return query.data ?? emptyPeople;
}
