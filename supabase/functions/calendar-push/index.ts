import { createClient } from 'npm:@supabase/supabase-js@2';

type Job = { id: string; token: string; title: string; date: string; time: string | null; alarm: string };
type Pending = { id: string; ticket: string };
type Result = { id: string; status: string; ticket?: string };
type ExpoReply = { status: 'ok' | 'error'; id?: string; details?: { error?: string } };

const labels: Record<string, string> = {
  'at-time': '지금 시작하는 일정',
  '10-min': '10분 후 일정',
  '30-min': '30분 후 일정',
  '1-hour': '1시간 후 일정',
  '1-day': '내일 일정',
  'same-day-9': '오늘 일정',
  'day-before-9': '내일 일정',
  'week-before-9': '일주일 후 일정',
};

async function expo<T>(action: string, body: unknown): Promise<T> {
  const access = Deno.env.get('EXPO_ACCESS_TOKEN');
  const response = await fetch(`https://exp.host/--/api/v2/push/${action}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(access ? { Authorization: `Bearer ${access}` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Expo ${action} HTTP ${response.status}`);
  const { data } = await response.json();
  if (!data) throw new Error(`Missing Expo ${action} response`);
  return data;
}

async function send(jobs: Job[]): Promise<Result[]> {
  const messages = jobs.map((job) => ({
    to: job.token,
    title: `위두 · ${labels[job.alarm] ?? '일정 알림'}`,
    body: [job.title, job.time].filter(Boolean).join(' · '),
    data: { type: 'calendar', date: job.date },
    channelId: 'calendar',
    sound: 'default',
    ttl: 300,
  }));
  const tickets = await expo<ExpoReply[]>('send', messages);
  return jobs.map(({ id }, index) => {
    const ticket = tickets[index];
    return ticket?.status === 'ok' && ticket.id
      ? { id, status: 'accepted', ticket: ticket.id }
      : { id, status: ticket?.details?.error ?? 'error' };
  });
}

async function receipts(entries: Pending[]): Promise<Result[]> {
  const replies = await expo<Record<string, ExpoReply>>('getReceipts', { ids: entries.map((r) => r.ticket) });
  return entries.flatMap(({ id, ticket }) => {
    const reply = replies[ticket];
    if (!reply) return [];
    return [{ id, status: reply.status === 'ok' ? 'delivered_to_provider' : reply.details?.error ?? 'error' }];
  });
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const key = request.headers.get('x-calendar-key');
  if (!key || !/^[a-f0-9]{64}$/.test(key)) return new Response(null, { status: 403 });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await db.rpc('claim_calendar_push', { worker_key: key });
  if (error) return new Response(null, { status: error.code === '42501' ? 403 : 500 });
  const batch: { jobs: Job[]; receipts: Pending[] } = data;
  const record = async (results: Result[]) => {
    if (!results.length) return;
    const result = await db.rpc('finish_calendar_push', { results });
    if (result.error) throw new Error('Could not record calendar push results');
  };
  const tasks = [];
  if (batch.jobs.length) tasks.push(send(batch.jobs).then(record));
  if (batch.receipts.length) tasks.push(receipts(batch.receipts).then(record));
  const outcomes = await Promise.allSettled(tasks);
  if (outcomes.some((result) => result.status === 'rejected')) {
    console.error('Calendar push batch failed');
    return new Response(null, { status: 502 });
  }
  return Response.json({ submitted: batch.jobs.length, checked: batch.receipts.length });
});
