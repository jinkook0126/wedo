import { withSupabase } from 'npm:@supabase/server@1';

const ENDPOINT = 'https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo';
const PAGE_SIZE = 100;
const STALE_MS = 7 * 24 * 60 * 60 * 1000;

type HolidayRow = {
  locdate: string;
  year: number;
  name: string;
};

type RestDay = {
  dateName?: string;
  isHoliday?: string;
  locdate?: number | string;
};

function displayName(name: string) {
  if (name === '1월1일' || name === '1월 1일') return '신정';
  return name.replaceAll('기독탄신일', '성탄절');
}

function serviceKeyParam(raw: string) {
  return raw.includes('%') ? raw : encodeURIComponent(raw);
}

function toDateKey(locdate: number | string) {
  const value = String(locdate);
  if (!/^\d{8}$/.test(value)) return null;
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function asItems(body: { items?: '' | { item?: RestDay | RestDay[] } }) {
  if (!body.items || body.items === '') return [];
  const item = body.items.item;
  if (!item) return [];
  return Array.isArray(item) ? item : [item];
}

function needsRefresh(year: number, fetchedAt: string | null, now: Date) {
  if (!fetchedAt) return true;
  if (year < now.getFullYear()) return false;
  return now.getTime() - new Date(fetchedAt).getTime() > STALE_MS;
}

async function fetchYear(year: number, serviceKey: string) {
  const rows: HolidayRow[] = [];
  let pageNo = 1;
  let totalCount = 0;
  let received = 0;

  do {
    const url =
      `${ENDPOINT}?serviceKey=${serviceKeyParam(serviceKey)}` +
      `&solYear=${year}&numOfRows=${PAGE_SIZE}&pageNo=${pageNo}&_type=json`;
    const response = await fetch(url);
    const text = await response.text();
    if (!response.ok) throw new Error(`holiday api http ${response.status}`);

    let payload: {
      response?: {
        header?: { resultCode?: string; resultMsg?: string };
        body?: {
          items?: '' | { item?: RestDay | RestDay[] };
          totalCount?: number;
        };
      };
    };
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error('holiday api returned a non-json body');
    }

    const header = payload.response?.header;
    if (header?.resultCode !== '00') {
      throw new Error(header?.resultMsg || 'holiday api failed');
    }

    const body = payload.response?.body ?? {};
    const items = asItems(body);
    totalCount = Number(body.totalCount ?? 0);
    received += items.length;
    for (const item of items) {
      if (item.isHoliday !== 'Y' || !item.dateName) continue;
      const locdate = item.locdate == null ? null : toDateKey(item.locdate);
      if (!locdate || Number(locdate.slice(0, 4)) !== year) continue;
      rows.push({ locdate, year, name: displayName(item.dateName) });
    }
    pageNo += 1;
  } while (received < totalCount && pageNo <= 5);

  const unique = new Map<string, HolidayRow>();
  for (const row of rows) {
    const current = unique.get(row.locdate);
    if (!current) {
      unique.set(row.locdate, row);
      continue;
    }
    if (!current.name.split('·').includes(row.name)) {
      current.name = `${current.name}·${row.name}`;
    }
  }
  return [...unique.values()].sort((a, b) => a.locdate.localeCompare(b.locdate));
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') {
      return Response.json({ error: 'method not allowed' }, { status: 405 });
    }

    const serviceKey = Deno.env.get('KASI_SERVICE_KEY');
    if (!serviceKey) {
      return Response.json({ error: 'holiday api key is not configured' }, { status: 500 });
    }

    let year = 0;
    try {
      const body = await req.json();
      year = Number(body?.year);
    } catch {
      return Response.json({ error: 'year is required' }, { status: 400 });
    }
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return Response.json({ error: 'year is required' }, { status: 400 });
    }

    const admin = ctx.supabaseAdmin;
    const { data: cached, error: cacheError } = await admin
      .from('holiday_years')
      .select('fetched_at')
      .eq('year', year)
      .maybeSingle();
    if (cacheError) {
      return Response.json({ error: cacheError.message }, { status: 500 });
    }

    if (!needsRefresh(year, cached?.fetched_at ?? null, new Date())) {
      const { data, error } = await admin.from('holidays').select('locdate, name').eq('year', year).order('locdate');
      if (error) return Response.json({ error: error.message }, { status: 500 });
      return Response.json({ year, holidays: data ?? [], refreshed: false });
    }

    let holidays: HolidayRow[];
    try {
      holidays = await fetchYear(year, serviceKey);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'holiday api failed';
      return Response.json({ error: message }, { status: 502 });
    }

    const { error: deleteError } = await admin.from('holidays').delete().eq('year', year);
    if (deleteError) return Response.json({ error: deleteError.message }, { status: 500 });

    if (holidays.length > 0) {
      const { error: insertError } = await admin.from('holidays').insert(
        holidays.map((row) => ({ ...row, updated_at: new Date().toISOString() })),
      );
      if (insertError) return Response.json({ error: insertError.message }, { status: 500 });
    }

    const { error: yearError } = await admin.from('holiday_years').upsert({
      year,
      fetched_at: new Date().toISOString(),
    });
    if (yearError) return Response.json({ error: yearError.message }, { status: 500 });

    return Response.json({
      year,
      holidays: holidays.map(({ locdate, name }) => ({ locdate, name })),
      refreshed: true,
    });
  }),
};
