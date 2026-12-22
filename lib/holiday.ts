import { supabase } from '@/lib/supabase';

export type HolidayMap = Record<string, string>;

const STALE_MS = 7 * 24 * 60 * 60 * 1000;

type HolidayRow = {
  locdate: string;
  name: string;
  year: number;
};

type HolidayYearRow = {
  year: number;
  fetched_at: string;
};

export function yearsForMonth(year: number, month: number) {
  const years = new Set<number>();
  for (const offset of [-1, 0, 1]) {
    years.add(new Date(year, month + offset, 1).getFullYear());
  }
  return [...years].sort((a, b) => a - b);
}

function needsSync(year: number, fetchedAt: string | undefined, now: Date) {
  if (!fetchedAt) return true;
  if (year < now.getFullYear()) return false;
  return now.getTime() - new Date(fetchedAt).getTime() > STALE_MS;
}

function toHolidayMap(rows: HolidayRow[]): HolidayMap {
  return Object.fromEntries(rows.map((row) => [row.locdate, row.name]));
}

async function readHolidays(years: number[]) {
  const [{ data, error }, { data: yearsData, error: yearsError }] = await Promise.all([
    supabase.from('holidays').select('locdate, name, year').in('year', years),
    supabase.from('holiday_years').select('year, fetched_at').in('year', years),
  ]);
  if (error) throw error;
  if (yearsError) throw yearsError;
  return {
    holidays: (data ?? []) as HolidayRow[],
    years: (yearsData ?? []) as HolidayYearRow[],
  };
}

async function syncYear(year: number) {
  const { error } = await supabase.functions.invoke('sync-holidays', { body: { year } });
  if (error) throw error;
}

export async function fetchHolidays(years: number[]): Promise<HolidayMap> {
  let stored: { holidays: HolidayRow[]; years: HolidayYearRow[] };
  try {
    stored = await readHolidays(years);
  } catch {
    return {};
  }

  const fetchedAt = new Map(stored.years.map((row) => [row.year, row.fetched_at]));
  const now = new Date();
  const pending = years.filter((year) => needsSync(year, fetchedAt.get(year), now));

  if (pending.length > 0) {
    await Promise.all(
      pending.map(async (year) => {
        try {
          await syncYear(year);
        } catch {
          // Keep whatever is already stored. The calendar still renders without holiday colors.
        }
      }),
    );
    try {
      stored = await readHolidays(years);
    } catch {
      return toHolidayMap(stored.holidays);
    }
  }

  return toHolidayMap(stored.holidays);
}
