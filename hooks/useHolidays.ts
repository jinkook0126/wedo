import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/components/auth/AuthProvider';
import { fetchHolidays, yearsForMonth, type HolidayMap } from '@/lib/holiday';
import { queryKeys } from '@/lib/query-keys';

const emptyHolidays: HolidayMap = {};

export function useHolidays(year: number, month: number) {
  const { session } = useAuth();
  const years = yearsForMonth(year, month);
  const query = useQuery({
    queryKey: queryKeys.holidays(years),
    queryFn: () => fetchHolidays(years),
    enabled: Boolean(session?.user.id),
    staleTime: 60 * 60 * 1000,
  });

  return query.data ?? emptyHolidays;
}
