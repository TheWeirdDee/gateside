import { DeleteBody, PostBody, tally, YESNO_KEYS, type Answers } from '../../src/flight/answers';
import { inWindow, parseFlightId } from '../../src/flight/id';
import { lagosNow } from '../../src/lib/time';

interface Statement {
  bind(...values: unknown[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
interface Limiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
export interface Env {
  DB: { prepare(sql: string): Statement };
  ASSETS: { fetch(request: Request): Promise<Response> };
  WRITE_LIMITER: Limiter;
  READ_LIMITER: Limiter;
  ALLOWED_ORIGINS: string;
  ANSWERS_ENABLED: string;
  SAMPLE_ID: string;
  BUILD_ID?: string;
}

const MAX_SETS = 500;
const MAX_BODY = 2048;
const KEEP_DAYS = 30;

const READ = `SELECT reason30, notice, refreshments, offered, hotel, status, status_time, told_via, updated_at
  FROM answers WHERE flight_id = ?1 ORDER BY updated_at DESC LIMIT ${MAX_SETS}`;

/** One statement, so two phones arriving together cannot push a flight past its limit. */
const WRITE = `INSERT INTO answers (flight_id, key_hash, created_at, updated_at, reason30, notice,
    refreshments, offered, hotel, status, status_time, told_via)
  SELECT ?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11
  WHERE (SELECT COUNT(*) FROM answers WHERE flight_id = ?1) < ${MAX_SETS}
     OR EXISTS (SELECT 1 FROM answers WHERE flight_id = ?1 AND key_hash = ?2)
  ON CONFLICT (flight_id, key_hash) DO UPDATE SET updated_at = excluded.updated_at,
    reason30 = excluded.reason30, notice = excluded.notice, refreshments = excluded.refreshments,
    offered = excluded.offered, hotel = excluded.hotel, status = excluded.status,
    status_time = excluded.status_time, told_via = excluded.told_via`;

type Row = Record<string, string | null>;

const caller = (r: Request) => r.headers.get('cf-connecting-ip') ?? 'local';

async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Stops at the limit, in bytes, so a long body is never held in memory. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length')) > MAX_BODY) return null;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

async function flightPage(env: Env, id: string) {
  const { results } = await env.DB.prepare(READ).bind(id).all<Row>();
  const sets = results.map((row) => {
    const set: Record<string, string> = {};
    for (const k of [...YESNO_KEYS, 'status']) {
      const v = row[k];
      if (v) set[k] = v;
    }
    if (row.status_time) set.statusTime = row.status_time;
    if (row.told_via) set.toldVia = row.told_via;
    return set as Answers;
  });
  return tally(id, sets, results[0]?.updated_at ?? null);
}

async function api(request: Request, env: Env, path: string, nowMs: number): Promise<Response> {
  const origin = request.headers.get('origin');
  const list = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
  const allowed = origin !== null && list.includes(origin);
  const headers: Record<string, string> = {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    vary: 'Origin',
    ...(allowed ? { 'access-control-allow-origin': origin } : {}),
  };
  const send = (status: number, body: unknown) => Response.json(body, { status, headers });
  const no = (status: number, reason: string) => send(status, { reason });
  const bare = (status: number, allow: string) =>
    new Response(null, {
      status,
      headers: {
        ...headers,
        allow,
        'access-control-allow-methods': allow,
        'access-control-allow-headers': 'content-type',
        'access-control-max-age': '86400',
      },
    });

  if (path === '/api/health') {
    if (request.method !== 'GET') return bare(405, 'GET');
    return send(200, {
      ok: true,
      answersEnabled: env.ANSWERS_ENABLED === 'true',
      build: env.BUILD_ID ?? 'dev',
    });
  }

  if (path === '/api/flight') {
    if (request.method === 'OPTIONS') return bare(204, 'GET');
    if (request.method !== 'GET') return bare(405, 'GET');
    if (!(await env.READ_LIMITER.limit({ key: caller(request) })).success) return no(429, 'busy');
    const id = new URL(request.url).searchParams.get('f');
    if (!id || !parseFlightId(id)) return no(400, 'id');
    return send(200, await flightPage(env, id));
  }

  if (path === '/api/flight/answers') {
    const removing = request.method === 'DELETE';
    if (request.method === 'OPTIONS') return bare(204, 'POST, DELETE');
    if (request.method !== 'POST' && !removing) return bare(405, 'POST, DELETE');
    if (!allowed) return no(403, 'origin');
    // Taking a report back works even while new ones are switched off.
    if (env.ANSWERS_ENABLED !== 'true' && !removing) return no(503, 'off');
    if (!(await env.WRITE_LIMITER.limit({ key: caller(request) })).success) return no(429, 'busy');
    if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return no(415, 'type');
    const text = await readBody(request);
    if (text === null) return no(400, 'shape');
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return no(400, 'shape');
    }
    if (removing) {
      const gone = DeleteBody.safeParse(json);
      if (!gone.success) return no(400, 'shape');
      const { id, key } = gone.data;
      if (!parseFlightId(id)) return no(400, 'id');
      await env.DB.prepare('DELETE FROM answers WHERE flight_id = ?1 AND key_hash = ?2')
        .bind(id, await sha256(`${key}:${id}`))
        .run();
      return send(200, await flightPage(env, id));
    }
    const body = PostBody.safeParse(json);
    if (!body.success) return no(400, 'shape');
    const { id, key, answers: a } = body.data;
    const flight = parseFlightId(id);
    if (!flight) return no(400, 'id');
    if (id !== env.SAMPLE_ID && !inWindow(flight.scheduled, lagosNow(nowMs))) return no(422, 'date');
    const written = await env.DB.prepare(WRITE)
      .bind(
        id,
        await sha256(`${key}:${id}`),
        new Date(nowMs).toISOString(),
        a.reason30 ?? null,
        a.notice ?? null,
        a.refreshments ?? null,
        a.offered ?? null,
        a.hotel ?? null,
        a.status ?? null,
        a.statusTime ?? null,
        a.toldVia ?? null,
      )
      .run();
    if (written.meta.changes === 0) return no(409, 'full');
    return send(200, await flightPage(env, id));
  }

  return no(404, 'route');
}

export async function handle(request: Request, env: Env, nowMs = Date.now()): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
  const started = Date.now();
  let response: Response;
  try {
    response = await api(request, env, path, nowMs);
  } catch {
    response = Response.json({ reason: 'error' }, { status: 500, headers: { 'cache-control': 'no-store' } });
  }
  // Time, route, status, milliseconds. No flight id, no address, no body.
  console.log(new Date(started).toISOString(), path, response.status, Date.now() - started);
  return response;
}

/** Runs once a day. Reports older than 30 days go for good. */
export async function sweep(env: Env, nowMs = Date.now()): Promise<number> {
  const before = new Date(nowMs - KEEP_DAYS * 86_400_000).toISOString();
  const done = await env.DB.prepare('DELETE FROM answers WHERE updated_at < ?1').bind(before).run();
  return done.meta.changes;
}

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
  scheduled: async (_event: unknown, env: Env) => {
    console.log('sweep', await sweep(env));
  },
};
